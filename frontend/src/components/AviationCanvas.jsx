import { useEffect, useRef } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import land110m from "world-atlas/land-110m.json";

// 5 well-spaced global routes across the full screen (not cluttered, bigger planes)
const GLOBAL_ROUTES = [
  { from: [-73.78, 40.64], to: [-0.45, 51.47], progress: 0.15, speed: 0.00055, scale: 1.55, arcLift: 0.24 }, // JFK -> LHR
  { from: [77.1, 28.56], to: [-0.45, 51.47], progress: 0.58, speed: 0.00052, scale: 1.65, arcLift: 0.26 }, // DEL -> LHR
  { from: [72.87, 19.09], to: [139.78, 35.55], progress: 0.32, speed: 0.0005, scale: 1.6, arcLift: 0.22 }, // BOM -> HND
  { from: [77.71, 13.2], to: [151.18, -33.95], progress: 0.76, speed: 0.00046, scale: 1.58, arcLift: 0.2 }, // BLR -> SYD
  { from: [-118.4, 33.94], to: [-46.47, -23.43], progress: 0.44, speed: 0.00048, scale: 1.52, arcLift: 0.2 }, // LAX -> GRU
];

const HUB_CITIES = [
  { code: "DEL", coords: [77.1, 28.56] },
  { code: "BOM", coords: [72.87, 19.09] },
  { code: "BLR", coords: [77.71, 13.2] },
  { code: "LHR", coords: [-0.45, 51.47] },
  { code: "DXB", coords: [55.36, 25.25] },
  { code: "SIN", coords: [103.99, 1.36] },
  { code: "HND", coords: [139.78, 35.55] },
  { code: "SYD", coords: [151.18, -33.95] },
  { code: "JFK", coords: [-73.78, 40.64] },
  { code: "LAX", coords: [-118.4, 33.94] },
  { code: "GRU", coords: [-46.47, -23.43] },
];

function quadPoint(p0, cp, p1, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * cp.x + t * t * p1.x,
    y: inv * inv * p0.y + 2 * inv * t * cp.y + t * t * p1.y,
  };
}

function quadAngle(p0, cp, p1, t) {
  const dx = 2 * (1 - t) * (cp.x - p0.x) + 2 * t * (p1.x - cp.x);
  const dy = 2 * (1 - t) * (cp.y - p0.y) + 2 * t * (p1.y - cp.y);
  return Math.atan2(dy, dx);
}

// Bigger, crisp commercial jetliner silhouette oriented along +X
function drawJetliner(ctx, x, y, heading, isDark, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(scale, scale);

  // Soft glow around aircraft
  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 17);
  halo.addColorStop(0, isDark ? "rgba(125, 211, 252, 0.28)" : "rgba(37, 99, 235, 0.16)");
  halo.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();

  const bodyColor = isDark ? "rgba(224, 242, 254, 0.85)" : "rgba(30, 64, 175, 0.72)";
  const wingColor = isDark ? "rgba(125, 211, 252, 0.78)" : "rgba(59, 130, 246, 0.65)";

  // Swept main wings
  ctx.fillStyle = wingColor;
  ctx.beginPath();
  ctx.moveTo(3.4, -1.1);
  ctx.lineTo(-2.8, -11.4);
  ctx.lineTo(-4.6, -10.8);
  ctx.lineTo(-1.1, -1.1);
  ctx.lineTo(-1.1, 1.1);
  ctx.lineTo(-4.6, 10.8);
  ctx.lineTo(-2.8, 11.4);
  ctx.lineTo(3.4, 1.1);
  ctx.closePath();
  ctx.fill();

  // Horizontal tail stabilizers
  ctx.beginPath();
  ctx.moveTo(-6.4, -0.85);
  ctx.lineTo(-10.0, -4.6);
  ctx.lineTo(-11.0, -4.1);
  ctx.lineTo(-9.1, -0.75);
  ctx.lineTo(-9.1, 0.75);
  ctx.lineTo(-11.0, 4.1);
  ctx.lineTo(-10.0, 4.6);
  ctx.lineTo(-6.4, 0.85);
  ctx.closePath();
  ctx.fill();

  // Fuselage
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(11.8, 0);
  ctx.quadraticCurveTo(8.8, -1.5, 4.8, -1.4);
  ctx.lineTo(-7.6, -1.05);
  ctx.lineTo(-11.3, 0);
  ctx.lineTo(-7.6, 1.05);
  ctx.lineTo(4.8, 1.4);
  ctx.quadraticCurveTo(8.8, 1.5, 11.8, 0);
  ctx.closePath();
  ctx.fill();

  // Twin engine pods
  ctx.beginPath();
  ctx.ellipse(0.6, -3.9, 1.7, 0.68, 0, 0, Math.PI * 2);
  ctx.ellipse(0.6, 3.9, 1.7, 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export default function AviationCanvas({ enabled = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    const worldLand = feature(land110m, land110m.objects.land);

    // Offscreen canvas for caching the full-screen world map (locked 60fps)
    const mapCanvas = document.createElement("canvas");
    const mapCtx = mapCanvas.getContext("2d");

    let indiaGeo = null;
    let cancelled = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let lastDark = null;

    let projectedRoutes = [];
    let projectedHubs = [];

    const buildProjection = () => {
      // Edge-to-edge panoramic Mercator framing all continents cleanly
      const scale = Math.max(width / 5.75, height / 2.85);
      return geoMercator()
        .center([16, 18])
        .scale(scale)
        .translate([width * 0.5, height * 0.52]);
    };

    const renderStaticMap = (isDark) => {
      const projection = buildProjection();
      const pad = 28; // Extra bleed for smooth mouse parallax
      const mapW = width + pad * 2;
      const mapH = height + pad * 2;

      mapCanvas.width = Math.floor(mapW * dpr);
      mapCanvas.height = Math.floor(mapH * dpr);
      mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mapCtx.clearRect(0, 0, mapW, mapH);

      mapCtx.save();
      mapCtx.translate(pad, pad);

      // 1. Subtle world latitude/longitude grid lines
      mapCtx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.045)" : "rgba(15, 23, 42, 0.04)";
      mapCtx.lineWidth = 1;
      const step = 92;
      mapCtx.beginPath();
      for (let x = -pad; x < width + pad; x += step) {
        mapCtx.moveTo(x, -pad);
        mapCtx.lineTo(x, height + pad);
      }
      for (let y = -pad; y < height + pad; y += step) {
        mapCtx.moveTo(-pad, y);
        mapCtx.lineTo(width + pad, y);
      }
      mapCtx.stroke();

      const mapPath = geoPath(projection, mapCtx);

      // 2. Low-opacity world continents base fill
      mapCtx.beginPath();
      mapPath(worldLand);
      mapCtx.fillStyle = isDark ? "rgba(148, 163, 184, 0.085)" : "rgba(71, 85, 105, 0.075)";
      mapCtx.fill();

      // 3. Modern dotted-matrix texture clipped strictly inside landmasses
      mapCtx.save();
      mapCtx.beginPath();
      mapPath(worldLand);
      mapCtx.clip();

      const dotGap = 11;
      mapCtx.fillStyle = isDark ? "rgba(148, 163, 184, 0.18)" : "rgba(71, 85, 105, 0.16)";
      for (let y = -pad; y < height + pad; y += dotGap) {
        for (let x = -pad; x < width + pad; x += dotGap) {
          mapCtx.fillRect(x, y, 1.4, 1.4);
        }
      }
      mapCtx.restore();

      // 4. Clean subtle coastline outlines
      mapCtx.beginPath();
      mapPath(worldLand);
      mapCtx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.17)" : "rgba(71, 85, 105, 0.14)";
      mapCtx.lineWidth = 0.85;
      mapCtx.stroke();

      // 5. Official India complete border overlay (subtle home accent)
      if (indiaGeo) {
        mapCtx.beginPath();
        mapPath(indiaGeo);
        mapCtx.fillStyle = isDark ? "rgba(56, 189, 248, 0.13)" : "rgba(37, 99, 235, 0.11)";
        mapCtx.fill();
        mapCtx.strokeStyle = isDark ? "rgba(125, 211, 252, 0.32)" : "rgba(37, 99, 235, 0.24)";
        mapCtx.lineWidth = 0.85;
        mapCtx.stroke();
      }

      mapCtx.restore();

      // Update projected flight arcs & hubs for current viewport size
      projectedHubs = HUB_CITIES.map((h, i) => {
        const pt = projection(h.coords) || [0, 0];
        return { code: h.code, x: pt[0], y: pt[1], phase: i * 0.65 };
      });

      projectedRoutes = GLOBAL_ROUTES.map((r, idx) => {
        const p0Arr = projection(r.from) || [0, 0];
        const p1Arr = projection(r.to) || [0, 0];
        const p0 = { x: p0Arr[0], y: p0Arr[1] };
        const p1 = { x: p1Arr[0], y: p1Arr[1] };
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;

        // Elevated 3D-style arched trajectory + flatter ground shadow track
        const cpAir = { x: mx, y: my - dist * r.arcLift };
        const cpGround = { x: mx, y: my - dist * (r.arcLift * 0.28) };

        const existingProgress = projectedRoutes[idx]?.progress ?? r.progress;
        return {
          ...r,
          p0,
          p1,
          cpAir,
          cpGround,
          progress: existingProgress,
        };
      });

      lastDark = isDark;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStaticMap(document.documentElement.classList.contains("dark"));
    };

    resize();
    window.addEventListener("resize", resize);

    fetch("/india.geojson")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          indiaGeo = data;
          renderStaticMap(document.documentElement.classList.contains("dark"));
        }
      })
      .catch(() => {});

    // Gentle 2.5D mouse parallax
    const mouse = { tx: 0, ty: 0, x: 0, y: 0 };
    const onMove = (e) => {
      mouse.tx = (e.clientX / width - 0.5) * -16;
      mouse.ty = (e.clientY / height - 0.5) * -12;
    };
    const onLeave = () => {
      mouse.tx = 0;
      mouse.ty = 0;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);

    let time = 0;
    let animId;

    const draw = () => {
      const isDark = document.documentElement.classList.contains("dark");
      if (isDark !== lastDark) {
        renderStaticMap(isDark);
      }

      time += 0.015;
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle atmospheric horizon tint behind world map
      const bgWash = ctx.createRadialGradient(
        width * 0.55,
        height * 0.36,
        20,
        width * 0.55,
        height * 0.42,
        Math.max(width, height) * 0.65
      );
      if (isDark) {
        bgWash.addColorStop(0, "rgba(37, 99, 235, 0.13)");
        bgWash.addColorStop(0.55, "rgba(14, 165, 233, 0.04)");
        bgWash.addColorStop(1, "rgba(9, 9, 11, 0)");
      } else {
        bgWash.addColorStop(0, "rgba(37, 99, 235, 0.075)");
        bgWash.addColorStop(0.55, "rgba(56, 189, 248, 0.03)");
        bgWash.addColorStop(1, "rgba(248, 250, 252, 0)");
      }
      ctx.fillStyle = bgWash;
      ctx.fillRect(0, 0, width, height);

      // 2. Blit cached full-screen dotted world map with smooth parallax
      const pad = 28;
      ctx.drawImage(mapCanvas, mouse.x - pad, mouse.y - pad, width + pad * 2, height + pad * 2);

      ctx.save();
      ctx.translate(mouse.x, mouse.y);

      // 3. Hub City Pulsing Pins
      ctx.font = '500 9px "Geist Mono", ui-monospace, monospace';
      projectedHubs.forEach((hub) => {
        const pulse = Math.sin(time + hub.phase) * 0.5 + 0.5;
        ctx.strokeStyle = isDark
          ? `rgba(125, 211, 252, ${0.12 + pulse * 0.18})`
          : `rgba(37, 99, 235, ${0.1 + pulse * 0.15})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, 4 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = isDark ? "rgba(125, 211, 252, 0.55)" : "rgba(37, 99, 235, 0.45)";
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isDark ? "rgba(148, 163, 184, 0.32)" : "rgba(71, 85, 105, 0.32)";
        ctx.fillText(hub.code, hub.x + 6, hub.y - 4);
      });

      // 4. Curved Flight Corridors + Ground Shadows + Dispersing Twin Vapor Contrails + Bigger Jetliners
      ctx.lineCap = "round";
      projectedRoutes.forEach((route) => {
        route.progress = (route.progress + route.speed) % 1;
        const { p0, p1, cpAir, cpGround, progress: tHead, scale } = route;

        // Subtle dashed air route curve
        ctx.strokeStyle = isDark ? "rgba(125, 211, 252, 0.14)" : "rgba(37, 99, 235, 0.12)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(cpAir.x, cpAir.y, p1.x, p1.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Soft 3D ground shadow directly beneath the aircraft's altitude arc
        const shadowPos = quadPoint(p0, cpGround, p1, tHead);
        const altitudeFactor = Math.sin(tHead * Math.PI); // 0 at takeoff/landing, 1 at cruise
        const shadowGrad = ctx.createRadialGradient(
          shadowPos.x,
          shadowPos.y,
          0,
          shadowPos.x,
          shadowPos.y,
          14 + altitudeFactor * 10
        );
        shadowGrad.addColorStop(
          0,
          isDark ? "rgba(0, 0, 0, 0.35)" : "rgba(15, 23, 42, 0.11)"
        );
        shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.arc(shadowPos.x, shadowPos.y, 14 + altitudeFactor * 10, 0, Math.PI * 2);
        ctx.fill();

        // Twin-engine dispersing vapor contrails ("gas" fading cleanly along path)
        const trailSpan = 0.28;
        const steps = 28;
        for (let s = 0; s < steps; s++) {
          const fracA = s / steps;
          const fracB = (s + 1) / steps;
          const tA = tHead - 0.008 - trailSpan * (1 - fracA);
          const tB = tHead - 0.008 - trailSpan * (1 - fracB);
          if (tB <= 0.004 || tA < 0) continue;

          const age = 1 - fracB; // 0 right behind engines -> 1 far tail
          const ptA = quadPoint(p0, cpAir, p1, Math.max(0, tA));
          const ptB = quadPoint(p0, cpAir, p1, tB);
          const angA = quadAngle(p0, cpAir, p1, Math.max(0, tA));
          const angB = quadAngle(p0, cpAir, p1, tB);

          const nxA = -Math.sin(angA);
          const nyA = Math.cos(angA);
          const nxB = -Math.sin(angB);
          const nyB = Math.cos(angB);

          const spreadA = (3.4 + (1 - fracA) * 4.4) * scale;
          const spreadB = (3.4 + age * 4.4) * scale;
          const fade = Math.pow(1 - age, 1.85);

          // Soft outer vapor mist widening & fading
          ctx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${fade * 0.22})`
            : `rgba(59, 130, 246, ${fade * 0.2})`;
          ctx.lineWidth = (2.1 + age * 6.2) * scale;

          ctx.beginPath();
          ctx.moveTo(ptA.x + nxA * spreadA, ptA.y + nyA * spreadA);
          ctx.lineTo(ptB.x + nxB * spreadB, ptB.y + nyB * spreadB);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(ptA.x - nxA * spreadA, ptA.y - nyA * spreadA);
          ctx.lineTo(ptB.x - nxB * spreadB, ptB.y - nyB * spreadB);
          ctx.stroke();

          // Brighter inner exhaust core near engines
          if (age < 0.55) {
            const coreFade = Math.pow(1 - age / 0.55, 1.5);
            ctx.strokeStyle = isDark
              ? `rgba(240, 249, 255, ${coreFade * 0.48})`
              : `rgba(255, 255, 255, ${coreFade * 0.78})`;
            ctx.lineWidth = (1.15 + age * 1.5) * scale;

            ctx.beginPath();
            ctx.moveTo(ptA.x + nxA * spreadA, ptA.y + nyA * spreadA);
            ctx.lineTo(ptB.x + nxB * spreadB, ptB.y + nyB * spreadB);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(ptA.x - nxA * spreadA, ptA.y - nyA * spreadA);
            ctx.lineTo(ptB.x - nxB * spreadB, ptB.y - nyB * spreadB);
            ctx.stroke();
          }
        }

        // Draw jetliner slightly larger at cruise peak for subtle 3D altitude feel
        const pos = quadPoint(p0, cpAir, p1, tHead);
        const heading = quadAngle(p0, cpAir, p1, tHead);
        const cruiseScale = scale * (0.86 + altitudeFactor * 0.24);
        drawJetliner(ctx, pos.x, pos.y, heading, isDark, cruiseScale);
      });

      ctx.restore();
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}