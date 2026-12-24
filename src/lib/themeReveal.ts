/**
 * The circular theme reveal, adapted from https://magicui.design/r/animated-theme-toggler.json
 * (circle variant only). The matching ::view-transition rules are in app.css.
 */

const DURATION_MS = 400;

let current: ViewTransition | null = null;

/**
 * Percentages, not pixels: Chrome 150 renders absolute px clip-path coordinates on
 * ::view-transition-new(root) unscaled at fractional display scales, which lands the reveal
 * in the wrong place on the first transition after load (magicui#989).
 */
function circleClipPaths(cx: number, cy: number, viewportWidth: number, viewportHeight: number): [string, string] {
  const at = `${(cx / viewportWidth) * 100}% ${(cy / viewportHeight) * 100}%`;
  const maxRadius = Math.hypot(Math.max(cx, viewportWidth - cx), Math.max(cy, viewportHeight - cy));
  // circle() percentage radii resolve against hypot(w, h) / sqrt(2) of the reference box.
  const radius = (maxRadius / (Math.hypot(viewportWidth, viewportHeight) / Math.SQRT2)) * 100;

  return [`circle(0% at ${at})`, `circle(${radius}% at ${at})`];
}

/**
 * Runs `update`, which must change the theme synchronously, and reveals the result in a circle
 * growing from the centre of `origin`. Without View Transitions support it just runs `update`.
 */
export function revealTheme(origin: Element, update: () => void) {
  if (typeof document.startViewTransition !== "function") {
    update();
    return;
  }

  // A newer choice wins over a reveal that is still playing.
  current?.skipTransition();

  const root = document.documentElement;
  const { top, left, width, height } = origin.getBoundingClientRect();
  // innerWidth/innerHeight rather than visualViewport: percentages resolve against the
  // snapshot reference box, which includes classic scrollbars.
  const clipPath = circleClipPaths(left + width / 2, top + height / 2, window.innerWidth, window.innerHeight);

  root.dataset.themeVt = "active";
  root.style.setProperty("--theme-vt-duration", `${DURATION_MS}ms`);
  // Pins the collapsed clip-path in CSS so Firefox doesn't paint the new theme unclipped
  // between the snapshot and the ready.then() animation below.
  root.style.setProperty("--theme-vt-clip-from", clipPath[0]);

  const transition = document.startViewTransition(update);
  current = transition;

  const cleanup = () => {
    if (current !== transition) return;
    current = null;
    delete root.dataset.themeVt;
    root.style.removeProperty("--theme-vt-duration");
    root.style.removeProperty("--theme-vt-clip-from");
  };

  void transition.finished.finally(cleanup).catch(() => {});
  void transition.ready
    .then(() => {
      root.animate(
        { clipPath },
        {
          duration: DURATION_MS,
          easing: "ease-in-out",
          fill: "forwards",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}
