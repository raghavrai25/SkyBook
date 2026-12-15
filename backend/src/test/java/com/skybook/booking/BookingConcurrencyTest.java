package com.skybook.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.skybook.booking.dto.BookingResponse;
import com.skybook.booking.dto.HoldBookingRequest;
import com.skybook.booking.dto.PassengerSeatInput;
import com.skybook.booking.service.BookingService;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightSeatRepository;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class BookingConcurrencyTest {

    @Autowired
    private BookingService bookingService;

    @Autowired
    private FlightSeatRepository flightSeatRepository;

    @Test
    void onlyOneThreadCanHoldSameSeatConcurrently() throws InterruptedException {
        FlightSeat targetSeat = flightSeatRepository.findAll().stream()
                .filter(fs -> "AVAILABLE".equals(fs.getStatus()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("No AVAILABLE seat found in DB for test"));

        Long instanceId = targetSeat.getInstance().getId();
        Long seatId = targetSeat.getId();

        int threadCount = 10;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);
        AtomicReference<Long> winningBookingId = new AtomicReference<>();

        for (int i = 0; i < threadCount; i++) {
            final int userNum = i + 1;
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    HoldBookingRequest req = new HoldBookingRequest(
                            instanceId,
                            List.of(new PassengerSeatInput(seatId, "Concurrent User " + userNum, 25)));
                    BookingResponse res = bookingService.holdSeats("raghav@skybook.in", req);
                    successCount.incrementAndGet();
                    winningBookingId.set(res.bookingId());
                } catch (ResponseStatusException ex) {
                    if (ex.getStatusCode() == HttpStatus.CONFLICT) {
                        conflictCount.incrementAndGet();
                    } else {
                        throw ex;
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        readyLatch.await();
        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        try {
            assertNotNull(winningBookingId.get(), "Exactly one booking should succeed");
            assertEquals(1, successCount.get(), "Only 1 thread must acquire the seat");
            assertEquals(threadCount - 1, conflictCount.get(), "All other 9 threads must receive 409 CONFLICT");
        } finally {
            if (winningBookingId.get() != null) {
                bookingService.cancelBooking("raghav@skybook.in", winningBookingId.get());
            }
        }
    }
}