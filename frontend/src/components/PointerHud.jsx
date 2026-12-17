import { useEffect, useRef, useState } from "react";

export default function PointerHud({ enabled }) {
  const ringRef = useRef(null);
  const noseRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const target = { x: -100, y: -100 };
    const current = { x: -100, y: -100 };
    let targetAngle = -45;
    let currentAngle = -45;
    let animId;

    const onMove = (e) => {
      const dx = e.clientX - target.x;
      const dy = e.clientY - target.y;
      if (Math.hypot(dx, dy) > 2.5) {
        targetAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
      target.x = e.clientX;
      target.y = e.clientY;
      setVisible(true);

      const interactive = e.target?.closest?.("button, a, select, input, [role='button']");
      setHovered(Boolean(interactive));
    };

    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);
    const onLeave = () => {
      setVisible(false);
      setPressed(false);
    };

    const loop = () => {
      current.x += (target.x - current.x) * 0.2;
      current.y += (target.y - current.y) * 0.2;

      // Shortest angular path taaki 180 deg cross karte waqt jhatka na lage
      let diff = targetAngle - currentAngle;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      currentAngle += diff * 0.22;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${current.x}px, ${current.y}px, 0) translate(-50%, -50%)`;
      }
      if (noseRef.current) {
        noseRef.current.style.transform = `rotate(${currentAngle}deg)`;
      }
      animId = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    document.addEventListener("mouseleave", onLeave);
    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className={`pointer-events-none fixed top-0 left-0 z-[90] hidden items-center justify-center transition-opacity duration-200 md:flex ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        className={`relative flex items-center justify-center rounded-full transition-all duration-300 ease-out ${
          pressed ? "scale-85" : "scale-100"
        } ${
          hovered
            ? "h-11 w-11 border border-slate-900/20 bg-slate-900/[0.04] backdrop-blur-[1px] dark:border-white/25 dark:bg-white/[0.06]"
            : "h-6 w-6 border border-slate-400/50 bg-transparent dark:border-zinc-500/55"
        }`}
      >
        {/* Idle state: smooth rotating aviation chevron */}
        <svg
          ref={noseRef}
          viewBox="0 0 12 12"
          className={`h-2.5 w-2.5 text-blue-600 transition-all duration-200 dark:text-sky-400 ${
            hovered ? "scale-0 opacity-0" : "scale-100 opacity-85"
          }`}
          fill="currentColor"
        >
          <path d="M11 6L2 2.2L4.2 6L2 9.8L11 6Z" />
        </svg>

        {/* Hover state: crisp minimal pinpoint dot */}
        <span
          className={`absolute h-1.5 w-1.5 rounded-full bg-blue-600 transition-all duration-200 dark:bg-sky-400 ${
            hovered ? "scale-100 opacity-100" : "scale-0 opacity-0"
          }`}
        />
      </div>
    </div>
  );
}