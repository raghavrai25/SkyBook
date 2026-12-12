package com.skybook.booking.service;

import com.skybook.booking.dto.*;
import com.skybook.booking.entity.*;
import com.skybook.booking.repository.*;
import com.skybook.flight.entity.FlightInstance;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightInstanceRepository;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.user.entity.User;
import com.skybook.user.repository.UserRepository;
import java.math.BigDecimal;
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
    private final FlightInstanceRepository instanceRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final UserRepository userRepository;

    public BookingService(
            BookingRepository bookingRepository,
            PassengerRepository passengerRepository,
            BookingSeatRepository bookingSeatRepository,
            FlightInstanceRepository instanceRepository,
            FlightSeatRepository flightSeatRepository,
            UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.passengerRepository = passengerRepository;
        this.bookingSeatRepository = bookingSeatRepository;
        this.instanceRepository = instanceRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.userRepository = userRepository;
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

        // Pessimistic write lock in consistent ascending ID order
        List<FlightSeat> lockedSeats = flightSeatRepository.findByIdInForUpdate(requestedIds);
        if (lockedSeats.size() != requestedIds.size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "One or more seats not found");
        }

        OffsetDateTime now = OffsetDateTime.now();
        Map<Long, FlightSeat> seatMap = new HashMap<>();
        for (FlightSeat fs : lockedSeats) {
            if (!fs.getInstance().getId().equals(instance.getId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat does not belong to this flight");
            }
            // On-demand expiry of stale holds under lock
            if ("HELD".equals(fs.getStatus()) && fs.getHoldExpiresAt() != null && fs.getHoldExpiresAt().isBefore(now)) {
                fs.setStatus("AVAILABLE");
                fs.setActiveBookingId(null);
                fs.setHoldExpiresAt(null);
            }
            if (!"AVAILABLE".equals(fs.getStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already held or booked: " + fs.getSeat().getSeatNumber());
            }
            seatMap.put(fs.getId(), fs);
        }

        OffsetDateTime expiresAt = now.plusMinutes(5);
        BigDecimal seatFare = instance.getBaseFare();
        BigDecimal totalAmount = seatFare.multiply(BigDecimal.valueOf(req.seats().size()));

        Booking booking = bookingRepository.save(new Booking(user, instance, totalAmount, "HELD", now, expiresAt));

        List<String> seatNumbers = new ArrayList<>();
        for (PassengerSeatInput item : req.seats()) {
            FlightSeat fs = seatMap.get(item.flightSeatId());
            fs.setStatus("HELD");
            fs.setActiveBookingId(booking.getId());
            fs.setHoldExpiresAt(expiresAt);

            Passenger passenger = passengerRepository.save(new Passenger(booking, item.passengerName().trim(), item.age()));
            bookingSeatRepository.save(new BookingSeat(booking, passenger, fs, seatFare));
            seatNumbers.add(fs.getSeat().getSeatNumber());
        }
        flightSeatRepository.saveAll(lockedSeats);

        return toResponse(booking, seatNumbers);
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