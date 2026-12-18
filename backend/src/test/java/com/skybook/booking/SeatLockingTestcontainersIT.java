package com.skybook.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class SeatLockingTestcontainersIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("skybook_test")
            .withUsername("skybook")
            .withPassword("skybook");

    @Test
    void pessimisticRowLockAllowsOnlyOneConcurrentSeatWinner() throws Exception {
        String url = POSTGRES.getJdbcUrl();
        String user = POSTGRES.getUsername();
        String pass = POSTGRES.getPassword();

        try (Connection conn = DriverManager.getConnection(url, user, pass)) {
            conn.createStatement().execute("""
                    CREATE TABLE IF NOT EXISTS test_flight_seats (
                        id BIGSERIAL PRIMARY KEY,
                        seat_number VARCHAR(10) NOT NULL,
                        status VARCHAR(20) NOT NULL,
                        holder_thread VARCHAR(50)
                    )
                    """);
            conn.createStatement().execute("DELETE FROM test_flight_seats");
            conn.createStatement().execute(
                    "INSERT INTO test_flight_seats (seat_number, status) VALUES ('1A', 'AVAILABLE')"
            );
        }

        int workers = 10;
        ExecutorService pool = Executors.newFixedThreadPool(workers);
        CyclicBarrier barrier = new CyclicBarrier(workers);
        List<Future<Boolean>> futures = new ArrayList<>();

        for (int i = 1; i <= workers; i++) {
            final String workerName = "worker-" + i;
            futures.add(pool.submit(() -> {
                barrier.await();
                try (Connection c = DriverManager.getConnection(url, user, pass)) {
                    c.setAutoCommit(false);
                    try (PreparedStatement lockStmt = c.prepareStatement(
                            "SELECT status FROM test_flight_seats WHERE seat_number = '1A' FOR UPDATE"
                    )) {
                        ResultSet rs = lockStmt.executeQuery();
                        if (!rs.next() || !"AVAILABLE".equals(rs.getString("status"))) {
                            c.rollback();
                            return false;
                        }
                    }
                    try (PreparedStatement upd = c.prepareStatement(
                            "UPDATE test_flight_seats SET status = 'HELD', holder_thread = ? WHERE seat_number = '1A'"
                    )) {
                        upd.setString(1, workerName);
                        upd.executeUpdate();
                    }
                    c.commit();
                    return true;
                }
            }));
        }

        int winners = 0;
        for (Future<Boolean> f : futures) {
            if (f.get()) winners++;
        }
        pool.shutdown();

        assertEquals(1, winners, "Exactly one concurrent transaction must win the FOR UPDATE lock");

        try (Connection c = DriverManager.getConnection(url, user, pass);
             ResultSet rs = c.createStatement().executeQuery("SELECT status FROM test_flight_seats WHERE seat_number = '1A'")) {
            assertTrue(rs.next());
            assertEquals("HELD", rs.getString("status"));
        }
    }
}