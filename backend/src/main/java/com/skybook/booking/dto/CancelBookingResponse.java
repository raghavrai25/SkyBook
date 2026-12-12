package com.skybook.booking.dto;

import java.math.BigDecimal;

public record CancelBookingResponse(
        Long bookingId,
        String pnr,
        String status,
        BigDecimal refundAmount,
        String message) {
}