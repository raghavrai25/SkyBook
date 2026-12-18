-- Versioned Flyway migration: performance indexes & concurrency support
CREATE INDEX IF NOT EXISTS idx_flight_seats_instance_status
    ON flight_seats (instance_id, status);

CREATE INDEX IF NOT EXISTS idx_flight_seats_active_booking
    ON flight_seats (active_booking_id);

CREATE INDEX IF NOT EXISTS idx_bookings_status_expires_at
    ON bookings (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_bookings_pnr
    ON bookings (pnr);