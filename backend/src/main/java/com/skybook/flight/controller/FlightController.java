package com.skybook.flight.controller;

import com.skybook.flight.dto.*;
import com.skybook.flight.entity.Flight;
import com.skybook.flight.service.FlightService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class FlightController {

    private final FlightService service;

    public FlightController(FlightService service) {
        this.service = service;
    }

    @PostMapping("/admin/flights")
    @ResponseStatus(HttpStatus.CREATED)
    public Flight createFlight(@Valid @RequestBody CreateFlightRequest req) {
        return service.createFlight(req);
    }

    @GetMapping("/admin/flights")
    public List<Flight> listFlights() {
        return service.listFlights();
    }

    @PostMapping("/admin/flight-instances")
    @ResponseStatus(HttpStatus.CREATED)
    public FlightInstanceResponse schedule(@Valid @RequestBody CreateInstanceRequest req) {
        return service.scheduleInstance(req);
    }

    @GetMapping("/flights/search")
    public List<FlightInstanceResponse> search(
            @RequestParam String origin,
            @RequestParam String destination,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.searchDirect(origin, destination, date);
    }

    @GetMapping("/flights/fare-calendar")
    public List<Map<String, Object>> fareCalendar(
            @RequestParam String origin,
            @RequestParam String destination,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.getFareCalendar(origin, destination, date);
    }

    @GetMapping("/flights/search-connecting")
    public List<ConnectingFlightResponse> searchConnecting(
            @RequestParam String origin,
            @RequestParam String destination,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.searchConnecting(origin, destination, date);
    }

    @GetMapping("/flight-instances/{id}/seats")
    public List<FlightSeatResponse> seats(@PathVariable Long id) {
        return service.getSeatMap(id);
    }
}

