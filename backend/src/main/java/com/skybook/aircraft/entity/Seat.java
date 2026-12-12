package com.skybook.aircraft.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "seats")
public class Seat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "aircraft_id", nullable = false)
    private Aircraft aircraft;

    @Column(name = "seat_number", nullable = false, length = 10)
    private String seatNumber;

    @Column(name = "travel_class", nullable = false, length = 20)
    private String travelClass;

    @Column(name = "seat_type", nullable = false, length = 20)
    private String seatType;

    protected Seat() {}

    public Seat(Aircraft aircraft, String seatNumber, String travelClass, String seatType) {
        this.aircraft = aircraft;
        this.seatNumber = seatNumber;
        this.travelClass = travelClass;
        this.seatType = seatType;
    }

    public Long getId() { return id; }
    public Aircraft getAircraft() { return aircraft; }
    public String getSeatNumber() { return seatNumber; }
    public String getTravelClass() { return travelClass; }
    public String getSeatType() { return seatType; }
}