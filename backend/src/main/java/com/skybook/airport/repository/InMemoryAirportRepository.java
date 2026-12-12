package com.skybook.airport.repository;

import com.skybook.airport.dto.AirportDto;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Repository;

@Repository
public class InMemoryAirportRepository {

    private final Map<String, AirportDto> store = new LinkedHashMap<>();

    public InMemoryAirportRepository() {
        store.put("DEL", new AirportDto("DEL", "Indira Gandhi International", "Delhi"));
        store.put("BOM", new AirportDto("BOM", "Chhatrapati Shivaji Maharaj International", "Mumbai"));
        store.put("BLR", new AirportDto("BLR", "Kempegowda International", "Bengaluru"));
    }

    public List<AirportDto> findAll() {
        return new ArrayList<>(store.values());
    }

    public boolean existsByCode(String code) {
        return store.containsKey(code);
    }

    public AirportDto save(AirportDto airport) {
        store.put(airport.code(), airport);
        return airport;
    }
}