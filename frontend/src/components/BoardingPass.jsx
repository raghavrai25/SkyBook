import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Plane, Copy, Check, Printer, X, Sparkles } from "lucide-react";

function formatTime(iso) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const STATUS_STYLE = {
  CONFIRMED:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  HELD: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  CANCELLED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  EXPIRED: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700",
};

export default function BoardingPass({ booking, onClose, onCopy }) {
  const [copied, setCopied] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const cardRef = useRef(null);
  const verifyUrl = `${window.location.origin}/pnr/${booking.pnr}`;

  // Load any Fare Family & Add-ons attached during checkout for this PNR
  let extras = null;
  try {
    extras = JSON.parse(localStorage.getItem(`skybook_extras_${booking.pnr}`) || "null");
  } catch {
    extras = null;
  }

  const handleMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 9,
      gx: px * 100,
      gy: py * 100,
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });

  return (
    <div style={{ perspective: "1100px" }}>
      <div
        ref={cardRef}
        onMouseMove={handleMove}
        onMouseLeave={resetTilt}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: "transform 160ms ease-out",
        }}
        className="printable-pass relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#111216]"
      >
        {/* Subtle Apple-Wallet holographic shimmer following pointer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-35 transition-opacity"
          style={{
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(56,189,248,0.18), transparent 55%)`,
          }}
        />

        {/* Top Band */}
        <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white dark:bg-zinc-950">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <Plane className="h-4 w-4 -rotate-12 text-white" />
            </div>
            <div>
              <div className="font-[var(--font-display)] text-sm font-bold tracking-wide">SKYBOOK</div>
              <div className="font-mono text-[10px] tracking-widest text-slate-400">
                {extras?.fareFamily ? `${extras.fareFamily.toUpperCase()} PASS` : "ELECTRONIC BOARDING PASS"}
              </div>
            </div>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
              STATUS_STYLE[booking.status] || STATUS_STYLE.EXPIRED
            }`}
          >
            {booking.status}
          </span>
        </div>

        {/* Ticket Body */}
        <div className="relative z-20 p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-[var(--font-display)] text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {booking.origin}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-zinc-400">
                {formatDate(booking.departure)}
              </div>
            </div>

            <div className="flex flex-col items-center gap-1 text-blue-600 dark:text-blue-400">
              <Plane className="h-5 w-5" />
              <span className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-300">
                {booking.flightNumber}
              </span>
            </div>

            <div className="text-right">
              <div className="font-[var(--font-display)] text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {booking.destination}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-zinc-400">
                {formatTime(booking.departure)}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-4 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                PNR
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-blue-700 dark:text-blue-400">
                {booking.pnr}
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Seat(s)
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                {(booking.seatNumbers || []).join(", ") || "—"}
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Seat Fare Paid
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                ₹{booking.totalAmount}
              </div>
            </div>
          </div>

          {/* Stamped Fare Family & Cabin Add-ons */}
          {extras && (extras.fareFamily || (extras.addons && extras.addons.length > 0)) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {extras.fareFamily && (
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                  <Sparkles className="h-3 w-3" /> {extras.fareFamily}
                </span>
              )}
              {(extras.addons || []).map((a) => (
                <span
                  key={a}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  + {a}
                </span>
              ))}
            </div>
          )}

          {/* Perforated Tear Line */}
          <div className="relative -mx-6 my-6 border-t-2 border-dashed border-slate-200 dark:border-zinc-800">
            <span className="absolute -top-3 -left-3 h-6 w-6 rounded-full border border-slate-200 bg-[#F8FAFC] dark:border-zinc-800 dark:bg-[#09090B]" />
            <span className="absolute -top-3 -right-3 h-6 w-6 rounded-full border border-slate-200 bg-[#F8FAFC] dark:border-zinc-800 dark:bg-[#09090B]" />
          </div>

          {/* Real Scannable QR Section */}
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs">
              <QRCodeSVG value={verifyUrl} size={92} level="M" fgColor="#0F172A" />
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Scan to Verify E-Ticket
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                Present this QR code at airport security and boarding gate. Validated directly against SkyBook live inventory.
              </p>
              <div className="mt-2 truncate font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                {verifyUrl}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 dark:border-zinc-800">
            {onCopy && (
              <button
                type="button"
                onClick={() => {
                  onCopy();
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy PNR"}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}