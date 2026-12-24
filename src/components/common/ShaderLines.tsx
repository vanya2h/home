import { type ShaderLayer, useShaderLayer } from "@/hooks/useShaderLayer";
import { createShaderLinesRenderer, LINE_WIDTH, LOOP_MS, type ShaderLinesLook } from "@/lib/shaderLines";
import { cn } from "@/lib/utils";

const LAYER: ShaderLayer<ShaderLinesLook> = {
  createRenderer: createShaderLinesRenderer,
  fit: (canvas, host) => {
    // An even number of lines, so the centre falls between two of them at every width.
    const lines = Math.max(2, Math.ceil(host.clientWidth / LINE_WIDTH / 2) * 2);
    canvas.width = lines;
    canvas.height = Math.max(1, host.clientHeight);
    canvas.style.width = `${lines * LINE_WIDTH}px`;
  },
  canvasClassName: "absolute top-0 left-1/2 h-full max-w-none -translate-x-1/2 [image-rendering:pixelated]",
  // A ring well under way
  startTime: 0.3 * LOOP_MS,
};

/** Animated vertical lines that light up in rings growing from the centre. Fills its container. */
export function ShaderLines({
  className,
  isDark,
  textLayout,
  isPaused,
}: ShaderLinesLook & { isPaused: boolean; className?: string }) {
  const hostRef = useShaderLayer(LAYER, { isDark, textLayout }, isPaused);

  return <div ref={hostRef} className={cn("relative h-full w-full overflow-hidden", className)} />;
}
