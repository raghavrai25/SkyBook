import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { geoMercator, geoPath } from "d3-geo";
import {
  CloudSun,
  Wind,
  AlertTriangle,
  Navigation,
  ArrowRight,
  ChevronRight,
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
  DEL: { lat: 28.5562, lon: 77.1, city: "New Delhi" },
  BOM: { lat: 19.0896, lon: 72.8656, city: "Mumbai" },
  BLR: { lat: 13.1986, lon: 77.7066, city: "Bengaluru" },
  HYD: { lat: 17.2403, lon: 78.4294, city: "Hyderabad" },
  GOI: { lat: 15.3808, lon: 73.8314, city: "Goa" },
  CCU: { lat: 22.6547, lon: 88.4467, city: "Kolkata" },
  MAA: { lat: 12.9941, lon: 80.1709, city: "Chennai" },
  AMD: { lat: 23.0772, lon: 72.6347, city: "Ahmedabad" },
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
        city: match?.city || FALLBACK_COORDS[code].city || code,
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
    <div className="grid grid-cols-1 items-stretch gap-7 rounded-3xl border border-slate-200/90 bg-white/80 p-5 shadow-sm backdrop-blur-md dark:border-zinc-800/90 dark:bg-[#111216]/74 lg:grid-cols-[1.05fr_0.95fr] lg:p-7">
      {/* Left: Official GeoJSON India Route Map */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-[#F4F7FB]/90 p-4 dark:border-zinc-800 dark:bg-[#0B0C10]/90">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <Navigation className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            Route Network • India
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700/80">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {originNode.city}
          </span>
        </div>

        {!projection ? (
          <div className="flex h-[390px] items-center justify-center text-xs text-slate-400 dark:text-zinc-500">
            Loading India route map...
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
                    strokeWidth={isHighlighted ? "2.6" : "1.6"}
                    strokeDasharray={isHighlighted ? "none" : "4 5"}
                    opacity={isHighlighted ? 1 : 0.72}
                  />
                  <circle r={isHighlighted ? "3.6" : "2.4"} fill="#38BDF8" filter="url(#jetGlow)">
                    <animateMotion dur={`${2.6 + idx * 0.45}s`} repeatCount="indefinite" path={pathD} />
                  </circle>
                </g>
              );
            })}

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
                    <circle cx={node.x} cy={node.y} r="13" fill="#2563EB" opacity="0.2">
                      <animate attributeName="r" values="9;16;9" dur="2.4s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.28;0.05;0.28" dur="2.4s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isOrigin ? "5.6" : isDest ? "4.4" : "3"}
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
                    className={`select-none font-sans text-[11px] font-semibold tracking-tight ${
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

        <div className="mt-1 flex min-h-[28px] items-center justify-center">
          {hoveredInfo ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-700 shadow-xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <span className="font-semibold text-slate-900 dark:text-white">
                {originNode.city} → {hoveredInfo.dest.city}
              </span>
              <span className="text-slate-300 dark:text-zinc-700">·</span>
              <span className="tabular-nums">{hoveredInfo.km.toLocaleString("en-IN")} km</span>
            </motion.div>
          ) : hoveredState ? (
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{hoveredState}</span>
          ) : (
            <span className="text-xs text-slate-400 dark:text-zinc-500">
              Hover a city for distance, or click to view fares
            </span>
          )}
        </div>
      </div>

      {/* Right: Clean Hub Switcher, Weather & Refined Departures List */}
      <div className="flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Origin Hub
              </p>
              <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {originNode.city}{" "}
                <span className="font-normal text-slate-400 dark:text-zinc-500">{activeOrigin}</span>
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {["DEL", "BOM", "BLR", "HYD", "CCU", "GOI"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectOrigin(code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    activeOrigin === code
                      ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-zinc-950"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {/* Clean Weather Strip */}
          {weather && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-zinc-800/90 dark:bg-zinc-900/50">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-700 shadow-xs ring-1 ring-slate-200/70 dark:bg-zinc-800 dark:text-zinc-200 dark:ring-zinc-700">
                  <CloudSun className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Current weather in {originNode.city}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {Math.round(weather.temperatureC)}°C · {weather.condition}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-slate-600 dark:text-zinc-300">
                  <Wind className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" />
                  {weather.windKmh} km/h
                </div>
                {weather.adverse ? (
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3 w-3" /> Weather advisory
                  </div>
                ) : (
                  <div className="mt-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    On-time conditions
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Redesigned Minimalist Airline Departures Card (No AI Neon / No Hacker Mono) */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#14151A]">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-zinc-800/80">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                Scheduled Departures
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live schedule
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-zinc-800/75">
              {loadingBoard ? (
                <div className="space-y-3 p-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-11 animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800/60"
                    />
                  ))}
                </div>
              ) : liveDepartures.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No direct departures available for this date.
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {liveDepartures.slice(0, 5).map((f, i) => {
                    const destCity = hubPoints[f.destination]?.city || f.destination;
                    return (
                      <motion.div
                        key={`${activeOrigin}-${f.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2, delay: i * 0.03 }}
                        onMouseEnter={() => setHoveredDest(f.destination)}
                        onMouseLeave={() => setHoveredDest(null)}
                        onClick={() => onBookFlight(f)}
                        className="group flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-slate-50/90 dark:hover:bg-zinc-800/45"
                      >
                        {/* Left: Clean Time + Route Hierarchy */}
                        <div className="flex items-center gap-3.5">
                          <div className="w-[70px] shrink-0">
                            <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatTime(f.departure)}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                              {f.flightNumber}
                            </div>
                          </div>

                          <div className="h-7 w-px bg-slate-200/80 dark:bg-zinc-800" />

                          <div>
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                              <span>{destCity}</span>
                              <span className="text-xs font-medium text-slate-400 dark:text-zinc-500">
                                ({f.destination})
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                              <span>Non-stop</span>
                              <span>·</span>
                              <span className="tabular-nums">{f.availableSeats} seats left</span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Clean Neutral Price + Subtle Action */}
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                              ₹{Math.round(Number(f.baseFare)).toLocaleString("en-IN")}
                            </div>
                          </div>

                          <span className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-200 dark:group-hover:border-white dark:group-hover:bg-white dark:group-hover:text-zinc-950">
                            Book
                            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}