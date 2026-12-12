package com.skybook.payment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record SimulatePaymentRequest(
        @NotNull Long bookingId,
        @NotBlank String idempotencyKey,
        boolean simulateSuccess) {
}