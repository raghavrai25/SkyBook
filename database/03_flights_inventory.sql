CREATE TABLE IF NOT EXISTS aircraft (
    id BIGSERIAL PRIMARY KEY,
    registration_no VARCHAR(30) NOT NULL UNIQUE,
    model VARCHAR(80) NOT NULL,
    capacity INT NOT NULL CHECK (capacity > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE IF NOT EXISTS seats (
    id BIGSERIAL PRIMARY KEY,
    aircraft_id BIGINT NOT NULL REFERENCES aircraft(id),
    seat_number VARCHAR(10) NOT NULL,
    travel_class VARCHAR(20) NOT NULL,
    seat_type VARCHAR(20) NOT NULL,
    UNIQUE (aircraft_id, seat_number)
);

CREATE TABLE IF NOT EXISTS flights (
    id BIGSERIAL PRIMARY KEY,
    flight_number VARCHAR(20) NOT NULL UNIQUE,
    source_id BIGINT NOT NULL REFERENCES airports(id),
    destination_id BIGINT NOT NULL REFERENCES airports(id),
    CHECK (source_id <> destination_id)
);

CREATE TABLE IF NOT EXISTS flight_instances (
    id BIGSERIAL PRIMARY KEY,
    flight_id BIGINT NOT NULL REFERENCES flights(id),
    aircraft_id BIGINT NOT NULL REFERENCES aircraft(id),
    departure TIMESTAMPTZ NOT NULL,
    arrival TIMESTAMPTZ NOT NULL,
    base_fare NUMERIC(10, 2) NOT NULL CHECK (base_fare > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    CHECK (arrival > departure)
);

CREATE TABLE IF NOT EXISTS flight_seats (
    id BIGSERIAL PRIMARY KEY,
    instance_id BIGINT NOT NULL REFERENCES flight_instances(id),
    seat_id BIGINT NOT NULL REFERENCES seats(id),
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    active_booking_id BIGINT NULL,
    hold_expires_at TIMESTAMPTZ NULL,
    UNIQUE (instance_id, seat_id)
);