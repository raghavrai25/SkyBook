package com.skybook.payment.dto;

import java.math.BigDecimal;

public record PaymentResponse(
        Long paymentId,
        Long bookingId,
        String transactionId,
        String paymentStatus,
        String bookingStatus,
        String pnr,
        BigDecimal amount) {
}