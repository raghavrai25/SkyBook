package com.skybook.booking.service;

import com.skybook.booking.dto.*;
import com.skybook.booking.entity.*;
import com.skybook.booking.repository.*;
import com.skybook.flight.entity.FlightInstance;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightInstanceRepository;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.flight.service.FlightService;
import com.skybook.realtime.SeatStreamService;
import com.skybook.system.FlightSearchCache;
import com.skybook.user.entity.User;
import com.skybook.user.repository.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final PassengerRepository passengerRepository;
    private final BookingSeatRepository bookingSeatRepository;
    private final RefundRepository refundRepository;
    private final FlightInstanceRepository instanceRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final UserRepository userRepository;
    private final SeatStreamService seatStreamService;
    private final FlightSearchCache searchCache;

    public BookingService(
            BookingRepository bookingRepository,
            PassengerRepository passengerRepository,
            BookingSeatRepository bookingSeatRepository,
            RefundRepository refundRepository,
            FlightInstanceRepository instanceRepository,
            FlightSeatRepository flightSeatRepository,
            UserRepository userRepository,
            SeatStreamService seatStreamService,
            FlightSearchCache searchCache) {
        this.bookingRepository = bookingRepository;
        this.passengerRepository = passengerRepository;
        this.bookingSeatRepository = bookingSeatRepository;
        this.refundRepository = refundRepository;
        this.instanceRepository = instanceRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.userRepository = userRepository;
        this.seatStreamService = seatStreamService;
        this.searchCache = searchCache;
    }

    @Transactional
    public BookingResponse holdSeats(String userEmail, HoldBookingRequest req) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        FlightInstance instance = instanceRepository.findById(req.flightInstanceId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Flight instance not found"));

        if (!List.of("SCHEDULED", "DELAYED").contains(instance.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Flight is not open for booking");
        }

        List<Long> requestedIds = req.seats().stream().map(PassengerSeatInput::flightSeatId).distinct().sorted().toList();
        if (requestedIds.size() != req.seats().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate seat IDs in request");
        }

        List<FlightSeat> lockedSeats = flightSeatRepository.findByIdInForUpdate(requestedIds);
        if (lockedSeats.size() != requestedIds.size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "One or more seats not found");
        }

        OffsetDateTime now = OffsetDateTime.now();
        Map<Long, FlightSeat> seatMap = new HashMap<>();
        BigDecimal totalAmount = BigDecimal.ZERO;

        for (FlightSeat fs : lockedSeats) {
            if (!fs.getInstance().getId().equals(instance.getId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat does not belong to this flight");
            }
            if ("HELD".equals(fs.getStatus()) && fs.getHoldExpiresAt() != null && fs.getHoldExpiresAt().isBefore(now)) {
                fs.setStatus("AVAILABLE");
                fs.setActiveBookingId(null);
                fs.setHoldExpiresAt(null);
            }
            if (!"AVAILABLE".equals(fs.getStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already held or booked: " + fs.getSeat().getSeatNumber());
            }
            BigDecimal seatFare = FlightService.calculateSeatPrice(
                    instance.getBaseFare(), fs.getSeat().getTravelClass(), fs.getSeat().getSeatType());
            totalAmount = totalAmount.add(seatFare);
            seatMap.put(fs.getId(), fs);
        }

        OffsetDateTime expiresAt = now.plusMinutes(5);
        Booking booking = bookingRepository.save(new Booking(user, instance, totalAmount, "HELD", now, expiresAt));

        List<String> seatNumbers = new ArrayList<>();
        for (PassengerSeatInput item : req.seats()) {
            FlightSeat fs = seatMap.get(item.flightSeatId());
            fs.setStatus("HELD");
            fs.setActiveBookingId(booking.getId());
            fs.setHoldExpiresAt(expiresAt);

            BigDecimal seatFare = FlightService.calculateSeatPrice(
                    instance.getBaseFare(), fs.getSeat().getTravelClass(), fs.getSeat().getSeatType());
            Passenger passenger = passengerRepository.save(new Passenger(booking, item.passengerName().trim(), item.age()));
            bookingSeatRepository.save(new BookingSeat(booking, passenger, fs, seatFare));
            seatNumbers.add(fs.getSeat().getSeatNumber());
        }
        flightSeatRepository.saveAll(lockedSeats);

        searchCache.evictAllAfterCommit();
        seatStreamService.notifyAfterCommit(instance.getId(), "HELD", seatNumbers);

        return toResponse(booking, seatNumbers);
    }

    @Transactional
    public CancelBookingResponse cancelBooking(String userEmail, Long bookingId) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));

        if (!booking.getUser().getId().equals(user.getId()) && !"ADMIN".equals(user.getRole().name())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed to cancel this booking");
        }
        if (!List.of("CONFIRMED", "HELD").contains(booking.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot cancel booking in status: " + booking.getStatus());
        }

        List<FlightSeat> lockedSeats = flightSeatRepository.findByActiveBookingIdForUpdate(booking.getId());
        List<String> releasedSeats = new ArrayList<>();
        for (FlightSeat fs : lockedSeats) {
            releasedSeats.add(fs.getSeat().getSeatNumber());
            fs.setStatus("AVAILABLE");
            fs.setActiveBookingId(null);
            fs.setHoldExpiresAt(null);
        }
        flightSeatRepository.saveAll(lockedSeats);

        List<BookingSeat> allocations = bookingSeatRepository.findByBookingId(booking.getId());
        for (BookingSeat bs : allocations) {
            bs.setAllocationStatus("RELEASED");
        }
        bookingSeatRepository.saveAll(allocations);

        BigDecimal refundAmount = BigDecimal.ZERO;
        String msg = "Hold cancelled and seats released";

        if ("CONFIRMED".equals(booking.getStatus())) {
            long hoursToDeparture = Duration.between(OffsetDateTime.now(), booking.getInstance().getDeparture()).toHours();
            BigDecimal rate = hoursToDeparture >= 24 ? new BigDecimal("0.80")
                    : (hoursToDeparture > 0 ? new BigDecimal("0.50") : BigDecimal.ZERO);
            refundAmount = booking.getTotalAmount().multiply(rate).setScale(2, RoundingMode.HALF_UP);
            refundRepository.save(new Refund(booking, refundAmount, "User cancelled (" + hoursToDeparture + "h before departure)"));
            msg = "Booking cancelled, seats released, refund processed";
        }

        booking.setStatus("CANCELLED");
        booking.setExpiresAt(null);
        bookingRepository.save(booking);

        searchCache.evictAllAfterCommit();
        seatStreamService.notifyAfterCommit(booking.getInstance().getId(), "CANCELLED", releasedSeats);

        return new CancelBookingResponse(booking.getId(), booking.getPnr(), "CANCELLED", refundAmount, msg);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(String userEmail) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return bookingRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(b -> toResponse(b, bookingSeatRepository.findByBookingId(b.getId()).stream()
                        .map(bs -> bs.getFlightSeat().getSeat().getSeatNumber()).toList()))
                .toList();
    }

    @Transactional(readOnly = true)
    public BookingResponse getByPnr(String pnr) {
        Booking booking = bookingRepository.findByPnr(pnr.trim().toUpperCase())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PNR not found: " + pnr));
        List<String> seats = bookingSeatRepository.findByBookingId(booking.getId()).stream()
                .map(bs -> bs.getFlightSeat().getSeat().getSeatNumber()).toList();
        return toResponse(booking, seats);
    }

    public BookingResponse toResponse(Booking b, List<String> seatNumbers) {
        FlightInstance fi = b.getInstance();
        return new BookingResponse(
                b.getId(), b.getPnr(), b.getStatus(),
                fi.getFlight().getFlightNumber(),
                fi.getFlight().getSource().getCode(),
                fi.getFlight().getDestination().getCode(),
                fi.getDeparture(), b.getTotalAmount(), b.getExpiresAt(), seatNumbers);
    }
}