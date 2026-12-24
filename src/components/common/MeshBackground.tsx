import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

import { ShaderLines } from "@/components/common/ShaderLines";
import { useIsDark } from "@/hooks/useIsDark";
import { cn } from "@/lib/utils";

/**
 * Fades the shader out over the first quarter viewport of scroll, and reports when it has gone
 * fully transparent so the caller can stop the shader entirely.
 *
 * The opacity itself is written straight to the node rather than held in state — it changes every
 * frame while scrolling through the fade band, and React has no business re-rendering for that.
 * Only the on/off flag is state, and that flips twice per visit to the top of the page.
 */
function useScrollFadeOut() {
  const ref = useRef<HTMLDivElement>(null);
  const [isFadedOut, setIsFadedOut] = useState(false);

  useEffect(() => {
    let frame = 0;
    let lastOpacity = -1;
    // Only changes on resize, so it's cached here instead of re-read (and re-laid-out) per frame.
    let distance = window.innerHeight;

    const apply = () => {
      frame = 0;
      const node = ref.current;
      if (!node) return;
      // Fully transparent once a single viewport height has been scrolled.
      const progress = distance > 0 ? Math.min((window.scrollY * 2) / distance, 1) : 1;
      const opacity = 1 - progress;
      // Past the fade band every scroll frame computes the same 0 — don't dirty style for it.
      if (opacity === lastOpacity) return;
      lastOpacity = opacity;
      node.style.opacity = String(opacity);
      setIsFadedOut(opacity === 0);
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(apply);
    };

    const onResize = () => {
      distance = window.innerHeight;
      schedule();
    };

    apply();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return { ref, isFadedOut };
}

export function MeshBackground({ className }: { className?: string }) {
  const { ref, isFadedOut } = useScrollFadeOut();
  const isDark = useIsDark();
  const isHome = useLocation().pathname === "/";

  return (
    <div
      ref={ref}
      className={cn("absolute inset-0", className)}
      style={{
        // Hidden rather than merely transparent: a transparent full-viewport canvas still costs a
        // composite on every scrolled frame.
        visibility: isFadedOut ? "hidden" : "visible",
        // Keeps the per-frame opacity writes on the compositor while the fade is actually running.
        willChange: isFadedOut ? "auto" : "opacity",
      }}
      aria-hidden
    >
      <div className="h-full w-full" style={{ opacity: "var(--mesh-opacity)" }}>
        {/* Paused once faded out, so the rest of the page scrolls without a WebGL redraw every frame. */}
        <ShaderLines isDark={isDark} textLayout={isHome ? "hero" : "article"} isPaused={isFadedOut} />
      </div>
    </div>
  );
}
