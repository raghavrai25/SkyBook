package com.skybook.flight.entity;

import com.skybook.airport.entity.Airport;
import jakarta.persistence.*;

@Entity
@Table(name = "flights")
public class Flight {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "flight_number", nullable = false, unique = true, length = 20)
    private String flightNumber;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "source_id", nullable = false)
    private Airport source;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "destination_id", nullable = false)
    private Airport destination;

    protected Flight() {}

    public Flight(String flightNumber, Airport source, Airport destination) {
        this.flightNumber = flightNumber;
        this.source = source;
        this.destination = destination;
    }

    public Long getId() { return id; }
    public String getFlightNumber() { return flightNumber; }
    public Airport getSource() { return source; }
    public Airport getDestination() { return destination; }
}