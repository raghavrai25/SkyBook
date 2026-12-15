import { useEffect, useRef } from "react";

export default function AviationCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    let animId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", resize);

    // High-altitude flight tracks (drifting gently across airspace)
    const createJet = () => {
      const fromLeft = Math.random() > 0.35;
      const y = Math.random() * height * 0.85 + height * 0.08;
      const angle = (Math.random() - 0.5) * 0.38 + (fromLeft ? 0 : Math.PI);
      const speed = 0.28 + Math.random() * 0.35;
      return {
        x: fromLeft ? -40 : width + 40,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angle,
        trail: [],
        maxTrail: 85 + Math.floor(Math.random() * 55),
      };
    };

    const jets = Array.from({ length: 5 }, (_, i) => {
      const j = createJet();
      j.x = (width / 5) * i + Math.random() * 140;
      return j;
    });

    // Subtle ATC waypoint beacons
    const beacons = Array.from({ length: 14 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      phase: Math.random() * Math.PI * 2,
    }));

    let radarAngle = 0;

    const draw = () => {
      const isDark = document.documentElement.classList.contains("dark");
      ctx.clearRect(0, 0, width, height);

      // 1. Subtle aviation coordinate grid
      ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.035)" : "rgba(15, 23, 42, 0.03)";
      ctx.lineWidth = 1;
      const step = 96;
      ctx.beginPath();
      for (let x = 0; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 2. Dark mode subtle ATC radar sweep (centered softly in upper backdrop)
      if (isDark) {
        const cx = width * 0.5;
        const cy = Math.min(height * 0.38, 340);
        const radius = Math.min(width, height) * 0.44;
        radarAngle = (radarAngle + 0.004) % (Math.PI * 2);

        // Concentric range rings
        ctx.strokeStyle = "rgba(56, 189, 248, 0.055)";
        ctx.lineWidth = 1;
        [0.4, 0.72, 1].forEach((r) => {
          ctx.beginPath();
          ctx.arc(cx, cy, radius * r, 0, Math.PI * 2);
          ctx.stroke();
        });

        // Whisper-soft sweep wedge
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        grad.addColorStop(0, "rgba(56, 189, 248, 0.07)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0.0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, radarAngle - 0.42, radarAngle);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Soft pulsing waypoint beacons (+)
      beacons.forEach((b) => {
        b.phase += 0.02;
        const alpha = (Math.sin(b.phase) * 0.5 + 0.5) * (isDark ? 0.22 : 0.14);
        ctx.strokeStyle = isDark
          ? `rgba(56, 189, 248, ${alpha})`
          : `rgba(37, 99, 235, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b.x - 4, b.y);
        ctx.lineTo(b.x + 4, b.y);
        ctx.moveTo(b.x, b.y - 4);
        ctx.lineTo(b.x, b.y + 4);
        ctx.stroke();
      });

      // 4. Drifting jets & fading contrails
      jets.forEach((jet, idx) => {
        jet.x += jet.vx;
        jet.y += jet.vy;
        jet.trail.push({ x: jet.x, y: jet.y });
        if (jet.trail.length > jet.maxTrail) jet.trail.shift();

        if (jet.x < -120 || jet.x > width + 120 || jet.y < -120 || jet.y > height + 120) {
          jets[idx] = createJet();
          return;
        }

        // Draw fading contrail
        for (let i = 1; i < jet.trail.length; i++) {
          const t = i / jet.trail.length;
          ctx.strokeStyle = isDark
            ? `rgba(96, 165, 250, ${t * 0.24})`
            : `rgba(37, 99, 235, ${t * 0.16})`;
          ctx.lineWidth = t * 1.6;
          ctx.beginPath();
          ctx.moveTo(jet.trail[i - 1].x, jet.trail[i - 1].y);
          ctx.lineTo(jet.trail[i].x, jet.trail[i].y);
          ctx.stroke();
        }

        // Tiny crisp aircraft chevron at trail head
        ctx.save();
        ctx.translate(jet.x, jet.y);
        ctx.rotate(jet.angle);
        ctx.fillStyle = isDark ? "rgba(125, 211, 252, 0.55)" : "rgba(37, 99, 235, 0.42)";
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -3.2);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}