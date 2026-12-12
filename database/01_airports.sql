CREATE TABLE IF NOT EXISTS airports (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(3) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    city VARCHAR(100) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO airports (code, name, city, active) VALUES
    ('DEL', 'Indira Gandhi International', 'Delhi', TRUE),
    ('BOM', 'Chhatrapati Shivaji Maharaj International', 'Mumbai', TRUE),
    ('BLR', 'Kempegowda International', 'Bengaluru', TRUE)
ON CONFLICT (code) DO NOTHING;