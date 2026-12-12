package com.skybook.aircraft.controller;

import com.skybook.aircraft.dto.AircraftResponse;
import com.skybook.aircraft.dto.CreateAircraftRequest;
import com.skybook.aircraft.service.AircraftService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/aircraft")
public class AdminAircraftController {

    private final AircraftService service;

    public AdminAircraftController(AircraftService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AircraftResponse create(@Valid @RequestBody CreateAircraftRequest req) {
        return service.create(req);
    }

    @GetMapping
    public List<AircraftResponse> list() {
        return service.listAll();
    }
}