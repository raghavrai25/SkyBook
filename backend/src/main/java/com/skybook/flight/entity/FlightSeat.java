package com.skybook.flight.entity;

import com.skybook.aircraft.entity.Seat;
import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "flight_seats")
public class FlightSeat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "instance_id", nullable = false)
    private FlightInstance instance;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "seat_id", nullable = false)
    private Seat seat;

    @Column(nullable = false, length = 20)
    private String status = "AVAILABLE";

    @Column(name = "active_booking_id")
    private Long activeBookingId;

    @Column(name = "hold_expires_at")
    private OffsetDateTime holdExpiresAt;

    protected FlightSeat() {}

    public FlightSeat(FlightInstance instance, Seat seat) {
        this.instance = instance;
        this.seat = seat;
        this.status = "AVAILABLE";
    }

    public Long getId() { return id; }
    public FlightInstance getInstance() { return instance; }
    public Seat getSeat() { return seat; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getActiveBookingId() { return activeBookingId; }
    public void setActiveBookingId(Long activeBookingId) { this.activeBookingId = activeBookingId; }
    public OffsetDateTime getHoldExpiresAt() { return holdExpiresAt; }
    public void setHoldExpiresAt(OffsetDateTime holdExpiresAt) { this.holdExpiresAt = holdExpiresAt; }
}