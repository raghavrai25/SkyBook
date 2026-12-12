package com.skybook.airport.controller;

import com.skybook.airport.dto.AirportDto;
import com.skybook.airport.dto.AirportResponse;
import com.skybook.airport.service.AirportService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/airports")
public class AirportController {

    private final AirportService service;

    public AirportController(AirportService service) {
        this.service = service;
    }

    @GetMapping
    public List<AirportResponse> getAll() {
        return service.getAllAirports();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AirportResponse create(@Valid @RequestBody AirportDto request) {
        return service.addAirport(request);
    }
}