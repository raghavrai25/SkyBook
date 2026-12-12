package com.skybook.booking.repository;

import com.skybook.booking.entity.Booking;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    List<Booking> findByUserIdOrderByCreatedAtDesc(Long userId);
    boolean existsByPnr(String pnr);
    List<Booking> findByStatusAndExpiresAtBefore(String status, OffsetDateTime now);
}