package com.skybook.flight.service;

import com.skybook.aircraft.entity.Aircraft;
import com.skybook.aircraft.entity.Seat;
import com.skybook.aircraft.repository.AircraftRepository;
import com.skybook.aircraft.repository.SeatRepository;
import com.skybook.airport.entity.Airport;
import com.skybook.airport.repository.AirportRepository;
import com.skybook.flight.dto.*;
import com.skybook.flight.entity.*;
import com.skybook.flight.repository.*;
import com.skybook.system.FlightSearchCache;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FlightService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private final FlightRepository flightRepository;
    private final FlightInstanceRepository instanceRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final AirportRepository airportRepository;
    private final AircraftRepository aircraftRepository;
    private final SeatRepository seatRepository;
    private final FlightSearchCache searchCache;

    public FlightService(
            FlightRepository flightRepository,
            FlightInstanceRepository instanceRepository,
            FlightSeatRepository flightSeatRepository,
            AirportRepository airportRepository,
            AircraftRepository aircraftRepository,
            SeatRepository seatRepository,
            FlightSearchCache searchCache) {
        this.flightRepository = flightRepository;
        this.instanceRepository = instanceRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.airportRepository = airportRepository;
        this.aircraftRepository = aircraftRepository;
        this.seatRepository = seatRepository;
        this.searchCache = searchCache;
    }

    public static BigDecimal calculateSeatPrice(BigDecimal baseFare, String travelClass, String seatType) {
        BigDecimal multiplier = "BUSINESS".equalsIgnoreCase(travelClass)
                ? new BigDecimal("1.80")
                : BigDecimal.ONE;
        BigDecimal seatExtra = switch (seatType.toUpperCase()) {
            case "WINDOW" -> new BigDecimal("300.00");
            case "AISLE" -> new BigDecimal("150.00");
            default -> BigDecimal.ZERO;
        };
        return baseFare.multiply(multiplier).add(seatExtra).setScale(2, RoundingMode.HALF_UP);
    }

    @Transactional
    public Flight createFlight(CreateFlightRequest req) {
        if (req.sourceAirportId().equals(req.destinationAirportId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Source and destination must differ");
        }
        String num = req.flightNumber().trim().toUpperCase();
        if (flightRepository.existsByFlightNumber(num)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Flight already exists: " + num);
        }
        Airport src = airportRepository.findById(req.sourceAirportId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Source airport not found"));
        Airport dst = airportRepository.findById(req.destinationAirportId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Destination airport not found"));
        return flightRepository.save(new Flight(num, src, dst));
    }

    @Transactional(readOnly = true)
    public List<Flight> listFlights() {
        return flightRepository.findAll();
    }

    @Transactional
    public FlightInstanceResponse scheduleInstance(CreateInstanceRequest req) {
        if (!req.arrival().isAfter(req.departure())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Arrival must be after departure");
        }
        Flight flight = flightRepository.findById(req.flightId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Flight not found"));
        Aircraft aircraft = aircraftRepository.findById(req.aircraftId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aircraft not found"));

        FlightInstance saved = instanceRepository.save(
                new FlightInstance(flight, aircraft, req.departure(), req.arrival(), req.baseFare()));

        List<Seat> templateSeats = seatRepository.findByAircraftIdOrderByIdAsc(aircraft.getId());
        List<FlightSeat> inventory = templateSeats.stream().map(s -> new FlightSeat(saved, s)).toList();
        flightSeatRepository.saveAll(inventory);

        searchCache.evictAllAfterCommit();
        return toResponse(saved, inventory.size());
    }

    @Transactional(readOnly = true)
    public List<FlightInstanceResponse> searchDirect(String origin, String destination, LocalDate date) {
        String orig = origin.trim().toUpperCase();
        String dest = destination.trim().toUpperCase();
        String cacheKey = "direct:" + orig + ":" + dest + ":" + date;

        return searchCache.getOrCompute(cacheKey, () -> {
            OffsetDateTime start = date.atStartOfDay(IST).toOffsetDateTime();
            OffsetDateTime end = date.plusDays(1).atStartOfDay(IST).toOffsetDateTime();
            return instanceRepository.searchDirect(orig, dest, start, end)
                    .stream()
                    .map(fi -> toResponse(fi, flightSeatRepository.countByInstanceIdAndStatus(fi.getId(), "AVAILABLE")))
                    .toList();
        });
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getFareCalendar(String origin, String destination, LocalDate centerDate) {
        String orig = origin.trim().toUpperCase();
        String dest = destination.trim().toUpperCase();
        String cacheKey = "cal:" + orig + ":" + dest + ":" + centerDate;

        return searchCache.getOrCompute(cacheKey, () -> {
            LocalDate startDate = centerDate.minusDays(2).isBefore(LocalDate.now(IST))
                    ? LocalDate.now(IST)
                    : centerDate.minusDays(2);

            List<Map<String, Object>> days = new ArrayList<>();
            for (int i = 0; i < 7; i++) {
                LocalDate d = startDate.plusDays(i);
                OffsetDateTime s = d.atStartOfDay(IST).toOffsetDateTime();
                OffsetDateTime e = d.plusDays(1).atStartOfDay(IST).toOffsetDateTime();
                List<FlightInstance> matches = instanceRepository.searchDirect(orig, dest, s, e);

                BigDecimal minFare = matches.stream()
                        .map(FlightInstance::getBaseFare)
                        .min(Comparator.naturalOrder())
                        .orElse(null);

                Map<String, Object> cell = new LinkedHashMap<>();
                cell.put("date", d.toString());
                cell.put("minFare", minFare);
                cell.put("flightCount", matches.size());
                days.add(cell);
            }
            return days;
        });
    }

    @Transactional(readOnly = true)
    public List<ConnectingFlightResponse> searchConnecting(String origin, String destination, LocalDate date) {
        String orig = origin.trim().toUpperCase();
        String dest = destination.trim().toUpperCase();
        String cacheKey = "conn:" + orig + ":" + dest + ":" + date;

        return searchCache.getOrCompute(cacheKey, () -> {
            OffsetDateTime start = date.atStartOfDay(IST).toOffsetDateTime();
            OffsetDateTime end = date.plusDays(1).atStartOfDay(IST).toOffsetDateTime();

            List<FlightInstance> leg1List = instanceRepository.findByOriginAndDepartureBetween(orig, start, end);
            List<FlightInstance> leg2List = instanceRepository.findByDestinationAndDepartureBetween(dest, start, end.plusHours(12));

            List<ConnectingFlightResponse> results = new ArrayList<>();
            for (FlightInstance l1 : leg1List) {
                String hub = l1.getFlight().getDestination().getCode();
                if (hub.equals(dest)) continue;

                long l1Seats = flightSeatRepository.countByInstanceIdAndStatus(l1.getId(), "AVAILABLE");
                if (l1Seats == 0) continue;

                for (FlightInstance l2 : leg2List) {
                    if (!l2.getFlight().getSource().getCode().equals(hub)) continue;

                    long layoverMins = Duration.between(l1.getArrival(), l2.getDeparture()).toMinutes();
                    if (layoverMins < 45 || layoverMins > 360) continue;

                    long l2Seats = flightSeatRepository.countByInstanceIdAndStatus(l2.getId(), "AVAILABLE");
                    if (l2Seats == 0) continue;

                    BigDecimal totalFare = l1.getBaseFare().add(l2.getBaseFare());
                    results.add(new ConnectingFlightResponse(
                            toResponse(l1, l1Seats),
                            toResponse(l2, l2Seats),
                            layoverMins,
                            totalFare));
                }
            }
            results.sort(Comparator.comparing(ConnectingFlightResponse::totalBaseFare));
            return results;
        });
    }

    @Transactional(readOnly = true)
    public List<FlightSeatResponse> getSeatMap(Long instanceId) {
        FlightInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Flight instance not found"));
        return flightSeatRepository.findByInstanceIdOrderByIdAsc(instanceId).stream()
                .map(fs -> new FlightSeatResponse(
                        fs.getId(),
                        fs.getSeat().getSeatNumber(),
                        fs.getSeat().getTravelClass(),
                        fs.getSeat().getSeatType(),
                        fs.getStatus(),
                        calculateSeatPrice(instance.getBaseFare(), fs.getSeat().getTravelClass(), fs.getSeat().getSeatType())))
                .toList();
    }

    private FlightInstanceResponse toResponse(FlightInstance fi, long availableSeats) {
        return new FlightInstanceResponse(
                fi.getId(), fi.getFlight().getFlightNumber(),
                fi.getFlight().getSource().getCode(), fi.getFlight().getDestination().getCode(),
                fi.getAircraft().getRegistrationNo(), fi.getDeparture(), fi.getArrival(),
                fi.getBaseFare(), fi.getStatus(), availableSeats);
    }
}