package com.skybook.flight.repository;

import com.skybook.flight.entity.FlightSeat;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FlightSeatRepository extends JpaRepository<FlightSeat, Long> {
    List<FlightSeat> findByInstanceIdOrderByIdAsc(Long instanceId);
    long countByInstanceIdAndStatus(Long instanceId, String status);
}