package com.skybook.booking.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record HoldBookingRequest(
        @NotNull Long flightInstanceId,
        @NotEmpty List<@Valid PassengerSeatInput> seats) {
}