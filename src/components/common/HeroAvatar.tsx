import { useEffect, useLayoutEffect, useRef } from "react";

import { LinkEmoji } from "@/components/common/LinkEmoji";
import { SpikeAvatar } from "@/components/common/SpikeAvatar";
import { useActiveLink } from "@/hooks/useActiveLink";
import { cn } from "@/lib/utils";

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect;

/** The scroll distance the trip to the corner takes, as a share of the screen height. */
const TRIP_LENGTH = 0.5;
/** How much bigger the avatar gets at the very bottom of the page than it is in the corner before that. */
const GROWTH = 2;
/** The last stretch of the page where it grows, as a share of the screen height. */
const GROWTH_LENGTH = 0.5;
/** How long the avatar takes to catch up with the scroll. Turns jumps of a mouse wheel into movement. */
const CATCH_UP_MS = 70;
/** Closer than this to the target is less than a pixel away. */
const ARRIVED = 0.0005;

/**
 * The avatar in the hero, which travels to the bottom right corner as the page scrolls, and grows
 * there once the page comes to its end.
 *
 * It's one element all the way. It's fixed to the corner, and a transform holds it back towards the
 * hero by however much of the trip is left. That goes for the top of the page too: if it only became
 * fixed on the first scroll, the page could carry it along for a frame. It sits in the page itself
 * before hydration, and in the hero with reduced motion on.
 *
 * The outer element keeps its place in the hero. Neither it nor its ancestors may have a transform
 * or filter: the avatar would be fixed to that element instead of the screen.
 */
export function HeroAvatar() {
  const placeRef = useRef<HTMLDivElement>(null);
  const travellerRef = useRef<HTMLDivElement>(null);
  const link = useActiveLink();

  // Before paint, so a page that loads scrolled down starts with the avatar in the corner.
  useIsomorphicLayoutEffect(() => {
    const place = placeRef.current;
    const traveller = travellerRef.current;
    if (!place || !traveller) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    /** 0 is the hero, 1 is the corner. */
    let progress = 0;
    /** 0 is the usual size, 1 is fully grown. */
    let growth = 0;
    let frame = 0;
    let last = 0;

    const getTarget = () => {
      const target = window.scrollY / (document.documentElement.clientHeight * TRIP_LENGTH);
      if (reducedMotion.matches) return target >= 1 ? 1 : 0;
      return Math.min(Math.max(target, 0), 1);
    };

    const getGrowthTarget = () => {
      // `innerHeight` rather than `clientHeight`, which on phones ignores that the address bar is gone.
      const left = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      // The browser can stop a fraction of a pixel short of the end.
      if (left < 1) return 1;
      if (reducedMotion.matches) return 0;
      return Math.max(1 - left / (window.innerHeight * GROWTH_LENGTH), 0);
    };

    const render = () => {
      if (progress === 0 && reducedMotion.matches) {
        traveller.dataset.at = "page";
        traveller.style.transform = "";
        return;
      }
      traveller.dataset.at = progress === 0 ? "hero" : progress === 1 ? "corner" : "way";

      // Where the hero place is with the page at the top. Leaving the current scroll out of it
      // keeps the path steady while the page moves underneath. Only Safari's bounce past the top,
      // where the scroll is negative, moves the avatar along.
      const from = place.getBoundingClientRect();
      const x = from.left - traveller.offsetLeft;
      const y = from.top + Math.max(window.scrollY, 0) - traveller.offsetTop;
      // Sideways first, then down: a curve around the text rather than a line through it.
      const angle = (progress * Math.PI) / 2;
      const left = x * (1 - Math.sin(angle));
      const top = y * Math.cos(angle);
      // Only what has arrived grows, in case the page is so short that the two overlap.
      const size = 1 + progress * growth * (GROWTH - 1);
      traveller.style.transform = `translate(${left}px, ${top}px) scale(calc((1 - ${progress} * (1 - var(--corner-scale))) * ${size}))`;
    };

    const tick = (now: number) => {
      const target = getTarget();
      const growthTarget = getGrowthTarget();
      const step = 1 - Math.exp(-Math.min(now - last, 64) / CATCH_UP_MS);
      progress += (target - progress) * step;
      growth += (growthTarget - growth) * step;
      last = now;
      if (reducedMotion.matches || Math.abs(target - progress) < ARRIVED) progress = target;
      if (reducedMotion.matches || Math.abs(growthTarget - growth) < ARRIVED) growth = growthTarget;
      render();
      frame = progress === target && growth === growthTarget ? 0 : requestAnimationFrame(tick);
    };

    const follow = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    progress = getTarget();
    growth = getGrowthTarget();
    render();

    // Fonts and wrapping text move the place without a scroll or a window resize.
    const observer = new ResizeObserver(() => {
      render();
      // The end of the page may have moved too.
      follow();
    });
    for (let element = place.parentElement; element; element = element.parentElement) observer.observe(element);

    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    reducedMotion.addEventListener("change", follow);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
      reducedMotion.removeEventListener("change", follow);
    };
  }, []);

  return (
    <div ref={placeRef} className="w-32 h-32">
      <div
        ref={travellerRef}
        data-at="page"
        // Scaled rather than resized, so the canvas keeps the resolution the hero needs.
        // Taps go through it on the way, and below `lg` also in the corner, where it overlaps the text.
        className={cn(
          "w-32 h-32 origin-bottom-right [--corner-scale:0.5] lg:[--corner-scale:0.75]",
          "not-data-[at=page]:fixed right-6 bottom-7 lg:right-10 lg:bottom-10 z-40",
          "mr-[env(safe-area-inset-right)] mb-[env(safe-area-inset-bottom)]",
          "data-[at=way]:pointer-events-none max-lg:data-[at=corner]:pointer-events-none",
        )}
      >
        <SpikeAvatar excitedBy={link} className="w-32 h-32 animate-micro-scale-fade motion-reduce:animate-none" />
        <LinkEmoji link={link} />
      </div>
    </div>
  );
}
