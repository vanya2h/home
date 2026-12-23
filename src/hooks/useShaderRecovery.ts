import { type RefObject, useEffect, useState } from "react";

/**
 * - `pending`: WebGL support isn't known yet (server render, first client render)
 * - `starting`: the shader is mounted but hasn't painted yet
 * - `live`: the shader is painting
 * - `waiting`: the context was lost, and the shader is unmounted until the next attempt
 * - `failed`: no WebGL, or it kept failing; stays this way until the page is reloaded
 */
type Phase = "pending" | "starting" | "live" | "waiting" | "failed";

/** Pause before each consecutive attempt. Running out of entries means giving up. */
const RETRY_DELAYS_MS = [0, 1000, 4000];
/** A shader that lasted this long was healthy, so its loss doesn't count towards giving up. */
const STABLE_AFTER_MS = 10_000;
/** The shader creates its canvas asynchronously; past this it isn't coming. */
const START_TIMEOUT_MS = 3000;

/**
 * Checked before every mount because the shader library throws from inside an async effect when it
 * can't get a context, which neither a try/catch nor an error boundary around it would see.
 */
function canCreateContext() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl || gl.isContextLost()) return false;
    // Browsers cap live contexts per page, so hand this one back instead of waiting for GC.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Remounts a WebGL shader after the browser drops its context, which Safari in particular does to
 * background tabs. The shader library doesn't handle this itself and would stay blank.
 *
 * `containerRef` must point at an element that wraps the shader and outlives its remounts.
 */
export function useShaderRecovery(containerRef: RefObject<HTMLElement | null>) {
  const [phase, setPhase] = useState<Phase>("pending");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let current: Phase = "pending";
    let failures = 0;
    let liveSince = 0;
    let timer = 0;
    let frame = 0;

    const enter = (next: Phase) => {
      current = next;
      setPhase(next);
    };

    const hasWorkingCanvas = () => container.querySelector("canvas")?.getContext("webgl2")?.isContextLost() === false;

    const start = () => {
      // The tab may have been hidden during the delay; `onVisible` picks this up.
      if (current === "waiting" && document.hidden) return;
      if (!canCreateContext()) {
        // On first load this means no WebGL at all. Right after a loss the browser may only be
        // refusing contexts for a moment, so that uses up a retry instead.
        if (current === "pending") enter("failed");
        else recover();
        return;
      }
      enter("starting");

      const startedAt = performance.now();
      const check = () => {
        if (hasWorkingCanvas()) {
          // One more frame, so the shader has painted before the fallback behind it goes away.
          frame = requestAnimationFrame(() => {
            liveSince = performance.now();
            enter("live");
          });
        } else if (performance.now() - startedAt > START_TIMEOUT_MS) {
          recover();
        } else {
          frame = requestAnimationFrame(check);
        }
      };
      frame = requestAnimationFrame(check);
    };

    const scheduleStart = () => {
      // A context created in a hidden tab is likely to be dropped again; `onVisible` picks this up.
      if (document.hidden) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(start, RETRY_DELAYS_MS[failures - 1]);
    };

    const recover = () => {
      cancelAnimationFrame(frame);
      if (current === "live" && performance.now() - liveSince > STABLE_AFTER_MS) failures = 0;
      failures += 1;
      setAttempt((prev) => prev + 1);
      if (failures > RETRY_DELAYS_MS.length) {
        enter("failed");
        return;
      }
      enter("waiting");
      scheduleStart();
    };

    // The event doesn't bubble, hence the capture listener. The library also loses the context on
    // purpose when it unmounts, but by then its canvas is detached and the event can't get here.
    const onContextLost = () => {
      if (current === "starting" || current === "live") recover();
    };

    const onVisible = () => {
      if (document.hidden) return;
      if (current === "waiting") scheduleStart();
      // The loss event isn't guaranteed to be delivered to a suspended page.
      else if (current === "live" && !hasWorkingCanvas()) recover();
    };

    container.addEventListener("webglcontextlost", onContextLost, true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    start();

    return () => {
      container.removeEventListener("webglcontextlost", onContextLost, true);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [containerRef]);

  return {
    /**
     * Use as the shader's `key`. An immediate retry can be batched with the unmount before it, and
     * React would then keep the old canvas and its dead context.
     */
    attempt,
    showShader: phase === "starting" || phase === "live",
    // Not during the very first start, where it would flash before the shader on every page load.
    showFallback: phase === "failed" || phase === "waiting" || (phase === "starting" && attempt > 0),
  };
}
