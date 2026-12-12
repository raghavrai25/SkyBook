package com.skybook.booking.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record BookingResponse(
        Long bookingId,
        String pnr,
        String status,
        String flightNumber,
        String origin,
        String destination,
        OffsetDateTime departure,
        BigDecimal totalAmount,
        OffsetDateTime expiresAt,
        List<String> seatNumbers) {
}