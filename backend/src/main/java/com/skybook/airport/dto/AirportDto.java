package com.skybook.airport.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AirportDto(
        @NotBlank(message = "code is required")
        @Size(min = 3, max = 3, message = "code must be 3 letters")
        String code,
        @NotBlank(message = "name is required")
        String name,
        @NotBlank(message = "city is required")
        String city) {
}