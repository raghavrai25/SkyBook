import { useEffect, useRef } from "react";

const SECTOR_CODES = [
  "DEL", "BOM", "BLR", "HYD", "CCU", "MAA",
  "GOI", "AMD", "JAI", "SXR", "COK", "PNQ",
  "GAU", "IXC", "LKO", "VNS", "BBI", "TRV",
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

// Crisp top-down commercial jetliner silhouette oriented along +X
function drawJetliner(ctx, x, y, heading, isDark, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(scale, scale);

  // Soft atmospheric glow around fuselage
  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
  halo.addColorStop(0, isDark ? "rgba(125, 211, 252, 0.34)" : "rgba(37, 99, 235, 0.22)");
  halo.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  const bodyColor = isDark ? "#E0F2FE" : "#1E40AF";
  const wingShade = isDark ? "#7DD3FC" : "#2563EB";

  // Swept main wings
  ctx.fillStyle = wingShade;
  ctx.beginPath();
  ctx.moveTo(3.2, -1.1);
  ctx.lineTo(-2.6, -10.8);
  ctx.lineTo(-4.3, -10.4);
  ctx.lineTo(-1.0, -1.1);
  ctx.lineTo(-1.0, 1.1);
  ctx.lineTo(-4.3, 10.4);
  ctx.lineTo(-2.6, 10.8);
  ctx.lineTo(3.2, 1.1);
  ctx.closePath();
  ctx.fill();

  // Horizontal tail stabilizers
  ctx.beginPath();
  ctx.moveTo(-6.2, -0.8);
  ctx.lineTo(-9.6, -4.4);
  ctx.lineTo(-10.5, -4.0);
  ctx.lineTo(-8.8, -0.7);
  ctx.lineTo(-8.8, 0.7);
  ctx.lineTo(-10.5, 4.0);
  ctx.lineTo(-9.6, 4.4);
  ctx.lineTo(-6.2, 0.8);
  ctx.closePath();
  ctx.fill();

  // Fuselage (sleek nose-to-tail body)
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(11.2, 0);
  ctx.quadraticCurveTo(8.5, -1.45, 4.5, -1.35);
  ctx.lineTo(-7.2, -1.05);
  ctx.lineTo(-10.8, 0);
  ctx.lineTo(-7.2, 1.05);
  ctx.lineTo(4.5, 1.35);
  ctx.quadraticCurveTo(8.5, 1.45, 11.2, 0);
  ctx.closePath();
  ctx.fill();

  // Twin wing-mounted engine pods
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0.6, -3.7, 1.6, 0.65, 0, 0, Math.PI * 2);
  ctx.ellipse(0.6, 3.7, 1.6, 0.65, 0, 0, Math.PI * 2);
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
    let animId;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const mouse = { x: width * 0.5, y: height * 0.4, tx: width * 0.5, ty: height * 0.4, active: false };
    let waypoints = [];
    let routes = [];

    const buildScene = () => {
      waypoints = SECTOR_CODES.map((code, i) => {
        const cols = 6;
        const rows = 3;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const jitterX = (Math.sin(i * 12.9898) * 0.5 + 0.5 - 0.5) * (width / cols) * 0.55;
        const jitterY = (Math.cos(i * 78.233) * 0.5 + 0.5 - 0.5) * (height / rows) * 0.5;
        return {
          code,
          x: ((col + 0.5) / cols) * width + jitterX,
          y: ((row + 0.5) / rows) * height + jitterY,
          phase: i * 0.7,
          ping: 0,
        };
      });

      const pairs = [
        [0, 14], [1, 11], [2, 16], [6, 5],
        [12, 7], [3, 17], [9, 4], [13, 10],
      ];

      routes = pairs.map(([aIdx, bIdx], idx) => {
        const from = waypoints[aIdx % waypoints.length];
        const to = waypoints[bIdx % waypoints.length];
        const mx = (from.x + to.x) * 0.5;
        const my = (from.y + to.y) * 0.5;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const bend = (idx % 2 === 0 ? -1 : 1) * (0.18 + (idx % 3) * 0.06);
        return {
          from,
          to,
          cp: { x: mx - dy * bend, y: my + dx * bend },
          progress: (idx * 0.14) % 1,
          speed: 0.00062 + (idx % 4) * 0.00018,
          reverse: idx % 3 === 0,
          scale: 0.85 + (idx % 3) * 0.14,
        };
      });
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
      buildScene();
    };

    const onMove = (e) => {
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
      mouse.active = true;
    };

    const onLeave = () => {
      mouse.active = false;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);

    let radarAngle = -Math.PI * 0.5;
    let time = 0;

    const draw = () => {
      const isDark = document.documentElement.classList.contains("dark");
      time += 0.008;

      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      const px = (mouse.x / width - 0.5) * -18;
      const py = (mouse.y / height - 0.5) * -14;

      ctx.clearRect(0, 0, width, height);

      // 1. Atmospheric depth washes
      const topGlow = ctx.createRadialGradient(
        width * 0.18 + px * 1.4,
        height * 0.12 + py * 1.4,
        10,
        width * 0.18,
        height * 0.15,
        Math.max(width, height) * 0.62
      );
      if (isDark) {
        topGlow.addColorStop(0, "rgba(37, 99, 235, 0.2)");
        topGlow.addColorStop(0.45, "rgba(14, 165, 233, 0.07)");
        topGlow.addColorStop(1, "rgba(9, 9, 11, 0)");
      } else {
        topGlow.addColorStop(0, "rgba(37, 99, 235, 0.13)");
        topGlow.addColorStop(0.5, "rgba(56, 189, 248, 0.065)");
        topGlow.addColorStop(1, "rgba(248, 250, 252, 0)");
      }
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, width, height);

      const bottomGlow = ctx.createRadialGradient(
        width * 0.84 - px * 1.2,
        height * 0.82 - py * 1.2,
        10,
        width * 0.84,
        height * 0.82,
        Math.max(width, height) * 0.52
      );
      if (isDark) {
        bottomGlow.addColorStop(0, "rgba(56, 189, 248, 0.12)");
        bottomGlow.addColorStop(0.5, "rgba(37, 99, 235, 0.045)");
        bottomGlow.addColorStop(1, "rgba(9, 9, 11, 0)");
      } else {
        bottomGlow.addColorStop(0, "rgba(99, 102, 241, 0.09)");
        bottomGlow.addColorStop(0.5, "rgba(14, 165, 233, 0.045)");
        bottomGlow.addColorStop(1, "rgba(248, 250, 252, 0)");
      }
      ctx.fillStyle = bottomGlow;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(px, py);

      // 2. Subtle aviation coordinate grid
      ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.06)" : "rgba(15, 23, 42, 0.05)";
      ctx.lineWidth = 1;
      const gridStep = 88;
      ctx.beginPath();
      for (let x = -gridStep; x < width + gridStep; x += gridStep) {
        ctx.moveTo(x, -40);
        ctx.lineTo(x, height + 40);
      }
      for (let y = -gridStep; y < height + gridStep; y += gridStep) {
        ctx.moveTo(-40, y);
        ctx.lineTo(width + 40, y);
      }
      ctx.stroke();

      // Concentric airspace range rings
      const rcx = width * 0.5;
      const rcy = height * 0.44;
      const maxR = Math.min(width, height) * 0.56;

      ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.1)" : "rgba(37, 99, 235, 0.085)";
      ctx.setLineDash([4, 8]);
      [0.32, 0.58, 0.86, 1.12].forEach((factor) => {
        ctx.beginPath();
        ctx.arc(rcx, rcy, maxR * factor, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // 3. Soft rotating ATC sweep
      radarAngle = (radarAngle + 0.005) % (Math.PI * 2);
      const sweepGrad = ctx.createRadialGradient(rcx, rcy, 0, rcx, rcy, maxR * 1.12);
      if (isDark) {
        sweepGrad.addColorStop(0, "rgba(56, 189, 248, 0.14)");
        sweepGrad.addColorStop(0.65, "rgba(37, 99, 235, 0.055)");
        sweepGrad.addColorStop(1, "rgba(37, 99, 235, 0)");
      } else {
        sweepGrad.addColorStop(0, "rgba(37, 99, 235, 0.08)");
        sweepGrad.addColorStop(0.65, "rgba(14, 165, 233, 0.035)");
        sweepGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
      }
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.moveTo(rcx, rcy);
      ctx.arc(rcx, rcy, maxR * 1.12, radarAngle - 0.5, radarAngle);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.28)" : "rgba(37, 99, 235, 0.18)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rcx, rcy);
      ctx.lineTo(rcx + Math.cos(radarAngle) * maxR * 1.12, rcy + Math.sin(radarAngle) * maxR * 1.12);
      ctx.stroke();

      // 4. Curved flight routes + Dispersing Twin-Engine Vapor Contrails + Jetliners
      ctx.lineCap = "round";
      routes.forEach((route) => {
        route.progress = (route.progress + route.speed) % 1;
        const p0 = route.reverse ? route.to : route.from;
        const p1 = route.reverse ? route.from : route.to;
        const cp = route.cp;

        // Faint dashed flight path ahead/behind
        ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(37, 99, 235, 0.11)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 8]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(cp.x, cp.y, p1.x, p1.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Volumetric twin-engine vapor plumes ("gas" dispersing & fading along curve)
        const tHead = route.progress;
        const trailSpan = 0.28;
        const steps = 28;

        for (let s = 0; s < steps; s++) {
          // s = 0 is oldest tail, s = steps-1 is closest to wing engines
          const fracA = s / steps;
          const fracB = (s + 1) / steps;
          const tA = tHead - 0.008 - trailSpan * (1 - fracA);
          const tB = tHead - 0.008 - trailSpan * (1 - fracB);
          if (tB <= 0.004 || tA < 0) continue;

          const age = 1 - fracB; // 0 right behind engines -> 1 at far tail
          const ptA = quadPoint(p0, cp, p1, Math.max(0, tA));
          const ptB = quadPoint(p0, cp, p1, tB);
          const angA = quadAngle(p0, cp, p1, Math.max(0, tA));
          const angB = quadAngle(p0, cp, p1, tB);

          const nxA = -Math.sin(angA);
          const nyA = Math.cos(angA);
          const nxB = -Math.sin(angB);
          const nyB = Math.cos(angB);

          // Twin engine trails gently widen and diffuse as they age
          const spreadA = (3.1 + (1 - fracA) * 3.0) * route.scale;
          const spreadB = (3.1 + age * 3.0) * route.scale;
          const fade = Math.pow(1 - age, 1.9);

          // Outer soft vapor mist
          const mistAlpha = fade * (isDark ? 0.22 : 0.24);
          ctx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${mistAlpha})`
            : `rgba(59, 130, 246, ${mistAlpha})`;
          ctx.lineWidth = (1.8 + age * 5.2) * route.scale;

          // Left engine vapor plume
          ctx.beginPath();
          ctx.moveTo(ptA.x + nxA * spreadA, ptA.y + nyA * spreadA);
          ctx.lineTo(ptB.x + nxB * spreadB, ptB.y + nyB * spreadB);
          ctx.stroke();

          // Right engine vapor plume
          ctx.beginPath();
          ctx.moveTo(ptA.x - nxA * spreadA, ptA.y - nyA * spreadA);
          ctx.lineTo(ptB.x - nxB * spreadB, ptB.y - nyB * spreadB);
          ctx.stroke();

          // Crisp bright exhaust core close to engines
          if (age < 0.55) {
            const coreFade = Math.pow(1 - age / 0.55, 1.6);
            ctx.strokeStyle = isDark
              ? `rgba(240, 249, 255, ${coreFade * 0.55})`
              : `rgba(255, 255, 255, ${coreFade * 0.85})`;
            ctx.lineWidth = (1.1 + age * 1.4) * route.scale;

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

        // Draw actual commercial jetliner at route progress
        const pos = quadPoint(p0, cp, p1, tHead);
        const heading = quadAngle(p0, cp, p1, tHead);
        drawJetliner(ctx, pos.x, pos.y, heading, isDark, route.scale);
      });

      // 5. Sector waypoints with radar ping rings
      ctx.font = '500 9px "Geist Mono", ui-monospace, monospace';
      waypoints.forEach((wp) => {
        let wpAngle = Math.atan2(wp.y - rcy, wp.x - rcx);
        if (wpAngle < 0) wpAngle += Math.PI * 2;
        if (Math.abs(wpAngle - radarAngle) < 0.045) wp.ping = 1;
        wp.ping = Math.max(0, wp.ping - 0.012);

        const distMouse = mouse.active ? Math.hypot(wp.x + px - mouse.x, wp.y + py - mouse.y) : 999;
        const near = Math.max(0, 1 - distMouse / 210);
        const pulse = Math.sin(time * 2 + wp.phase) * 0.5 + 0.5;
        const intensity = Math.min(1, 0.25 + pulse * 0.16 + wp.ping * 0.58 + near * 0.5);

        if (wp.ping > 0.02) {
          const ringR = 5 + (1 - wp.ping) * 22;
          ctx.strokeStyle = isDark
            ? `rgba(56, 189, 248, ${wp.ping * 0.48})`
            : `rgba(37, 99, 235, ${wp.ping * 0.36})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.strokeStyle = isDark
          ? `rgba(125, 211, 252, ${intensity * 0.65})`
          : `rgba(37, 99, 235, ${intensity * 0.5})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(wp.x - 4, wp.y);
        ctx.lineTo(wp.x + 4, wp.y);
        ctx.moveTo(wp.x, wp.y - 4);
        ctx.lineTo(wp.x, wp.y + 4);
        ctx.stroke();

        ctx.fillStyle = isDark
          ? `rgba(186, 230, 253, ${intensity})`
          : `rgba(37, 99, 235, ${intensity * 0.8})`;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 1.6 + near * 1.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isDark
          ? `rgba(148, 163, 184, ${0.2 + wp.ping * 0.42 + near * 0.45})`
          : `rgba(71, 85, 105, ${0.2 + wp.ping * 0.34 + near * 0.42})`;
        ctx.fillText(wp.code, wp.x + 7, wp.y - 5);
      });

      ctx.restore();

      // 6. Subtle pointer spotlight
      if (mouse.active) {
        const cursorGlow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 185);
        if (isDark) {
          cursorGlow.addColorStop(0, "rgba(56, 189, 248, 0.095)");
          cursorGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
        } else {
          cursorGlow.addColorStop(0, "rgba(37, 99, 235, 0.07)");
          cursorGlow.addColorStop(1, "rgba(37, 99, 235, 0)");
        }
        ctx.fillStyle = cursorGlow;
        ctx.fillRect(mouse.x - 185, mouse.y - 185, 370, 370);
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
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