import { useEffect, useState } from "react";
import { api } from "./api";

export default function AdminPanel({ token, airports, onRefreshAirports, setMsg, setErr }) {
  const [aircrafts, setAircrafts] = useState([]);
  const [flights, setFlights] = useState([]);

  const [code, setCode] = useState("");
  const [airportName, setAirportName] = useState("");
  const [city, setCity] = useState("");

  const [regNo, setRegNo] = useState("");
  const [model, setModel] = useState("Airbus A320");
  const [rows, setRows] = useState(4);
  const [businessRows, setBusinessRows] = useState(1);

  const [flightNo, setFlightNo] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [destId, setDestId] = useState("");

  const [flightId, setFlightId] = useState("");
  const [aircraftId, setAircraftId] = useState("");
  const [departure, setDeparture] = useState("2026-12-25T09:00");
  const [arrival, setArrival] = useState("2026-12-25T11:30");
  const [baseFare, setBaseFare] = useState(4500);

  const loadAdminData = async () => {
    try {
      const [acList, flList] = await Promise.all([
        api("/admin/aircraft", { token }),
        api("/admin/flights", { token }),
      ]);
      setAircrafts(acList);
      setFlights(flList);
      if (acList.length && !aircraftId) setAircraftId(String(acList[0].id));
      if (flList.length && !flightId) setFlightId(String(flList[0].id));
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  useEffect(() => {
    if (airports.length >= 2 && !sourceId) {
      setSourceId(String(airports[0].id));
      setDestId(String(airports[1].id));
    }
  }, [airports]);

  const addAirport = async (e) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await api("/airports", {
        method: "POST",
        token,
        body: { code, name: airportName, city },
      });
      setMsg(`Airport added: ${res.code} (${res.city})`);
      setCode("");
      setAirportName("");
      setCity("");
      onRefreshAirports();
    } catch (e) {
      setErr(e.message);
    }
  };

  const addAircraft = async (e) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await api("/admin/aircraft", {
        method: "POST",
        token,
        body: {
          registrationNo: regNo,
          model,
          rows: Number(rows),
          businessRows: Number(businessRows),
        },
      });
      setMsg(`Aircraft ${res.registrationNo} added with ${res.capacity} seats.`);
      setRegNo("");
      loadAdminData();
    } catch (e) {
      setErr(e.message);
    }
  };

  const addFlight = async (e) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await api("/admin/flights", {
        method: "POST",
        token,
        body: {
          flightNumber: flightNo,
          sourceAirportId: Number(sourceId),
          destinationAirportId: Number(destId),
        },
      });
      setMsg(`Flight route ${res.flightNumber} created!`);
      setFlightNo("");
      loadAdminData();
    } catch (e) {
      setErr(e.message);
    }
  };

  const scheduleInstance = async (e) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await api("/admin/flight-instances", {
        method: "POST",
        token,
        body: {
          flightId: Number(flightId),
          aircraftId: Number(aircraftId),
          departure: `${departure}:00+05:30`,
          arrival: `${arrival}:00+05:30`,
          baseFare: Number(baseFare),
        },
      });
      setMsg(
        `Scheduled ${res.flightNumber} (${res.origin} to ${res.destination}) with ${res.availableSeats} seats!`
      );
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div>
      <div className="card">
        <h2>1. Add Airport</h2>
        <form onSubmit={addAirport} className="grid-3">
          <div className="field">
            <label>IATA Code (3 Letters)</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GOI"
              maxLength={3}
              required
            />
          </div>
          <div className="field">
            <label>Airport Name</label>
            <input
              value={airportName}
              onChange={(e) => setAirportName(e.target.value)}
              placeholder="Dabolim Airport"
              required
            />
          </div>
          <div className="field">
            <label>City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Goa"
              required
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn btn-primary" type="submit" style={{ width: "100%" }}>
              Add Airport
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>2. Add Aircraft (Auto-Generates Seat Map)</h2>
        <form onSubmit={addAircraft} className="grid-3">
          <div className="field">
            <label>Registration No</label>
            <input
              value={regNo}
              onChange={(e) => setRegNo(e.target.value)}
              placeholder="VT-IND"
              required
            />
          </div>
          <div className="field">
            <label>Model</label>
            <input value={model} onChange={(e) => setModel(e.target.value)} required />
          </div>
          <div className="field">
            <label>Total Rows (x6 seats)</label>
            <input
              type="number"
              min="1"
              max="50"
              value={rows}
              onChange={(e) => setRows(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Business Rows</label>
            <input
              type="number"
              min="0"
              max="10"
              value={businessRows}
              onChange={(e) => setBusinessRows(e.target.value)}
              required
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn btn-primary" type="submit" style={{ width: "100%" }}>
              Add Aircraft
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>3. Create Flight Route</h2>
        <form onSubmit={addFlight} className="grid-3">
          <div className="field">
            <label>Flight Number</label>
            <input
              value={flightNo}
              onChange={(e) => setFlightNo(e.target.value)}
              placeholder="SB202"
              required
            />
          </div>
          <div className="field">
            <label>Origin</label>
            <select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {airports.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} - {a.city}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Destination</label>
            <select value={destId} onChange={(e) => setDestId(e.target.value)}>
              {airports.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} - {a.city}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn btn-primary" type="submit" style={{ width: "100%" }}>
              Create Route
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>4. Schedule Dated Flight Instance</h2>
        <form onSubmit={scheduleInstance} className="grid-3">
          <div className="field">
            <label>Flight Route</label>
            <select value={flightId} onChange={(e) => setFlightId(e.target.value)}>
              {flights.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.flightNumber} ({f.source.code} to {f.destination.code})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Aircraft</label>
            <select value={aircraftId} onChange={(e) => setAircraftId(e.target.value)}>
              {aircrafts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.registrationNo} ({a.capacity} seats)
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Base Fare (Rs.)</label>
            <input
              type="number"
              min="100"
              value={baseFare}
              onChange={(e) => setBaseFare(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Departure (IST)</label>
            <input
              type="datetime-local"
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Arrival (IST)</label>
            <input
              type="datetime-local"
              value={arrival}
              onChange={(e) => setArrival(e.target.value)}
              required
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn btn-primary" type="submit" style={{ width: "100%" }}>
              Schedule Flight
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}