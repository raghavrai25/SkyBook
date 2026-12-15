import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { geoMercator, geoPath } from "d3-geo";
import {
  CloudSun,
  Wind,
  Plane,
  AlertTriangle,
  Navigation,
  Radio,
  ArrowRight,
} from "lucide-react";
import { api } from "../api";

const NETWORK_ROUTES = {
  DEL: ["BOM", "BLR", "GOI", "HYD", "CCU"],
  BOM: ["DEL", "BLR", "GOI"],
  BLR: ["DEL", "BOM"],
  HYD: ["BLR", "DEL"],
  CCU: ["BLR", "DEL"],
  GOI: ["BOM", "DEL"],
};

const FALLBACK_COORDS = {
  DEL: { lat: 28.5562, lon: 77.1 },
  BOM: { lat: 19.0896, lon: 72.8656 },
  BLR: { lat: 13.1986, lon: 77.7066 },
  HYD: { lat: 17.2403, lon: 78.4294 },
  GOI: { lat: 15.3808, lon: 73.8314 },
  CCU: { lat: 22.6547, lon: 88.4467 },
  MAA: { lat: 12.9941, lon: 80.1709 },
  AMD: { lat: 23.0772, lon: 72.6347 },
};

const LABEL_OFFSET = {
  DEL: { dx: 10, dy: -6, anchor: "start" },
  AMD: { dx: -10, dy: 4, anchor: "end" },
  BOM: { dx: -10, dy: 4, anchor: "end" },
  GOI: { dx: -10, dy: 4, anchor: "end" },
  BLR: { dx: -10, dy: 11, anchor: "end" },
  MAA: { dx: 10, dy: 5, anchor: "start" },
  HYD: { dx: 10, dy: 4, anchor: "start" },
  CCU: { dx: 10, dy: 4, anchor: "start" },
};

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

function formatTime(iso) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function IndiaRouteMap({
  airports,
  activeOrigin,
  onSelectOrigin,
  onLaunchRoute,
  liveDepartures,
  loadingBoard,
  onBookFlight,
}) {
  const [geoData, setGeoData] = useState(null);
  const [weather, setWeather] = useState(null);
  const [hoveredDest, setHoveredDest] = useState(null);
  const [hoveredState, setHoveredState] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/india.geojson")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setGeoData(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Project official GeoJSON & airport lat/lng using identical d3-geo Mercator math
  const { projection, statePaths } = useMemo(() => {
    if (!geoData) return { projection: null, statePaths: [] };
    const proj = geoMercator().fitExtent(
      [
        [18, 14],
        [442, 476],
      ],
      geoData
    );
    const pathGen = geoPath().projection(proj);
    const features = geoData.type === "FeatureCollection" ? geoData.features : [geoData];
    const paths = features
      .map((f, idx) => ({
        id: `${f.properties?.name || "region"}-${idx}`,
        name: f.properties?.name || "",
        d: pathGen(f),
      }))
      .filter((item) => Boolean(item.d));
    return { projection: proj, statePaths: paths };
  }, [geoData]);

  const hubPoints = useMemo(() => {
    const map = {};
    for (const code of Object.keys(FALLBACK_COORDS)) {
      const match = airports.find((a) => a.code === code);
      const lat = match?.latitude ?? FALLBACK_COORDS[code].lat;
      const lon = match?.longitude ?? FALLBACK_COORDS[code].lon;
      const projected = projection ? projection([lon, lat]) : [230, 245];
      map[code] = {
        code,
        city: match?.city || code,
        name: match?.name || code,
        lat,
        lon,
        x: projected?.[0] ?? 230,
        y: projected?.[1] ?? 245,
      };
    }
    return map;
  }, [airports, projection]);

  useEffect(() => {
    let ignore = false;
    api(`/weather/${activeOrigin}`)
      .then((res) => {
        if (!ignore) setWeather(res);
      })
      .catch(() => {
        if (!ignore) setWeather(null);
      });
    return () => {
      ignore = true;
    };
  }, [activeOrigin]);

  const originNode = hubPoints[activeOrigin] || hubPoints.DEL;
  const destinations = (NETWORK_ROUTES[activeOrigin] || NETWORK_ROUTES.DEL).filter(
    (code) => hubPoints[code]
  );

  const hoveredInfo =
    hoveredDest && hubPoints[hoveredDest]
      ? {
          dest: hubPoints[hoveredDest],
          km: haversineKm(
            originNode.lat,
            originNode.lon,
            hubPoints[hoveredDest].lat,
            hubPoints[hoveredDest].lon
          ),
        }
      : null;

  return (
    <div className="grid grid-cols-1 items-stretch gap-7 rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur-md dark:border-zinc-800/90 dark:bg-[#111216]/95 lg:grid-cols-[1.05fr_0.95fr] lg:p-7">
      {/* Left: Exact Official GeoJSON India Map */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-[#F4F7FB]/90 p-4 dark:border-zinc-800 dark:bg-[#0B0C10]/90">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            <Navigation className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            Indian Airspace • Live GeoJSON
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700/80">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Hub: {originNode.city}
          </span>
        </div>

        {!projection ? (
          <div className="flex h-[390px] items-center justify-center font-mono text-xs text-slate-400 dark:text-zinc-500">
            Loading official India map geometry...
          </div>
        ) : (
          <svg viewBox="0 0 460 490" className="mx-auto h-[380px] w-full max-w-[440px] sm:h-[430px]">
            <defs>
              <linearGradient id="routeArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>
              <filter id="jetGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Official States & UTs Polygons (Complete J&K, Ladakh, Islands, Seven Sisters) */}
            <g>
              {statePaths.map((region) => (
                <path
                  key={region.id}
                  d={region.d}
                  onMouseEnter={() => setHoveredState(region.name)}
                  onMouseLeave={() => setHoveredState("")}
                  className="fill-white stroke-slate-300/90 transition-colors duration-150 hover:fill-blue-50/90 dark:fill-zinc-900/95 dark:stroke-zinc-700/80 dark:hover:fill-zinc-800/90"
                  strokeWidth="0.7"
                  strokeLinejoin="round"
                />
              ))}
            </g>

            {/* Animated Curved Flight Arcs */}
            {destinations.map((destCode, idx) => {
              const target = hubPoints[destCode];
              const midX = (originNode.x + target.x) / 2 + (idx % 2 === 0 ? -14 : 14);
              const midY = (originNode.y + target.y) / 2 - 26;
              const pathD = `M ${originNode.x} ${originNode.y} Q ${midX} ${midY} ${target.x} ${target.y}`;
              const isHighlighted = hoveredDest === destCode;

              return (
                <g key={`${activeOrigin}-${destCode}`} className="pointer-events-none">
                  <motion.path
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    d={pathD}
                    fill="none"
                    stroke="url(#routeArcGrad)"
                    strokeWidth={isHighlighted ? "2.8" : "1.7"}
                    strokeDasharray={isHighlighted ? "none" : "4 5"}
                    opacity={isHighlighted ? 1 : 0.78}
                  />
                  <circle r={isHighlighted ? "3.8" : "2.6"} fill="#38BDF8" filter="url(#jetGlow)">
                    <animateMotion dur={`${2.5 + idx * 0.45}s`} repeatCount="indefinite" path={pathD} />
                  </circle>
                </g>
              );
            })}

            {/* Airport Hub Pins on Exact Real Coordinates */}
            {Object.values(hubPoints).map((node) => {
              const isOrigin = node.code === activeOrigin;
              const isDest = destinations.includes(node.code);
              const offset = LABEL_OFFSET[node.code] || { dx: 10, dy: 4, anchor: "start" };
              return (
                <g
                  key={node.code}
                  className="cursor-pointer"
                  onClick={() => {
                    if (isOrigin) return;
                    if (isDest) onLaunchRoute(activeOrigin, node.code);
                    else onSelectOrigin(node.code);
                  }}
                  onMouseEnter={() => isDest && setHoveredDest(node.code)}
                  onMouseLeave={() => setHoveredDest(null)}
                >
                  {isOrigin && (
                    <circle cx={node.x} cy={node.y} r="13" fill="#2563EB" opacity="0.22">
                      <animate attributeName="r" values="9;17;9" dur="2.3s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.3;0.05;0.3" dur="2.3s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isOrigin ? "5.8" : isDest ? "4.5" : "3"}
                    className={
                      isOrigin
                        ? "fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-zinc-950"
                        : isDest
                        ? "fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-950"
                        : "fill-slate-400 stroke-white dark:fill-zinc-600 dark:stroke-zinc-950"
                    }
                    strokeWidth="1.8"
                  />
                  <text
                    x={node.x + offset.dx}
                    y={node.y + offset.dy}
                    textAnchor={offset.anchor}
                    className={`select-none font-mono text-[11px] font-bold ${
                      isOrigin
                        ? "fill-blue-700 dark:fill-blue-400"
                        : isDest
                        ? "fill-slate-900 dark:fill-zinc-100"
                        : "fill-slate-400 dark:fill-zinc-500"
                    }`}
                  >
                    {node.code}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* Great-Circle Distance / Hovered State Telemetry Bar */}
        <div className="mt-1 flex min-h-[28px] items-center justify-center">
          {hoveredInfo ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3.5 py-1 font-mono text-[11px] font-semibold text-blue-700 shadow-xs dark:border-blue-500/30 dark:bg-zinc-900 dark:text-blue-300"
            >
              <span>
                {activeOrigin} → {hoveredInfo.dest.code}
              </span>
              <span className="text-slate-300 dark:text-zinc-700">•</span>
              <span>{hoveredInfo.km.toLocaleString("en-IN")} km</span>
              <span className="text-slate-300 dark:text-zinc-700">•</span>
              <span>Click to open fares</span>
            </motion.div>
          ) : hoveredState ? (
            <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Airspace Sector: {hoveredState}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
              Hover any hub pin for real distance • Click to search route
            </span>
          )}
        </div>
      </div>

      {/* Right: Unified Hub Switcher + Live Weather + Airport Split-Flap Departure Board */}
      <div className="flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Live Hub Command Deck
              </p>
              <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {originNode.city} ({activeOrigin})
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {["DEL", "BOM", "BLR", "HYD", "CCU", "GOI"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectOrigin(code)}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition ${
                    activeOrigin === code
                      ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {weather && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/70">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-blue-600 shadow-xs ring-1 ring-slate-200/70 dark:bg-zinc-800 dark:text-blue-400 dark:ring-zinc-700">
                  <CloudSun className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                    Live METAR Weather ({weather.iata})
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {Math.round(weather.temperatureC)}°C • {weather.condition}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-zinc-300">
                  <Wind className="h-3.5 w-3.5 text-slate-400" />
                  {weather.windKmh} km/h
                </div>
                {weather.adverse ? (
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3 w-3" /> Weather Advisory
                  </div>
                ) : (
                  <div className="mt-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Clear Departures
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Airport Split-Flap Live Departure Board */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-950 text-slate-100 shadow-inner dark:border-zinc-800">
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              <span>DEPARTURES BOARD • {activeOrigin}</span>
              <span className="text-emerald-400">● LIVE DB</span>
            </div>

            <div className="divide-y divide-zinc-800/80">
              {loadingBoard ? (
                <div className="px-4 py-8 text-center font-mono text-xs text-zinc-500">
                  SYNCING FLIGHT SCHEDULE...
                </div>
              ) : liveDepartures.length === 0 ? (
                <div className="px-4 py-8 text-center font-mono text-xs text-zinc-500">
                  NO DIRECT DEPARTURES FOR THIS DATE
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {liveDepartures.slice(0, 5).map((f, i) => (
                    <motion.div
                      key={`${activeOrigin}-${f.id}`}
                      initial={{ opacity: 0, rotateX: -75 }}
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={{ opacity: 0, rotateX: 60 }}
                      transition={{ duration: 0.32, delay: i * 0.05 }}
                      onMouseEnter={() => setHoveredDest(f.destination)}
                      onMouseLeave={() => setHoveredDest(null)}
                      onClick={() => onBookFlight(f)}
                      className="group flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition hover:bg-zinc-900"
                    >
                      <div className="flex items-center gap-3">
                        <span className="rounded bg-zinc-800 px-2 py-1 font-mono text-xs font-bold tracking-wider text-amber-300">
                          {f.flightNumber}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                            {f.origin} <Plane className="h-3 w-3 text-sky-400" /> {f.destination}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-400">
                            {formatTime(f.departure)} • {f.availableSeats} seats open
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold tabular-nums text-emerald-400">
                          ₹{Math.round(f.baseFare)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-2.5 py-1 font-mono text-[10px] font-bold text-sky-300 transition group-hover:bg-blue-600 group-hover:text-white">
                          BOOK <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}