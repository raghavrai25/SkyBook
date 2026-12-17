package com.skybook.system;

import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Component
public class FlightSearchCache {

    private static final long TTL_MS = 60_000L;
    private static final int MAX_ENTRIES = 500;

    private record CacheEntry(Object value, long expiresAtMs) {}

    private final ConcurrentHashMap<String, CacheEntry> store = new ConcurrentHashMap<>();
    private final AtomicLong hits = new AtomicLong(0);
    private final AtomicLong misses = new AtomicLong(0);
    private final AtomicLong evictions = new AtomicLong(0);

    @SuppressWarnings("unchecked")
    public <T> T getOrCompute(String key, Supplier<T> loader) {
        long now = System.currentTimeMillis();
        CacheEntry entry = store.get(key);
        if (entry != null && entry.expiresAtMs() > now) {
            hits.incrementAndGet();
            setCacheHeader("HIT");
            return (T) entry.value();
        }

        misses.incrementAndGet();
        setCacheHeader("MISS");
        T fresh = loader.get();

        if (store.size() >= MAX_ENTRIES) {
            store.clear();
            evictions.incrementAndGet();
        }
        store.put(key, new CacheEntry(fresh, now + TTL_MS));
        return fresh;
    }

    public void evictAllAfterCommit() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    evictAllNow();
                }
            });
        } else {
            evictAllNow();
        }
    }

    public void evictAllNow() {
        if (!store.isEmpty()) {
            store.clear();
            evictions.incrementAndGet();
        }
    }

    public Map<String, Object> getStats() {
        long h = hits.get();
        long m = misses.get();
        long total = h + m;
        double hitRate = total == 0 ? 0.0 : Math.round((h * 1000.0) / total) / 10.0;

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("hits", h);
        stats.put("misses", m);
        stats.put("hitRatePct", hitRate);
        stats.put("cachedEntries", store.size());
        stats.put("evictions", evictions.get());
        stats.put("ttlSeconds", TTL_MS / 1000);
        return stats;
    }

    private void setCacheHeader(String status) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletResponse res = attrs.getResponse();
            if (res != null && !res.isCommitted()) {
                res.setHeader("X-Cache-Status", status);
            }
        }
    }
}