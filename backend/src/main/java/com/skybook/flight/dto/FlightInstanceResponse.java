package com.skybook.flight.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record FlightInstanceResponse(
        Long id,
        String flightNumber,
        String origin,
        String destination,
        String aircraftReg,
        OffsetDateTime departure,
        OffsetDateTime arrival,
        BigDecimal baseFare,
        String status,
        long availableSeats) {
}