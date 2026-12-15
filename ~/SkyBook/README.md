# SkyBook — Full-Stack Airline Reservation & Seat Inventory System

SkyBook is a production-grade, full-stack airline booking platform engineered with **Spring Boot 4.2 (Java 21)**, **PostgreSQL 18**, and **React (Vite)**. Beyond standard CRUD, it implements real-world backend engineering patterns including **pessimistic row-level locking** for concurrency safety, **idempotent payment processing**, **scheduled hold expiration**, **dynamic cabin/seat pricing**, and **1-stop connecting flight search**.

---

## Key Engineering Highlights

* **Zero Double-Booking (Concurrency Control):** Uses PostgreSQL `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`) with deterministic sorted seat-ID locking to prevent race conditions and deadlocks. Verified via a **10-thread JUnit concurrency test** (`BookingConcurrencyTest`) proving exactly 1 thread succeeds while 9 receive `409 Conflict`.
* **5-Minute Seat Hold & Auto-Expiry State Machine:** Seats transition cleanly through `AVAILABLE → HELD → BOOKED` (or back to `AVAILABLE`). A `@Scheduled` background job (`HoldExpiryScheduler`) automatically releases expired holds, paired with a live frontend countdown timer.
* **Idempotent Payment Processing:** Enforces unique `idempotencyKey` validation on payment simulation so duplicate retries never double-charge or generate duplicate PNRs.
* **Dynamic Cabin & Seat-Type Pricing:** Calculates real-time fares using cabin multipliers (`BUSINESS = 1.8x`, `ECONOMY = 1.0x`) plus seat-type surcharges (`WINDOW = +₹300`, `AISLE = +₹150`, `MIDDLE = +₹0`).
* **1-Stop Connecting Flights Search:** Dynamically discovers valid 1-stop itineraries (`Origin → Hub → Destination`) enforcing layover windows between **45 minutes and 6 hours**, sorted by combined fare.
* **Tiered Cancellation & Refund Engine:** Cancels confirmed bookings atomically, releases locked seats back to inventory, and computes time-based refunds (80% if ≥24h before departure, 50% within 24h).
* **Role-Based Security (JWT):** Stateless authentication with BCrypt password hashing and role guards separating `PASSENGER`, `ADMIN`, and public endpoints (including unauthenticated PNR status lookup).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 21, Spring Boot 4.2, Spring Security (JWT), Spring Data JPA, Hibernate, Maven |
| **Database** | PostgreSQL 18 (12 normalized tables, relational constraints, row-level locking) |
| **Frontend** | React 19, Vite, Fetch API |
| **Testing** | JUnit 5, Spring Boot Test, Multi-threaded `ExecutorService` + `CountDownLatch` |

---

## Core API Endpoints

### Auth & Public
* `POST /api/v1/auth/register` — Register passenger account
* `POST /api/v1/auth/login` — Authenticate and receive JWT
* `GET /api/v1/airports` — List all airports
* `GET /api/v1/flights/search?origin=DEL&destination=BOM&date=2026-12-20` — Search direct flights
* `GET /api/v1/flights/search-connecting?origin=DEL&destination=BLR&date=2026-12-20` — Search 1-stop connecting flights
* `GET /api/v1/flight-instances/{id}/seats` — Get live seat map with dynamic prices
* `GET /api/v1/bookings/pnr/{pnr}` — Public PNR status lookup

### Passenger (JWT Required)
* `POST /api/v1/bookings/hold` — Lock & hold seats for 5 minutes
* `POST /api/v1/payments/simulate` — Idempotent payment confirmation & PNR generation
* `GET /api/v1/bookings/me` — View personal booking history
* `POST /api/v1/bookings/{id}/cancel` — Cancel booking & trigger tiered refund

### Admin (`ROLE_ADMIN` Required)
* `POST /api/v1/airports` — Add airport
* `POST /api/v1/admin/aircraft` — Add aircraft & auto-generate seat layout
* `POST /api/v1/admin/flights` & `GET /api/v1/admin/flights` — Manage flight routes
* `POST /api/v1/admin/flight-instances` — Schedule dated flight & initialize seat inventory

---

## Local Setup & Running

### Prerequisites
* Java 21+, Node.js 18+, PostgreSQL 18

### 1. Backend
```powershell
cd backend
$env:DB_PASSWORD = "Ra6201881276@"
.\mvnw.cmd spring-boot:run