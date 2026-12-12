package com.skybook.booking.entity;

import com.skybook.flight.entity.FlightSeat;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "booking_seats")
public class BookingSeat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "passenger_id", nullable = false)
    private Passenger passenger;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "flight_seat_id", nullable = false)
    private FlightSeat flightSeat;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal fare;

    @Column(name = "allocation_status", nullable = false, length = 20)
    private String allocationStatus = "ALLOCATED";

    protected BookingSeat() {}

    public BookingSeat(Booking booking, Passenger passenger, FlightSeat flightSeat, BigDecimal fare) {
        this.booking = booking;
        this.passenger = passenger;
        this.flightSeat = flightSeat;
        this.fare = fare;
        this.allocationStatus = "ALLOCATED";
    }

    public Long getId() { return id; }
    public FlightSeat getFlightSeat() { return flightSeat; }
    public String getAllocationStatus() { return allocationStatus; }
    public void setAllocationStatus(String allocationStatus) { this.allocationStatus = allocationStatus; }
}