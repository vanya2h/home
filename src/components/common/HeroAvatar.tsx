import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { ETH_PRICE_QUERY } from "@/components/common/EthPriceTicker";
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
/** How far from the text the avatar's drawing turns around. */
const TEXT_GAP = 8;
/** A strip next to the text with less room than this to move across is only followed along, or it would jitter. */
const NARROW_STRIP = 40;
/** How long it takes to settle in the middle of such a strip. */
const SETTLE_MS = 300;
/** The corner of the frame the ETH price takes up. Reserved, because the price loads after the avatar has started. */
const PRICE_CORNER = { width: 160, height: 96 };
/** How many random spots it tries before it settles for a corner of the frame. */
const START_TRIES = 2000;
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

const AXES = ["x", "y"] as const;
type Axis = (typeof AXES)[number];
type Point = Record<Axis, number>;
/** From where to where on each axis. */
type Area = Record<Axis, [start: number, end: number]>;

const isBetween = (value: number, [start, end]: [number, number]) => value > start && value < end;
const isInside = (point: Point, area: Area) => AXES.every((axis) => isBetween(point[axis], area[axis]));

/** The nearest way out of `area` that stays within `room`. */
function getWayOut(point: Point, area: Area, room: Area) {
  return AXES.flatMap((axis) => [
    { axis, to: area[axis][0], heading: -1 },
    { axis, to: area[axis][1], heading: 1 },
  ])
    .filter(({ axis, to }) => to >= room[axis][0] && to <= room[axis][1])
    .sort((a, b) => Math.abs(a.to - point[a.axis]) - Math.abs(b.to - point[b.axis]))[0];
}

/** A random spot within `room` and outside the areas. If there's hardly any, a corner. */
function pickStart(room: Area, text: Area, price: Area | null) {
  const pick = ([start, end]: [number, number]) => start + Math.random() * (end - start);
  let spot: Point = { x: 0, y: 0 };
  for (let i = 0; i < START_TRIES; i++) {
    spot = { x: pick(room.x), y: pick(room.y) };
    if (!isInside(spot, text) && !(price && isInside(spot, price))) return spot;
  }
  const wayOut = isInside(spot, text) && getWayOut(spot, text, room);
  if (wayOut) {
    // In a corner of the frame, where it misses at least the name, which is centered.
    const along = wayOut.axis === "x" ? "y" : "x";
    spot[along] = room[along][Math.random() < 0.5 ? 0 : 1];
    spot[wayOut.axis] = wayOut.to;
  }
  return spot;
}

/** The strip between the text and the frame that `point` is in, if it's a narrow one. */
function getNarrowStrip(point: Point, text: Area, room: Area) {
  for (const axis of AXES) {
    if (!isBetween(point[axis === "x" ? "y" : "x"], text[axis === "x" ? "y" : "x"])) continue;
    const [start, end] = point[axis] <= text[axis][0] ? [room[axis][0], text[axis][0]] : [text[axis][1], room[axis][1]];
    if (end - start < NARROW_STRIP) return { axis, middle: (start + end) / 2 };
  }
  return null;
}

/**
 * The avatar in the hero. It starts in a random spot, drifts around the section and bounces off its
 * frame and the text, like the logo on an idle DVD player. Where the text leaves no room for it, it
 * slides along the edge of the frame where it covers the least of it. As the page scrolls it travels
 * from wherever it is to the bottom right corner, and it grows there once the page comes to its end.
 *
 * It's one element all the way. It's fixed to the corner, and a transform holds it back towards the
 * hero by however much of the trip is left. That goes for the top of the page too: if it only became
 * fixed on the first scroll, the page could carry it along for a frame. It sits in the page itself
 * with reduced motion on or without JavaScript. Otherwise it's hidden until hydration picks its spot.
 *
 * Until it gets to the corner it's behind the text, which stays readable and clickable. That also
 * keeps pointer events from it, so touching it is worked out from the pointer's position.
 *
 * The outer element is where it sits in the page. It must be inside a `section` whose first child is
 * the frame, and its parent must be next to the blocks of text to bounce off.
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
    const heading = { x: Math.random() < 0.5 ? -1 : 1, y: Math.random() < 0.5 ? -1 : 1 };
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

    /** Where the avatar would touch the box, as positions of its own top left corner. */
    const getTouching = (left: number, top: number, right: number, bottom: number): Area => {
      const margin = TEXT_GAP - EMPTY_EDGE;
      const size = traveller.offsetWidth;
      return { x: [left - size - margin, right + margin], y: [top - size - margin, bottom + margin] };
    };

    /** Where it would touch the text, less the side where it has to when there's no room anywhere. */
    const getTextArea = (frameBox: DOMRect, room: Area) => {
      const own = place.parentElement;
      const column = own?.parentElement;
      const blocks = [...(column?.children ?? [])].filter(
        (block): block is HTMLElement => block !== own && block instanceof HTMLElement,
      );
      if (!column || blocks.length === 0) return getTouching(Infinity, Infinity, -Infinity, -Infinity);
      const columnBox = column.getBoundingClientRect();
      const x = columnBox.left - frameBox.left;
      const y = columnBox.top - frameBox.top;
      // Offsets rather than their boxes on screen, which are off while the text is still animating in.
      const area = getTouching(
        x + Math.min(...blocks.map((block) => block.offsetLeft)),
        y + Math.min(...blocks.map((block) => block.offsetTop)),
        x + Math.max(...blocks.map((block) => block.offsetLeft + block.offsetWidth)),
        y + Math.max(...blocks.map((block) => block.offsetTop + block.offsetHeight)),
      );
      const [closest] = AXES.flatMap((axis) => [
        { axis, side: 0, missing: room[axis][0] - area[axis][0] },
        { axis, side: 1, missing: area[axis][1] - room[axis][1] },
      ]).sort((a, b) => a.missing - b.missing);
      if (closest.missing > 0) area[closest.axis][closest.side] = room[closest.axis][closest.side];
      return area;
    };

    const getPriceArea = ({ width, height }: DOMRect) =>
      window.matchMedia(ETH_PRICE_QUERY).matches
        ? getTouching(width - PRICE_CORNER.width, height - PRICE_CORNER.height, width, height)
        : null;

    /** Moves on by `elapsed` ms and turns around at the edges and the text. */
    const drift = (elapsed: number) => {
      const frameBox = bounds.getBoundingClientRect();
      const distance = (DRIFT_SPEED * Math.hypot(frameBox.width, frameBox.height) * pace * elapsed) / 1000 / Math.SQRT2;
      // The hero can be taller than a small screen, but the avatar should stay in sight.
      const top = frameBox.top + window.scrollY;
      const height = Math.min(frameBox.height, document.documentElement.clientHeight - 2 * top);
      const getRoom = (length: number): [number, number] => [
        -EMPTY_EDGE,
        Math.max(length - traveller.offsetWidth + EMPTY_EDGE, -EMPTY_EDGE),
      ];
      const room: Area = { x: getRoom(frameBox.width), y: getRoom(height) };
      const text = getTextArea(frameBox, room);
      position ??= pickStart(room, text, getPriceArea(frameBox));

      const from = { ...position };
      const strip = getNarrowStrip(from, text, room);
      for (const axis of AXES) {
        const [start, end] = room[axis];
        if (strip?.axis === axis) position[axis] += (strip.middle - from[axis]) * (1 - Math.exp(-elapsed / SETTLE_MS));
        else position[axis] += heading[axis] * distance;
        if (position[axis] <= start) heading[axis] = 1;
        if (position[axis] >= end) heading[axis] = -1;
        position[axis] = Math.min(Math.max(position[axis], start), end);
      }

      if (isInside(from, text)) {
        // The text has moved over it, after a resize or once the fonts have loaded: get out quickly.
        const wayOut = getWayOut(from, text, room);
        if (wayOut) {
          const left = wayOut.to - from[wayOut.axis];
          position[wayOut.axis] =
            Math.abs(left) < 0.5 ? wayOut.to : from[wayOut.axis] + left * (1 - Math.exp(-elapsed / CATCH_UP_MS));
          heading[wayOut.axis] = wayOut.heading;
        }
      } else if (isInside(position, text)) {
        // It has hit the side it crossed last. At a corner it can cross two of them in one step.
        let hit = { axis: "x" as Axis, at: 0, time: -1 };
        for (const axis of AXES) {
          if (isBetween(from[axis], text[axis])) continue;
          const at = text[axis][from[axis] <= text[axis][0] ? 0 : 1];
          const time = (at - from[axis]) / (position[axis] - from[axis]);
          if (time > hit.time) hit = { axis, at, time };
        }
        position[hit.axis] = hit.at;
        heading[hit.axis] = hit.at === text[hit.axis][0] ? -1 : 1;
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
          // Not displayed rather than invisible, so its entrance starts once it has its spot.
          "motion-safe:not-noscript:data-[at=page]:hidden",
          "w-40 h-40 origin-bottom-right [--corner-scale:0.5] lg:[--corner-scale:0.75]",
          "not-data-[at=page]:fixed right-6 bottom-7 lg:right-10 lg:bottom-10 -z-1 data-[at=corner]:z-40",
          "mr-[env(safe-area-inset-right)] mb-[env(safe-area-inset-bottom)]",
          "data-[at=way]:pointer-events-none max-lg:data-[at=corner]:pointer-events-none",
        )}
      >
        <SpikeAvatar excitedBy={link ?? isTouched} className="w-40 h-40 animate-avatar-in motion-reduce:animate-none" />
        <div className="pointer-events-none absolute inset-0 translate-x-[var(--nudge-x,0px)] translate-y-[var(--nudge-y,0px)]">
          <LinkEmoji link={link} />
        </div>
      </div>
    </div>
  );
}
