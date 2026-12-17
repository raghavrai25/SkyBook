import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Cpu,
  Database,
  Gauge,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Unlock,
  Zap,
} from "lucide-react";
import { api, apiWithMeta, getSeatStreamUrl } from "../api";

const GLASS_CARD =
  "rounded-3xl border border-slate-200/85 bg-white/78 shadow-xs backdrop-blur-xl dark:border-zinc-800/90 dark:bg-[#111216]/74";
const GLASS_SUBCARD =
  "rounded-2xl border border-slate-200/80 bg-white/72 backdrop-blur-md dark:border-zinc-800/85 dark:bg-zinc-900/55";

function defaultDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function EngineeringLabPage({ token, notify }) {
  const [instanceId, setInstanceId] = useState(1);
  const [seats, setSeats] = useState([]);
  const [selectedSeatId, setSelectedSeatId] = useState("");
  const [concurrentUsers, setConcurrentUsers] = useState(10);

  // Metrics & panels state
  const [metrics, setMetrics] = useState(null);
  const [raceReport, setRaceReport] = useState(null);
  const [raceBusy, setRaceBusy] = useState(false);
  const [releaseBusy, setReleaseBusy] = useState(false);

  // Cache test state
  const [cacheProbe, setCacheProbe] = useState({
    origin: "DEL",
    destination: "BOM",
    date: defaultDate(),
  });
  const [cacheResult, setCacheResult] = useState(null);
  const [cacheBusy, setCacheBusy] = useState(false);

  // Rate limit test state
  const [rateLogs, setRateLogs] = useState([]);
  const [rateBusy, setRateBusy] = useState(false);

  // Live SSE monitor state
  const [sseConnected, setSseConnected] = useState(false);
  const [sseEvents, setSseEvents] = useState([]);
  const eventSourceRef = useRef(null);

  const loadMetrics = () => {
    api("/lab/metrics")
      .then(setMetrics)
      .catch(() => {});
  };

  const loadSeats = (id = instanceId) => {
    api(`/flight-instances/${id}/seats`)
      .then((list) => {
        setSeats(list);
        const firstAvail = list.find((s) => s.status === "AVAILABLE");
        setSelectedSeatId((prev) => {
          const stillExists = list.some((s) => String(s.flightSeatId) === String(prev));
          if (stillExists) return prev;
          return firstAvail ? String(firstAvail.flightSeatId) : list[0] ? String(list[0].flightSeatId) : "";
        });
      })
      .catch(() => setSeats([]));
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  useEffect(() => {
    loadSeats(instanceId);

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    const es = new EventSource(getSeatStreamUrl(instanceId));
    eventSourceRef.current = es;

    es.addEventListener("connected", (evt) => {
      setSseConnected(true);
      try {
        const payload = JSON.parse(evt.data);
        setSseEvents((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            type: "CONNECTED",
            summary: `Stream connected · ${payload.activeViewers || 1} active viewer(s)`,
            time: new Date().toLocaleTimeString("en-IN"),
          },
          ...prev.slice(0, 14),
        ]);
      } catch {
        // ignore malformed keepalive
      }
      loadMetrics();
    });

    es.addEventListener("seat-update", (evt) => {
      try {
        const payload = JSON.parse(evt.data);
        const listText = (payload.seatNumbers || []).join(", ") || "seats";
        setSseEvents((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            type: payload.reason || "UPDATE",
            summary: `Seats [${listText}] → ${payload.reason}`,
            time: new Date().toLocaleTimeString("en-IN"),
          },
          ...prev.slice(0, 14),
        ]);
      } catch {
        // ignore
      }
      loadSeats(instanceId);
      loadMetrics();
    });

    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
      if (eventSourceRef.current === es) {
        eventSourceRef.current = null;
      }
    };
  }, [instanceId]);

  const availableSeats = useMemo(
    () => seats.filter((s) => s.status === "AVAILABLE"),
    [seats]
  );

  async function runConcurrencyRace() {
    setRaceBusy(true);
    try {
      const body = {
        flightInstanceId: Number(instanceId),
        flightSeatId: selectedSeatId ? Number(selectedSeatId) : null,
        concurrentUsers: Number(concurrentUsers),
      };
      const report = await api("/lab/concurrency-race", { method: "POST", body });
      setRaceReport(report);
      loadSeats(instanceId);
      loadMetrics();
      notify(
        `Race finished in ${report.totalDurationMs}ms: ${report.winners} won lock, ${report.conflicts} rejected (409)`
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setRaceBusy(false);
    }
  }

  async function releaseWinningHold() {
    if (!raceReport?.winningBookingId) return;
    setReleaseBusy(true);
    try {
      await api(`/lab/release/${raceReport.winningBookingId}`, { method: "POST" });
      notify(`Released hold #${raceReport.winningBookingId} · Seat ${raceReport.seatNumber} is AVAILABLE again`);
      setRaceReport(null);
      loadSeats(instanceId);
      loadMetrics();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setReleaseBusy(false);
    }
  }

  async function probeSearchCache() {
    setCacheBusy(true);
    try {
      const q = `/flights/search?origin=${encodeURIComponent(cacheProbe.origin)}&destination=${encodeURIComponent(
        cacheProbe.destination
      )}&date=${encodeURIComponent(cacheProbe.date)}`;
      const { data, meta } = await apiWithMeta(q);
      setCacheResult({
        status: meta.cacheStatus || "UNKNOWN",
        count: Array.isArray(data) ? data.length : 0,
        checkedAt: new Date().toLocaleTimeString("en-IN"),
      });
      loadMetrics();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setCacheBusy(false);
    }
  }

  async function evictSearchCache() {
    setCacheBusy(true);
    try {
      await api("/lab/cache/evict", { method: "POST" });
      setCacheResult(null);
      loadMetrics();
      notify("Search cache evicted — next search will be a fresh CACHE MISS");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setCacheBusy(false);
    }
  }

  async function fireRateBurst(count = 10) {
    setRateBusy(true);
    const batch = [];
    for (let i = 1; i <= count; i++) {
      try {
        const { data, meta } = await apiWithMeta("/lab/rate-limit-probe");
        batch.push({
          seq: i,
          code: meta.status,
          remaining: meta.rateLimitRemaining ?? "—",
          limit: meta.rateLimitLimit ?? "8",
          detail: data?.status || "ALLOWED",
        });
      } catch (err) {
        batch.push({
          seq: i,
          code: err.status || 429,
          remaining: err.meta?.rateLimitRemaining ?? "0",
          limit: err.meta?.rateLimitLimit ?? "8",
          detail: err.message || "Too Many Requests",
        });
      }
    }
    setRateLogs(batch);
    loadMetrics();
    setRateBusy(false);
    const blocked = batch.filter((r) => r.code === 429).length;
    notify(`Sent ${count} rapid probes: ${count - blocked} allowed, ${blocked} rate-limited (429)`);
  }

  async function resetRateBuckets() {
    await api("/lab/rate-limit-probe/reset", { method: "POST" }).catch(() => {});
    setRateLogs([]);
    loadMetrics();
    notify("Token-bucket rate limiters refilled");
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 pt-8 pb-20">
      {/* Header Banner */}
      <section className={`${GLASS_CARD} p-6 sm:p-7`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Milestone B · Real-time engine & system design verification
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Engineering Lab
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                sseConnected
                  ? "border-emerald-200 bg-emerald-50/90 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "border-slate-200 bg-slate-100 text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              SSE {sseConnected ? "Connected" : "Reconnecting"}
            </span>
            <button
              type="button"
              onClick={() => {
                loadMetrics();
                loadSeats(instanceId);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync metrics
            </button>
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className={`${GLASS_SUBCARD} p-4`}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>SSE Viewers</span>
              <Radio className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics?.sse?.activeConnections ?? 0}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
              {metrics?.sse?.totalBroadcasts ?? 0} total broadcasts
            </div>
          </div>

          <div className={`${GLASS_SUBCARD} p-4`}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>Cache Hit Rate</span>
              <Database className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics?.cache?.hitRatePct ?? 0}%
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
              {metrics?.cache?.hits ?? 0} hits · {metrics?.cache?.misses ?? 0} misses
            </div>
          </div>

          <div className={`${GLASS_SUBCARD} p-4`}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>Rate Limiter</span>
              <Gauge className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics?.rateLimit?.totalBlocked ?? 0} <span className="text-xs font-normal text-slate-400">429s</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
              {metrics?.rateLimit?.totalAllowed ?? 0} allowed requests
            </div>
          </div>

          <div className={`${GLASS_SUBCARD} p-4`}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>Available Seats</span>
              <Cpu className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {availableSeats.length} <span className="text-xs font-normal text-slate-400">/ {seats.length}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
              Flight instance #{instanceId}
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid: 10-User Concurrency Race + Live SSE Feed */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        {/* 1. Concurrency Race Simulator */}
        <section className={`${GLASS_CARD} space-y-5 p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Zap className="h-3.5 w-3.5" /> Pessimistic Row Locking (SELECT ... FOR UPDATE)
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                Concurrent seat lock race
              </h2>
            </div>
            {raceReport?.winningBookingId && (
              <button
                type="button"
                disabled={releaseBusy}
                onClick={releaseWinningHold}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <Unlock className="h-3.5 w-3.5" />
                {releaseBusy ? "Releasing..." : `Release Hold #${raceReport.winningBookingId}`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`${GLASS_SUBCARD} p-3`}>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Flight Instance ID
              </label>
              <input
                type="number"
                min="1"
                value={instanceId}
                onChange={(e) => setInstanceId(Math.max(1, Number(e.target.value || 1)))}
                className="mt-1 w-full bg-transparent font-mono text-sm font-semibold text-slate-900 outline-none dark:text-white"
              />
            </div>

            <div className={`${GLASS_SUBCARD} p-3`}>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Target Seat
              </label>
              <select
                value={selectedSeatId}
                onChange={(e) => setSelectedSeatId(e.target.value)}
                className="mt-1 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white"
              >
                {seats.length === 0 ? (
                  <option value="">Auto-pick available</option>
                ) : (
                  seats.map((s) => (
                    <option key={s.flightSeatId} value={s.flightSeatId}>
                      {s.seatNumber} ({s.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className={`${GLASS_SUBCARD} p-3`}>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Simultaneous Users
              </label>
              <select
                value={concurrentUsers}
                onChange={(e) => setConcurrentUsers(Number(e.target.value))}
                className="mt-1 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white"
              >
                {[5, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} parallel threads
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={raceBusy}
            onClick={runConcurrencyRace}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {raceBusy
              ? `Firing ${concurrentUsers} concurrent requests...`
              : `Launch ${concurrentUsers}-User Simultaneous Seat Attack`}
          </button>

          {raceReport && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 border-t border-slate-100 pt-4 dark:border-zinc-800/80"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-4 py-3 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Seat {raceReport.seatNumber}: {raceReport.winners} winner · {raceReport.conflicts} rejected (409 Conflict)
                </span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  {raceReport.totalDurationMs}ms total
                </span>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100/95 text-[11px] font-semibold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
                    <tr>
                      <th className="px-3.5 py-2">Thread</th>
                      <th className="px-3.5 py-2">Outcome</th>
                      <th className="px-3.5 py-2">HTTP</th>
                      <th className="px-3.5 py-2">Latency</th>
                      <th className="px-3.5 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/75">
                    {(raceReport.results || []).map((r) => {
                      const won = r.outcome === "WON_LOCK";
                      return (
                        <tr key={r.threadId} className="bg-white/60 dark:bg-zinc-950/40">
                          <td className="px-3.5 py-2 font-mono font-semibold text-slate-800 dark:text-zinc-200">
                            #{r.threadId}
                          </td>
                          <td className="px-3.5 py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                won
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                              }`}
                            >
                              {r.outcome}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-zinc-400">
                            {r.httpStatus}
                          </td>
                          <td className="px-3.5 py-2 font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                            {r.latencyMs}ms
                          </td>
                          <td className="px-3.5 py-2 text-slate-500 dark:text-zinc-400">
                            {won ? `PNR ${r.pnr}` : r.detail}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
        </section>

        {/* 2. Live SSE Broadcast Event Log */}
        <section className={`${GLASS_CARD} space-y-4 p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Activity className="h-3.5 w-3.5" /> Server-Sent Events
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                Live seat stream log
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 dark:text-zinc-500">
              #{instanceId}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Run a concurrency race or book/cancel a seat in another tab to watch live after-commit broadcasts here.
          </p>

          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {sseEvents.length === 0 ? (
              <div className={`${GLASS_SUBCARD} p-8 text-center text-xs text-slate-400 dark:text-zinc-500`}>
                Listening for SSE events on flight instance #{instanceId}...
              </div>
            ) : (
              sseEvents.map((ev) => (
                <div key={ev.id} className={`${GLASS_SUBCARD} flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs`}>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-800 dark:text-zinc-200">
                      {ev.summary}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                      {ev.type}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                    {ev.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Grid: Search Cache Inspector + Token-Bucket Rate Limiter */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* 3. Search Cache Inspector */}
        <section className={`${GLASS_CARD} space-y-4 p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Database className="h-3.5 w-3.5" /> 60s TTL + Auto-Eviction
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                Search cache inspector
              </h2>
            </div>
            <button
              type="button"
              disabled={cacheBusy}
              onClick={evictSearchCache}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-3.5 w-3.5" /> Evict cache
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className={`${GLASS_SUBCARD} p-2.5`}>
              <label className="block text-[10px] font-medium text-slate-400">Origin</label>
              <input
                maxLength={3}
                value={cacheProbe.origin}
                onChange={(e) => setCacheProbe({ ...cacheProbe, origin: e.target.value.toUpperCase() })}
                className="mt-0.5 w-full bg-transparent font-mono text-sm font-semibold uppercase text-slate-900 outline-none dark:text-white"
              />
            </div>
            <div className={`${GLASS_SUBCARD} p-2.5`}>
              <label className="block text-[10px] font-medium text-slate-400">Destination</label>
              <input
                maxLength={3}
                value={cacheProbe.destination}
                onChange={(e) => setCacheProbe({ ...cacheProbe, destination: e.target.value.toUpperCase() })}
                className="mt-0.5 w-full bg-transparent font-mono text-sm font-semibold uppercase text-slate-900 outline-none dark:text-white"
              />
            </div>
            <div className={`${GLASS_SUBCARD} p-2.5`}>
              <label className="block text-[10px] font-medium text-slate-400">Date</label>
              <input
                type="date"
                value={cacheProbe.date}
                onChange={(e) => setCacheProbe({ ...cacheProbe, date: e.target.value })}
                className="mt-0.5 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white dark:[color-scheme:dark]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={cacheBusy}
            onClick={probeSearchCache}
            className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            {cacheBusy ? "Querying..." : "Send search query (watch MISS -> HIT)"}
          </button>

          {cacheResult && (
            <div className={`${GLASS_SUBCARD} flex items-center justify-between px-4 py-3 text-xs`}>
              <div className="flex items-center gap-2.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                    cacheResult.status === "HIT"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                  }`}
                >
                  X-Cache-Status: {cacheResult.status}
                </span>
                <span className="text-slate-600 dark:text-zinc-300">
                  {cacheResult.count} flight(s) returned
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">{cacheResult.checkedAt}</span>
            </div>
          )}
        </section>

        {/* 4. Token-Bucket Rate Limiter */}
        <section className={`${GLASS_CARD} space-y-4 p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <ShieldAlert className="h-3.5 w-3.5" /> Per-IP Token Bucket (8 req / 10s lab bucket)
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                Rate limit burst tester
              </h2>
            </div>
            <button
              type="button"
              onClick={resetRateBuckets}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Refill bucket
            </button>
          </div>

          <button
            type="button"
            disabled={rateBusy}
            onClick={() => fireRateBurst(10)}
            className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-blue-500 dark:hover:text-white"
          >
            {rateBusy ? "Sending 10 probes..." : "Fire 10 rapid requests (trigger 429)"}
          </button>

          {rateLogs.length > 0 && (
            <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-5">
              {rateLogs.map((item) => {
                const limited = item.code === 429;
                return (
                  <div
                    key={item.seq}
                    className={`rounded-xl border px-2.5 py-2 text-[11px] ${
                      limited
                        ? "border-rose-200 bg-rose-50/90 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                        : "border-slate-200/80 bg-white/80 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono font-bold">
                      <span>#{item.seq}</span>
                      <span>{item.code}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] opacity-75">
                      rem: {item.remaining}/{item.limit}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}