package com.skybook.realtime;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/flight-instances")
public class SeatStreamController {

    private final SeatStreamService seatStreamService;

    public SeatStreamController(SeatStreamService seatStreamService) {
        this.seatStreamService = seatStreamService;
    }

    @GetMapping(value = "/{instanceId}/seats/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamSeats(@PathVariable Long instanceId) {
        return seatStreamService.subscribe(instanceId);
    }
}