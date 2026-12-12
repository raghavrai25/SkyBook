package com.skybook.flight.dto;

import java.math.BigDecimal;

public record FlightSeatResponse(
        Long flightSeatId,
        String seatNumber,
        String travelClass,
        String seatType,
        String status,
        BigDecimal price) {
}