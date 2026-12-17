package com.skybook.realtime;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SeatStreamService {

    private final Map<Long, CopyOnWriteArrayList<SseEmitter>> subscribers = new ConcurrentHashMap<>();
    private final AtomicLong totalBroadcasts = new AtomicLong(0);

    public SseEmitter subscribe(Long instanceId) {
        SseEmitter emitter = new SseEmitter(30L * 60L * 1000L);
        CopyOnWriteArrayList<SseEmitter> list =
                subscribers.computeIfAbsent(instanceId, k -> new CopyOnWriteArrayList<>());
        list.add(emitter);

        Runnable cleanup = () -> removeEmitter(instanceId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            Map<String, Object> hello = new LinkedHashMap<>();
            hello.put("instanceId", instanceId);
            hello.put("connectedAt", OffsetDateTime.now().toString());
            hello.put("activeViewers", list.size());
            emitter.send(SseEmitter.event().name("connected").data(hello));
        } catch (IOException ex) {
            cleanup.run();
        }
        return emitter;
    }

    public void notifyAfterCommit(Long instanceId, String reason, List<String> seatNumbers) {
        if (instanceId == null) return;
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    broadcast(instanceId, reason, seatNumbers);
                }
            });
        } else {
            broadcast(instanceId, reason, seatNumbers);
        }
    }

    public void broadcast(Long instanceId, String reason, List<String> seatNumbers) {
        CopyOnWriteArrayList<SseEmitter> list = subscribers.get(instanceId);
        if (list == null || list.isEmpty()) {
            return;
        }
        totalBroadcasts.incrementAndGet();

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("instanceId", instanceId);
        payload.put("reason", reason);
        payload.put("seatNumbers", seatNumbers == null ? List.of() : seatNumbers);
        payload.put("timestamp", OffsetDateTime.now().toString());
        payload.put("activeViewers", list.size());

        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event().name("seat-update").data(payload));
            } catch (Exception ex) {
                removeEmitter(instanceId, emitter);
            }
        }
    }

    @Scheduled(fixedRate = 25000)
    public void sendHeartbeats() {
        for (Map.Entry<Long, CopyOnWriteArrayList<SseEmitter>> entry : subscribers.entrySet()) {
            Long instanceId = entry.getKey();
            for (SseEmitter emitter : entry.getValue()) {
                try {
                    emitter.send(SseEmitter.event().name("ping").data("keepalive"));
                } catch (Exception ex) {
                    removeEmitter(instanceId, emitter);
                }
            }
        }
    }

    public int getActiveConnectionCount() {
        return subscribers.values().stream().mapToInt(List::size).sum();
    }

    public int getActiveFlightsWatched() {
        return (int) subscribers.values().stream().filter(l -> !l.isEmpty()).count();
    }

    public long getTotalBroadcasts() {
        return totalBroadcasts.get();
    }

    private void removeEmitter(Long instanceId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = subscribers.get(instanceId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                subscribers.remove(instanceId, list);
            }
        }
    }
}