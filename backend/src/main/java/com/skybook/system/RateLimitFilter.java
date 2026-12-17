package com.skybook.system;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final int GLOBAL_CAPACITY = 120;
    private static final long GLOBAL_WINDOW_MS = 60_000L;

    private static final int PROBE_CAPACITY = 8;
    private static final long PROBE_WINDOW_MS = 10_000L;

    private static final class TokenBucket {
        double tokens;
        long lastRefillMs;

        TokenBucket(int capacity, long now) {
            this.tokens = capacity;
            this.lastRefillMs = now;
        }
    }

    private final ConcurrentHashMap<String, TokenBucket> globalBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, TokenBucket> probeBuckets = new ConcurrentHashMap<>();
    private final AtomicLong totalAllowed = new AtomicLong(0);
    private final AtomicLong totalBlocked = new AtomicLong(0);

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) return true;
        if (!path.startsWith("/api/")) return true;
        if (path.endsWith("/seats/stream")) return true;
        return false;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        String clientIp = extractClientIp(request);

        boolean isProbe = "/api/v1/lab/rate-limit-probe".equals(path);
        int capacity = isProbe ? PROBE_CAPACITY : GLOBAL_CAPACITY;
        long windowMs = isProbe ? PROBE_WINDOW_MS : GLOBAL_WINDOW_MS;
        ConcurrentHashMap<String, TokenBucket> map = isProbe ? probeBuckets : globalBuckets;

        long now = System.currentTimeMillis();
        TokenBucket bucket = map.computeIfAbsent(clientIp, ip -> new TokenBucket(capacity, now));

        boolean allowed;
        int remaining;
        long resetSeconds;

        synchronized (bucket) {
            double elapsed = Math.max(0, now - bucket.lastRefillMs);
            double refill = (elapsed / windowMs) * capacity;
            if (refill > 0) {
                bucket.tokens = Math.min(capacity, bucket.tokens + refill);
                bucket.lastRefillMs = now;
            }

            if (bucket.tokens >= 1.0) {
                bucket.tokens -= 1.0;
                allowed = true;
            } else {
                allowed = false;
            }
            remaining = (int) Math.floor(bucket.tokens);
            double missing = Math.max(0.0, 1.0 - bucket.tokens);
            resetSeconds = Math.max(1L, (long) Math.ceil((missing / capacity) * (windowMs / 1000.0)));
        }

        response.setHeader("X-RateLimit-Limit", String.valueOf(capacity));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(remaining));
        response.setHeader("X-RateLimit-Reset", String.valueOf(resetSeconds));

        if (!allowed) {
            totalBlocked.incrementAndGet();
            String origin = request.getHeader("Origin");
            if ("http://localhost:5173".equals(origin)) {
                response.setHeader("Access-Control-Allow-Origin", origin);
                response.setHeader(
                        "Access-Control-Expose-Headers",
                        "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-Cache-Status");
            }
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write(
                    "{\"status\":429,\"error\":\"Too Many Requests\","
                            + "\"message\":\"Rate limit exceeded. Retry in " + resetSeconds + "s.\","
                            + "\"retryAfterSeconds\":" + resetSeconds + "}");
            return;
        }

        totalAllowed.incrementAndGet();
        filterChain.doFilter(request, response);
    }

    public Map<String, Object> getStats() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalAllowed", totalAllowed.get());
        stats.put("totalBlocked", totalBlocked.get());
        stats.put("globalLimitPerMin", GLOBAL_CAPACITY);
        stats.put("probeLimitPer10s", PROBE_CAPACITY);
        return stats;
    }

    public void resetProbeBuckets() {
        probeBuckets.clear();
    }

    private String extractClientIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return req.getRemoteAddr() == null ? "unknown" : req.getRemoteAddr();
    }
}