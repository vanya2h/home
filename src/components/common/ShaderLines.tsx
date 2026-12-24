import { useEffect, useRef } from "react";

import {
  createShaderLinesRenderer,
  LINE_WIDTH,
  type ShaderLinesLook,
  type ShaderLinesRenderer,
} from "@/lib/shaderLines";
import { cn } from "@/lib/utils";

/** Time a ring takes to grow from the centre to past the edges. */
const LOOP_MS = 9000;
/** Where the loop starts, and the frame that stays with reduced motion on: a ring well under way. */
const REST_PHASE = 0.3;
/** Pause before each consecutive attempt to replace a lost context. Running out means giving up. */
const RETRY_DELAYS_MS = [0, 1000, 4000];
/** A context that lasted this long was healthy, so its loss doesn't count towards giving up. */
const STABLE_AFTER_MS = 10_000;

type Settings = ShaderLinesLook & { isPaused: boolean };

function startShaderLines(host: HTMLElement, initial: Settings) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let settings = initial;
  let canvas: HTMLCanvasElement | null = null;
  let renderer: ShaderLinesRenderer | null = null;
  let clock = REST_PHASE * LOOP_MS;
  let last = 0;
  let frame = 0;
  let retry = 0;
  let failures = 0;
  let liveSince = 0;

  const draw = () => renderer?.draw((clock / LOOP_MS) % 1, settings) ?? false;

  const stopLoop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  };

  const resize = () => {
    if (!canvas) return;
    // An even number of lines, so the centre falls between two of them at every width.
    const lines = Math.max(2, Math.ceil(host.clientWidth / LINE_WIDTH / 2) * 2);
    canvas.width = lines;
    canvas.height = Math.max(1, host.clientHeight);
    canvas.style.width = `${lines * LINE_WIDTH}px`;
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
    canvas.className = "absolute top-0 left-1/2 h-full max-w-none -translate-x-1/2 [image-rendering:pixelated]";
    resize();
    renderer = createShaderLinesRenderer(canvas);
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
    resize();
    // Resizing clears the canvas; without this it would stay blank until the next frame.
    draw();
  });
  observer.observe(host);
  reducedMotion.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();

  return {
    set(next: Settings) {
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

/** Animated vertical lines that light up in rings growing from the centre. Fills its container. */
export function ShaderLines({ className, isDark, textLayout, isPaused }: Settings & { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<ReturnType<typeof startShaderLines>>(null);

  useEffect(() => {
    const settings = { isDark, textLayout, isPaused };
    if (linesRef.current) linesRef.current.set(settings);
    else if (hostRef.current) linesRef.current = startShaderLines(hostRef.current, settings);
  }, [isDark, textLayout, isPaused]);

  useEffect(
    () => () => {
      linesRef.current?.stop();
      linesRef.current = null;
    },
    [],
  );

  return <div ref={hostRef} className={cn("relative h-full w-full overflow-hidden", className)} />;
}
