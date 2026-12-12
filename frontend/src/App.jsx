import { useEffect, useState } from "react";
import { api } from "./api";
import AdminPanel from "./AdminPanel";

export default function App() {
  const [tab, setTab] = useState("search");
  const [auth, setAuth] = useState(() => {
    const saved = localStorage.getItem("skybook_auth");
    return saved ? JSON.parse(saved) : null;
  });

  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);

  const [authMode, setAuthMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("raghav@skybook.in");
  const [password, setPassword] = useState("password123");

  const [airports, setAirports] = useState([]);
  const [origin, setOrigin] = useState("DEL");
  const [destination, setDestination] = useState("BOM");
  const [date, setDate] = useState("2026-12-20");
  const [flights, setFlights] = useState([]);
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [passengerName, setPassengerName] = useState("Raghav");
  const [passengerAge, setPassengerAge] = useState(20);
  const [activeHold, setActiveHold] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const clearAlerts = () => {
    setMsg(null);
    setErr(null);
  };

  useEffect(() => {
    api("/airports").then(setAirports).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === "bookings" && auth) loadBookings();
  }, [tab, auth]);

  useEffect(() => {
    if (!activeHold?.expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activeHold.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
      if (diff === 0) {
        setErr("Seat hold expired! Seats have been released.");
        setActiveHold(null);
        if (selectedFlight) openSeatsRefresh(selectedFlight.id);
      }
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [activeHold, selectedFlight]);

  const handleAuth = async (e) => {
    e.preventDefault();
    clearAlerts();
    try {
      const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";
      const body = authMode === "login" ? { email, password } : { name, email, password };
      const data = await api(endpoint, { method: "POST", body });
      localStorage.setItem("skybook_auth", JSON.stringify(data));
      setAuth(data);
      setTab("search");
      setMsg(`Welcome, ${data.name} (${data.role})`);
    } catch (e) {
      setErr(e.message);
    }
  };

  const logout = () => {
    localStorage.removeItem("skybook_auth");
    setAuth(null);
    setActiveHold(null);
    setBookings([]);
    setTab("search");
  };

  const searchFlights = async (e) => {
    e.preventDefault();
    clearAlerts();
    setSelectedFlight(null);
    setActiveHold(null);
    try {
      const res = await api(`/flights/search?origin=${origin}&destination=${destination}&date=${date}`);
      setFlights(res);
      if (res.length === 0) setMsg("No direct flights found for this route/date.");
    } catch (e) {
      setErr(e.message);
    }
  };

  const openSeats = async (flight) => {
    clearAlerts();
    setSelectedFlight(flight);
    setSelectedSeatIds([]);
    setActiveHold(null);
    try {
      const list = await api(`/flight-instances/${flight.id}/seats`);
      setSeats(list);
    } catch (e) {
      setErr(e.message);
    }
  };

  const toggleSeat = (seat) => {
    if (seat.status !== "AVAILABLE") return;
    setSelectedSeatIds((prev) =>
      prev.includes(seat.flightSeatId)
        ? prev.filter((id) => id !== seat.flightSeatId)
        : [...prev, seat.flightSeatId]
    );
  };

  const openSeatsRefresh = async (instanceId) => {
    const list = await api(`/flight-instances/${instanceId}/seats`).catch(() => []);
    setSeats(list);
  };

  const holdSelectedSeats = async () => {
    if (!auth) {
      setTab("auth");
      setErr("Please sign in to hold seats.");
      return;
    }
    clearAlerts();
    try {
      const payload = {
        flightInstanceId: selectedFlight.id,
        seats: selectedSeatIds.map((id, i) => ({
          flightSeatId: id,
          passengerName: selectedSeatIds.length > 1 ? `${passengerName} ${i + 1}` : passengerName,
          age: Number(passengerAge),
        })),
      };
      const hold = await api("/bookings/hold", {
        method: "POST",
        body: payload,
        token: auth.token,
      });
      setActiveHold(hold);
      setMsg(`Seats held! Complete payment within 5 minutes (Total: Rs.${hold.totalAmount}).`);
      openSeatsRefresh(selectedFlight.id);
    } catch (e) {
      setErr(e.message);
    }
  };

  const simulatePayment = async (simulateSuccess) => {
    clearAlerts();
    try {
      const pay = await api("/payments/simulate", {
        method: "POST",
        token: auth.token,
        body: {
          bookingId: activeHold.bookingId,
          idempotencyKey: `ui-pay-${activeHold.bookingId}-${Date.now()}`,
          simulateSuccess,
        },
      });
      if (simulateSuccess) {
        setMsg(`Booking Confirmed! PNR: ${pay.pnr} | TXN: ${pay.transactionId}`);
        setActiveHold(null);
        setSelectedFlight(null);
        setTab("bookings");
      } else {
        setErr("Payment failed. Held seats have been released back to inventory.");
        setActiveHold(null);
        openSeatsRefresh(selectedFlight.id);
      }
    } catch (e) {
      setErr(e.message);
    }
  };

  const loadBookings = async () => {
    clearAlerts();
    try {
      const list = await api("/bookings/me", { token: auth.token });
      setBookings(list);
    } catch (e) {
      setErr(e.message);
    }
  };

  const cancelBooking = async (bookingId) => {
    clearAlerts();
    try {
      const res = await api(`/bookings/${bookingId}/cancel`, {
        method: "POST",
        token: auth.token,
      });
      setMsg(`${res.message} (Refund: Rs.${res.refundAmount})`);
      loadBookings();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div className="app">
      <nav className="nav">
        <div className="brand">SkyBook</div>
        <div className="nav-links">
          <button
            className={`btn btn-ghost ${tab === "search" ? "active" : ""}`}
            onClick={() => setTab("search")}
          >
            Search
          </button>
          {auth && (
            <button
              className={`btn btn-ghost ${tab === "bookings" ? "active" : ""}`}
              onClick={() => setTab("bookings")}
            >
              My Bookings
            </button>
          )}
          {auth?.role === "ADMIN" && (
            <button
              className={`btn btn-ghost ${tab === "admin" ? "active" : ""}`}
              onClick={() => setTab("admin")}
            >
              Admin
            </button>
          )}
          {auth ? (
            <button className="btn btn-ghost" onClick={logout}>
              Sign Out ({auth.name})
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => setTab("auth")}>
              Sign In
            </button>
          )}
        </div>
      </nav>

      {err && <div className="alert error">{err}</div>}
      {msg && <div className="alert success">{msg}</div>}

      {tab === "auth" && (
        <div className="card" style={{ maxWidth: 420, margin: "0 auto" }}>
          <h2>{authMode === "login" ? "Sign in to SkyBook" : "Create Passenger Account"}</h2>
          <form onSubmit={handleAuth} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {authMode === "register" && (
              <div className="field">
                <label>Full Name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary" type="submit">
              {authMode === "login" ? "Sign In" : "Register"}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 14, textAlign: "center" }}>
            {authMode === "login" ? "New to SkyBook? " : "Already have an account? "}
            <span
              style={{ color: "var(--accent)", cursor: "pointer" }}
              onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
            >
              {authMode === "login" ? "Create account" : "Sign in"}
            </span>
          </p>
        </div>
      )}

      {tab === "search" && (
        <>
          <div className="card">
            <h2>Search Direct Flights</h2>
            <form onSubmit={searchFlights} className="grid-3">
              <div className="field">
                <label>From</label>
                <select value={origin} onChange={(e) => setOrigin(e.target.value)}>
                  {airports.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} - {a.city}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>To</label>
                <select value={destination} onChange={(e) => setDestination(e.target.value)}>
                  {airports.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} - {a.city}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Date</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                <button className="btn btn-primary" type="submit" style={{ width: "100%" }}>
                  Search Flights
                </button>
              </div>
            </form>

            {flights.map((f) => (
              <div key={f.id} className="flight-row">
                <div>
                  <div className="flight-route">
                    {f.flightNumber} | {f.origin} to {f.destination}
                  </div>
                  <div className="muted">
                    {new Date(f.departure).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    -{" "}
                    {new Date(f.arrival).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    | {f.aircraftReg}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700 }}>Rs.{f.baseFare}</div>
                    <span className="badge green">{f.availableSeats} seats left</span>
                  </div>
                  <button className="btn btn-primary" onClick={() => openSeats(f)}>
                    Select Seats
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selectedFlight && (
            <div className="card">
              <h2>
                Select Seats - {selectedFlight.flightNumber} ({selectedFlight.origin} to{" "}
                {selectedFlight.destination})
              </h2>
              <p className="muted">
                Row 1: Business | Row 2: Economy | Click available seats to select
              </p>
              <div className="seat-grid">
                {seats.map((s) => {
                  const isSel = selectedSeatIds.includes(s.flightSeatId);
                  return (
                    <button
                      key={s.flightSeatId}
                      type="button"
                      className={`seat ${s.status} ${isSel ? "selected" : ""}`}
                      onClick={() => toggleSeat(s)}
                    >
                      {s.seatNumber}
                    </button>
                  );
                })}
              </div>

              {!activeHold ? (
                <div className="grid-3" style={{ marginTop: 14 }}>
                  <div className="field">
                    <label>Passenger Name</label>
                    <input
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Age</label>
                    <input
                      type="number"
                      min="1"
                      max="119"
                      value={passengerAge}
                      onChange={(e) => setPassengerAge(e.target.value)}
                    />
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <button
                      className="btn btn-primary"
                      disabled={selectedSeatIds.length === 0}
                      onClick={holdSelectedSeats}
                      style={{ width: "100%" }}
                    >
                      Hold {selectedSeatIds.length || ""} Seat(s) - Rs.
                      {selectedSeatIds.length * selectedFlight.baseFare}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    marginTop: 16,
                    padding: 16,
                    background: "#f0f7ff",
                    borderRadius: 14,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      Booking #{activeHold.bookingId} Held | Seats:{" "}
                      {activeHold.seatNumbers.join(", ")}
                    </div>
                    <div className="muted">
                      Total Amount: Rs.{activeHold.totalAmount} | Expires in:{" "}
                      <strong>
                        {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                        {String(secondsLeft % 60).padStart(2, "0")}
                      </strong>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn btn-primary" onClick={() => simulatePayment(true)}>
                      Pay Rs.{activeHold.totalAmount} (Success)
                    </button>
                    <button className="btn btn-danger" onClick={() => simulatePayment(false)}>
                      Simulate Fail
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === "bookings" && (
        <div className="card">
          <h2>My Bookings</h2>
          {bookings.length === 0 && <p className="muted">No bookings yet.</p>}
          {bookings.map((b) => (
            <div key={b.bookingId} className="flight-row">
              <div>
                <div className="flight-route">
                  {b.flightNumber} | {b.origin} to {b.destination}{" "}
                  <span
                    className={`badge ${
                      b.status === "CONFIRMED"
                        ? "green"
                        : b.status === "CANCELLED"
                        ? "red"
                        : "orange"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
                <div className="muted">
                  PNR: <strong>{b.pnr || "-"}</strong> | Seats: {b.seatNumbers.join(", ")} | Total:
                  Rs.{b.totalAmount}
                </div>
              </div>
              {["CONFIRMED", "HELD"].includes(b.status) && (
                <button className="btn btn-danger" onClick={() => cancelBooking(b.bookingId)}>
                  Cancel Booking
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "admin" && auth?.role === "ADMIN" && (
        <AdminPanel
          token={auth.token}
          airports={airports}
          onRefreshAirports={() => api("/airports").then(setAirports).catch(() => {})}
          setMsg={setMsg}
          setErr={setErr}
        />
      )}
    </div>
  );
}