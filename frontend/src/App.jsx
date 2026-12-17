import { useEffect, useMemo, useRef, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
  useSearchParams,
  useParams,
  useLocation,
} from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plane,
  ArrowLeftRight,
  Search,
  Ticket,
  LogOut,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  ShieldCheck,
  Briefcase,
  UtensilsCrossed,
  Zap,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Lock,
  CreditCard,
  CloudSun,
  X,
  RefreshCw,
  Calendar,
  Building2,
  Compass,
  ArrowUpRight,
  Users,
  Armchair,
  Eye,
  Crosshair,
  Layers,
  Copy,
  Check,
  Luggage,
  FlaskConical,
  Radio,
} from "lucide-react";
import { api, getSeatStreamUrl } from "./api";
import AviationCanvas from "./components/AviationCanvas";
import PointerHud from "./components/PointerHud";
import ThemeToggle from "./components/ThemeToggle";
import IndiaRouteMap from "./components/IndiaRouteMap";
import BoardingPass from "./components/BoardingPass";
import EngineeringLabPage from "./components/EngineeringLabPage";

const GLASS_CARD =
  "rounded-3xl border border-slate-200/85 bg-white/78 shadow-xs backdrop-blur-xl dark:border-zinc-800/90 dark:bg-[#111216]/74";
const GLASS_SUBCARD =
  "rounded-2xl border border-slate-200/80 bg-white/72 backdrop-blur-md dark:border-zinc-800/85 dark:bg-zinc-900/55";

function parseJwt(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function defaultSearchDate() {
  return addDaysIso(todayIso(), 1);
}

function formatTime(iso) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatShortDate(isoOrDate) {
  if (!isoOrDate) return "";
  const d = isoOrDate.length === 10 ? new Date(`${isoOrDate}T00:00:00`) : new Date(isoOrDate);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function formatInr(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString("en-IN")}`;
}

function getDurationMins(dep, arr) {
  if (!dep || !arr) return 0;
  return Math.max(0, Math.round((new Date(arr) - new Date(dep)) / 60000));
}

function formatDuration(mins) {
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function getDepartureBucket(iso) {
  const hr = new Date(iso).getHours();
  if (hr < 12) return "morning";
  if (hr < 17) return "afternoon";
  return "evening";
}

const FARE_FAMILIES = [
  {
    id: "SAVER",
    name: "Sky Saver",
    extra: 0,
    baggage: "15 kg check-in · 7 kg cabin",
    cancel: "Standard cancellation fee",
  },
  {
    id: "FLEX",
    name: "Sky Flex",
    extra: 699,
    baggage: "20 kg check-in · Free date change",
    cancel: "80% instant refund before 24h",
  },
];

const JOURNEY_ADDONS = [
  { id: "MEAL_VEG", label: "Chef Veg Meal", price: 350, icon: UtensilsCrossed },
  { id: "BAG_10", label: "+10kg Extra Bag", price: 900, icon: Briefcase },
  { id: "PRIORITY", label: "Priority Boarding", price: 400, icon: Zap },
];

const CURATED_DESTINATIONS = [
  {
    code: "BOM",
    origin: "DEL",
    city: "Mumbai",
    subtitle: "Chhatrapati Shivaji Maharaj Intl",
    tag: "Most frequent",
    duration: "2h 10m",
    span: "md:col-span-2",
  },
  {
    code: "GOI",
    origin: "DEL",
    city: "Goa",
    subtitle: "Dabolim Airport",
    tag: "Coastal",
    duration: "2h 30m",
    span: "",
  },
  {
    code: "BLR",
    origin: "BOM",
    city: "Bengaluru",
    subtitle: "Kempegowda Intl",
    tag: "Tech hub",
    duration: "1h 45m",
    span: "",
  },
  {
    code: "HYD",
    origin: "DEL",
    city: "Hyderabad",
    subtitle: "Rajiv Gandhi Intl",
    tag: "Deccan",
    duration: "2h 15m",
    span: "",
  },
  {
    code: "CCU",
    origin: "DEL",
    city: "Kolkata",
    subtitle: "Netaji Subhas Chandra Bose Intl",
    tag: "East",
    duration: "2h 20m",
    span: "",
  },
];

export default function App() {
  return (
    <BrowserRouter>
      <SkyBookShell />
    </BrowserRouter>
  );
}

/* ==================== PROFILE ICON DROPDOWN ==================== */
function ProfileDropdown({
  userName,
  userEmail,
  userRole,
  ambientBg,
  toggleAmbientBg,
  hudPointer,
  toggleHudPointer,
  onLogout,
  notify,
}) {
  const [open, setOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const menuRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const displayName = userName || userEmail?.split("@")[0] || "Traveler";
  const initial = displayName.trim().charAt(0).toUpperCase() || "U";

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const copyEmail = () => {
    if (!userEmail) return;
    navigator.clipboard.writeText(userEmail);
    setCopiedEmail(true);
    notify("Copied account email");
    setTimeout(() => setCopiedEmail(false), 1600);
  };

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 py-1 pr-2.5 pl-1 text-xs font-medium text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-100 dark:hover:border-zinc-700"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950">
          {initial}
        </span>
        <span className="hidden max-w-[100px] truncate sm:inline">{displayName}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 dark:text-zinc-500 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            role="menu"
            className="absolute right-0 mt-2.5 w-72 origin-top-right overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-2 shadow-2xl shadow-slate-900/10 backdrop-blur-xl dark:border-zinc-800 dark:bg-[#111216]/95 dark:shadow-black/60"
          >
            <div className="flex items-center gap-3 rounded-xl bg-slate-50/90 p-3 dark:bg-zinc-900/80">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-zinc-950">
                {initial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {displayName}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      userRole === "ADMIN"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                        : "bg-slate-200/80 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {userRole === "ADMIN" ? "Admin" : "Member"}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                  <span className="truncate">{userEmail}</span>
                  {userEmail && (
                    <button
                      type="button"
                      onClick={copyEmail}
                      title="Copy email"
                      className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      {copiedEmail ? (
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2 space-y-0.5 border-b border-slate-100 pb-2 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => go("/trips")}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-200 dark:hover:bg-zinc-800/70 dark:hover:text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Luggage className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                  My Trips & Bookings
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => go("/pnr")}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-200 dark:hover:bg-zinc-800/70 dark:hover:text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Ticket className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                  Boarding Pass & PNR
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => go("/lab")}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-200 dark:hover:bg-zinc-800/70 dark:hover:text-white"
              >
                <span className="flex items-center gap-2.5">
                  <FlaskConical className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Engineering Lab
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {userRole === "ADMIN" && (
                <button
                  type="button"
                  onClick={() => go("/admin")}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-200 dark:hover:bg-zinc-800/70 dark:hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <Building2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Flight Operations
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
              )}
            </div>

            <div className="mt-2 space-y-1 border-b border-slate-100 pb-2 dark:border-zinc-800/80">
              <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-zinc-500">
                Preferences
              </div>

              <button
                type="button"
                onClick={toggleAmbientBg}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 dark:text-zinc-200 dark:hover:bg-zinc-800/70"
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                  Ambient World Map
                </span>
                <span
                  className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    ambientBg ? "bg-blue-600" : "bg-slate-200 dark:bg-zinc-700"
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      ambientBg ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={toggleHudPointer}
                className="hidden w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/80 md:flex dark:text-zinc-200 dark:hover:bg-zinc-800/70"
              >
                <span className="flex items-center gap-2.5">
                  <Crosshair className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                  Pointer HUD
                </span>
                <span
                  className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    hudPointer ? "bg-blue-600" : "bg-slate-200 dark:bg-zinc-700"
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      hudPointer ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="mt-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SkyBookShell() {
  const navigate = useNavigate();
  const location = useLocation();

  const [theme, setTheme] = useState(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light"
  );
  const [hudPointer, setHudPointer] = useState(() => localStorage.getItem("skybook_hud") !== "off");
  const [ambientBg, setAmbientBg] = useState(() => localStorage.getItem("skybook_ambient") !== "off");

  const [token, setToken] = useState(() => localStorage.getItem("skybook_token") || "");
  const [userName, setUserName] = useState(() => localStorage.getItem("skybook_name") || "");
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem("skybook_email") || "");
  const [userRole, setUserRole] = useState(() => localStorage.getItem("skybook_role") || "");
  const [airports, setAirports] = useState([]);
  const [authModal, setAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authBusy, setAuthBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 4000);
  };

  const toggleHudPointer = () => {
    const next = !hudPointer;
    setHudPointer(next);
    localStorage.setItem("skybook_hud", next ? "on" : "off");
  };

  const toggleAmbientBg = () => {
    const next = !ambientBg;
    setAmbientBg(next);
    localStorage.setItem("skybook_ambient", next ? "on" : "off");
  };

  const loadAirports = () => {
    api("/airports")
      .then(setAirports)
      .catch(() => {});
  };

  useEffect(() => {
    loadAirports();
  }, []);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthBusy(true);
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
      notify(`Signed in as ${name}`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setAuthBusy(false);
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
    notify("Signed out.");
    navigate("/");
  }

  const navLinks = [
    { to: "/", label: "Explore" },
    {
      to: `/flights?origin=DEL&destination=BOM&date=${defaultSearchDate()}&tripType=oneway&stops=all&travelers=1&cabin=Economy`,
      label: "Flights",
    },
    { to: "/pnr", label: "Manage / PNR" },
    { to: "/lab", label: "Lab" },
    ...(token ? [{ to: "/trips", label: "My Trips" }] : []),
    ...(userRole === "ADMIN" ? [{ to: "/admin", label: "Ops" }] : []),
  ];

  return (
    <div
      className={`relative flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900 dark:bg-[#09090B] dark:text-zinc-100 ${
        ambientBg ? "" : "bg-editorial-dots"
      }`}
    >
      <AviationCanvas enabled={ambientBg} />
      <PointerHud enabled={hudPointer} />

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-[#09090B]/78">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Plane className="h-4 w-4 -rotate-12" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                SkyBook
              </span>
              <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline dark:bg-zinc-800 dark:text-zinc-400">
                IN
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/75 p-1 md:flex dark:border-zinc-800 dark:bg-zinc-900/75">
            {navLinks.map((item) => {
              const active =
                item.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.to.split("?")[0]);
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`relative rounded-full px-4 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                      : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle theme={theme} setTheme={setTheme} />

            {token ? (
              <ProfileDropdown
                userName={userName}
                userEmail={userEmail}
                userRole={userRole}
                ambientBg={ambientBg}
                toggleAmbientBg={toggleAmbientBg}
                hudPointer={hudPointer}
                toggleHudPointer={toggleHudPointer}
                onLogout={logout}
                notify={notify}
              />
            ) : (
              <button
                type="button"
                onClick={() => setAuthModal(true)}
                className="rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden dark:border-zinc-800/80">
          {navLinks.map((item) => {
            const active =
              item.to === "/"
                ? location.pathname === "/"
                : location.pathname.startsWith(item.to.split("?")[0]);
            return (
              <Link
                key={item.label}
                to={item.to}
                className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                    : "bg-slate-100 text-slate-600 dark:bg-zinc-900 dark:text-zinc-400"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <div className="relative z-10 flex-1">
        <Routes>
          <Route path="/" element={<HomePage airports={airports} />} />
          <Route path="/flights" element={<FlightsPage airports={airports} notify={notify} />} />
          <Route
            path="/book/:instanceId"
            element={
              <BookingStudioPage
                token={token}
                userName={userName}
                openAuth={() => setAuthModal(true)}
                notify={notify}
              />
            }
          />
          <Route path="/pnr" element={<PnrPage notify={notify} />} />
          <Route path="/pnr/:code" element={<PnrPage notify={notify} />} />
          <Route path="/lab" element={<EngineeringLabPage token={token} notify={notify} />} />
          <Route
            path="/trips"
            element={<MyTripsPage token={token} openAuth={() => setAuthModal(true)} notify={notify} />}
          />
          <Route
            path="/admin"
            element={
              <AdminOpsPage
                token={token}
                userRole={userRole}
                airports={airports}
                refreshAirports={loadAirports}
                notify={notify}
              />
            }
          />
        </Routes>
      </div>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-200/80 bg-white/75 py-7 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-[#0B0C10]/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:flex-row dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white">
              <Plane className="h-3.5 w-3.5 -rotate-12" />
            </span>
            <span className="font-semibold text-slate-900 dark:text-zinc-200">SkyBook</span>
            <span>·</span>
            <span>Domestic Indian Aviation Booking</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={toggleAmbientBg}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:border-zinc-700"
            >
              <Layers className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              Ambient: {ambientBg ? "On" : "Off"}
            </button>
            <button
              type="button"
              onClick={toggleHudPointer}
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 md:inline-flex dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:border-zinc-700"
            >
              <Crosshair className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              Pointer HUD: {hudPointer ? "On" : "Off"}
            </button>
            <Link to="/lab" className="hover:text-slate-900 dark:hover:text-white">
              Engineering Lab
            </Link>
            <Link to="/pnr" className="hover:text-slate-900 dark:hover:text-white">
              PNR Lookup
            </Link>
            <span className="text-slate-400 dark:text-zinc-500">IST (UTC+5:30)</span>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {authModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAuthModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white/95 p-7 shadow-2xl backdrop-blur-xl dark:border-zinc-800 dark:bg-[#111216]/95"
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {authMode === "login" ? "Welcome back" : "Create account"}
                </h3>
                <button
                  type="button"
                  onClick={() => setAuthModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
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
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Passenger demo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAuthForm({ ...authForm, email: "admin@skybook.in", password: "admin123" })
                    }
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Admin demo
                  </button>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {authMode === "register" && (
                  <input
                    required
                    placeholder="Full name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:focus:border-blue-500"
                  />
                )}
                <input
                  type="email"
                  required
                  placeholder="Email address"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:focus:border-blue-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {authBusy ? "Signing in..." : authMode === "login" ? "Continue" : "Create account"}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                {authMode === "login" ? (
                  <>
                    New to SkyBook?{" "}
                    <button
                      type="button"
                      onClick={() => setAuthMode("register")}
                      className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Register
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => setAuthMode("login")}
                      className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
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

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md ${
              toast.type === "error"
                ? "border-rose-200 bg-rose-50/95 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/90 dark:text-rose-200"
                : "border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/90 dark:text-emerald-200"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ==================== PAGE 1: EXPLORE ==================== */
function HomePage({ airports }) {
  const navigate = useNavigate();
  const [origin, setOrigin] = useState("DEL");
  const [destination, setDestination] = useState("BOM");
  const [date, setDate] = useState(defaultSearchDate);
  const [tripType, setTripType] = useState("oneway");
  const [returnDate, setReturnDate] = useState(() => addDaysIso(defaultSearchDate(), 3));
  const [stopPref, setStopPref] = useState("all");
  const [cabinPref, setCabinPref] = useState("Economy");
  const [travelers, setTravelers] = useState(1);
  const [mapOrigin, setMapOrigin] = useState("DEL");
  const [liveDepartures, setLiveDepartures] = useState([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [corridorFares, setCorridorFares] = useState({});

  const handleDepartureChange = (nextDate) => {
    setDate(nextDate);
    if (returnDate < nextDate) {
      setReturnDate(addDaysIso(nextDate, 2));
    }
  };

  useEffect(() => {
    const destMap = {
      DEL: ["BOM", "BLR", "GOI", "HYD", "CCU"],
      BOM: ["DEL", "BLR", "GOI"],
      BLR: ["DEL", "BOM"],
      HYD: ["BLR"],
      CCU: ["BLR"],
      GOI: ["BOM"],
    };
    const targets = destMap[mapOrigin] || ["BOM", "BLR"];
    let cancelled = false;
    setLoadingBoard(true);

    Promise.all(
      targets.map((d) =>
        api(`/flights/search?origin=${mapOrigin}&destination=${d}&date=${date}`).catch(() => [])
      )
    )
      .then((lists) => {
        if (cancelled) return;
        const merged = lists.flat().sort((a, b) => new Date(a.departure) - new Date(b.departure));
        setLiveDepartures(merged);
      })
      .finally(() => {
        if (!cancelled) setLoadingBoard(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mapOrigin, date]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      CURATED_DESTINATIONS.map((c) =>
        api(`/flights/search?origin=${c.origin}&destination=${c.code}&date=${date}`)
          .then((list) => {
            const min = list.length ? Math.min(...list.map((f) => Number(f.baseFare))) : null;
            return [c.code, min];
          })
          .catch(() => [c.code, null])
      )
    ).then((pairs) => {
      if (!cancelled) setCorridorFares(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const launchSearch = (o = origin, d = destination, dt = date) => {
    const params = new URLSearchParams({
      origin: o,
      destination: d,
      date: dt,
      tripType,
      stops: stopPref,
      travelers: String(travelers),
      cabin: cabinPref,
    });
    if (tripType === "roundtrip") {
      params.set("returnDate", returnDate >= dt ? returnDate : addDaysIso(dt, 2));
    }
    navigate(`/flights?${params.toString()}`);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-12 px-5 pt-9 pb-20">
      <section className="relative overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white/74 px-6 py-11 text-center shadow-sm backdrop-blur-xl dark:border-zinc-800/90 dark:bg-[#111216]/70 sm:px-10 md:py-14">
        <div className="relative z-10 mx-auto max-w-5xl">
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
            Fly smarter across India.
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-500 sm:text-base dark:text-zinc-400">
            Direct and 1-stop connections, transparent cabin pricing, and real-time seat locks—without the clutter.
          </p>

          <div className="mt-8 rounded-3xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xl shadow-slate-200/40 dark:border-zinc-800 dark:bg-[#0B0C10]/95 dark:shadow-black/40">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-1 pb-3 text-xs dark:border-zinc-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                  {[
                    { id: "oneway", label: "One-way" },
                    { id: "roundtrip", label: "Round-trip" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTripType(opt.id)}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        tripType === opt.id
                          ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                          : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                  {[
                    { id: "all", label: "Direct + 1-Stop" },
                    { id: "direct", label: "Non-stop only" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStopPref(opt.id)}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        stopPref === opt.id
                          ? "bg-blue-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 text-slate-700 dark:text-zinc-200">
                <label className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" />
                  <select
                    value={travelers}
                    onChange={(e) => setTravelers(Number(e.target.value))}
                    className="bg-transparent font-medium outline-none"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} Traveler{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-slate-200 dark:text-zinc-800">|</span>
                <label className="inline-flex items-center gap-1.5">
                  <Armchair className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" />
                  <select
                    value={cabinPref}
                    onChange={(e) => setCabinPref(e.target.value)}
                    className="bg-transparent font-medium outline-none"
                  >
                    <option value="Economy">Economy</option>
                    <option value="Business">Business (1.8x)</option>
                  </select>
                </label>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 items-center gap-2.5 ${
                tripType === "roundtrip"
                  ? "md:grid-cols-[1fr_auto_1fr_0.8fr_0.8fr_auto]"
                  : "md:grid-cols-[1fr_auto_1fr_0.85fr_auto]"
              }`}
            >
              <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-left transition focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-600/20 dark:bg-zinc-900/90 dark:focus-within:bg-zinc-900">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  From
                </label>
                <select
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white"
                >
                  {(airports.length > 0
                    ? airports
                    : [
                        { id: 1, code: "DEL", city: "New Delhi" },
                        { id: 2, code: "BOM", city: "Mumbai" },
                        { id: 3, code: "BLR", city: "Bengaluru" },
                      ]
                  ).map((a) => (
                    <option key={a.id || a.code} value={a.code}>
                      {a.city} ({a.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOrigin(destination);
                  setDestination(origin);
                }}
                className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition duration-300 hover:rotate-180 hover:border-blue-500 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-blue-400 dark:hover:text-blue-400"
                title="Swap airports"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-left transition focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-600/20 dark:bg-zinc-900/90 dark:focus-within:bg-zinc-900">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  To
                </label>
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white"
                >
                  {(airports.length > 0
                    ? airports
                    : [
                        { id: 2, code: "BOM", city: "Mumbai" },
                        { id: 1, code: "DEL", city: "New Delhi" },
                        { id: 3, code: "BLR", city: "Bengaluru" },
                      ]
                  ).map((a) => (
                    <option key={a.id || a.code} value={a.code}>
                      {a.city} ({a.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-left transition focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-600/20 dark:bg-zinc-900/90 dark:focus-within:bg-zinc-900">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Departure
                </label>
                <input
                  type="date"
                  min={todayIso()}
                  value={date}
                  onChange={(e) => handleDepartureChange(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white dark:[color-scheme:dark]"
                />
              </div>

              {tripType === "roundtrip" && (
                <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-left transition focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-600/20 dark:bg-zinc-900/90 dark:focus-within:bg-zinc-900">
                  <label className="block text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    Return
                  </label>
                  <input
                    type="date"
                    min={date}
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white dark:[color-scheme:dark]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => launchSearch()}
                className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-7 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
              >
                <Search className="h-4 w-4" />
                Search
              </button>
            </div>
          </div>
        </div>
      </section>

      <section>
        <IndiaRouteMap
          airports={airports}
          activeOrigin={mapOrigin}
          onSelectOrigin={setMapOrigin}
          onLaunchRoute={(o, d) => launchSearch(o, d, date)}
          liveDepartures={liveDepartures}
          loadingBoard={loadingBoard}
          onBookFlight={(f) =>
            navigate(`/book/${f.id}?travelers=${travelers}&cabin=${cabinPref}`, { state: { flight: f } })
          }
        />
      </section>

      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Non-stop corridors · {formatShortDate(date)}
            </p>
            <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Popular routes across India
            </h2>
          </div>
          <Link
            to={`/flights?origin=DEL&destination=BOM&date=${date}&tripType=${tripType}&stops=${stopPref}&travelers=${travelers}&cabin=${cabinPref}`}
            className="hidden items-center gap-1 text-xs font-medium text-slate-600 transition hover:text-slate-900 sm:inline-flex dark:text-zinc-400 dark:hover:text-white"
          >
            View all routes <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {CURATED_DESTINATIONS.map((dest) => {
            const liveFare = corridorFares[dest.code];
            return (
              <motion.button
                key={dest.code}
                type="button"
                whileHover={{ y: -2 }}
                transition={{ duration: 0.18 }}
                onClick={() => launchSearch(dest.origin, dest.code, date)}
                className={`group flex flex-col justify-between gap-7 ${GLASS_CARD} p-6 text-left transition hover:border-slate-300 hover:shadow-md dark:hover:border-zinc-700 ${dest.span}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <span className="rounded-lg border border-slate-200 bg-slate-50/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      {dest.origin} → {dest.code}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-zinc-500">{dest.tag}</span>
                  </div>

                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:border-white dark:group-hover:bg-white dark:group-hover:text-zinc-950">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>

                <div className="flex items-end justify-between gap-4">
                  <div>
                    <div className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {dest.city}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      {dest.subtitle} · {dest.duration}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="text-[11px] text-slate-400 dark:text-zinc-500">From</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                      {liveFare ? formatInr(liveFare) : "View fares"}
                    </div>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>
    </main>
  );
}

/* ==================== PAGE 2: FLIGHTS SEARCH ==================== */
function FlightsPage({ airports, notify }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const origin = (searchParams.get("origin") || "DEL").toUpperCase();
  const destination = (searchParams.get("destination") || "BOM").toUpperCase();
  const date = searchParams.get("date") || defaultSearchDate();
  const tripType = searchParams.get("tripType") === "roundtrip" ? "roundtrip" : "oneway";
  const returnDate = searchParams.get("returnDate") || addDaysIso(date, 3);
  const urlStops = searchParams.get("stops") || "all";
  const travelers = Math.max(1, Math.min(4, Number(searchParams.get("travelers") || 1)));
  const cabin = searchParams.get("cabin") === "Business" ? "Business" : "Economy";
  const cabinMultiplier = cabin === "Business" ? 1.8 : 1;

  const [activeLeg, setActiveLeg] = useState("outbound");
  const queryOrigin = tripType === "roundtrip" && activeLeg === "return" ? destination : origin;
  const queryDest = tripType === "roundtrip" && activeLeg === "return" ? origin : destination;
  const queryDate = tripType === "roundtrip" && activeLeg === "return" ? returnDate : date;

  const [directFlights, setDirectFlights] = useState([]);
  const [connectingFlights, setConnectingFlights] = useState([]);
  const [fareCalendar, setFareCalendar] = useState([]);
  const [destWeather, setDestWeather] = useState(null);
  const [loading, setLoading] = useState(true);

  const [stopFilter, setStopFilter] = useState(urlStops);
  const [timeSlot, setTimeSlot] = useState("all");
  const [maxPrice, setMaxPrice] = useState(25000);
  const [sortBy, setSortBy] = useState("cheapest");

  useEffect(() => {
    setStopFilter(urlStops);
  }, [urlStops]);

  useEffect(() => {
    if (tripType === "oneway") setActiveLeg("outbound");
  }, [tripType]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api(`/flights/search?origin=${queryOrigin}&destination=${queryDest}&date=${queryDate}`),
      api(`/flights/search-connecting?origin=${queryOrigin}&destination=${queryDest}&date=${queryDate}`).catch(
        () => []
      ),
      api(`/flights/fare-calendar?origin=${queryOrigin}&destination=${queryDest}&date=${queryDate}`).catch(
        () => []
      ),
      api(`/weather/${queryDest}`).catch(() => null),
    ])
      .then(([direct, connecting, cal, weather]) => {
        if (cancelled) return;
        setDirectFlights(direct);
        setConnectingFlights(connecting);
        setFareCalendar(cal);
        setDestWeather(weather);
      })
      .catch((err) => {
        if (!cancelled) notify(err.message, "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [queryOrigin, queryDest, queryDate]);

  const updateQuery = (next) => {
    const nextTrip = next.tripType ?? tripType;
    const nextDate = next.date ?? date;
    const nextRet = next.returnDate ?? returnDate;
    const params = {
      origin: next.origin ?? origin,
      destination: next.destination ?? destination,
      date: nextDate,
      tripType: nextTrip,
      stops: next.stops ?? stopFilter,
      travelers: String(next.travelers ?? travelers),
      cabin: next.cabin ?? cabin,
    };
    if (nextTrip === "roundtrip") {
      params.returnDate = nextRet >= nextDate ? nextRet : addDaysIso(nextDate, 2);
    }
    setSearchParams(params);
  };

  const cheapestCalFare = useMemo(() => {
    const vals = fareCalendar.map((c) => Number(c.minFare)).filter((v) => v > 0);
    return vals.length ? Math.min(...vals) : null;
  }, [fareCalendar]);

  const filteredDirect = useMemo(() => {
    if (stopFilter === "connecting") return [];
    return directFlights
      .filter((f) => f.availableSeats >= travelers)
      .filter((f) => Number(f.baseFare) * cabinMultiplier <= maxPrice)
      .filter((f) => timeSlot === "all" || getDepartureBucket(f.departure) === timeSlot)
      .sort((a, b) => {
        if (sortBy === "cheapest") return Number(a.baseFare) - Number(b.baseFare);
        if (sortBy === "fastest")
          return getDurationMins(a.departure, a.arrival) - getDurationMins(b.departure, b.arrival);
        return new Date(a.departure) - new Date(b.departure);
      });
  }, [directFlights, stopFilter, maxPrice, timeSlot, sortBy, travelers, cabinMultiplier]);

  const filteredConnecting = useMemo(() => {
    if (stopFilter === "direct") return [];
    return connectingFlights
      .filter((c) => c.leg1.availableSeats >= travelers && c.leg2.availableSeats >= travelers)
      .filter((c) => Number(c.totalBaseFare) * cabinMultiplier <= maxPrice)
      .filter((c) => timeSlot === "all" || getDepartureBucket(c.leg1.departure) === timeSlot);
  }, [connectingFlights, stopFilter, maxPrice, timeSlot, travelers, cabinMultiplier]);

  const originCity = airports.find((a) => a.code === queryOrigin)?.city || queryOrigin;
  const destCity = airports.find((a) => a.code === queryDest)?.city || queryDest;

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 pt-8 pb-20">
      <section className={`${GLASS_CARD} p-5 sm:p-6`}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Live schedules · {formatShortDate(queryDate)}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {originCity}{" "}
              <span className="font-normal text-slate-400 dark:text-zinc-500">({queryOrigin})</span> →{" "}
              {destCity}{" "}
              <span className="font-normal text-slate-400 dark:text-zinc-500">({queryDest})</span>
            </h1>
          </div>

          {destWeather && (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/80 px-3.5 py-1.5 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300">
              <CloudSun className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
              <span>
                {destWeather.city}:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {Math.round(destWeather.temperatureC)}°C
                </strong>{" "}
                · {destWeather.condition}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/85 bg-white/90 p-2.5 dark:border-zinc-800 dark:bg-[#0B0C10]/90">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => updateQuery({ tripType: "oneway" })}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                tripType === "oneway"
                  ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                  : "text-slate-600 dark:text-zinc-400"
              }`}
            >
              One-way
            </button>
            <button
              type="button"
              onClick={() => updateQuery({ tripType: "roundtrip" })}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                tripType === "roundtrip"
                  ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                  : "text-slate-600 dark:text-zinc-400"
              }`}
            >
              Round-trip
            </button>
          </div>

          <select
            value={origin}
            onChange={(e) => updateQuery({ origin: e.target.value })}
            className="rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          >
            {(airports.length ? airports : [{ code: origin, city: origin }]).map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} — {a.city}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => updateQuery({ origin: destination, destination: origin })}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-blue-500 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-blue-400"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>

          <select
            value={destination}
            onChange={(e) => updateQuery({ destination: e.target.value })}
            className="rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          >
            {(airports.length ? airports : [{ code: destination, city: destination }]).map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} — {a.city}
              </option>
            ))}
          </select>

          <input
            type="date"
            min={todayIso()}
            value={date}
            onChange={(e) => updateQuery({ date: e.target.value })}
            className="rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:[color-scheme:dark]"
          />

          {tripType === "roundtrip" && (
            <input
              type="date"
              min={date}
              value={returnDate}
              onChange={(e) => updateQuery({ returnDate: e.target.value })}
              className="rounded-xl border border-blue-200 bg-blue-50/40 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-white dark:[color-scheme:dark]"
              title="Return Date"
            />
          )}

          <select
            value={travelers}
            onChange={(e) => updateQuery({ travelers: Number(e.target.value) })}
            className="rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} Pax
              </option>
            ))}
          </select>

          <select
            value={cabin}
            onChange={(e) => updateQuery({ cabin: e.target.value })}
            className="rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          >
            <option value="Economy">Economy</option>
            <option value="Business">Business</option>
          </select>
        </div>
      </section>

      {tripType === "roundtrip" && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveLeg("outbound")}
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left backdrop-blur-xl transition ${
              activeLeg === "outbound"
                ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15 dark:border-blue-500 dark:bg-blue-500/15"
                : "border-slate-200/85 bg-white/78 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#111216]/74"
            }`}
          >
            <div>
              <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">Outbound</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                {origin} → {destination} · {formatShortDate(date)}
              </div>
            </div>
            <Plane className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() => setActiveLeg("return")}
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left backdrop-blur-xl transition ${
              activeLeg === "return"
                ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15 dark:border-blue-500 dark:bg-blue-500/15"
                : "border-slate-200/85 bg-white/78 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#111216]/74"
            }`}
          >
            <div>
              <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">Return</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                {destination} → {origin} · {formatShortDate(returnDate)}
              </div>
            </div>
            <Plane className="h-4 w-4 rotate-180 text-blue-600 dark:text-blue-400" />
          </button>
        </div>
      )}

      {fareCalendar.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
          {fareCalendar.map((day) => {
            const selected = day.date === queryDate;
            const isCheapest = cheapestCalFare && Number(day.minFare) === cheapestCalFare;
            const scaledMin = day.minFare ? Math.round(Number(day.minFare) * cabinMultiplier) : null;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() =>
                  activeLeg === "return"
                    ? updateQuery({ returnDate: day.date })
                    : updateQuery({ date: day.date })
                }
                className={`rounded-2xl border px-3.5 py-2.5 text-left backdrop-blur-xl transition ${
                  selected
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs dark:border-white dark:bg-white dark:text-zinc-950"
                    : "border-slate-200/85 bg-white/78 text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#111216]/74 dark:text-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                <div
                  className={`text-[11px] font-medium ${
                    selected ? "opacity-75" : "text-slate-500 dark:text-zinc-400"
                  }`}
                >
                  {formatShortDate(day.date)}
                </div>
                <div
                  className={`mt-1 text-sm font-semibold tabular-nums ${
                    selected
                      ? ""
                      : isCheapest
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-900 dark:text-white"
                  }`}
                >
                  {scaledMin ? formatInr(scaledMin) : "—"}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_1fr]">
        <aside className={`sticky top-24 space-y-6 ${GLASS_CARD} p-5`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <SlidersHorizontal className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
              Filters
            </div>
            <button
              type="button"
              onClick={() => {
                setStopFilter("all");
                setTimeSlot("all");
                setMaxPrice(25000);
                updateQuery({ stops: "all" });
              }}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Reset
            </button>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-500 dark:text-zinc-400">Stops</div>
            <div className="grid gap-1.5">
              {[
                { id: "all", label: "All itineraries" },
                { id: "direct", label: "Non-stop only" },
                { id: "connecting", label: "1-stop connecting" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStopFilter(opt.id);
                    updateQuery({ stops: opt.id });
                  }}
                  className={`rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                    stopFilter === opt.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                      : "text-slate-600 hover:bg-slate-100/80 dark:text-zinc-400 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-500 dark:text-zinc-400">Departure</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "all", label: "Any time" },
                { id: "morning", label: "Before 12 PM" },
                { id: "afternoon", label: "12 – 5 PM" },
                { id: "evening", label: "After 5 PM" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTimeSlot(t.id)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    timeSlot === t.id
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-slate-200/90 text-slate-600 hover:bg-slate-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500 dark:text-zinc-400">Max fare / pax</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatInr(maxPrice)}
              </span>
            </div>
            <input
              type="range"
              min="3000"
              max="25000"
              step="500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>
        </aside>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-700 dark:text-zinc-300">
              {filteredDirect.length} direct · {filteredConnecting.length} connecting{" "}
              <span className="text-xs text-slate-400 dark:text-zinc-500">
                ({cabin} · {travelers} Pax)
              </span>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-slate-200/85 bg-white/80 p-1 backdrop-blur-md dark:border-zinc-800 dark:bg-[#111216]/80">
              {[
                { id: "cheapest", label: "Cheapest" },
                { id: "earliest", label: "Earliest" },
                { id: "fastest", label: "Fastest" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    sortBy === s.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
                      : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className={`h-28 animate-pulse ${GLASS_CARD}`} />
              ))}
            </div>
          ) : (
            <>
              {filteredDirect.length === 0 && filteredConnecting.length === 0 && (
                <div className={`${GLASS_CARD} p-12 text-center text-sm text-slate-500 dark:text-zinc-400`}>
                  No flights match your filters on {formatShortDate(queryDate)}. Try another date in the strip above.
                </div>
              )}

              <div className="space-y-3.5">
                {filteredDirect.map((f) => {
                  const dur = getDurationMins(f.departure, f.arrival);
                  const unitPrice = Math.round(Number(f.baseFare) * cabinMultiplier);
                  return (
                    <motion.div
                      key={f.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`grid grid-cols-1 items-center gap-5 ${GLASS_CARD} p-5 transition hover:border-slate-300 hover:shadow-md dark:hover:border-zinc-700 md:grid-cols-[0.9fr_2fr_1.05fr]`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50/90 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                          <Plane className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                            {f.flightNumber}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400">
                            {f.aircraftReg || "A320neo"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatTime(f.departure)}
                          </div>
                          <div className="font-mono text-xs font-medium text-slate-500 dark:text-zinc-400">
                            {f.origin}
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col items-center">
                          <span className="text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                            {formatDuration(dur)}
                          </span>
                          <div className="my-1.5 h-px w-full bg-slate-200 dark:bg-zinc-800" />
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            Non-stop
                          </span>
                        </div>

                        <div className="text-right">
                          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatTime(f.arrival)}
                          </div>
                          <div className="font-mono text-xs font-medium text-slate-500 dark:text-zinc-400">
                            {f.destination}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 md:flex-col md:items-end">
                        <div className="text-right">
                          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatInr(unitPrice * travelers)}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400">
                            {travelers > 1 ? `${formatInr(unitPrice)}/pax · ` : ""}
                            {f.availableSeats} seats left
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/book/${f.id}?travelers=${travelers}&cabin=${cabin}`, {
                              state: { flight: f },
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
                        >
                          Select
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {filteredConnecting.length > 0 && (
                <div className="space-y-3.5 pt-3">
                  <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    1-stop connecting options
                  </div>
                  {filteredConnecting.map((c, idx) => (
                    <div key={idx} className={`space-y-3 ${GLASS_CARD} p-5`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-zinc-800/80">
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-300">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                            1 stop via {c.leg1.destination}
                          </span>
                          <span>
                            {Math.floor(c.layoverMinutes / 60)}h {c.layoverMinutes % 60}m layover
                          </span>
                        </span>
                        <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatInr(Number(c.totalBaseFare) * cabinMultiplier * travelers)}
                        </span>
                      </div>

                      {[
                        { tag: "Leg 1", leg: c.leg1 },
                        { tag: "Leg 2", leg: c.leg2 },
                      ].map(({ tag, leg }) => (
                        <div
                          key={tag}
                          className={`flex flex-wrap items-center justify-between gap-4 ${GLASS_SUBCARD} px-4 py-3`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700">
                              {tag}
                            </span>
                            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                              {leg.flightNumber}
                            </span>
                            <span className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                              {leg.origin} {formatTime(leg.departure)} → {leg.destination}{" "}
                              {formatTime(leg.arrival)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/book/${leg.id}?travelers=${travelers}&cabin=${cabin}`, {
                                state: { flight: leg },
                              })
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-white dark:hover:bg-white dark:hover:text-zinc-950"
                          >
                            Book {tag} ({formatInr(Number(leg.baseFare) * cabinMultiplier)})
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}

/* ==================== LIVE AIRCRAFT WINDOW PREVIEW ==================== */
function CabinWindowPreview({ seat, departureIso }) {
  const hr = departureIso ? new Date(departureIso).getHours() : 10;
  let skyClass = "from-sky-400 via-sky-300 to-blue-100";
  let skyLabel = "Midday sky";
  let isNight = false;

  if (hr < 8) {
    skyClass = "from-indigo-900 via-rose-400 to-amber-200";
    skyLabel = "Dawn light";
  } else if (hr >= 17 && hr < 20) {
    skyClass = "from-slate-900 via-orange-500 to-amber-300";
    skyLabel = "Sunset horizon";
  } else if (hr >= 20 || hr < 5) {
    skyClass = "from-slate-950 via-indigo-950 to-slate-900";
    skyLabel = "Night flight";
    isNight = true;
  }

  const rowNum = seat ? Number(seat.seatNumber.replace(/[A-Z]/gi, "")) : 1;
  const isWingRow = rowNum >= 3 && rowNum <= 5;
  const isWindow = seat?.seatType === "WINDOW";

  return (
    <div className={`${GLASS_CARD} p-5`}>
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
          <Eye className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Seat preview
        </span>
        <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
          {seat ? `Seat ${seat.seatNumber}` : "Hover a seat"}
        </span>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative h-28 w-22 shrink-0 overflow-hidden rounded-[2.2rem] border-4 border-slate-200 bg-slate-100 shadow-inner dark:border-zinc-700 dark:bg-zinc-900">
          <div className={`relative h-full w-full overflow-hidden bg-gradient-to-b ${skyClass}`}>
            {isNight ? (
              <>
                <span className="absolute top-4 left-5 h-1 w-1 rounded-full bg-white/90" />
                <span className="absolute top-7 right-4 h-1 w-1 rounded-full bg-sky-200/80" />
                <span className="absolute top-12 left-9 h-0.5 w-0.5 rounded-full bg-white/70" />
              </>
            ) : (
              <>
                <motion.div
                  animate={{ x: [-12, 16, -12] }}
                  transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute bottom-5 -left-3 h-5 w-16 rounded-full bg-white/70 blur-[2px]"
                />
                <motion.div
                  animate={{ x: [14, -10, 14] }}
                  transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute right-0 bottom-2 h-4 w-14 rounded-full bg-white/80 blur-[1px]"
                />
              </>
            )}

            {isWingRow && (
              <div className="absolute -right-2 bottom-0 h-6 w-16 -skew-x-12 rounded-tl-lg bg-slate-300/90 shadow-sm dark:bg-zinc-400/85" />
            )}

            {seat && !isWindow && (
              <div className="absolute inset-x-0 top-0 h-12 border-b-2 border-slate-300 bg-slate-200/95 dark:border-zinc-600 dark:bg-zinc-800/95" />
            )}
          </div>
        </div>

        <div className="space-y-1 text-xs">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            {seat
              ? `${seat.travelClass === "BUSINESS" ? "Business" : "Economy"} · ${
                  seat.seatType.charAt(0) + seat.seatType.slice(1).toLowerCase()
                }`
              : "Cabin position"}
          </div>
          <p className="text-slate-500 dark:text-zinc-400">
            {!seat
              ? "Hover or tap any seat to preview sky lighting and wing position."
              : isWindow
              ? `${skyLabel} · ${isWingRow ? "Over-wing view" : "Unobstructed sky view"}.`
              : seat.seatType === "AISLE"
              ? "Quick aisle access and faster exit."
              : "Center seat · Best value in cabin."}
          </p>
          {seat && (
            <div className="pt-1 text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
              {formatInr(seat.price)} · {seat.travelClass === "BUSINESS" ? '38" pitch' : '31" pitch'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== PAGE 3: BOOKING STUDIO (LIVE SSE SEAT SYNC) ==================== */
function BookingStudioPage({ token, userName, openAuth, notify }) {
  const { instanceId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const expectedPax = Math.max(1, Math.min(4, Number(searchParams.get("travelers") || 1)));
  const flight = location.state?.flight || null;

  const [step, setStep] = useState(1);
  const [fareFamily, setFareFamily] = useState(FARE_FAMILIES[0]);
  const [seats, setSeats] = useState([]);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [passengers, setPassengers] = useState({});
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [activeHold, setActiveHold] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [sseLive, setSseLive] = useState(false);

  const refreshSeatMap = () => {
    api(`/flight-instances/${instanceId}/seats`)
      .then((freshSeats) => {
        setSeats(freshSeats);
        // Drop any seat from local selection that became unavailable in another tab/session
        setSelectedSeatIds((prev) =>
          prev.filter((id) => {
            const match = freshSeats.find((s) => s.flightSeatId === id);
            return match && match.status === "AVAILABLE";
          })
        );
      })
      .catch((err) => notify(err.message, "error"));
  };

  useEffect(() => {
    refreshSeatMap();

    const es = new EventSource(getSeatStreamUrl(instanceId));
    es.addEventListener("connected", () => setSseLive(true));
    es.addEventListener("seat-update", (evt) => {
      try {
        const payload = JSON.parse(evt.data);
        const seatsLabel = (payload.seatNumbers || []).join(", ");
        if (seatsLabel) {
          notify(`Live seat update: ${seatsLabel} (${payload.reason})`);
        }
      } catch {
        // ignore
      }
      refreshSeatMap();
    });
    es.onerror = () => setSseLive(false);

    return () => {
      es.close();
      setSseLive(false);
    };
  }, [instanceId]);

  useEffect(() => {
    if (!activeHold?.expiresAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(activeHold.expiresAt) - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0) {
        notify("Seat hold expired! Inventory automatically released.", "error");
        setActiveHold(null);
        setStep(1);
        refreshSeatMap();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeHold, instanceId]);

  const seatRows = useMemo(() => {
    const map = new Map();
    for (const s of seats) {
      const rowNum = s.seatNumber.replace(/[A-Z]/gi, "");
      if (!map.has(rowNum)) map.set(rowNum, []);
      map.get(rowNum).push(s);
    }
    return Array.from(map.entries());
  }, [seats]);

  const selectedSeatsList = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s.flightSeatId)),
    [seats, selectedSeatIds]
  );

  const seatSubtotal = useMemo(
    () => selectedSeatsList.reduce((acc, s) => acc + Number(s.price || 0), 0),
    [selectedSeatsList]
  );

  const addonsList = useMemo(
    () => JOURNEY_ADDONS.filter((a) => selectedAddons.includes(a.id)),
    [selectedAddons]
  );

  const addonsTotal = useMemo(() => addonsList.reduce((acc, a) => acc + a.price, 0), [addonsList]);
  const farePerksTotal = fareFamily.extra * selectedSeatsList.length;

  function toggleSeat(seat) {
    if (seat.status !== "AVAILABLE" || activeHold) return;
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.flightSeatId)) return prev.filter((id) => id !== seat.flightSeatId);
      if (prev.length >= 4) {
        notify("Maximum 4 seats per booking.", "error");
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

  async function acquireSeatLock(e) {
    e.preventDefault();
    if (!token) {
      openAuth();
      notify("Sign in to lock your selected seats.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        flightInstanceId: Number(instanceId),
        seats: selectedSeatIds.map((id) => ({
          flightSeatId: id,
          passengerName: (passengers[id]?.passengerName || userName || "Traveler").trim(),
          age: Number(passengers[id]?.age || 25),
        })),
      };
      const holdRes = await api("/bookings/hold", { method: "POST", body: payload, token });
      localStorage.setItem(
        `skybook_extras_${holdRes.pnr}`,
        JSON.stringify({
          fareFamily: fareFamily.name,
          addons: addonsList.map((a) => a.label),
          extrasCost: farePerksTotal + addonsTotal,
        })
      );
      setActiveHold(holdRes);
      setIdempotencyKey(`idem_${holdRes.bookingId}_${crypto.randomUUID().slice(0, 8)}`);
      setStep(3);
      notify("Seats locked for 5 minutes!");
    } catch (err) {
      notify(err.message, "error");
      refreshSeatMap();
    } finally {
      setBusy(false);
    }
  }

  async function processPayment(simulateSuccess = true) {
    if (!activeHold) return;
    setBusy(true);
    try {
      const res = await api("/payments/simulate", {
        method: "POST",
        token,
        body: {
          bookingId: activeHold.bookingId,
          idempotencyKey,
          simulateSuccess,
        },
      });
      if (!simulateSuccess || res.paymentStatus === "FAILED") {
        notify("Payment failed safely. Your seat lock is still active—retry anytime.", "error");
        setIdempotencyKey(`idem_${activeHold.bookingId}_${crypto.randomUUID().slice(0, 8)}`);
        return;
      }
      notify(`Booking Confirmed! PNR: ${res.pnr || activeHold.pnr}`);
      navigate(`/pnr/${res.pnr || activeHold.pnr}`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const activePreviewSeat = hoveredSeat || selectedSeatsList[selectedSeatsList.length - 1] || null;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 pt-8 pb-20">
      <div className={`flex flex-wrap items-center justify-between gap-4 ${GLASS_CARD} p-5`}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {flight
                  ? `${flight.flightNumber} · ${flight.origin} → ${flight.destination}`
                  : `Flight #${instanceId}`}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  sseLive
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                    : "bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                <Radio className="h-2.5 w-2.5" />
                {sseLive ? "Live sync" : "Connecting"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {flight
                ? `${formatShortDate(flight.departure)} · ${formatTime(flight.departure)} – ${formatTime(
                    flight.arrival
                  )} · `
                : ""}
              Pick {expectedPax} seat{expectedPax > 1 ? "s" : ""} (up to 4)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/75 p-1 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900/75">
          {[
            { num: 1, label: "Seats & Fare" },
            { num: 2, label: "Travelers" },
            { num: 3, label: "Lock & Pay" },
          ].map((s) => (
            <span
              key={s.num}
              className={`rounded-full px-3 py-1 transition ${
                step === s.num
                  ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                  : step > s.num
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-zinc-500"
              }`}
            >
              {s.num}. {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          {step === 1 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FARE_FAMILIES.map((ff) => {
                  const active = fareFamily.id === ff.id;
                  return (
                    <button
                      key={ff.id}
                      type="button"
                      onClick={() => setFareFamily(ff)}
                      className={`rounded-3xl border p-5 text-left backdrop-blur-xl transition ${
                        active
                          ? "border-blue-600 bg-blue-50/55 ring-2 ring-blue-600/15 dark:border-blue-500 dark:bg-blue-500/12"
                          : "border-slate-200/85 bg-white/78 hover:border-slate-300 dark:border-zinc-800/90 dark:bg-[#111216]/74 dark:hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ff.name}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
                          {ff.extra === 0 ? "Included" : `+${formatInr(ff.extra)}/seat`}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300">{ff.baggage}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">{ff.cancel}</p>
                    </button>
                  );
                })}
              </div>

              <div className={`${GLASS_CARD} p-6`}>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Select cabin seats
                  </h2>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-zinc-400">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-amber-300 bg-amber-50 dark:border-amber-500/50 dark:bg-amber-500/15" />{" "}
                      Business (1.8x)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-900" />{" "}
                      Economy
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-blue-600" /> Selected
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-slate-200 dark:bg-zinc-800" /> Booked
                    </span>
                  </div>
                </div>

                <div className="mx-auto max-w-md rounded-t-[96px] rounded-b-3xl border border-slate-200/90 bg-slate-50/75 px-5 pt-7 pb-6 dark:border-zinc-800 dark:bg-[#0B0C10]/85">
                  <div className="mx-auto mb-5 w-28 rounded-full border border-slate-200 bg-white py-1 text-center text-[10px] font-semibold tracking-wider text-slate-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500">
                    FRONT CABIN
                  </div>

                  <div className="mb-2 grid grid-cols-[1fr_1fr_1fr_28px_1fr_1fr_1fr] gap-2 text-center text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                    <span>A</span>
                    <span>B</span>
                    <span>C</span>
                    <span />
                    <span>D</span>
                    <span>E</span>
                    <span>F</span>
                  </div>

                  {seatRows.map(([rowNum, rowSeats]) => {
                    const isBiz = rowSeats[0]?.travelClass === "BUSINESS";
                    return (
                      <div
                        key={rowNum}
                        className="mb-2 grid grid-cols-[1fr_1fr_1fr_28px_1fr_1fr_1fr] items-center gap-2"
                      >
                        {rowSeats.slice(0, 3).map((s) => (
                          <CabinSeat
                            key={s.flightSeatId}
                            seat={s}
                            isBiz={isBiz}
                            selected={selectedSeatIds.includes(s.flightSeatId)}
                            onHover={setHoveredSeat}
                            onClick={() => toggleSeat(s)}
                          />
                        ))}
                        <span className="text-center text-xs font-semibold tabular-nums text-slate-400 dark:text-zinc-500">
                          {rowNum}
                        </span>
                        {rowSeats.slice(3, 6).map((s) => (
                          <CabinSeat
                            key={s.flightSeatId}
                            seat={s}
                            isBiz={isBiz}
                            selected={selectedSeatIds.includes(s.flightSeatId)}
                            onHover={setHoveredSeat}
                            onClick={() => toggleSeat(s)}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <form id="traveler-form" onSubmit={acquireSeatLock} className="space-y-6">
              <div className={`${GLASS_CARD} p-6`}>
                <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
                  Traveler details
                </h2>
                <div className="space-y-3">
                  {selectedSeatsList.map((s) => (
                    <div key={s.flightSeatId} className={`${GLASS_SUBCARD} p-4`}>
                      <div className="mb-2 flex items-center justify-between text-xs font-medium">
                        <span className="text-slate-700 dark:text-zinc-300">
                          Seat <strong className="font-mono text-slate-900 dark:text-white">{s.seatNumber}</strong> ·{" "}
                          {s.travelClass === "BUSINESS" ? "Business" : "Economy"}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatInr(s.price)}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
                        <input
                          required
                          placeholder="Full name (as on Govt ID)"
                          value={passengers[s.flightSeatId]?.passengerName || ""}
                          onChange={(e) =>
                            setPassengers((p) => ({
                              ...p,
                              [s.flightSeatId]: { ...p[s.flightSeatId], passengerName: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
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
                              [s.flightSeatId]: { ...p[s.flightSeatId], age: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`${GLASS_CARD} p-6`}>
                <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-white">
                  Optional add-ons
                </h2>
                <p className="mb-4 text-xs text-slate-500 dark:text-zinc-400">
                  Reserved on your boarding pass · Pay at airport check-in.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {JOURNEY_ADDONS.map((addon) => {
                    const Icon = addon.icon;
                    const active = selectedAddons.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() =>
                          setSelectedAddons((prev) =>
                            prev.includes(addon.id) ? prev.filter((x) => x !== addon.id) : [...prev, addon.id]
                          )
                        }
                        className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                          active
                            ? "border-blue-600 bg-blue-50/50 text-blue-900 dark:border-blue-500 dark:bg-blue-500/15 dark:text-blue-200"
                            : "border-slate-200/90 bg-white/80 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-200 dark:hover:border-zinc-700"
                        }`}
                      >
                        <Icon
                          className={`h-5 w-5 ${
                            active ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-zinc-500"
                          }`}
                        />
                        <span className="mt-2.5 text-xs font-semibold">{addon.label}</span>
                        <span className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                          +{formatInr(addon.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>
          )}

          {step === 3 && activeHold && (
            <div className={`space-y-5 ${GLASS_CARD} p-6`}>
              <div className="flex items-center justify-between rounded-2xl border border-amber-200/90 bg-amber-50/85 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <Lock className="h-3.5 w-3.5" /> Seats locked · PNR{" "}
                    <span className="font-mono">{activeHold.pnr}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-200/80">
                    Complete payment before the countdown expires to confirm your booking.
                  </p>
                </div>
                <div className="font-mono text-3xl font-bold tabular-nums text-amber-800 dark:text-amber-300">
                  {mins}:{secs}
                </div>
              </div>

              <div className={`${GLASS_SUBCARD} p-4`}>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Idempotent payment protection active
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                  {idempotencyKey}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => processPayment(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <CreditCard className="h-4 w-4" />
                  {busy
                    ? "Confirming ticket..."
                    : `Pay ${formatInr(activeHold.totalAmount)} & issue boarding pass`}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => processPayment(false)}
                  className="w-full rounded-2xl border border-rose-200 bg-rose-50/80 py-2.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  Simulate failed payment (verify safe hold retention)
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="sticky top-24 space-y-4">
          {step === 1 && <CabinWindowPreview seat={activePreviewSeat} departureIso={flight?.departure} />}

          <aside className={`space-y-4 ${GLASS_CARD} p-6`}>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Fare summary</h3>

            <div className="space-y-2.5 border-b border-slate-100 pb-4 text-sm dark:border-zinc-800/80">
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Seat fare ({selectedSeatsList.length})</span>
                <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatInr(activeHold ? activeHold.totalAmount : seatSubtotal)}
                </span>
              </div>
              {farePerksTotal + addonsTotal > 0 && (
                <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>Reserved add-ons (pay at check-in)</span>
                  <span className="font-medium tabular-nums text-slate-700 dark:text-zinc-300">
                    +{formatInr(farePerksTotal + addonsTotal)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-white">Payable now</span>
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatInr(activeHold ? activeHold.totalAmount : seatSubtotal)}
              </span>
            </div>

            {step === 1 && (
              <button
                type="button"
                disabled={selectedSeatIds.length === 0}
                onClick={() => setStep(2)}
                className="w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Continue to travelers
              </button>
            )}

            {step === 2 && (
              <div className="space-y-2">
                <button
                  type="submit"
                  form="traveler-form"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {busy ? "Locking seats..." : "Lock seats for 5 mins"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-full rounded-2xl border border-slate-200 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  Change seats
                </button>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

function CabinSeat({ seat, isBiz, selected, onHover, onClick }) {
  const disabled = seat.status !== "AVAILABLE";
  let cls =
    "border-slate-300 bg-white text-slate-800 hover:border-blue-500 hover:bg-blue-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-blue-400 dark:hover:bg-blue-500/15";
  if (isBiz && seat.status === "AVAILABLE") {
    cls =
      "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:border-amber-400";
  }
  if (selected) {
    cls = "border-blue-600 bg-blue-600 text-white shadow-sm";
  } else if (seat.status === "HELD") {
    cls =
      "border-amber-200 bg-amber-100/70 text-amber-700 cursor-not-allowed dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300";
  } else if (seat.status === "BOOKED") {
    cls =
      "border-slate-200 bg-slate-200/70 text-slate-400 line-through cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-600";
  }

  return (
    <motion.button
      whileHover={disabled ? {} : { scale: 1.06 }}
      whileTap={disabled ? {} : { scale: 0.94 }}
      type="button"
      disabled={disabled}
      onMouseEnter={() => onHover?.(seat)}
      onClick={onClick}
      title={`${seat.seatNumber} · ${seat.travelClass} ${seat.seatType} · ${formatInr(seat.price)}`}
      className={`flex flex-col items-center justify-center rounded-xl border py-2 transition ${cls}`}
    >
      <span className="font-mono text-xs font-semibold">{seat.seatNumber}</span>
      <span className="text-[10px] tabular-nums opacity-80">₹{Math.round(seat.price)}</span>
    </motion.button>
  );
}

/* ==================== PAGE 4: PUBLIC PNR LOOKUP ==================== */
function PnrPage({ notify }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(code || "");
  const [booking, setBooking] = useState(null);
  const [busy, setBusy] = useState(false);

  const fetchPnr = async (pnrCode) => {
    if (!pnrCode?.trim()) return;
    setBusy(true);
    try {
      const res = await api(`/bookings/pnr/${pnrCode.trim().toUpperCase()}`);
      setBooking(res);
    } catch (err) {
      setBooking(null);
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (code) {
      setInput(code.toUpperCase());
      fetchPnr(code);
    }
  }, [code]);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 pt-10 pb-20">
      <div className={`${GLASS_CARD} p-7`}>
        <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">E-ticket lookup</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Retrieve boarding pass
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-zinc-400">
          Enter any 6-character PNR code to view real-time booking status and scannable QR pass.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = input.trim().toUpperCase();
            if (!cleaned) return;
            navigate(`/pnr/${cleaned}`);
            fetchPnr(cleaned);
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter PNR (e.g. SB22W8)"
            className="flex-1 rounded-2xl border border-slate-200/90 bg-white/90 px-4 py-3 font-mono text-sm font-semibold tracking-[0.14em] uppercase outline-none focus:border-blue-600 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-white dark:focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-2xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            {busy ? "Checking..." : "Lookup"}
          </button>
        </form>
      </div>

      {booking && (
        <BoardingPass
          booking={booking}
          onCopy={() => {
            navigator.clipboard.writeText(booking.pnr);
            notify(`Copied PNR ${booking.pnr}`);
          }}
        />
      )}
    </main>
  );
}

/* ==================== PAGE 5: MY TRIPS ==================== */
function MyTripsPage({ token, openAuth, notify }) {
  const [bookings, setBookings] = useState([]);
  const [selectedPass, setSelectedPass] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!token) return;
    api("/bookings/me", { token })
      .then(setBookings)
      .catch((err) => notify(err.message, "error"));
  };

  useEffect(() => {
    load();
  }, [token]);

  async function cancelBooking(id) {
    setBusy(true);
    try {
      const res = await api(`/bookings/${id}/cancel`, { method: "POST", token });
      notify(`${res.message || "Cancelled"} · Refund: ${formatInr(res.refundAmount)}`);
      load();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-center">
        <div className={`${GLASS_CARD} p-10`}>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Sign in to view your trips</h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-zinc-400">
            Access your boarding passes, seat details, and instant cancellations.
          </p>
          <button
            type="button"
            onClick={openAuth}
            className="mt-5 rounded-2xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Sign in
          </button>
        </div>
      </main>
    );
  }

  const confirmedCount = bookings.filter((b) => b.status === "CONFIRMED").length;
  const activeCount = bookings.filter((b) => ["CONFIRMED", "HELD"].includes(b.status)).length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 pt-8 pb-20">
      <div className={`flex flex-wrap items-end justify-between gap-4 ${GLASS_CARD} p-6`}>
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            {bookings.length} total · {confirmedCount} confirmed · {activeCount} active
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Trips
          </h1>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {bookings.length === 0 ? (
        <div className={`${GLASS_CARD} p-12 text-center text-sm text-slate-500 dark:text-zinc-400`}>
          No trips yet. Book your first flight from the Explore page.
        </div>
      ) : (
        <div className="space-y-3.5">
          {bookings.map((b) => (
            <div
              key={b.bookingId}
              className={`grid grid-cols-1 items-center gap-4 ${GLASS_CARD} p-5 transition hover:border-slate-300 dark:hover:border-zinc-700 md:grid-cols-[1fr_1.6fr_1fr]`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white">{b.pnr}</span>
                  <span className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                    {String(b.status || "").toLowerCase()}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                  <span className="font-mono">{b.flightNumber}</span> · Seats:{" "}
                  {(b.seatNumbers || []).join(", ")}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white">{b.origin}</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatShortDate(b.departure)}
                  </div>
                </div>
                <Plane className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
                <div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white">{b.destination}</div>
                  <div className="text-xs font-semibold tabular-nums text-slate-700 dark:text-zinc-300">
                    {formatInr(b.totalAmount)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPass(b)}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
                >
                  Boarding pass
                </button>
                {["CONFIRMED", "HELD"].includes(b.status) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => cancelBooking(b.bookingId)}
                    className="rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedPass && (
        <div
          onClick={() => setSelectedPass(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg">
            <BoardingPass
              booking={selectedPass}
              onClose={() => setSelectedPass(null)}
              onCopy={() => {
                navigator.clipboard.writeText(selectedPass.pnr);
                notify(`Copied PNR ${selectedPass.pnr}`);
              }}
            />
          </div>
        </div>
      )}
    </main>
  );
}

/* ==================== PAGE 6: ADMIN FLIGHT OPS ==================== */
function AdminOpsPage({ token, userRole, airports, refreshAirports, notify }) {
  const [adminFlights, setAdminFlights] = useState([]);
  const [busy, setBusy] = useState(false);

  const [newAirport, setNewAirport] = useState({ code: "", name: "", city: "" });
  const [newAircraft, setNewAircraft] = useState({
    registrationNo: "VT-SKD",
    model: "Airbus A320neo",
    rows: 6,
    businessRows: 1,
  });
  const [newRoute, setNewRoute] = useState({
    flightNumber: "SB701",
    sourceAirportId: 1,
    destinationAirportId: 2,
  });
  const [newSchedule, setNewSchedule] = useState({
    flightId: 1,
    aircraftId: 1,
    departure: `${defaultSearchDate()}T10:00:00+05:30`,
    arrival: `${defaultSearchDate()}T12:15:00+05:30`,
    baseFare: 4999,
  });

  const loadFlights = () => {
    if (token && userRole === "ADMIN") {
      api("/admin/flights", { token }).then(setAdminFlights).catch(() => {});
    }
  };

  useEffect(() => {
    loadFlights();
  }, [token, userRole]);

  async function postAdmin(path, body, msg, afterFn) {
    setBusy(true);
    try {
      await api(path, { method: "POST", body, token });
      notify(msg);
      if (afterFn) afterFn();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (userRole !== "ADMIN") {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-center">
        <div className={`${GLASS_CARD} p-10 text-sm text-slate-500 dark:text-zinc-400`}>
          Sign in with the Admin demo account (admin@skybook.in) to access Flight Operations.
        </div>
      </main>
    );
  }

  const inputCls =
    "w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-white";

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 pt-8 pb-20">
      <div className={`flex items-center justify-between ${GLASS_CARD} p-6`}>
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Fleet, routes & inventory management
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Flight Operations
          </h1>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
          Admin
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            postAdmin("/airports", newAirport, `Airport ${newAirport.code} added!`, refreshAirports);
          }}
          className={`space-y-3 ${GLASS_CARD} p-6`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" /> 1. Add airport
          </div>
          <input
            required
            maxLength={3}
            placeholder="IATA Code (e.g. JAI)"
            value={newAirport.code}
            onChange={(e) => setNewAirport({ ...newAirport, code: e.target.value.toUpperCase() })}
            className={`${inputCls} font-mono`}
          />
          <input
            required
            placeholder="Airport name"
            value={newAirport.name}
            onChange={(e) => setNewAirport({ ...newAirport, name: e.target.value })}
            className={inputCls}
          />
          <input
            required
            placeholder="City"
            value={newAirport.city}
            onChange={(e) => setNewAirport({ ...newAirport, city: e.target.value })}
            className={inputCls}
          />
          <button
            disabled={busy}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            Register airport
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            postAdmin("/admin/aircraft", newAircraft, `Aircraft ${newAircraft.registrationNo} created!`);
          }}
          className={`space-y-3 ${GLASS_CARD} p-6`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Plane className="h-4 w-4 text-blue-600 dark:text-blue-400" /> 2. Add fleet aircraft
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Reg No (VT-SKD)"
              value={newAircraft.registrationNo}
              onChange={(e) =>
                setNewAircraft({ ...newAircraft, registrationNo: e.target.value.toUpperCase() })
              }
              className={`${inputCls} font-mono`}
            />
            <input
              required
              placeholder="Model"
              value={newAircraft.model}
              onChange={(e) => setNewAircraft({ ...newAircraft, model: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min="2"
              max="30"
              value={newAircraft.rows}
              onChange={(e) => setNewAircraft({ ...newAircraft, rows: Number(e.target.value) })}
              className={inputCls}
              placeholder="Total rows"
            />
            <input
              type="number"
              min="0"
              max="5"
              value={newAircraft.businessRows}
              onChange={(e) => setNewAircraft({ ...newAircraft, businessRows: Number(e.target.value) })}
              className={inputCls}
              placeholder="Business rows"
            />
          </div>
          <button
            disabled={busy}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            Create aircraft & seat layout
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            postAdmin("/admin/flights", newRoute, `Route ${newRoute.flightNumber} created!`, loadFlights);
          }}
          className={`space-y-3 ${GLASS_CARD} p-6`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" /> 3. Create route
          </div>
          <input
            required
            placeholder="Flight number"
            value={newRoute.flightNumber}
            onChange={(e) => setNewRoute({ ...newRoute, flightNumber: e.target.value.toUpperCase() })}
            className={`${inputCls} font-mono`}
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newRoute.sourceAirportId}
              onChange={(e) => setNewRoute({ ...newRoute, sourceAirportId: Number(e.target.value) })}
              className={inputCls}
            >
              {airports.map((a) => (
                <option key={a.id} value={a.id}>
                  From: {a.code}
                </option>
              ))}
            </select>
            <select
              value={newRoute.destinationAirportId}
              onChange={(e) => setNewRoute({ ...newRoute, destinationAirportId: Number(e.target.value) })}
              className={inputCls}
            >
              {airports.map((a) => (
                <option key={a.id} value={a.id}>
                  To: {a.code}
                </option>
              ))}
            </select>
          </div>
          <button
            disabled={busy}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            Create route
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            postAdmin("/admin/flight-instances", newSchedule, "Flight scheduled & live in search!");
          }}
          className={`space-y-3 ${GLASS_CARD} p-6`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" /> 4. Schedule flight instance
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newSchedule.flightId}
              onChange={(e) => setNewSchedule({ ...newSchedule, flightId: Number(e.target.value) })}
              className={inputCls}
            >
              {adminFlights.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.flightNumber} ({f.source?.code} → {f.destination?.code})
                </option>
              ))}
            </select>
            <input
              type="number"
              value={newSchedule.baseFare}
              onChange={(e) => setNewSchedule({ ...newSchedule, baseFare: Number(e.target.value) })}
              className={inputCls}
              placeholder="Base fare"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              value={newSchedule.departure}
              onChange={(e) => setNewSchedule({ ...newSchedule, departure: e.target.value })}
              className={`${inputCls} font-mono text-xs`}
            />
            <input
              value={newSchedule.arrival}
              onChange={(e) => setNewSchedule({ ...newSchedule, arrival: e.target.value })}
              className={`${inputCls} font-mono text-xs`}
            />
          </div>
          <button
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            Publish flight
          </button>
        </form>
      </div>
    </main>
  );
}