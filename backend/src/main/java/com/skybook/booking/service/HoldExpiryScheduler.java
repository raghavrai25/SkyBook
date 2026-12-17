package com.skybook.booking.service;

import com.skybook.booking.entity.Booking;
import com.skybook.booking.entity.BookingSeat;
import com.skybook.booking.repository.BookingRepository;
import com.skybook.booking.repository.BookingSeatRepository;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.realtime.SeatStreamService;
import com.skybook.system.FlightSearchCache;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class HoldExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(HoldExpiryScheduler.class);

    private final BookingRepository bookingRepository;
    private final BookingSeatRepository bookingSeatRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final SeatStreamService seatStreamService;
    private final FlightSearchCache searchCache;

    public HoldExpiryScheduler(
            BookingRepository bookingRepository,
            BookingSeatRepository bookingSeatRepository,
            FlightSeatRepository flightSeatRepository,
            SeatStreamService seatStreamService,
            FlightSearchCache searchCache) {
        this.bookingRepository = bookingRepository;
        this.bookingSeatRepository = bookingSeatRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.seatStreamService = seatStreamService;
        this.searchCache = searchCache;
    }

    @Scheduled(fixedRate = 30000)
    @Transactional
    public void releaseExpiredHolds() {
        List<Booking> expiredBookings = bookingRepository.findByStatusAndExpiresAtBefore("HELD", OffsetDateTime.now());
        if (expiredBookings.isEmpty()) {
            return;
        }

        for (Booking booking : expiredBookings) {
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

            booking.setStatus("EXPIRED");
            booking.setExpiresAt(null);
            bookingRepository.save(booking);

            seatStreamService.notifyAfterCommit(booking.getInstance().getId(), "EXPIRED", releasedSeats);
            log.info("Expired booking #{} and released {} seat(s)", booking.getId(), lockedSeats.size());
        }
        searchCache.evictAllAfterCommit();
    }
}