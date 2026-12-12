package com.skybook.aircraft.repository;

import com.skybook.aircraft.entity.Seat;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SeatRepository extends JpaRepository<Seat, Long> {
    List<Seat> findByAircraftIdOrderByIdAsc(Long aircraftId);
}