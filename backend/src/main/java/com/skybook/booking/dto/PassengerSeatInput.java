package com.skybook.booking.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PassengerSeatInput(
        @NotNull Long flightSeatId,
        @NotBlank String passengerName,
        @Min(1) @Max(119) int age) {
}