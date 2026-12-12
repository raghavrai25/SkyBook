package com.skybook.flight.repository;

import com.skybook.flight.entity.FlightSeat;
import jakarta.persistence.LockModeType;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FlightSeatRepository extends JpaRepository<FlightSeat, Long> {
    List<FlightSeat> findByInstanceIdOrderByIdAsc(Long instanceId);
    long countByInstanceIdAndStatus(Long instanceId, String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT fs FROM FlightSeat fs WHERE fs.id IN :ids ORDER BY fs.id ASC")
    List<FlightSeat> findByIdInForUpdate(@Param("ids") List<Long> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT fs FROM FlightSeat fs WHERE fs.activeBookingId = :bookingId ORDER BY fs.id ASC")
    List<FlightSeat> findByActiveBookingIdForUpdate(@Param("bookingId") Long bookingId);
}