import { useEffect, useRef, useState } from "react";

export default function PointerHud({ enabled }) {
  const ringRef = useRef(null);
  const noseRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const target = { x: -100, y: -100 };
    const current = { x: -100, y: -100 };
    let angle = -45;
    let animId;

    const onMove = (e) => {
      const dx = e.clientX - target.x;
      const dy = e.clientY - target.y;
      if (Math.hypot(dx, dy) > 2.5) {
        angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
      target.x = e.clientX;
      target.y = e.clientY;
      setVisible(true);

      const interactive = e.target?.closest?.("button, a, select, input, [role='button']");
      setLocked(Boolean(interactive));
    };

    const onLeave = () => setVisible(false);

    const loop = () => {
      current.x += (target.x - current.x) * 0.22;
      current.y += (target.y - current.y) * 0.22;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${current.x}px, ${current.y}px, 0) translate(-50%, -50%)`;
      }
      if (noseRef.current) {
        noseRef.current.style.transform = `rotate(${angle}deg)`;
      }
      animId = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", onMove);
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
      {/* Outer Aviation Reticle / Target Lock Brackets */}
      <div
        className={`relative flex items-center justify-center transition-all duration-200 ${
          locked
            ? "h-10 w-10 rounded-xl border border-blue-500/75 bg-blue-500/8 shadow-[0_0_20px_rgba(37,99,235,0.22)] dark:border-sky-400/80 dark:bg-sky-400/10"
            : "h-7 w-7 rounded-full border border-slate-400/45 dark:border-zinc-500/50"
        }`}
      >
        {/* Corner HUD ticks when locked onto interactive element */}
        {locked && (
          <>
            <span className="absolute -top-0.5 -left-0.5 h-2 w-2 rounded-tl border-t-2 border-l-2 border-blue-600 dark:border-sky-400" />
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-tr border-t-2 border-r-2 border-blue-600 dark:border-sky-400" />
            <span className="absolute -bottom-0.5 -left-0.5 h-2 w-2 rounded-bl border-b-2 border-l-2 border-blue-600 dark:border-sky-400" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-br border-b-2 border-r-2 border-blue-600 dark:border-sky-400" />
          </>
        )}

        {/* Dynamic Heading Chevron pointing in direction of pointer travel */}
        <svg
          ref={noseRef}
          viewBox="0 0 12 12"
          className={`h-2.5 w-2.5 transition-transform duration-75 ${
            locked ? "text-blue-600 dark:text-sky-300" : "text-blue-600/75 dark:text-sky-400/75"
          }`}
          fill="currentColor"
        >
          <path d="M11 6L2 2.2L4.2 6L2 9.8L11 6Z" />
        </svg>
      </div>
    </div>
  );
}