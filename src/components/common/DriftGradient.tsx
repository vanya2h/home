import { useEffect, useRef } from "react";

import { useIsDark } from "@/hooks/useIsDark";
import { type ShaderLayer, useShaderLayer } from "@/hooks/useShaderLayer";
import { createDriftGradientRenderer, type DriftGradientLook } from "@/lib/driftGradient";
import { cn } from "@/lib/utils";

const LAYER: ShaderLayer<DriftGradientLook> = {
  createRenderer: createDriftGradientRenderer,
  // One canvas pixel per CSS pixel on every screen: that is the size of the grain.
  fit: (canvas, host) => {
    canvas.width = Math.max(1, host.clientWidth);
    canvas.height = Math.max(1, host.clientHeight);
  },
  canvasClassName: "h-full w-full animate-in fade-in duration-700 [image-rendering:pixelated]",
  startTime: 0,
  // It drifts slowly and never pauses while the page is open, so half the usual frame rate will do.
  frameInterval: 1000 / 30,
};

/** Slowly drifting blue gradient with film grain. Fills its container, which should fill the screen. */
export function DriftGradient({ className }: { className?: string }) {
  const isDark = useIsDark();
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const hostRef = useShaderLayer(LAYER, { isDark, pointer });

  useEffect(() => {
    const root = document.documentElement;
    const follow = (event: PointerEvent) => {
      // A finger leaves no hover behind.
      if (event.pointerType === "touch") return;
      pointer.current = { x: event.clientX / window.innerWidth, y: 1 - event.clientY / window.innerHeight };
    };
    const forget = () => {
      pointer.current = null;
    };
    window.addEventListener("pointermove", follow, { passive: true });
    root.addEventListener("pointerleave", forget);

    return () => {
      window.removeEventListener("pointermove", follow);
      root.removeEventListener("pointerleave", forget);
    };
  }, []);

  return <div ref={hostRef} className={cn("h-full w-full", className)} />;
}
