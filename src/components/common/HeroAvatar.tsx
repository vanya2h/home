import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { LinkEmoji } from "@/components/common/LinkEmoji";
import { SpikeAvatar } from "@/components/common/SpikeAvatar";
import { useActiveLink } from "@/hooks/useActiveLink";
import { cn } from "@/lib/utils";

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect;

/** How far the avatar drifts in a second, as a share of the diagonal of the hero's frame. */
const DRIFT_SPEED = 0.08;
/** How long it takes to get up to speed, or to stop once the page scrolls. */
const DRIFT_EASE_MS = 500;
/** The transparent edge around the drawing, which may leave the frame so that the spikes touch it. */
const EMPTY_EDGE = 12;
/** Room the emoji needs to the left of the avatar and above it. */
const EMOJI_ROOM = 24;
/** How close to its middle the pointer touches the avatar, as a share of its width. */
const TOUCH_RADIUS = 0.4;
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
 * The avatar in the hero. It drifts around the section and bounces off its frame, like the logo on
 * an idle DVD player. As the page scrolls it travels from wherever it is to the bottom right corner,
 * and it grows there once the page comes to its end.
 *
 * It's one element all the way. It's fixed to the corner, and a transform holds it back towards the
 * hero by however much of the trip is left. That goes for the top of the page too: if it only became
 * fixed on the first scroll, the page could carry it along for a frame. It sits in the page itself
 * before hydration, and in the hero with reduced motion on.
 *
 * Until it gets to the corner it's behind the text, which stays readable and clickable. That also
 * keeps pointer events from it, so touching it is worked out from the pointer's position.
 *
 * The outer element is where it starts, and must be inside a `section` whose first child is the frame.
 * Neither it nor its ancestors may have a transform or filter: the avatar would be fixed to that
 * element instead of the screen.
 */
export function HeroAvatar() {
  const placeRef = useRef<HTMLDivElement>(null);
  const travellerRef = useRef<HTMLDivElement>(null);
  const link = useActiveLink();
  const [isTouched, setIsTouched] = useState(false);

  // Before paint, so a page that loads scrolled down starts with the avatar in the corner.
  useIsomorphicLayoutEffect(() => {
    const place = placeRef.current;
    const traveller = travellerRef.current;
    const bounds = place?.closest("section")?.firstElementChild;
    if (!place || !traveller || !bounds) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    /** 0 is the hero, 1 is the corner. */
    let progress = 0;
    /** 0 is the usual size, 1 is fully grown. */
    let growth = 0;
    /** Where it has drifted to, from the top left of the frame. */
    let position: { x: number; y: number } | null = null;
    const heading = { x: 1, y: -1 };
    /** 0 is standing still, 1 is full speed. */
    let pace = 0;
    let pointer: { x: number; y: number } | null = null;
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

    /** Moves on by `elapsed` ms and turns around at the edges. */
    const drift = (elapsed: number) => {
      const frameBox = bounds.getBoundingClientRect();
      if (!position) {
        const start = place.getBoundingClientRect();
        position = { x: start.left - frameBox.left, y: start.top - frameBox.top };
      }
      const distance = (DRIFT_SPEED * Math.hypot(frameBox.width, frameBox.height) * pace * elapsed) / 1000 / Math.SQRT2;
      // The hero can be taller than a small screen, but the avatar should stay in sight.
      const top = frameBox.top + window.scrollY;
      const height = Math.min(frameBox.height, document.documentElement.clientHeight - 2 * top);
      const ends = { x: frameBox.width, y: height };
      for (const axis of ["x", "y"] as const) {
        const end = Math.max(ends[axis] - traveller.offsetWidth + EMPTY_EDGE, -EMPTY_EDGE);
        position[axis] += heading[axis] * distance;
        if (position[axis] <= -EMPTY_EDGE) heading[axis] = 1;
        if (position[axis] >= end) heading[axis] = -1;
        position[axis] = Math.min(Math.max(position[axis], -EMPTY_EDGE), end);
      }
      return { x: frameBox.left + position.x, y: frameBox.top + position.y };
    };

    const checkTouch = () => {
      const box = traveller.getBoundingClientRect();
      setIsTouched(
        progress === 0 &&
          !reducedMotion.matches &&
          pointer !== null &&
          Math.hypot(pointer.x - (box.left + box.width / 2), pointer.y - (box.top + box.height / 2)) <
            box.width * TOUCH_RADIUS,
      );
    };

    const render = (elapsed = 0) => {
      if (progress === 0 && reducedMotion.matches) {
        traveller.dataset.at = "page";
        traveller.style.transform = "";
        return;
      }
      traveller.dataset.at = progress === 0 ? "hero" : progress === 1 ? "corner" : "way";

      // Where it is in the hero with the page at the top. Leaving the current scroll out of it
      // keeps the path steady while the page moves underneath. Only Safari's bounce past the top,
      // where the scroll is negative, moves the avatar along.
      const from = drift(elapsed);
      const x = from.x - traveller.offsetLeft;
      const y = from.y + Math.max(window.scrollY, 0) - traveller.offsetTop;
      // Sideways first, then down: a curve around the text rather than a line through it.
      const angle = (progress * Math.PI) / 2;
      const left = x * (1 - Math.sin(angle));
      const top = y * Math.cos(angle);
      // Only what has arrived grows, in case the page is so short that the two overlap.
      const size = 1 + progress * growth * (GROWTH - 1);
      traveller.style.transform = `translate(${left}px, ${top}px) scale(calc((1 - ${progress} * (1 - var(--corner-scale))) * ${size}))`;
      // Near the left and top of the screen the emoji moves inwards to stay on it.
      traveller.style.setProperty("--nudge-x", `${Math.max(EMOJI_ROOM - left - traveller.offsetLeft, 0)}px`);
      traveller.style.setProperty("--nudge-y", `${Math.max(EMOJI_ROOM - top - traveller.offsetTop, 0)}px`);
    };

    const tick = (now: number) => {
      const target = getTarget();
      const growthTarget = getGrowthTarget();
      // The first frame can carry a time from just before `follow` was called.
      const elapsed = Math.min(Math.max(now - last, 0), 64);
      const step = 1 - Math.exp(-elapsed / CATCH_UP_MS);
      const paceTarget = target === 0 ? 1 : 0;
      pace += (paceTarget - pace) * (1 - Math.exp(-elapsed / DRIFT_EASE_MS));
      if (Math.abs(paceTarget - pace) < ARRIVED) pace = paceTarget;
      progress += (target - progress) * step;
      growth += (growthTarget - growth) * step;
      last = now;
      if (reducedMotion.matches || Math.abs(target - progress) < ARRIVED) progress = target;
      if (reducedMotion.matches || Math.abs(growthTarget - growth) < ARRIVED) growth = growthTarget;
      render(elapsed);
      checkTouch();
      const isDrifting = (paceTarget > 0 || pace > 0) && !reducedMotion.matches;
      frame = progress === target && growth === growthTarget && !isDrifting ? 0 : requestAnimationFrame(tick);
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

    const trackPointer = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
    };
    const forgetPointer = () => {
      pointer = null;
    };
    // A finger is gone once it's lifted, a mouse isn't.
    const liftPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") forgetPointer();
    };

    const root = document.documentElement;
    window.addEventListener("pointermove", trackPointer, { passive: true });
    window.addEventListener("pointerdown", trackPointer, { passive: true });
    window.addEventListener("pointerup", liftPointer);
    window.addEventListener("pointercancel", liftPointer);
    root.addEventListener("pointerleave", forgetPointer);
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    reducedMotion.addEventListener("change", follow);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", trackPointer);
      window.removeEventListener("pointerdown", trackPointer);
      window.removeEventListener("pointerup", liftPointer);
      window.removeEventListener("pointercancel", liftPointer);
      root.removeEventListener("pointerleave", forgetPointer);
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
      reducedMotion.removeEventListener("change", follow);
    };
  }, []);

  return (
    <div ref={placeRef} className="w-40 h-40">
      <div
        ref={travellerRef}
        data-at="page"
        // Scaled rather than resized, so the canvas keeps the resolution the hero needs.
        // Taps go through it on the way, and below `lg` also in the corner, where it overlaps the text.
        className={cn(
          "w-40 h-40 origin-bottom-right [--corner-scale:0.5] lg:[--corner-scale:0.75]",
          "not-data-[at=page]:fixed right-6 bottom-7 lg:right-10 lg:bottom-10 -z-1 data-[at=corner]:z-40",
          "mr-[env(safe-area-inset-right)] mb-[env(safe-area-inset-bottom)]",
          "data-[at=way]:pointer-events-none max-lg:data-[at=corner]:pointer-events-none",
        )}
      >
        <SpikeAvatar
          excitedBy={link ?? isTouched}
          className="w-40 h-40 animate-micro-scale-fade motion-reduce:animate-none"
        />
        <div className="pointer-events-none absolute inset-0 translate-x-[var(--nudge-x,0px)] translate-y-[var(--nudge-y,0px)]">
          <LinkEmoji link={link} />
        </div>
      </div>
    </div>
  );
}
