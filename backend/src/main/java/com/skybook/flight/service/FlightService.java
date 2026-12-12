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
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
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

    public FlightService(
            FlightRepository flightRepository,
            FlightInstanceRepository instanceRepository,
            FlightSeatRepository flightSeatRepository,
            AirportRepository airportRepository,
            AircraftRepository aircraftRepository,
            SeatRepository seatRepository) {
        this.flightRepository = flightRepository;
        this.instanceRepository = instanceRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.airportRepository = airportRepository;
        this.aircraftRepository = aircraftRepository;
        this.seatRepository = seatRepository;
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

        return toResponse(saved, inventory.size());
    }

    @Transactional(readOnly = true)
    public List<FlightInstanceResponse> searchDirect(String origin, String destination, LocalDate date) {
        OffsetDateTime start = date.atStartOfDay(IST).toOffsetDateTime();
        OffsetDateTime end = date.plusDays(1).atStartOfDay(IST).toOffsetDateTime();
        return instanceRepository.searchDirect(origin.trim().toUpperCase(), destination.trim().toUpperCase(), start, end)
                .stream()
                .map(fi -> toResponse(fi, flightSeatRepository.countByInstanceIdAndStatus(fi.getId(), "AVAILABLE")))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<FlightSeatResponse> getSeatMap(Long instanceId) {
        if (!instanceRepository.existsById(instanceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Flight instance not found");
        }
        return flightSeatRepository.findByInstanceIdOrderByIdAsc(instanceId).stream()
                .map(fs -> new FlightSeatResponse(
                        fs.getId(), fs.getSeat().getSeatNumber(), fs.getSeat().getTravelClass(),
                        fs.getSeat().getSeatType(), fs.getStatus()))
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