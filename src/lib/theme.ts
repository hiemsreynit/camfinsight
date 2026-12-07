export const THEME_KEY = "theme";

export type Theme = "light" | "dark";

export const themeScript = `(function(){var d=document.documentElement;d.classList.add("js");var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}d.classList.toggle("dark",t==="dark");d.style.colorScheme=t})()`;

// The stored choice, or null when nothing valid is stored (or storage is blocked).
export function readTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

// Puts `.dark` and `color-scheme` on <html>. Only the toggle passes `persist`.
export function applyTheme(theme: Theme, persist = false) {
  const root = document.documentElement;
  root.classList.add("js");
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Blocked storage: the choice lasts until the page closes.
    }
  }
}

// The circle reveal: ease-in-out, because with ease-out the circle covers most of the screen in
// its first frames and then crawls, which reads as a jump
const REVEAL_MS = 600;
const REVEAL_EASING = "cubic-bezier(0.65, 0, 0.35, 1)";

let running: ViewTransition | null = null;
// The theme the switch in progress ends on, so a second press reads the right "current" one
let target: Theme | null = null;

// The theme shown now, or the one a running switch is heading to
export function currentTheme(): Theme {
  return target ?? (document.documentElement.classList.contains("dark") ? "dark" : "light");
}

export function switchTheme(next: Theme, origin: { x: number; y: number }) {
  const root = document.documentElement;
  target = next;

  if (running) {
    running.skipTransition();
    running = null;
    root.classList.remove("theme-switching");
    applyTheme(next, true);
    target = null;
    return;
  }

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    typeof document.startViewTransition !== "function"
  ) {
    applyTheme(next, true);
    target = null;
    return;
  }

  // The circle reaches the farthest corner of the viewport
  const radius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  );
  root.classList.add("theme-switching");

  const transition = document.startViewTransition(() => applyTheme(target ?? next, true));
  running = transition;
  // Animated on the new snapshot itself: CSS variables on <html> for the circle would make the
  // browser restyle the whole page when set and again when cleared (measured ~40 ms each)
  transition.ready.then(
    () => {
      try {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${origin.x}px ${origin.y}px)`,
              `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
            ],
          },
          { duration: REVEAL_MS, easing: REVEAL_EASING, pseudoElement: "::view-transition-new(root)" },
        );
      } catch {
        // A browser without pseudo-element animations: the new theme shows at once
      }
    },
    () => undefined,
  );
  const done = () => {
    if (running !== transition) return;
    running = null;
    target = null;
    root.classList.remove("theme-switching");
  };
  transition.finished.then(done, done);
}
