package com.skybook.airport.service;

import com.skybook.airport.dto.AirportDto;
import com.skybook.airport.dto.AirportResponse;
import com.skybook.airport.entity.Airport;
import com.skybook.airport.repository.AirportRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AirportService {

    private final AirportRepository repository;

    public AirportService(AirportRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public List<AirportResponse> getAllAirports() {
        return repository.findByActiveTrueOrderByCodeAsc().stream()
                .map(a -> new AirportResponse(
                        a.getId(), a.getCode(), a.getName(), a.getCity(),
                        a.getLatitude(), a.getLongitude(), a.isActive()))
                .toList();
    }

    @Transactional
    public AirportResponse addAirport(AirportDto request) {
        String normalizedCode = request.code().trim().toUpperCase();
        if (repository.existsByCode(normalizedCode)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Airport already exists: " + normalizedCode);
        }
        Airport saved = repository.save(new Airport(normalizedCode, request.name().trim(), request.city().trim()));
        return new AirportResponse(
                saved.getId(), saved.getCode(), saved.getName(), saved.getCity(),
                saved.getLatitude(), saved.getLongitude(), saved.isActive());
    }
}