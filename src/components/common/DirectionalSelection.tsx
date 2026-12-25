import { Slot } from "@radix-ui/react-slot";
import { animate, cancelFrame, frame, motion, useMotionValue, useTransform } from "motion/react";
import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Side = "top" | "right" | "bottom" | "left";
type Point = { x: number; y: number };
/** Fractions of the item's box: left, top, right, bottom. */
type Rect = [number, number, number, number];

type Outset = { x: number; y: number };

type Item = {
  element: HTMLElement;
  /** Gap between the item's box and the frame. */
  outset: Outset;
  setFilled: (filled: boolean, side: Side) => void;
};

type Selection = {
  /** Hovered or tapped. Wins over `focused`; clearing it falls back to whatever holds focus. */
  pointed: Item | null;
  focused: Item | null;
  /** Last pointer position seen before the current event. */
  pointer: Point | null;
};

type SelectionApi = {
  state: Selection;
  items: Map<Element, Item>;
  update: (change: Partial<Pick<Selection, "pointed" | "focused">>, side: Side) => void;
};

const SelectionContext = createContext<SelectionApi | null>(null);

const DEFAULT_OUTSET: Outset = { x: 8, y: 4 };
/** For links and words in running text: tight enough not to run into what's around them. */
export const INLINE_OUTSET: Outset = { x: 3, y: 4 };
/** How far towards the entry side the frame starts when nothing was selected before. */
const ENTRY_OFFSET = 14;
const SLIDE = { type: "spring", stiffness: 420, damping: 38 } as const;
const FILL = { duration: 0.45, ease: [0.22, 1, 0.36, 1] } as const;

const HANDLES = [
  "left-0 top-0 -translate-x-1/2 -translate-y-1/2",
  "right-0 top-0 translate-x-1/2 -translate-y-1/2",
  "right-0 bottom-0 translate-x-1/2 translate-y-1/2",
  "left-0 bottom-0 -translate-x-1/2 translate-y-1/2",
];

// Slightly past the box, so glyphs that overhang it are still covered.
const FULL: Rect = [-0.1, -0.1, 1.1, 1.1];
const COLLAPSED: Record<Side, Rect> = {
  top: [-0.1, -0.1, 1.1, -0.1],
  right: [1.1, -0.1, 1.1, 1.1],
  bottom: [-0.1, 1.1, 1.1, 1.1],
  left: [-0.1, -0.1, -0.1, 1.1],
};

/** The innermost item that `target` is in, as items can be nested. */
function closestItem(items: Map<Element, Item>, target: EventTarget | null) {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    const item = items.get(node);
    if (item) return item;
  }
  return null;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function nearestSide(box: DOMRect, { x, y }: Point): Side {
  const distances: [Side, number][] = [
    ["top", y - box.top],
    ["right", box.right - x],
    ["bottom", box.bottom - y],
    ["left", x - box.left],
  ];
  return distances.reduce((best, next) => (next[1] < best[1] ? next : best))[0];
}

/**
 * The side of the box crossed when travelling from `outside` to `inside`. Pointer events are
 * sparse, so a fast pointer's first position in the box can be nearer to a side it never crossed.
 */
function crossedSide(box: DOMRect, outside: Point | null, inside: Point): Side {
  if (!outside) return nearestSide(box, inside);

  const dx = inside.x - outside.x;
  const dy = inside.y - outside.y;
  const tx =
    outside.x < box.left ? (box.left - outside.x) / dx : outside.x > box.right ? (box.right - outside.x) / dx : -1;
  const ty =
    outside.y < box.top ? (box.top - outside.y) / dy : outside.y > box.bottom ? (box.bottom - outside.y) / dy : -1;

  if (tx < 0 && ty < 0) return nearestSide(box, inside);
  if (tx > ty) return dx > 0 ? "left" : "right";
  return dy > 0 ? "top" : "bottom";
}

/** The item's own size, and its frame's position within the group. */
function measure({ element, outset }: Item, group: HTMLElement) {
  // offset* ignores transforms, so entrance animations don't skew the result. Content that changes
  // width while animating can mark a stable stand-in; the item is assumed to stay centred.
  const width = element.querySelector<HTMLElement>("[data-settled-size]")?.offsetWidth ?? element.offsetWidth;
  let x = (element.offsetWidth - width) / 2 - outset.x;
  let y = -outset.y;
  // The offset of a link that wraps is where its first line starts, not its leftmost point.
  const [firstLine, ...otherLines] = element.getClientRects();
  if (firstLine && otherLines.length > 0) x += element.getBoundingClientRect().left - firstLine.left;
  // An animated wrapper becomes the offset parent of what's in it, so there may be a few to climb.
  for (let node: Element | null = element; node instanceof HTMLElement && node !== group; node = node.offsetParent) {
    x += node.offsetLeft;
    y += node.offsetTop;
    if (node !== element) {
      x += node.clientLeft;
      y += node.clientTop;
    }
  }
  return { x, y, width, height: element.offsetHeight };
}

/**
 * Positioning context for the `Selectable` items inside it. Draws one design-tool style frame that
 * slides between them.
 */
export function SelectionGroup({ className, children, ...props }: React.ComponentProps<"div">) {
  const groupRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const width = useMotionValue(0);
  const height = useMotionValue(0);
  const outsetX = useMotionValue(0);
  const outsetY = useMotionValue(0);
  const opacity = useMotionValue(0);
  const [selected, setSelected] = useState<Item | null>(null);

  // Empty until first measured, so the server doesn't render a meaningless size.
  const size = useTransform(() =>
    width.get() === 0 ? "" : `${Math.round(width.get())} × ${Math.round(height.get())}`,
  );
  const frameWidth = useTransform(() => width.get() + outsetX.get() * 2);
  const frameHeight = useTransform(() => height.get() + outsetY.get() * 2);

  const api = useMemo<SelectionApi>(() => {
    const state: Selection = { pointed: null, focused: null, pointer: null };

    return {
      state,
      items: new Map(),
      update: (change, side) => {
        const previous = state.pointed ?? state.focused;
        Object.assign(state, change);
        const next = state.pointed ?? state.focused;
        if (next === previous) return;

        const instant = prefersReducedMotion();
        previous?.setFilled(false, side);
        next?.setFilled(true, side);

        const group = groupRef.current;
        if (next && group && !previous && opacity.get() < 0.05) {
          const box = measure(next, group);
          const offset = instant ? 0 : ENTRY_OFFSET;
          x.jump(box.x + (side === "left" ? -offset : side === "right" ? offset : 0));
          y.jump(box.y + (side === "top" ? -offset : side === "bottom" ? offset : 0));
          width.jump(box.width);
          height.jump(box.height);
          outsetX.jump(next.outset.x);
          outsetY.jump(next.outset.y);
        }
        animate(opacity, next ? 1 : 0, {
          duration: instant ? 0 : 0.18,
          onComplete: () => {
            if (state.pointed ?? state.focused) return;
            // Left where it was, the invisible frame could stick out of the page once it narrows.
            for (const value of [x, y, width, height, outsetX, outsetY]) value.jump(0);
          },
        });
        setSelected(next);
      },
    };
  }, [x, y, width, height, outsetX, outsetY, opacity]);

  // Moves the frame to the selected item, and keeps it there if the item resizes or reflows.
  useEffect(() => {
    const group = groupRef.current;
    if (!selected || !group) return;

    const place = () => {
      const box = measure(selected, group);
      const transition = prefersReducedMotion() ? { duration: 0 } : SLIDE;
      animate(x, box.x, transition);
      animate(y, box.y, transition);
      animate(width, box.width, transition);
      animate(height, box.height, transition);
      animate(outsetX, selected.outset.x, transition);
      animate(outsetY, selected.outset.y, transition);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(selected.element);
    observer.observe(group);
    // Items can move with the scroll. Runs after the frame's other updates, so it sees where they end up.
    const follow = () => frame.postRender(place);
    window.addEventListener("scroll", follow, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", follow);
      cancelFrame(place);
    };
  }, [selected, x, y, width, height, outsetX, outsetY]);

  useEffect(() => {
    const { state, update } = api;
    const trackPointer = (event: PointerEvent) => {
      state.pointer = { x: event.clientX, y: event.clientY };
    };
    // Touch has no "leave", so a tap anywhere else is what deselects.
    const dismissOnTap = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !state.pointed) return;
      if (event.target instanceof Node && state.pointed.element.contains(event.target)) return;
      update({ pointed: null }, "bottom");
    };

    window.addEventListener("pointermove", trackPointer, { passive: true });
    window.addEventListener("pointerdown", dismissOnTap, { passive: true });
    return () => {
      window.removeEventListener("pointermove", trackPointer);
      window.removeEventListener("pointerdown", dismissOnTap);
    };
  }, [api]);

  return (
    <SelectionContext value={api}>
      <div ref={groupRef} className={cn("relative", className)} {...props}>
        {children}
        <motion.div
          aria-hidden
          data-selected={selected ? "" : undefined}
          className="group/frame pointer-events-none absolute left-0 top-0 z-10 border-2 border-primary"
          style={{ x, y, width: frameWidth, height: frameHeight, opacity }}
        >
          {HANDLES.map((position, index) => (
            <span key={position} className={cn("absolute", position)}>
              <span
                className="block size-2 scale-0 border-2 border-primary bg-background transition-transform duration-200 group-data-selected/frame:scale-100 motion-reduce:transition-none"
                style={{ transitionDelay: `${index * 40}ms` }}
              />
            </span>
          ))}
          <motion.span className="absolute left-1/2 top-full -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-primary px-1.5 font-sans text-[10px] font-medium leading-4 tabular-nums text-background opacity-0 transition-opacity duration-200 group-data-selected/frame:opacity-100 motion-reduce:transition-none">
            {size}
          </motion.span>
        </motion.div>
      </div>
    </SelectionContext>
  );
}

/**
 * Makes its single child selectable by hover, tap or keyboard focus, and floods its text with the
 * primary colour from the side the pointer came in.
 *
 * The flood is an SVG filter rather than `background-clip: text` or a duplicated overlay: it
 * recolours whatever is painted, so per-character inline colours, strikethroughs and dimmed words
 * all keep their own opacity and the text exists only once in the document.
 */
export function Selectable({
  children,
  outset = DEFAULT_OUTSET,
  focusable = true,
}: {
  children: React.ReactElement;
  /** Keep the reference stable. */
  outset?: Outset;
  /** Whether it's a Tab stop. Turn off for words within an item, which would only slow Tab down. */
  focusable?: boolean;
}) {
  const api = useContext(SelectionContext);
  if (!api) throw new Error("Selectable must be used inside a SelectionGroup");

  const ref = useRef<HTMLElement>(null);
  const floodRef = useRef<SVGFEFloodElement>(null);
  const itemRef = useRef<Item | null>(null);
  const filterId = `selection-fill-${useId().replace(/[^\w-]/g, "")}`;

  useEffect(() => {
    const element = ref.current;
    const flood = floodRef.current;
    if (!element || !flood) return;

    let rect = COLLAPSED.top;
    let filled = false;
    let animation: ReturnType<typeof animate> | undefined;

    const paint = (next: Rect) => {
      rect = next;
      const [left, top, right, bottom] = next;
      flood.setAttribute("x", String(left));
      flood.setAttribute("y", String(top));
      flood.setAttribute("width", String(Math.max(0, right - left)));
      flood.setAttribute("height", String(Math.max(0, bottom - top)));
    };

    const item: Item = {
      element,
      outset,
      setFilled: (next, side) => {
        animation?.stop();
        // Mid-way through draining, refill from what's still painted instead of restarting.
        if (next && !element.hasAttribute("data-filled")) paint(COLLAPSED[side]);
        filled = next;
        element.toggleAttribute("data-selected", next);
        // Outlives data-selected: the filter has to stay on until the fill has drained.
        element.toggleAttribute("data-filled", true);

        const from = rect;
        const to = next ? FULL : COLLAPSED[side];
        animation = animate(0, 1, {
          ...FILL,
          duration: prefersReducedMotion() ? 0 : FILL.duration,
          onUpdate: (t) => paint(from.map((value, i) => value + (to[i] - value) * t) as Rect),
          onComplete: () => {
            if (!filled) element.removeAttribute("data-filled");
          },
        });
      },
    };
    itemRef.current = item;
    api.items.set(element, item);

    return () => {
      const { pointed, focused } = api.state;
      api.update({ pointed: pointed === item ? null : pointed, focused: focused === item ? null : focused }, "bottom");
      animation?.stop();
      api.items.delete(element);
      itemRef.current = null;
    };
  }, [api, outset]);

  const onPointerEnter = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || !itemRef.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const side = crossedSide(box, api.state.pointer, { x: event.clientX, y: event.clientY });
    api.update({ pointed: itemRef.current }, side);
  };

  const onPointerLeave = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || api.state.pointed !== itemRef.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    // Back to the item around this one, if the pointer is still in it.
    const pointed = closestItem(api.items, event.relatedTarget);
    api.update({ pointed }, nearestSide(box, { x: event.clientX, y: event.clientY }));
  };

  // A touch that turns into a scroll ends in pointercancel, so pointerup is always a tap.
  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "touch" || closestItem(api.items, event.target) !== itemRef.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const side = nearestSide(box, { x: event.clientX, y: event.clientY });
    api.update({ pointed: api.state.pointed === itemRef.current ? null : itemRef.current }, side);
  };

  const onFocus = (event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.matches(":focus-visible")) return;
    const cameFromBelow =
      event.relatedTarget instanceof Node &&
      event.currentTarget.compareDocumentPosition(event.relatedTarget) & Node.DOCUMENT_POSITION_FOLLOWING;
    api.update({ focused: itemRef.current }, cameFromBelow ? "bottom" : "top");
  };

  const onBlur = () => api.update({ focused: null }, "bottom");

  return (
    <>
      <Slot
        ref={ref}
        tabIndex={focusable ? 0 : undefined}
        className="outline-none data-filled:[filter:var(--selection-filter)]!"
        style={{ "--selection-filter": `url(#${filterId})` } as React.CSSProperties}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerUp={onPointerUp}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        {children}
      </Slot>
      <svg aria-hidden className="absolute size-0">
        <filter
          id={filterId}
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          primitiveUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          <feFlood ref={floodRef} x="0" y="0" width="0" height="0" floodColor="var(--selection-fill)" result="fill" />
          <feComposite in="fill" in2="SourceGraphic" operator="atop" x="-0.1" y="-0.1" width="1.2" height="1.2" />
        </filter>
      </svg>
    </>
  );
}

/** A plain link that can be selected. Styled by the caller. */
export function SelectableLink(props: React.ComponentProps<"a">) {
  return (
    <Selectable outset={INLINE_OUTSET}>
      <a {...props} />
    </Selectable>
  );
}
