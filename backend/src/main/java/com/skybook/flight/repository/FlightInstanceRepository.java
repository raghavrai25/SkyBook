package com.skybook.flight.repository;

import com.skybook.flight.entity.FlightInstance;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FlightInstanceRepository extends JpaRepository<FlightInstance, Long> {

    @Query("""
            SELECT fi FROM FlightInstance fi
            JOIN FETCH fi.flight f
            JOIN FETCH f.source s
            JOIN FETCH f.destination d
            JOIN FETCH fi.aircraft a
            WHERE s.code = :origin
              AND d.code = :destination
              AND fi.departure >= :start
              AND fi.departure < :end
              AND fi.status IN ('SCHEDULED', 'DELAYED')
            ORDER BY fi.departure ASC
            """)
    List<FlightInstance> searchDirect(
            @Param("origin") String origin,
            @Param("destination") String destination,
            @Param("start") OffsetDateTime start,
            @Param("end") OffsetDateTime end);

    @Query("""
            SELECT fi FROM FlightInstance fi
            JOIN FETCH fi.flight f
            JOIN FETCH f.source s
            JOIN FETCH f.destination d
            JOIN FETCH fi.aircraft a
            WHERE s.code = :origin
              AND fi.departure >= :start
              AND fi.departure < :end
              AND fi.status IN ('SCHEDULED', 'DELAYED')
            ORDER BY fi.departure ASC
            """)
    List<FlightInstance> findByOriginAndDepartureBetween(
            @Param("origin") String origin,
            @Param("start") OffsetDateTime start,
            @Param("end") OffsetDateTime end);

    @Query("""
            SELECT fi FROM FlightInstance fi
            JOIN FETCH fi.flight f
            JOIN FETCH f.source s
            JOIN FETCH f.destination d
            JOIN FETCH fi.aircraft a
            WHERE d.code = :destination
              AND fi.departure >= :start
              AND fi.departure < :end
              AND fi.status IN ('SCHEDULED', 'DELAYED')
            ORDER BY fi.departure ASC
            """)
    List<FlightInstance> findByDestinationAndDepartureBetween(
            @Param("destination") String destination,
            @Param("start") OffsetDateTime start,
            @Param("end") OffsetDateTime end);
}