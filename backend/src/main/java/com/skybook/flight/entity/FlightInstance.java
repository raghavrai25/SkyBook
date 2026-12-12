package com.skybook.flight.entity;

import com.skybook.aircraft.entity.Aircraft;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "flight_instances")
public class FlightInstance {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "flight_id", nullable = false)
    private Flight flight;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "aircraft_id", nullable = false)
    private Aircraft aircraft;

    @Column(nullable = false)
    private OffsetDateTime departure;

    @Column(nullable = false)
    private OffsetDateTime arrival;

    @Column(name = "base_fare", nullable = false, precision = 10, scale = 2)
    private BigDecimal baseFare;

    @Column(nullable = false, length = 20)
    private String status = "SCHEDULED";

    protected FlightInstance() {}

    public FlightInstance(Flight flight, Aircraft aircraft, OffsetDateTime departure, OffsetDateTime arrival, BigDecimal baseFare) {
        this.flight = flight;
        this.aircraft = aircraft;
        this.departure = departure;
        this.arrival = arrival;
        this.baseFare = baseFare;
        this.status = "SCHEDULED";
    }

    public Long getId() { return id; }
    public Flight getFlight() { return flight; }
    public Aircraft getAircraft() { return aircraft; }
    public OffsetDateTime getDeparture() { return departure; }
    public OffsetDateTime getArrival() { return arrival; }
    public BigDecimal getBaseFare() { return baseFare; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}