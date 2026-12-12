package com.skybook.payment.service;

import com.skybook.booking.entity.Booking;
import com.skybook.booking.repository.BookingRepository;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.payment.dto.PaymentResponse;
import com.skybook.payment.dto.SimulatePaymentRequest;
import com.skybook.payment.entity.Payment;
import com.skybook.payment.repository.PaymentRepository;
import com.skybook.user.entity.User;
import com.skybook.user.repository.UserRepository;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PaymentService {

    private static final String PNR_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();
    private final PaymentRepository paymentRepository;
    private final BookingRepository bookingRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final UserRepository userRepository;

    public PaymentService(
            PaymentRepository paymentRepository,
            BookingRepository bookingRepository,
            FlightSeatRepository flightSeatRepository,
            UserRepository userRepository) {
        this.paymentRepository = paymentRepository;
        this.bookingRepository = bookingRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public PaymentResponse simulate(String userEmail, SimulatePaymentRequest req) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        // Idempotency check: return existing payment without charging again
        Optional<Payment> existing = paymentRepository.findByUserIdAndIdempotencyKey(user.getId(), req.idempotencyKey().trim());
        if (existing.isPresent()) {
            Payment p = existing.get();
            return new PaymentResponse(
                    p.getId(), p.getBooking().getId(), p.getTransactionId(),
                    p.getStatus(), p.getBooking().getStatus(), p.getBooking().getPnr(), p.getAmount());
        }

        Booking booking = bookingRepository.findById(req.bookingId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));

        if (!booking.getUser().getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your booking");
        }
        if (!"HELD".equals(booking.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Booking is not in HELD state: " + booking.getStatus());
        }

        OffsetDateTime now = OffsetDateTime.now();
        List<FlightSeat> heldSeats = flightSeatRepository.findByActiveBookingIdForUpdate(booking.getId());
        if (booking.getExpiresAt() != null && booking.getExpiresAt().isBefore(now)) {
            releaseSeats(heldSeats);
            booking.setStatus("EXPIRED");
            bookingRepository.save(booking);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Booking hold has expired");
        }

        String txnId = "TXN-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase();
        if (!req.simulateSuccess()) {
            releaseSeats(heldSeats);
            booking.setStatus("FAILED");
            bookingRepository.save(booking);
            Payment failed = paymentRepository.save(new Payment(booking, user, txnId, req.idempotencyKey().trim(), booking.getTotalAmount(), "FAILED"));
            return new PaymentResponse(failed.getId(), booking.getId(), txnId, "FAILED", "FAILED", null, failed.getAmount());
        }

        // Confirm booking & mark seats BOOKED
        String pnr = generateUniquePnr();
        booking.setPnr(pnr);
        booking.setStatus("CONFIRMED");
        booking.setExpiresAt(null);
        bookingRepository.save(booking);

        for (FlightSeat fs : heldSeats) {
            fs.setStatus("BOOKED");
            fs.setHoldExpiresAt(null);
        }
        flightSeatRepository.saveAll(heldSeats);

        Payment success = paymentRepository.save(new Payment(booking, user, txnId, req.idempotencyKey().trim(), booking.getTotalAmount(), "SUCCESS"));
        return new PaymentResponse(success.getId(), booking.getId(), txnId, "SUCCESS", "CONFIRMED", pnr, success.getAmount());
    }

    private void releaseSeats(List<FlightSeat> seats) {
        for (FlightSeat fs : seats) {
            fs.setStatus("AVAILABLE");
            fs.setActiveBookingId(null);
            fs.setHoldExpiresAt(null);
        }
        flightSeatRepository.saveAll(seats);
    }

    private String generateUniquePnr() {
        for (int i = 0; i < 10; i++) {
            StringBuilder sb = new StringBuilder("SB");
            for (int j = 0; j < 4; j++) {
                sb.append(PNR_CHARS.charAt(random.nextInt(PNR_CHARS.length())));
            }
            String candidate = sb.toString();
            if (!bookingRepository.existsByPnr(candidate)) {
                return candidate;
            }
        }
        return "SB" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }
}