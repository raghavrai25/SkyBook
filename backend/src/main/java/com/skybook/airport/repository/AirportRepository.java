package com.skybook.airport.repository;

import com.skybook.airport.entity.Airport;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AirportRepository extends JpaRepository<Airport, Long> {
    boolean existsByCode(String code);
    List<Airport> findByActiveTrueOrderByCodeAsc();
}