package com.skybook.aircraft.dto;

public record AircraftResponse(Long id, String registrationNo, String model, int capacity, String status) {
}