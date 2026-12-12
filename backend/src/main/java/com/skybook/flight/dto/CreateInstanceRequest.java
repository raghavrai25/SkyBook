package com.skybook.flight.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record CreateInstanceRequest(
        @NotNull Long flightId,
        @NotNull Long aircraftId,
        @NotNull OffsetDateTime departure,
        @NotNull OffsetDateTime arrival,
        @NotNull @DecimalMin("100.00") BigDecimal baseFare) {
}