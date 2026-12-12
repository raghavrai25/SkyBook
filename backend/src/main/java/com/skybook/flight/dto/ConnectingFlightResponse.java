package com.skybook.flight.dto;

import java.math.BigDecimal;

public record ConnectingFlightResponse(
        FlightInstanceResponse leg1,
        FlightInstanceResponse leg2,
        long layoverMinutes,
        BigDecimal totalBaseFare) {
}