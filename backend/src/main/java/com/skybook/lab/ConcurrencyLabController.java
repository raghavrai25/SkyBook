package com.skybook.lab;

import com.skybook.booking.dto.BookingResponse;
import com.skybook.booking.dto.CancelBookingResponse;
import com.skybook.booking.dto.HoldBookingRequest;
import com.skybook.booking.dto.PassengerSeatInput;
import com.skybook.booking.service.BookingService;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.realtime.SeatStreamService;
import com.skybook.system.FlightSearchCache;
import com.skybook.system.RateLimitFilter;
import com.skybook.user.repository.UserRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/lab")
public class ConcurrencyLabController {

    private static final String DEFAULT_SIM_USER = "raghav@skybook.in";

    private final BookingService bookingService;
    private final FlightSeatRepository flightSeatRepository;
    private final SeatStreamService seatStreamService;
    private final FlightSearchCache flightSearchCache;
    private final RateLimitFilter rateLimitFilter;
    private final UserRepository userRepository;

    public ConcurrencyLabController(
            BookingService bookingService,
            FlightSeatRepository flightSeatRepository,
            SeatStreamService seatStreamService,
            FlightSearchCache flightSearchCache,
            RateLimitFilter rateLimitFilter,
            UserRepository userRepository) {
        this.bookingService = bookingService;
        this.flightSeatRepository = flightSeatRepository;
        this.seatStreamService = seatStreamService;
        this.flightSearchCache = flightSearchCache;
        this.rateLimitFilter = rateLimitFilter;
        this.userRepository = userRepository;
    }

    public record ConcurrencyRaceRequest(Long flightInstanceId, Long flightSeatId, Integer concurrentUsers) {}

    private String resolveSimulationActor(Authentication auth) {
        if (auth != null && auth.getName() != null && !auth.getName().isBlank()) {
            String candidate = auth.getName().trim();
            if (userRepository.findByEmail(candidate).isPresent()) {
                return candidate;
            }
        }
        return DEFAULT_SIM_USER;
    }

    @GetMapping("/metrics")
    public Map<String, Object> getMetrics() {
        Map<String, Object> sse = new LinkedHashMap<>();
        sse.put("activeConnections", seatStreamService.getActiveConnectionCount());
        sse.put("flightsWatched", seatStreamService.getActiveFlightsWatched());
        sse.put("totalBroadcasts", seatStreamService.getTotalBroadcasts());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("sse", sse);
        res.put("cache", flightSearchCache.getStats());
        res.put("rateLimit", rateLimitFilter.getStats());
        return res;
    }

    @PostMapping("/cache/evict")
    public Map<String, Object> evictCache() {
        flightSearchCache.evictAllNow();
        return Map.of("status", "evicted", "cache", flightSearchCache.getStats());
    }

    @GetMapping("/rate-limit-probe")
    public Map<String, Object> rateLimitProbe() {
        return Map.of("status", "ALLOWED", "timestamp", System.currentTimeMillis());
    }

    @PostMapping("/rate-limit-probe/reset")
    public Map<String, Object> resetRateLimitProbe() {
        rateLimitFilter.resetProbeBuckets();
        return Map.of("status", "reset");
    }

    @PostMapping("/concurrency-race")
    public Map<String, Object> runConcurrencyRace(
            @RequestBody ConcurrencyRaceRequest req,
            Authentication auth) throws Exception {

        if (req.flightInstanceId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "flightInstanceId is required");
        }

        int threads = req.concurrentUsers() == null ? 10 : Math.max(2, Math.min(15, req.concurrentUsers()));
        String actorEmail = resolveSimulationActor(auth);

        List<FlightSeat> allSeats = flightSeatRepository.findByInstanceIdOrderByIdAsc(req.flightInstanceId());
        FlightSeat targetSeat;
        if (req.flightSeatId() != null) {
            targetSeat = allSeats.stream()
                    .filter(s -> s.getId().equals(req.flightSeatId()))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat not found"));
        } else {
            targetSeat = allSeats.stream()
                    .filter(s -> "AVAILABLE".equals(s.getStatus()))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "No AVAILABLE seat on this flight"));
        }

        if (!"AVAILABLE".equals(targetSeat.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Seat " + targetSeat.getSeat().getSeatNumber() + " is currently " + targetSeat.getStatus()
                            + ". Release it or pick an AVAILABLE seat.");
        }

        final Long targetSeatId = targetSeat.getId();
        final String seatNumber = targetSeat.getSeat().getSeatNumber();

        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CyclicBarrier barrier = new CyclicBarrier(threads);
        long batchStart = System.nanoTime();

        List<Future<Map<String, Object>>> futures = new ArrayList<>();
        for (int i = 1; i <= threads; i++) {
            final int userIdx = i;
            futures.add(pool.submit(() -> {
                barrier.await();
                long t0 = System.nanoTime();
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("threadId", userIdx);
                row.put("traveler", "RaceUser-" + userIdx);
                try {
                    HoldBookingRequest holdReq = new HoldBookingRequest(
                            req.flightInstanceId(),
                            List.of(new PassengerSeatInput(targetSeatId, "RaceUser-" + userIdx, 24)));
                    BookingResponse resp = bookingService.holdSeats(actorEmail, holdReq);
                    row.put("outcome", "WON_LOCK");
                    row.put("httpStatus", 200);
                    row.put("bookingId", resp.bookingId());
                    row.put("pnr", resp.pnr());
                    row.put("detail", "Acquired PostgreSQL FOR UPDATE lock");
                } catch (ResponseStatusException ex) {
                    row.put("outcome", "REJECTED_CONFLICT");
                    row.put("httpStatus", ex.getStatusCode().value());
                    row.put("detail", ex.getReason());
                } catch (Exception ex) {
                    row.put("outcome", "ERROR");
                    row.put("httpStatus", 500);
                    row.put("detail", ex.getMessage());
                }
                row.put("latencyMs", Math.round((System.nanoTime() - t0) / 1_000_000.0 * 10.0) / 10.0);
                return row;
            }));
        }

        List<Map<String, Object>> results = new ArrayList<>();
        for (Future<Map<String, Object>> f : futures) {
            results.add(f.get());
        }
        pool.shutdown();

        long totalMs = Math.round((System.nanoTime() - batchStart) / 1_000_000.0);
        results.sort(Comparator.comparingInt(r -> "WON_LOCK".equals(r.get("outcome")) ? 0 : 1));

        long winners = results.stream().filter(r -> "WON_LOCK".equals(r.get("outcome"))).count();
        long conflicts = results.stream().filter(r -> "REJECTED_CONFLICT".equals(r.get("outcome"))).count();
        Map<String, Object> winRow = results.stream()
                .filter(r -> "WON_LOCK".equals(r.get("outcome")))
                .findFirst()
                .orElse(null);

        Map<String, Object> report = new LinkedHashMap<>();
        report.put("flightInstanceId", req.flightInstanceId());
        report.put("flightSeatId", targetSeatId);
        report.put("seatNumber", seatNumber);
        report.put("concurrentUsers", threads);
        report.put("winners", winners);
        report.put("conflicts", conflicts);
        report.put("zeroDoubleBookings", winners == 1 && conflicts == threads - 1);
        report.put("totalDurationMs", totalMs);
        report.put("winningBookingId", winRow == null ? null : winRow.get("bookingId"));
        report.put("winningPnr", winRow == null ? null : winRow.get("pnr"));
        report.put("results", results);
        return report;
    }

    @PostMapping("/release/{bookingId}")
    public CancelBookingResponse releaseSimulatedHold(@PathVariable Long bookingId, Authentication auth) {
        String actorEmail = resolveSimulationActor(auth);
        return bookingService.cancelBooking(actorEmail, bookingId);
    }
}