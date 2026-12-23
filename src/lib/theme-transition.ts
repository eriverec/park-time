import { flushSync } from "react-dom";
import type { ThemeMode } from "./storage";

/**
 * Cambia entre tema claro y oscuro con una animación circular desde el botón
 * usando la View Transitions API, con transición suave de respaldo.
 */
export function animateThemeToggle(
  nextTheme: ThemeMode,
  applyState: () => void,
  sourceEl?: HTMLElement | null
): void {
  const root = document.documentElement;
  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const applyDomAndState = () => {
    flushSync(applyState);
    root.classList.toggle("dark", nextTheme === "dark");
  };

  if (typeof document.startViewTransition !== "function" || prefersReducedMotion) {
    if (!prefersReducedMotion) {
      root.classList.add("theme-transitioning");
      window.setTimeout(() => {
        root.classList.remove("theme-transitioning");
      }, 360);
    }
    applyDomAndState();
    return;
  }

  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (sourceEl) {
    const rect = sourceEl.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top + rect.height / 2;
  }

  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = document.startViewTransition(applyDomAndState);

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 500,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => {
      // Si se interrumpe la transición, el nuevo tema ya quedó aplicado
    });
}
