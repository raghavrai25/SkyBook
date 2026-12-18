import { useEffect, useState } from "react";

export default function PointerHud({ enabled = true }) {
  const [pos, setPos] = useState({ x: -300, y: -300, visible: false, down: false });

  useEffect(() => {
    if (!enabled) return;

    const onMove = (e) => {
      setPos((prev) => ({ ...prev, x: e.clientX, y: e.clientY, visible: true }));
    };
    const onDown = () => setPos((prev) => ({ ...prev, down: true }));
    const onUp = () => setPos((prev) => ({ ...prev, down: false }));
    const onLeave = () => setPos((prev) => ({ ...prev, visible: false }));

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("mouseleave", onLeave);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [enabled]);

  if (!enabled || !pos.visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 hidden overflow-hidden md:block">
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[width,height,opacity] duration-200 ease-out"
        style={{
          left: pos.x,
          top: pos.y,
          width: pos.down ? 280 : 220,
          height: pos.down ? 280 : 220,
          background:
            "radial-gradient(circle, rgba(59,130,246,0.20) 0%, rgba(56,189,248,0.08) 45%, rgba(59,130,246,0) 74%)",
          filter: "blur(10px)",
        }}
      />
    </div>
  );
}