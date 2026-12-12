package com.skybook.aircraft.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public record CreateAircraftRequest(
        @NotBlank String registrationNo,
        @NotBlank String model,
        @Min(1) @Max(50) int rows,
        @Min(0) @Max(10) int businessRows) {
}