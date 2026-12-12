package com.skybook.airport.service;

import com.skybook.airport.dto.AirportDto;
import com.skybook.airport.repository.InMemoryAirportRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AirportService {

    private final InMemoryAirportRepository repository;

    public AirportService(InMemoryAirportRepository repository) {
        this.repository = repository;
    }

    public List<AirportDto> getAllAirports() {
        return repository.findAll();
    }

    public AirportDto addAirport(AirportDto request) {
        String normalizedCode = request.code().trim().toUpperCase();
        if (repository.existsByCode(normalizedCode)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Airport already exists: " + normalizedCode);
        }
        AirportDto toSave = new AirportDto(normalizedCode, request.name().trim(), request.city().trim());
        return repository.save(toSave);
    }
}