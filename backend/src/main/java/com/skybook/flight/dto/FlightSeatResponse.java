package com.skybook.flight.dto;

public record FlightSeatResponse(Long flightSeatId, String seatNumber, String travelClass, String seatType, String status) {
}