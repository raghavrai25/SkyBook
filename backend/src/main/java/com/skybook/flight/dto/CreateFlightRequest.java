package com.skybook.flight.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateFlightRequest(
        @NotBlank String flightNumber,
        @NotNull Long sourceAirportId,
        @NotNull Long destinationAirportId) {
}