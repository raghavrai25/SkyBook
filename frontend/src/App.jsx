import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plane,
  ArrowLeftRight,
  ShieldCheck,
  Lock,
  Clock,
  Sparkles,
  Ticket,
  Search,
  User,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Copy,
  Printer,
  RefreshCw,
  Layers,
  CreditCard,
  Calendar,
  ChevronLeft,
  X,
  Zap,
  ArrowRight,
  Building2,
  Compass,
  Check,
} from "lucide-react";
import { api } from "./api";

function parseJwt(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}

function formatTime(iso) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDuration(dep, arr) {
  if (!dep || !arr) return "";
  const mins = Math.max(0, Math.round((new Date(arr) - new Date(dep)) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

const STATUS_BADGE = {
  CONFIRMED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  HELD: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  CANCELLED: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  EXPIRED: "bg-slate-500/20 text-slate-400 border-slate-500/30",
};

export default function App() {
  // Auth state
  const [token, setToken] = useState(() => localStorage.getItem("skybook_token") || "");
  const [userName, setUserName] = useState(() => localStorage.getItem("skybook_name") || "");
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem("skybook_email") || "");
  const [userRole, setUserRole] = useState(() => localStorage.getItem("skybook_role") || "");
  const [authModal, setAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });

  // Navigation & Notifications
  const [tab, setTab] = useState("search");
  const [toast, setToast] = useState(null);

  // Airports & Search
  const [airports, setAirports] = useState([]);
  const [origin, setOrigin] = useState("DEL");
  const [destination, setDestination] = useState("BOM");
  const [date, setDate] = useState("2026-12-20");
  const [directFlights, setDirectFlights] = useState([]);
  const [connectingFlights, setConnectingFlights] = useState([]);
  const [searching, setSearching] = useState(false);

  // Seat Selection & Hold Checkout
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [passengers, setPassengers] = useState({});
  const [activeHold, setActiveHold] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  // My Bookings, Boarding Pass & Public PNR Lookup
  const [myBookings, setMyBookings] = useState([]);
  const [boardingPass, setBoardingPass] = useState(null);
  const [pnrInput, setPnrInput] = useState("SB22W8");
  const [pnrResult, setPnrResult] = useState(null);

  // Admin state
  const [adminFlights, setAdminFlights] = useState([]);
  const [newAirport, setNewAirport] = useState({ code: "", name: "", city: "", country: "India" });
  const [newAircraft, setNewAircraft] = useState({
    model: "Airbus A320neo",
    registrationNo: "VT-SB2",
    totalRows: 5,
    seatsPerRow: 6,
    businessRows: 1,
  });
  const [newRoute, setNewRoute] = useState({
    flightNumber: "SB205",
    sourceAirportId: 1,
    destinationAirportId: 3,
  });
  const [newSchedule, setNewSchedule] = useState({
    flightId: 1,
    aircraftId: 1,
    departure: "2026-12-25T09:00:00+05:30",
    arrival: "2026-12-25T11:30:00+05:30",
    baseFare: 4800,
  });

  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => {
    loadAirports();
    runSearch("DEL", "BOM", "2026-12-20");
  }, []);

  useEffect(() => {
    if (tab === "bookings" && token) loadMyBookings();
    if (tab === "admin" && token && userRole === "ADMIN") loadAdminFlights();
  }, [tab, token, userRole]);

  // Live 5-minute countdown synced with backend expiresAt
  useEffect(() => {
    if (!activeHold?.expiresAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(activeHold.expiresAt) - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0) {
        notify("Seat hold expired! Inventory automatically released.", "error");
        setActiveHold(null);
        if (selectedFlight) openSeatMap(selectedFlight);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeHold]);

  async function loadAirports() {
    try {
      const list = await api("/airports");
      setAirports(list);
    } catch {
      // Backend may still be booting
    }
  }

  async function runSearch(orig = origin, dest = destination, searchDate = date) {
    setSearching(true);
    setSelectedFlight(null);
    setActiveHold(null);
    try {
      const [direct, connecting] = await Promise.all([
        api(`/flights/search?origin=${orig}&destination=${dest}&date=${searchDate}`),
        api(`/flights/search-connecting?origin=${orig}&destination=${dest}&date=${searchDate}`).catch(() => []),
      ]);
      setDirectFlights(direct);
      setConnectingFlights(connecting);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSearching(false);
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setBusyAction(true);
    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      const payload =
        authMode === "login"
          ? { email: authForm.email, password: authForm.password }
          : { name: authForm.name, email: authForm.email, password: authForm.password };
      const res = await api(path, { method: "POST", body: payload });
      const jwt = res.token;
      const claims = parseJwt(jwt);
      const email = res.email || claims.sub || authForm.email;
      const name = res.name || email.split("@")[0];
      const role = String(res.role || claims.role || "PASSENGER").replace("ROLE_", "");

      setToken(jwt);
      setUserName(name);
      setUserEmail(email);
      setUserRole(role);
      localStorage.setItem("skybook_token", jwt);
      localStorage.setItem("skybook_name", name);
      localStorage.setItem("skybook_email", email);
      localStorage.setItem("skybook_role", role);
      setAuthModal(false);
      notify(`Welcome aboard, ${name}!`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  function logout() {
    setToken("");
    setUserName("");
    setUserEmail("");
    setUserRole("");
    localStorage.removeItem("skybook_token");
    localStorage.removeItem("skybook_name");
    localStorage.removeItem("skybook_email");
    localStorage.removeItem("skybook_role");
    setTab("search");
    notify("Signed out safely.");
  }

  async function openSeatMap(flight) {
    setSelectedFlight(flight);
    setSelectedSeatIds([]);
    setPassengers({});
    setActiveHold(null);
    try {
      const data = await api(`/flight-instances/${flight.id}/seats`);
      setSeats(data);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function toggleSeat(seat) {
    if (seat.status !== "AVAILABLE" || activeHold) return;
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.flightSeatId)) {
        return prev.filter((id) => id !== seat.flightSeatId);
      }
      if (prev.length >= 4) {
        notify("Maximum 4 seats allowed per booking.", "error");
        return prev;
      }
      setPassengers((p) => ({
        ...p,
        [seat.flightSeatId]: p[seat.flightSeatId] || {
          passengerName: prev.length === 0 && userName ? userName : "",
          age: 24,
        },
      }));
      return [...prev, seat.flightSeatId];
    });
  }

  const selectedSeatsList = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s.flightSeatId)),
    [seats, selectedSeatIds]
  );

  const selectedTotal = useMemo(
    () => selectedSeatsList.reduce((acc, s) => acc + Number(s.price || 0), 0),
    [selectedSeatsList]
  );

  async function handleHoldSeats(e) {
    e.preventDefault();
    if (!token) {
      setAuthModal(true);
      notify("Sign in first to lock seats with PESSIMISTIC_WRITE.", "error");
      return;
    }
    setBusyAction(true);
    try {
      const payload = {
        flightInstanceId: selectedFlight.id,
        seats: selectedSeatIds.map((id) => ({
          flightSeatId: id,
          passengerName: (passengers[id]?.passengerName || userName || "Passenger").trim(),
          age: Number(passengers[id]?.age || 25),
        })),
      };
      const holdRes = await api("/bookings/hold", { method: "POST", body: payload, token });
      setActiveHold(holdRes);
      setIdempotencyKey(`idem_${holdRes.bookingId}_${crypto.randomUUID().slice(0, 8)}`);
      notify("Row-level lock acquired! Complete payment within 5 minutes.");
      const refreshed = await api(`/flight-instances/${selectedFlight.id}/seats`);
      setSeats(refreshed);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  async function handlePayment(simulateSuccess = true) {
    if (!activeHold) return;
    setBusyAction(true);
    try {
      const payRes = await api("/payments/simulate", {
        method: "POST",
        token,
        body: {
          bookingId: activeHold.bookingId,
          idempotencyKey,
          simulateSuccess,
        },
      });
      if (!simulateSuccess || payRes.paymentStatus === "FAILED") {
        notify(`Payment FAILED (Txn: ${payRes.transactionId}). Hold still active — retry with a fresh key.`, "error");
        setIdempotencyKey(`idem_${activeHold.bookingId}_${crypto.randomUUID().slice(0, 8)}`);
        return;
      }
      const confirmed = await api(`/bookings/pnr/${payRes.pnr || activeHold.pnr}`);
      setActiveHold(null);
      setSelectedFlight(null);
      setBoardingPass(confirmed);
      notify(`Confirmed! PNR ${confirmed.pnr} • Txn ${payRes.transactionId}`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  async function loadMyBookings() {
    try {
      const list = await api("/bookings/me", { token });
      setMyBookings(list);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleCancelBooking(id) {
    setBusyAction(true);
    try {
      const res = await api(`/bookings/${id}/cancel`, { method: "POST", token });
      notify(`${res.message || "Booking cancelled"} • Refund: ₹${res.refundAmount}`);
      loadMyBookings();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  async function handlePnrLookup(e) {
    if (e) e.preventDefault();
    if (!pnrInput.trim()) return;
    setBusyAction(true);
    try {
      const res = await api(`/bookings/pnr/${pnrInput.trim().toUpperCase()}`);
      setPnrResult(res);
    } catch (err) {
      setPnrResult(null);
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  async function loadAdminFlights() {
    try {
      const list = await api("/admin/flights", { token });
      setAdminFlights(list);
    } catch {
      // ignore
    }
  }

  async function submitAdmin(path, body, successMsg, afterFn) {
    setBusyAction(true);
    try {
      await api(path, { method: "POST", body, token });
      notify(successMsg);
      if (afterFn) afterFn();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusyAction(false);
    }
  }

  const seatRows = useMemo(() => {
    const map = new Map();
    for (const s of seats) {
      const rowNum = s.seatNumber.replace(/[A-Z]/gi, "");
      if (!map.has(rowNum)) map.set(rowNum, []);
      map.get(rowNum).push(s);
    }
    return Array.from(map.entries());
  }, [seats]);

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secsDisplay = String(secondsLeft % 60).padStart(2, "0");
  const timerProgress = Math.min(100, (secondsLeft / 300) * 100);

  const navItems = [
    { id: "search", label: "Book Flights", icon: Compass },
    { id: "pnr", label: "PNR Lookup", icon: Ticket },
    ...(token ? [{ id: "bookings", label: "My Trips", icon: Layers }] : []),
    ...(userRole === "ADMIN" ? [{ id: "admin", label: "Flight Ops", icon: Zap }] : []),
  ];

  return (
    <div className="min-h-screen bg-radar-grid text-slate-100">
      {/* ================= STICKY GLASS NAVBAR ================= */}
      <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#040712]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              setTab("search");
              setSelectedFlight(null);
            }}
            className="group flex items-center gap-3 text-left"
          >
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 shadow-lg shadow-sky-500/25 transition-transform duration-300 group-hover:scale-105">
              <Plane className="h-5 w-5 -rotate-12 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-[var(--font-display)] text-xl font-extrabold tracking-tight text-white">
                  SkyBook
                </span>
                <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-sky-300">
                  v2.0
                </span>
              </div>
              <p className="font-mono text-[10px] tracking-wider text-slate-400">
                ATOMIC SEAT INVENTORY
              </p>
            </div>
          </button>

          {/* Animated Pill Nav */}
          <nav className="flex items-center gap-1 rounded-full border border-slate-800/90 bg-slate-900/75 p-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    active ? "text-white" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full border border-sky-400/35 bg-gradient-to-r from-sky-500/25 to-indigo-500/25 shadow-inner"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Auth Controls */}
          <div className="flex items-center gap-2.5">
            {token ? (
              <>
                <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3.5 py-1.5 sm:flex">
                  <User className="h-3.5 w-3.5 text-sky-400" />
                  <span className="font-mono text-xs text-slate-200">{userEmail}</span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      userRole === "ADMIN"
                        ? "border-amber-400/35 bg-amber-500/15 text-amber-300"
                        : "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {userRole}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => setAuthModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sign In / Demo Access
              </motion.button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 pb-20">
        <AnimatePresence mode="wait">
          {/* ================= TAB 1: SEARCH & BOOKING ================= */}
          {tab === "search" && (
            <motion.div
              key="tab-search"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              {/* Atmospheric Hero Banner */}
              <section className="relative mb-7 overflow-hidden rounded-3xl border border-sky-500/20 bg-gradient-to-br from-slate-900/95 via-[#0b132b]/90 to-slate-950/95 p-7 shadow-2xl shadow-black/60 md:p-9">
                {/* Animated Flight Path Graphic */}
                <svg
                  className="pointer-events-none absolute -top-6 -right-10 h-60 w-[560px] opacity-60"
                  viewBox="0 0 560 240"
                  fill="none"
                >
                  <path
                    d="M 40 205 Q 280 20 520 145"
                    stroke="url(#heroFlightGrad)"
                    strokeWidth="2"
                    strokeDasharray="6 6"
                  />
                  <motion.circle
                    r="5"
                    fill="#38bdf8"
                    initial={{ cx: 40, cy: 205 }}
                    animate={{
                      cx: [40, 280, 520],
                      cy: [205, 92, 145],
                    }}
                    transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <circle cx="40" cy="205" r="4.5" fill="#38bdf8" />
                  <circle cx="520" cy="145" r="4.5" fill="#f59e0b" />
                  <defs>
                    <linearGradient id="heroFlightGrad" x1="40" y1="205" x2="520" y2="145" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#38bdf8" />
                      <stop offset="0.5" stopColor="#818cf8" />
                      <stop offset="1" stopColor="#f59e0b" />
                    </linearGradient>
                  </defs>
                </svg>

                <div className="relative z-10">
                  <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-3.5 py-1 font-mono text-[11px] font-medium text-sky-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                    SPRING BOOT 4.2 • POSTGRESQL 18 ROW LOCKING • REAL-TIME ENGINE
                  </div>

                  <h1 className="max-w-3xl font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                    First-Class Flight Booking.{" "}
                    <span className="bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-300 bg-clip-text text-transparent">
                      Zero Double-Booking.
                    </span>
                  </h1>

                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
                    Search direct & 1-stop connecting itineraries, explore live aircraft cabins with dynamic seat pricing,
                    and experience atomic 5-minute pessimistic locking in real time.
                  </p>

                  {/* Floating Search Dock */}
                  <div className="mt-7 grid grid-cols-1 items-end gap-3 rounded-2xl border border-slate-800/90 bg-[#040712]/80 p-4 backdrop-blur-xl lg:grid-cols-[1fr_auto_1fr_0.85fr_auto]">
                    <div>
                      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        From (Origin)
                      </label>
                      <select
                        value={origin}
                        onChange={(e) => setOrigin(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2.5 text-sm font-medium text-white outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20"
                      >
                        {airports.length > 0 ? (
                          airports.map((a) => (
                            <option key={a.id} value={a.code}>
                              {a.code} — {a.city} ({a.name})
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="DEL">DEL — New Delhi</option>
                            <option value="BOM">BOM — Mumbai</option>
                            <option value="BLR">BLR — Bengaluru</option>
                          </>
                        )}
                      </select>
                    </div>

                    <motion.button
                      whileHover={{ rotate: 180 }}
                      whileTap={{ scale: 0.9 }}
                      transition={{ duration: 0.3 }}
                      type="button"
                      title="Swap Airports"
                      onClick={() => {
                        const prev = origin;
                        setOrigin(destination);
                        setDestination(prev);
                      }}
                      className="flex h-10 w-10 items-center justify-center justify-self-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300 transition hover:bg-sky-500/20"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </motion.button>

                    <div>
                      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        To (Destination)
                      </label>
                      <select
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2.5 text-sm font-medium text-white outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20"
                      >
                        {airports.length > 0 ? (
                          airports.map((a) => (
                            <option key={a.id} value={a.code}>
                              {a.code} — {a.city} ({a.name})
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="BOM">BOM — Mumbai</option>
                            <option value="DEL">DEL — New Delhi</option>
                            <option value="BLR">BLR — Bengaluru</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        Departure Date
                      </label>
                      <div className="relative">
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2.5 text-sm font-medium text-white outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20"
                        />
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      disabled={searching}
                      onClick={() => runSearch()}
                      className="inline-flex h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-6 text-sm font-semibold text-white shadow-lg shadow-sky-500/30 transition hover:brightness-110 disabled:opacity-50"
                    >
                      <Search className="h-4 w-4" />
                      {searching ? "Scanning..." : "Search Flights"}
                    </motion.button>
                  </div>

                  {/* Quick Demo Route Pills */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] tracking-wider text-slate-500">
                      TRY DEMO ROUTES:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOrigin("DEL");
                        setDestination("BOM");
                        setDate("2026-12-20");
                        runSearch("DEL", "BOM", "2026-12-20");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 font-mono text-xs text-slate-300 transition hover:border-sky-400/50 hover:bg-sky-500/10 hover:text-white"
                    >
                      <Zap className="h-3 w-3 text-sky-400" />
                      DEL → BOM (Direct • Dec 20)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrigin("DEL");
                        setDestination("BLR");
                        setDate("2026-12-20");
                        runSearch("DEL", "BLR", "2026-12-20");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 font-mono text-xs text-slate-300 transition hover:border-indigo-400/50 hover:bg-indigo-500/10 hover:text-white"
                    >
                      <ArrowLeftRight className="h-3 w-3 text-indigo-400" />
                      DEL → BLR (1-Stop via BOM • Dec 20)
                    </button>
                  </div>
                </div>
              </section>

              {/* Architecture Highlights Strip */}
              <section className="mb-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    icon: Lock,
                    color: "text-sky-400",
                    title: "PESSIMISTIC_WRITE",
                    desc: "Sorted SELECT FOR UPDATE locks verified via 10-thread JUnit concurrency test.",
                  },
                  {
                    icon: Clock,
                    color: "text-amber-400",
                    title: "5-MIN HOLD MACHINE",
                    desc: "AVAILABLE → HELD → BOOKED lifecycle with @Scheduled auto-release sweep.",
                  },
                  {
                    icon: ShieldCheck,
                    color: "text-emerald-400",
                    title: "IDEMPOTENT PAYMENTS",
                    desc: "Unique idempotencyKey prevents duplicate charges or duplicate PNRs on retry.",
                  },
                  {
                    icon: Sparkles,
                    color: "text-indigo-400",
                    title: "DYNAMIC FARE ENGINE",
                    desc: "Live cabin multipliers (Business 1.8x) + Window (+₹300) & Aisle (+₹150).",
                  },
                ].map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.title}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.06 }}
                      className="group rounded-2xl border border-slate-800/80 bg-slate-900/55 p-4 backdrop-blur-md transition hover:border-sky-500/35 hover:bg-slate-900/80"
                    >
                      <div className="mb-1.5 flex items-center gap-2">
                        <Icon className={`h-4 w-4 ${item.color}`} />
                        <span className="font-mono text-xs font-bold tracking-wide text-slate-200">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-400">{item.desc}</p>
                    </motion.div>
                  );
                })}
              </section>

              {/* ================= AIRCRAFT SEAT MAP OR FLIGHT LIST ================= */}
              {selectedFlight ? (
                <motion.section
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFlight(null);
                          setActiveHold(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Back to Flights
                      </button>
                      <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                        {selectedFlight.flightNumber}: {selectedFlight.origin} → {selectedFlight.destination}
                      </h2>
                      <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-400">
                        {formatDate(selectedFlight.departure)} • {formatTime(selectedFlight.departure)}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-400">
                      Base Fare: <strong className="text-white">₹{selectedFlight.baseFare}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                    {/* Realistic Aircraft Fuselage */}
                    <div className="relative rounded-t-[130px] rounded-b-3xl border border-sky-500/25 bg-gradient-to-b from-slate-900/95 to-[#060a18] px-5 pt-8 pb-7 shadow-[inset_0_16px_48px_rgba(56,189,248,0.08)] sm:px-8">
                      {/* Cockpit Windshield */}
                      <div className="mx-auto mb-6 flex h-10 w-36 items-center justify-center rounded-t-full rounded-b-xl border border-sky-400/35 bg-gradient-to-b from-sky-500/25 to-slate-900/50 font-mono text-[10px] font-bold tracking-[0.2em] text-sky-200">
                        FLIGHT DECK
                      </div>

                      {/* Legend */}
                      <div className="mb-6 flex flex-wrap justify-center gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded border border-amber-400/60 bg-amber-500/20" />
                          Business (1.8x)
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded border border-slate-600 bg-slate-900" />
                          Economy
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded bg-emerald-500" />
                          Selected
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded border border-amber-500/50 bg-amber-500/25" />
                          Held
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-3.5 w-3.5 rounded bg-slate-800/80" />
                          Booked
                        </span>
                      </div>

                      {/* Column Labels */}
                      <div className="mb-2 grid grid-cols-[1fr_1fr_1fr_32px_1fr_1fr_1fr] gap-2 text-center font-mono text-[10px] font-semibold text-slate-500">
                        <span>A (W)</span>
                        <span>B (M)</span>
                        <span>C (A)</span>
                        <span />
                        <span>D (A)</span>
                        <span>E (M)</span>
                        <span>F (W)</span>
                      </div>

                      {seatRows.map(([rowNum, rowSeats], idx) => {
                        const isBiz = rowSeats[0]?.travelClass === "BUSINESS";
                        const prevIsBiz = idx > 0 && seatRows[idx - 1][1][0]?.travelClass === "BUSINESS";
                        return (
                          <div key={rowNum}>
                            {idx === 0 && isBiz && (
                              <div className="my-3 rounded-lg border border-amber-400/30 bg-amber-500/10 py-1.5 text-center font-mono text-[10px] font-bold tracking-[0.18em] text-amber-300 uppercase">
                                ✦ Business Class Cabin ✦
                              </div>
                            )}
                            {!isBiz && (idx === 0 || prevIsBiz) && (
                              <div className="my-3 rounded-lg border border-sky-400/25 bg-sky-500/10 py-1.5 text-center font-mono text-[10px] font-bold tracking-[0.18em] text-sky-300 uppercase">
                                Economy Cabin
                              </div>
                            )}
                            <div className="mb-2 grid grid-cols-[1fr_1fr_1fr_32px_1fr_1fr_1fr] items-center gap-2">
                              {rowSeats.slice(0, 3).map((s) => (
                                <SeatTile
                                  key={s.flightSeatId}
                                  seat={s}
                                  isBiz={isBiz}
                                  isSelected={selectedSeatIds.includes(s.flightSeatId)}
                                  locked={Boolean(activeHold)}
                                  onClick={() => toggleSeat(s)}
                                />
                              ))}
                              <div className="text-center font-mono text-xs font-bold text-slate-500">
                                {rowNum}
                              </div>
                              {rowSeats.slice(3, 6).map((s) => (
                                <SeatTile
                                  key={s.flightSeatId}
                                  seat={s}
                                  isBiz={isBiz}
                                  isSelected={selectedSeatIds.includes(s.flightSeatId)}
                                  locked={Boolean(activeHold)}
                                  onClick={() => toggleSeat(s)}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Right: Passenger Manifest & Live Hold Checkout */}
                    <div className="sticky top-24 rounded-3xl border border-slate-800/90 bg-slate-900/70 p-6 backdrop-blur-xl">
                      {activeHold ? (
                        <div className="space-y-5">
                          {/* Live Hold Timer Banner */}
                          <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/15 to-rose-500/10 p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-amber-300">
                                  <Lock className="h-3.5 w-3.5" />
                                  ROW LOCK ACTIVE
                                </div>
                                <div className="mt-0.5 text-sm text-slate-200">
                                  PNR:{" "}
                                  <span className="font-mono font-bold text-white">{activeHold.pnr}</span>
                                </div>
                              </div>
                              <div className="font-mono text-3xl font-extrabold text-amber-300">
                                {minsDisplay}:{secsDisplay}
                              </div>
                            </div>
                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-900/90">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-1000"
                                style={{ width: `${timerProgress}%` }}
                              />
                            </div>
                            <p className="mt-2 text-[11px] text-amber-200/80">
                              Protected by PostgreSQL `PESSIMISTIC_WRITE`. Auto-releases at 00:00.
                            </p>
                          </div>

                          {/* Live Idempotency Key Display */}
                          <div>
                            <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                              Idempotency Protection Key
                            </label>
                            <div className="rounded-xl border border-sky-500/30 bg-slate-950/90 px-3.5 py-2.5 font-mono text-xs text-sky-300">
                              {idempotencyKey}
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-y border-slate-800 py-4">
                            <span className="text-sm text-slate-400">Total Payable</span>
                            <span className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                              ₹{activeHold.totalAmount}
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            <motion.button
                              whileHover={{ scale: 1.01 }}
                              whileTap={{ scale: 0.98 }}
                              type="button"
                              disabled={busyAction}
                              onClick={() => handlePayment(true)}
                              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-110 disabled:opacity-50"
                            >
                              <CreditCard className="h-4 w-4" />
                              {busyAction
                                ? "Processing Atomic Payment..."
                                : `Confirm & Pay ₹${activeHold.totalAmount}`}
                            </motion.button>

                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handlePayment(false)}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <AlertCircle className="h-3.5 w-3.5" />
                              Demo Failed Payment (Test Rollback Safety)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleHoldSeats} className="space-y-4">
                          <div>
                            <h3 className="font-[var(--font-display)] text-lg font-bold text-white">
                              Cabin Selection & Travelers
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-400">
                              Select up to 4 seats on the fuselage map to inspect dynamic fares.
                            </p>
                          </div>

                          {selectedSeatsList.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-700/80 bg-slate-950/50 px-4 py-10 text-center text-xs text-slate-500">
                              Tap any available seat on the aircraft map to begin.
                            </div>
                          ) : (
                            <>
                              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                                {selectedSeatsList.map((s) => (
                                  <div
                                    key={s.flightSeatId}
                                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-3"
                                  >
                                    <div className="mb-2 flex items-center justify-between text-xs">
                                      <span className="font-mono font-bold text-sky-300">
                                        Seat {s.seatNumber} • {s.travelClass} ({s.seatType})
                                      </span>
                                      <span className="font-mono font-bold text-white">₹{s.price}</span>
                                    </div>
                                    <div className="grid grid-cols-[1fr_76px] gap-2">
                                      <input
                                        required
                                        placeholder="Passenger Full Name"
                                        value={passengers[s.flightSeatId]?.passengerName || ""}
                                        onChange={(e) =>
                                          setPassengers((p) => ({
                                            ...p,
                                            [s.flightSeatId]: {
                                              ...p[s.flightSeatId],
                                              passengerName: e.target.value,
                                            },
                                          }))
                                        }
                                        className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                                      />
                                      <input
                                        type="number"
                                        min="1"
                                        max="119"
                                        required
                                        placeholder="Age"
                                        value={passengers[s.flightSeatId]?.age || 25}
                                        onChange={(e) =>
                                          setPassengers((p) => ({
                                            ...p,
                                            [s.flightSeatId]: {
                                              ...p[s.flightSeatId],
                                              age: e.target.value,
                                            },
                                          }))
                                        }
                                        className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-sky-400"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="flex items-center justify-between border-t border-slate-800 pt-4">
                                <span className="text-sm text-slate-400">
                                  Total ({selectedSeatsList.length}{" "}
                                  {selectedSeatsList.length === 1 ? "seat" : "seats"})
                                </span>
                                <span className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                                  ₹{selectedTotal.toFixed(2)}
                                </span>
                              </div>

                              <motion.button
                                whileHover={{ scale: 1.01 }}
                                whileTap={{ scale: 0.98 }}
                                type="submit"
                                disabled={busyAction}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110 disabled:opacity-50"
                              >
                                <Lock className="h-4 w-4" />
                                {busyAction ? "Acquiring Row Lock..." : "Lock Seats for 5 Minutes"}
                              </motion.button>
                            </>
                          )}
                        </form>
                      )}
                    </div>
                  </div>
                </motion.section>
              ) : (
                /* ================= FLIGHT SEARCH RESULTS ================= */
                <div className="space-y-8">
                  <section>
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                        Direct Flights ({origin} → {destination})
                      </h2>
                      <span className="font-mono text-xs text-slate-400">
                        {directFlights.length} flight{directFlights.length === 1 ? "" : "s"} found
                      </span>
                    </div>

                    {directFlights.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
                        No direct flights scheduled on <span className="font-mono text-slate-200">{date}</span>.
                        Check 1-stop connecting options below or try{" "}
                        <strong className="text-sky-400">DEL → BOM (2026-12-20)</strong>.
                      </div>
                    ) : (
                      <div className="grid gap-4">
                        {directFlights.map((f, idx) => (
                          <motion.div
                            key={f.id}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05 }}
                            className="group grid grid-cols-1 items-center gap-5 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 backdrop-blur-md transition hover:border-sky-400/45 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-sky-500/10 md:grid-cols-[1fr_2fr_1fr]"
                          >
                            <div>
                              <div className="font-mono text-lg font-bold text-white">{f.flightNumber}</div>
                              <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                                {f.aircraftRegistration || f.registrationNo || "A320neo"} • NON-STOP
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-4">
                              <div>
                                <div className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                                  {f.origin}
                                </div>
                                <div className="font-mono text-xs text-slate-400">{formatTime(f.departure)}</div>
                              </div>

                              <div className="flex flex-1 flex-col items-center gap-1">
                                <span className="font-mono text-[11px] text-slate-400">
                                  {formatDuration(f.departure, f.arrival)}
                                </span>
                                <div className="relative flex w-full items-center justify-center">
                                  <div className="h-[2px] w-full bg-gradient-to-r from-sky-500/20 via-sky-400 to-indigo-500/20" />
                                  <Plane className="absolute h-4 w-4 text-sky-400" />
                                </div>
                                <span className="font-mono text-[10px] font-semibold tracking-wider text-sky-400">
                                  DIRECT
                                </span>
                              </div>

                              <div className="text-right">
                                <div className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                                  {f.destination}
                                </div>
                                <div className="font-mono text-xs text-slate-400">{formatTime(f.arrival)}</div>
                              </div>
                            </div>

                            <div className="flex flex-row items-center justify-between gap-3 md:flex-col md:items-end">
                              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                                {f.availableSeats} seats left
                              </span>
                              <div className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                                ₹{f.baseFare}
                              </div>
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                type="button"
                                onClick={() => openSeatMap(f)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/25 transition hover:brightness-110"
                              >
                                Select Seats
                                <ArrowRight className="h-3.5 w-3.5" />
                              </motion.button>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 1-Stop Connecting Flights */}
                  {connectingFlights.length > 0 && (
                    <section>
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="font-[var(--font-display)] text-xl font-bold text-white">
                          1-Stop Connecting Itineraries ({origin} → Hub → {destination})
                        </h2>
                        <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                          SMART GRAPH SEARCH
                        </span>
                      </div>

                      <div className="grid gap-5">
                        {connectingFlights.map((c, idx) => (
                          <div
                            key={idx}
                            className="space-y-3 rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-slate-900/90 to-indigo-950/35 p-5 shadow-xl"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-indigo-300">
                                1-STOP VIA {c.leg1.destination} • {c.leg1.flightNumber} + {c.leg2.flightNumber}
                              </span>
                              <span className="font-[var(--font-display)] text-xl font-extrabold text-white">
                                Combined Base: ₹{c.totalBaseFare}
                              </span>
                            </div>

                            {[
                              { label: "LEG 1", leg: c.leg1 },
                              { label: "LEG 2", leg: c.leg2 },
                            ].map(({ label, leg }, legIdx) => (
                              <div key={label}>
                                {legIdx === 1 && (
                                  <div className="mb-3 flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-amber-500/10 py-2 font-mono text-xs font-medium text-amber-300">
                                    <Clock className="h-3.5 w-3.5" />
                                    {Math.floor(c.layoverMinutes / 60)}h {c.layoverMinutes % 60}m Connection Layover at{" "}
                                    {c.leg1.destination}
                                  </div>
                                )}
                                <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 md:grid-cols-[0.8fr_2fr_1fr]">
                                  <div>
                                    <div className="font-mono text-base font-bold text-white">{leg.flightNumber}</div>
                                    <span className="font-mono text-[10px] text-slate-400">{label}</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <div className="font-[var(--font-display)] text-xl font-bold text-white">
                                        {leg.origin}
                                      </div>
                                      <div className="font-mono text-xs text-slate-400">
                                        {formatTime(leg.departure)}
                                      </div>
                                    </div>
                                    <div className="relative flex flex-1 items-center justify-center">
                                      <div className="h-[2px] w-full bg-slate-700" />
                                      <Plane className="absolute h-3.5 w-3.5 text-sky-400" />
                                    </div>
                                    <div className="text-right">
                                      <div className="font-[var(--font-display)] text-xl font-bold text-white">
                                        {leg.destination}
                                      </div>
                                      <div className="font-mono text-xs text-slate-400">
                                        {formatTime(leg.arrival)}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-end gap-3">
                                    <span className="font-mono text-xs text-emerald-400">
                                      {leg.availableSeats} left
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => openSeatMap(leg)}
                                      className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
                                    >
                                      Book {label} (₹{leg.baseFare})
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* ================= TAB 2: PUBLIC PNR LOOKUP ================= */}
          {tab === "pnr" && (
            <motion.div
              key="tab-pnr"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <div className="rounded-3xl border border-slate-800/90 bg-slate-900/70 p-7 backdrop-blur-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-sky-300">
                  <Ticket className="h-3.5 w-3.5" />
                  PUBLIC ENDPOINT • ZERO AUTH REQUIRED
                </span>
                <h2 className="mt-3 font-[var(--font-display)] text-2xl font-extrabold text-white">
                  Retrieve E-Ticket & Boarding Pass
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Enter any 6-character PNR code to inspect live reservation status and generate a digital boarding pass.
                </p>

                <form onSubmit={handlePnrLookup} className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <input
                    value={pnrInput}
                    onChange={(e) => setPnrInput(e.target.value)}
                    placeholder="Enter PNR (e.g. SB22W8)"
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-3 font-mono text-sm font-bold tracking-[0.18em] text-white uppercase outline-none focus:border-sky-400"
                  />
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/25"
                  >
                    <Search className="h-4 w-4" />
                    {busyAction ? "Fetching..." : "Lookup PNR"}
                  </motion.button>
                </form>
              </div>

              {pnrResult && (
                <BoardingPassCard
                  booking={pnrResult}
                  onCopy={() => {
                    navigator.clipboard.writeText(pnrResult.pnr);
                    notify(`Copied PNR ${pnrResult.pnr}`);
                  }}
                />
              )}
            </motion.div>
          )}

          {/* ================= TAB 3: MY BOOKINGS ================= */}
          {tab === "bookings" && (
            <motion.div
              key="tab-bookings"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--font-display)] text-2xl font-bold text-white">
                  My Trips & Boarding Passes
                </h2>
                <button
                  type="button"
                  onClick={loadMyBookings}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>

              {myBookings.length === 0 ? (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
                  No reservations yet. Switch to <strong className="text-sky-400">Book Flights</strong> to lock your first seat!
                </div>
              ) : (
                <div className="grid gap-4">
                  {myBookings.map((b) => (
                    <div
                      key={b.bookingId}
                      className="grid grid-cols-1 items-center gap-5 rounded-2xl border border-slate-800/80 bg-slate-900/65 p-5 md:grid-cols-[1.1fr_1.8fr_1.1fr]"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-lg font-extrabold text-amber-300">{b.pnr}</span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              STATUS_BADGE[b.status] || STATUS_BADGE.EXPIRED
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xs text-slate-400">
                          {b.flightNumber} • Seats: {(b.seatNumbers || []).join(", ")}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                            {b.origin}
                          </div>
                          <div className="font-mono text-xs text-slate-400">{formatDate(b.departure)}</div>
                        </div>
                        <div className="flex flex-1 flex-col items-center gap-1">
                          <Plane className="h-4 w-4 text-sky-400" />
                          <span className="font-mono text-xs text-slate-400">{formatTime(b.departure)}</span>
                        </div>
                        <div className="text-right">
                          <div className="font-[var(--font-display)] text-2xl font-extrabold text-white">
                            {b.destination}
                          </div>
                          <div className="font-mono text-xs font-semibold text-white">₹{b.totalAmount}</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setBoardingPass(b)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          Boarding Pass
                        </button>
                        {["CONFIRMED", "HELD"].includes(b.status) && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleCancelBooking(b.bookingId)}
                            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ================= TAB 4: ADMIN FLIGHT OPS ================= */}
          {tab === "admin" && userRole === "ADMIN" && (
            <motion.div
              key="tab-admin"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Zap className="h-5 w-5 text-amber-400" />
                  <h2 className="font-[var(--font-display)] text-2xl font-bold text-white">
                    Airline Operations & Fleet Control
                  </h2>
                </div>
                <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono text-xs font-bold text-amber-300">
                  ROLE_ADMIN
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* 1. Register Airport */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdmin("/airports", newAirport, `Airport ${newAirport.code} registered!`, loadAirports);
                  }}
                  className="space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-6"
                >
                  <div className="flex items-center gap-2 font-[var(--font-display)] text-base font-bold text-white">
                    <Building2 className="h-4 w-4 text-sky-400" />
                    1. Register Airport
                  </div>
                  <input
                    required
                    maxLength={3}
                    placeholder="IATA Code (e.g. HYD)"
                    value={newAirport.code}
                    onChange={(e) => setNewAirport({ ...newAirport, code: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-sky-400"
                  />
                  <input
                    required
                    placeholder="Airport Name (e.g. Rajiv Gandhi Intl)"
                    value={newAirport.name}
                    onChange={(e) => setNewAirport({ ...newAirport, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      required
                      placeholder="City"
                      value={newAirport.city}
                      onChange={(e) => setNewAirport({ ...newAirport, city: e.target.value })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                    />
                    <input
                      required
                      placeholder="Country"
                      value={newAirport.country}
                      onChange={(e) => setNewAirport({ ...newAirport, country: e.target.value })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                    />
                  </div>
                  <button
                    disabled={busyAction}
                    className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-2.5 text-xs font-semibold text-white"
                  >
                    Add Airport
                  </button>
                </form>

                {/* 2. Register Aircraft */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdmin("/admin/aircraft", newAircraft, `Aircraft ${newAircraft.registrationNo} added!`);
                  }}
                  className="space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-6"
                >
                  <div className="flex items-center gap-2 font-[var(--font-display)] text-base font-bold text-white">
                    <Plane className="h-4 w-4 text-sky-400" />
                    2. Register Aircraft (Auto Seat Layout)
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      required
                      placeholder="Model"
                      value={newAircraft.model}
                      onChange={(e) => setNewAircraft({ ...newAircraft, model: e.target.value })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                    />
                    <input
                      required
                      placeholder="Reg No (VT-SB2)"
                      value={newAircraft.registrationNo}
                      onChange={(e) =>
                        setNewAircraft({ ...newAircraft, registrationNo: e.target.value.toUpperCase() })
                      }
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: "Total Rows", key: "totalRows" },
                      { label: "Seats / Row", key: "seatsPerRow" },
                      { label: "Business Rows", key: "businessRows" },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className="mb-1 block font-mono text-[10px] uppercase text-slate-400">
                          {f.label}
                        </label>
                        <input
                          type="number"
                          value={newAircraft[f.key]}
                          onChange={(e) =>
                            setNewAircraft({ ...newAircraft, [f.key]: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    disabled={busyAction}
                    className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-2.5 text-xs font-semibold text-white"
                  >
                    Create Aircraft & Seat Template
                  </button>
                </form>

                {/* 3. Create Route */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdmin("/admin/flights", newRoute, `Route ${newRoute.flightNumber} created!`, loadAdminFlights);
                  }}
                  className="space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-6"
                >
                  <div className="flex items-center gap-2 font-[var(--font-display)] text-base font-bold text-white">
                    <Compass className="h-4 w-4 text-sky-400" />
                    3. Create Flight Route
                  </div>
                  <input
                    required
                    placeholder="Flight Number (e.g. SB205)"
                    value={newRoute.flightNumber}
                    onChange={(e) => setNewRoute({ ...newRoute, flightNumber: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-sky-400"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newRoute.sourceAirportId}
                      onChange={(e) => setNewRoute({ ...newRoute, sourceAirportId: Number(e.target.value) })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white"
                    >
                      {airports.map((a) => (
                        <option key={a.id} value={a.id}>
                          From: {a.code} ({a.city})
                        </option>
                      ))}
                    </select>
                    <select
                      value={newRoute.destinationAirportId}
                      onChange={(e) => setNewRoute({ ...newRoute, destinationAirportId: Number(e.target.value) })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white"
                    >
                      {airports.map((a) => (
                        <option key={a.id} value={a.id}>
                          To: {a.code} ({a.city})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    disabled={busyAction}
                    className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-2.5 text-xs font-semibold text-white"
                  >
                    Create Route
                  </button>
                </form>

                {/* 4. Schedule Flight Instance */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdmin(
                      "/admin/flight-instances",
                      newSchedule,
                      "Flight scheduled & live seat inventory initialized!"
                    );
                  }}
                  className="space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-6"
                >
                  <div className="flex items-center gap-2 font-[var(--font-display)] text-base font-bold text-white">
                    <Calendar className="h-4 w-4 text-amber-400" />
                    4. Schedule Dated Flight Instance
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newSchedule.flightId}
                      onChange={(e) => setNewSchedule({ ...newSchedule, flightId: Number(e.target.value) })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white"
                    >
                      {adminFlights.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.flightNumber} ({f.source?.code} → {f.destination?.code})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      placeholder="Base Fare (₹)"
                      value={newSchedule.baseFare}
                      onChange={(e) => setNewSchedule({ ...newSchedule, baseFare: Number(e.target.value) })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      value={newSchedule.departure}
                      onChange={(e) => setNewSchedule({ ...newSchedule, departure: e.target.value })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white"
                    />
                    <input
                      value={newSchedule.arrival}
                      onChange={(e) => setNewSchedule({ ...newSchedule, arrival: e.target.value })}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white"
                    />
                  </div>
                  <button
                    disabled={busyAction}
                    className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-bold text-slate-950"
                  >
                    Publish Flight to Search
                  </button>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ================= AUTH MODAL (WITH 1-CLICK DEMO CREDENTIALS) ================= */}
      <AnimatePresence>
        {authModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAuthModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-sky-500/30 bg-[#080d1e] p-7 shadow-2xl"
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-[var(--font-display)] text-xl font-bold text-white">
                  {authMode === "login" ? "Sign In to SkyBook" : "Create Passenger Account"}
                </h3>
                <button
                  type="button"
                  onClick={() => setAuthModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {authMode === "login" && (
                <div className="mb-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setAuthForm({ ...authForm, email: "raghav@skybook.in", password: "password123" })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <User className="h-3 w-3" />
                    Fill Passenger Demo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAuthForm({ ...authForm, email: "admin@skybook.in", password: "admin123" })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                  >
                    <Zap className="h-3 w-3" />
                    Fill Admin Demo
                  </button>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {authMode === "register" && (
                  <input
                    required
                    placeholder="Full Name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-sky-400"
                  />
                )}
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-sky-400"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6 chars)"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={busyAction}
                  className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/25"
                >
                  {busyAction ? "Authenticating..." : authMode === "login" ? "Sign In →" : "Register Account →"}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-400">
                {authMode === "login" ? (
                  <>
                    New traveler?{" "}
                    <button
                      type="button"
                      onClick={() => setAuthMode("register")}
                      className="font-semibold text-sky-400 hover:underline"
                    >
                      Create account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => setAuthMode("login")}
                      className="font-semibold text-sky-400 hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= BOARDING PASS MODAL ================= */}
      <AnimatePresence>
        {boardingPass && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBoardingPass(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg"
            >
              <BoardingPassCard
                booking={boardingPass}
                onClose={() => setBoardingPass(null)}
                onCopy={() => {
                  navigator.clipboard.writeText(boardingPass.pnr);
                  notify(`Copied PNR ${boardingPass.pnr}`);
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= TOAST NOTIFICATION ================= */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className={`fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl ${
              toast.type === "error"
                ? "border-rose-400/40 bg-rose-950/90 text-rose-100"
                : "border-emerald-400/40 bg-emerald-950/90 text-emerald-100"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SeatTile({ seat, isBiz, isSelected, locked, onClick }) {
  const unavailable = seat.status !== "AVAILABLE" || locked;
  let style =
    "border-slate-700/80 bg-slate-900/90 text-slate-100 hover:border-sky-400 hover:shadow-[0_0_14px_rgba(56,189,248,0.28)]";
  if (isBiz && seat.status === "AVAILABLE") {
    style =
      "border-amber-400/45 bg-amber-500/10 text-amber-100 hover:border-amber-300 hover:shadow-[0_0_14px_rgba(245,158,11,0.3)]";
  }
  if (isSelected) {
    style =
      "border-emerald-300 bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.5)]";
  } else if (seat.status === "HELD") {
    style = "border-amber-500/40 bg-amber-500/20 text-amber-300 cursor-not-allowed";
  } else if (seat.status === "BOOKED") {
    style = "border-slate-800 bg-slate-900/40 text-slate-600 line-through cursor-not-allowed";
  }

  return (
    <motion.button
      whileHover={unavailable ? {} : { scale: 1.07, y: -2 }}
      whileTap={unavailable ? {} : { scale: 0.94 }}
      type="button"
      disabled={unavailable}
      onClick={onClick}
      title={`${seat.seatNumber} • ${seat.travelClass} ${seat.seatType} • ₹${seat.price}`}
      className={`flex flex-col items-center justify-center rounded-t-xl rounded-b-md border py-2 transition ${style}`}
    >
      <span className="font-mono text-xs font-bold">{seat.seatNumber}</span>
      <span className="font-mono text-[9px] opacity-85">₹{Math.round(seat.price)}</span>
    </motion.button>
  );
}

function BoardingPassCard({ booking, onClose, onCopy }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="printable-pass overflow-hidden rounded-3xl border border-sky-400/35 bg-gradient-to-br from-slate-900 to-[#0a1026] shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Plane className="h-5 w-5 -rotate-12 text-white" />
          </div>
          <div>
            <div className="font-[var(--font-display)] text-sm font-extrabold tracking-wider text-white">
              SKYBOOK AIRLINES
            </div>
            <div className="font-mono text-[10px] tracking-widest text-sky-100/90">
              ELECTRONIC BOARDING PASS
            </div>
          </div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase backdrop-blur-sm ${
            STATUS_BADGE[booking.status] || STATUS_BADGE.EXPIRED
          }`}
        >
          {booking.status}
        </span>
      </div>

      {/* Body */}
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-[var(--font-display)] text-4xl font-extrabold tracking-tight text-white">
              {booking.origin}
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-400">{formatDate(booking.departure)}</div>
          </div>

          <div className="flex flex-col items-center gap-1 text-sky-400">
            <Plane className="h-6 w-6" />
            <span className="font-mono text-xs font-bold">{booking.flightNumber}</span>
          </div>

          <div className="text-right">
            <div className="font-[var(--font-display)] text-4xl font-extrabold tracking-tight text-white">
              {booking.destination}
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-400">{formatTime(booking.departure)}</div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-4 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">PNR Code</div>
            <div className="mt-0.5 font-mono text-lg font-extrabold text-amber-300">{booking.pnr}</div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Seats</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-300">
              {(booking.seatNumbers || []).join(", ") || "—"}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Total Paid</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-white">₹{booking.totalAmount}</div>
          </div>
        </div>

        {/* Perforation Divider */}
        <div className="relative -mx-6 my-6 border-t-2 border-dashed border-slate-700/70">
          <span className="absolute -top-3 -left-3 h-6 w-6 rounded-full border border-sky-400/25 bg-[#040712]" />
          <span className="absolute -top-3 -right-3 h-6 w-6 rounded-full border border-sky-400/25 bg-[#040712]" />
        </div>

        <div className="boarding-barcode rounded-md" />
        <div className="mt-2 text-center font-mono text-[10px] tracking-[0.22em] text-slate-500">
          SKY-{booking.pnr}-{booking.flightNumber}-ATOMIC-VERIFIED
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {onCopy && (
            <button
              type="button"
              onClick={() => {
                onCopy();
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied!" : "Copy PNR"}
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}