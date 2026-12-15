package com.skybook.airport.dto;

public record AirportResponse(
        Long id,
        String code,
        String name,
        String city,
        Double latitude,
        Double longitude,
        boolean active) {
}