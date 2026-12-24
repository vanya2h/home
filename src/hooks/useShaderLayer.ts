import { useEffect, useRef } from "react";

/** Pause before each consecutive attempt to replace a lost context. Running out means giving up. */
const RETRY_DELAYS_MS = [0, 1000, 4000];
/** A context that lasted this long was healthy, so its loss doesn't count towards giving up. */
const STABLE_AFTER_MS = 10_000;

export type ShaderRenderer<Look> = {
  /** `time` is in ms. Returns false when the context is gone and nothing was drawn. */
  draw: (time: number, look: Look) => boolean;
  dispose: () => void;
};

/** What to draw and how. Define it outside the component: it is only read on mount. */
export type ShaderLayer<Look> = {
  /** Returns null when WebGL is unavailable or the shader doesn't build on this device. */
  createRenderer: (canvas: HTMLCanvasElement) => ShaderRenderer<Look> | null;
  /** Sizes the canvas for its host, on mount and on every resize. */
  fit: (canvas: HTMLCanvasElement, host: HTMLElement) => void;
  canvasClassName: string;
  /** Where the clock starts, and the frame that stays with reduced motion on. */
  startTime: number;
  /** Shortest time between two frames. Every display frame is drawn when left out. */
  frameInterval?: number;
};

type Settings<Look> = { look: Look; isPaused: boolean };

function startShaderLayer<Look>(host: HTMLElement, layer: ShaderLayer<Look>, initial: Settings<Look>) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Display frames are never exactly on time, so allow for a little less than the interval.
  const minElapsed = (layer.frameInterval ?? 0) * 0.9;
  let settings = initial;
  let canvas: HTMLCanvasElement | null = null;
  let renderer: ShaderRenderer<Look> | null = null;
  let clock = layer.startTime;
  let last = 0;
  let frame = 0;
  let retry = 0;
  let failures = 0;
  let liveSince = 0;

  const draw = () => renderer?.draw(clock, settings.look) ?? false;

  const stopLoop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  };

  const unmount = () => {
    stopLoop();
    canvas?.removeEventListener("webglcontextlost", recover);
    canvas?.remove();
    renderer?.dispose();
    canvas = null;
    renderer = null;
  };

  const mount = () => {
    canvas = document.createElement("canvas");
    canvas.className = layer.canvasClassName;
    layer.fit(canvas, host);
    renderer = layer.createRenderer(canvas);
    if (!draw()) {
      recover();
      return;
    }
    canvas.addEventListener("webglcontextlost", recover);
    host.append(canvas);
    liveSince = performance.now();
  };

  // A fresh canvas rather than waiting for `webglcontextrestored`, which Safari may never send.
  const recover = () => {
    if (renderer && performance.now() - liveSince > STABLE_AFTER_MS) failures = 0;
    failures += 1;
    unmount();
    update();
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (last && now - last < minElapsed) return;
    clock += last ? Math.min(now - last, 64) : 0;
    last = now;
    // The loss event isn't guaranteed to reach a suspended page, so a failed draw counts too.
    if (!draw()) recover();
  };

  const start = () => {
    if (!renderer) mount();
    if (!renderer) return;
    if (reducedMotion.matches) {
      stopLoop();
      if (!draw()) recover();
    } else if (!frame) {
      frame = requestAnimationFrame(tick);
    }
  };

  /** Brings the canvas and the loop in line with whether the animation should be running. */
  const update = () => {
    window.clearTimeout(retry);
    if (settings.isPaused || document.hidden) {
      stopLoop();
      return;
    }
    if (!renderer && failures > 0) {
      if (failures <= RETRY_DELAYS_MS.length) retry = window.setTimeout(start, RETRY_DELAYS_MS[failures - 1]);
      return;
    }
    start();
  };

  const observer = new ResizeObserver(() => {
    if (!canvas) return;
    layer.fit(canvas, host);
    // Resizing clears the canvas; without this it would stay blank until the next frame.
    draw();
  });
  observer.observe(host);
  reducedMotion.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();

  return {
    set(next: Settings<Look>) {
      settings = next;
      update();
    },
    stop() {
      window.clearTimeout(retry);
      observer.disconnect();
      reducedMotion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      unmount();
    },
  };
}

/**
 * Runs an animated shader inside the element the returned ref is attached to. Keeps still with
 * reduced motion on, stops in a hidden tab, and replaces the canvas when the browser drops its
 * WebGL context.
 */
export function useShaderLayer<Look>(layer: ShaderLayer<Look>, look: Look, isPaused = false) {
  const hostRef = useRef<HTMLDivElement>(null);
  const runningRef = useRef<ReturnType<typeof startShaderLayer<Look>>>(null);

  // On every render, so a caller can pass a fresh `look` object without memoizing it.
  useEffect(() => {
    const settings = { look, isPaused };
    if (runningRef.current) runningRef.current.set(settings);
    else if (hostRef.current) runningRef.current = startShaderLayer(hostRef.current, layer, settings);
  });

  useEffect(
    () => () => {
      runningRef.current?.stop();
      runningRef.current = null;
    },
    [],
  );

  return hostRef;
}
