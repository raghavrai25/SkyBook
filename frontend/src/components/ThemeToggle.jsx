import { flushSync } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Sun, Moon } from "lucide-react";

export default function ThemeToggle({ theme, setTheme }) {
  const isDark = theme === "dark";

  const handleToggle = (e) => {
    const next = isDark ? "light" : "dark";
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const applyTheme = () => {
      flushSync(() => {
        setTheme(next);
      });
      document.documentElement.classList.toggle("dark", next === "dark");
      localStorage.setItem("skybook_theme", next);
    };

    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      applyTheme();
      return;
    }

    const transition = document.startViewTransition(() => {
      applyTheme();
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 640,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    });
  };

  return (
    <motion.button
      type="button"
      onClick={handleToggle}
      whileTap={{ scale: 0.92 }}
      aria-label="Toggle color theme"
      title={isDark ? "Switch to Daylight Mode" : "Switch to Obsidian Dark Mode"}
      className="group relative flex h-9 w-16 items-center rounded-full border border-slate-200/90 bg-slate-100/90 p-1 transition-colors hover:border-blue-400/60 dark:border-zinc-700/80 dark:bg-zinc-900"
    >
      {/* Subtle track stars / rays */}
      <span className="pointer-events-none absolute left-2 text-[10px] opacity-60 transition-opacity dark:opacity-100">
        <Sun className="h-3.5 w-3.5 text-amber-500" />
      </span>
      <span className="pointer-events-none absolute right-2 text-[10px] opacity-100 transition-opacity dark:opacity-60">
        <Moon className="h-3.5 w-3.5 text-blue-400" />
      </span>

      {/* Kinetic Sliding Orb */}
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 32 }}
        className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full shadow-sm ${
          isDark
            ? "ml-auto bg-zinc-800 text-blue-400 ring-1 ring-blue-400/40 shadow-blue-500/20"
            : "mr-auto bg-white text-amber-500 ring-1 ring-slate-200/80"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isDark ? "moon" : "sun"}
            initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            {isDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </motion.button>
  );
}