import { MonitorCog, MoonStar, Sun } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { canBendBackdrop, createLensMap } from "@/lib/glassLens";
import {
  applyThemeChoice,
  getAppliedTheme,
  getThemeChoice,
  resolveTheme,
  subscribeToThemeChoice,
  type ThemeChoice,
} from "@/lib/theme";
import { revealTheme } from "@/lib/themeReveal";
import { cn } from "@/lib/utils";

/** The order also sets each option's position; the `.theme-switch` rules in app.css rely on it. */
const OPTIONS = [
  { choice: "system", label: "System theme", Icon: MonitorCog },
  { choice: "light", label: "Light theme", Icon: Sun },
  { choice: "dark", label: "Dark theme", Icon: MoonStar },
] as const satisfies { choice: ThemeChoice; label: string; Icon: typeof Sun }[];

/** In px, and mirrored by the classes below and the `.theme-switch` rules in app.css. */
const OPTION = 40;
const BODY = { width: OPTION * OPTIONS.length, height: OPTION, radius: 12, rim: 12 };
/** The rim stops just short of the icon, so the selected icon is only bent while the marker moves. */
const MARKER = { width: 36, height: 36, radius: 10, rim: 9 };
const MARKER_INSET = (OPTION - MARKER.width) / 2;

/** The furthest a pixel moves, in px. */
const BODY_BEND = 12;
const MARKER_BEND = 8;

const SLIDE_MS = 550;

/** A spring with a barely visible overshoot. */
const slideEase = (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-8 * t) * (Math.cos(5 * t) + 1.6 * Math.sin(5 * t)));

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Calls `paint` with the marker's position, in options from the left, on load and as it slides. */
function useMarkerSlide(choice: ThemeChoice, paint: (position: number) => void) {
  const position = useRef<number>(null);
  const latestPaint = useRef(paint);

  useIsomorphicLayoutEffect(() => {
    latestPaint.current = paint;
  });

  useIsomorphicLayoutEffect(() => {
    const moveTo = (next: number) => {
      position.current = next;
      latestPaint.current(next);
    };

    // Read from <html>, as `choice` is still the server's guess during hydration.
    const selected = getThemeChoice();
    const target = OPTIONS.findIndex((option) => option.choice === selected);
    const from = position.current;

    if (from === null || from === target || prefersReducedMotion()) {
      moveTo(target);
      return;
    }

    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min((now - start) / SLIDE_MS, 1);
      moveTo(from + (target - from) * slideEase(progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(frame);
  }, [choice]);
}

type LensFilterProps = {
  id: string;
  map: string;
  lens: { width: number; height: number };
  inset?: number;
  bend: number;
  filterRef?: React.Ref<SVGFilterElement>;
};

function LensFilter({ id, map, lens, inset = 0, bend, filterRef }: LensFilterProps) {
  return (
    <filter
      ref={filterRef}
      id={id}
      colorInterpolationFilters="sRGB"
      filterUnits="userSpaceOnUse"
      primitiveUnits="userSpaceOnUse"
      x={0}
      y={0}
      width={BODY.width}
      height={BODY.height}
    >
      {/* Outside the lens the map must be neutral grey: transparent would count as a shift. */}
      <feFlood floodColor="rgb(128 128 128)" result="neutral" />
      <feImage
        href={map}
        x={inset}
        y={inset}
        width={lens.width}
        height={lens.height}
        preserveAspectRatio="none"
        result="lens"
      />
      <feComposite in="lens" in2="neutral" operator="over" result="map" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale={bend * 2} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
}

/**
 * Light / dark / system switch in Liquid Glass.
 *
 * The body bends the live page in Chromium and is frosted elsewhere. The marker is a lens over
 * the icons, which are our own content, so it bends them in every browser.
 *
 * Which option is marked comes from <html data-theme-choice> in CSS, not React state, so it is
 * right before hydration. The icons are decoration: the real controls are the radios on top,
 * outside the lens, where the filter can't distort their focus rings.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const choice = useSyncExternalStore(subscribeToThemeChoice, getThemeChoice, () => "system" as const);
  const id = useId().replace(/[^\w-]/g, "");
  const [maps, setMaps] = useState<{ body: string | null; marker: string | null }>();

  const rootRef = useRef<HTMLFieldSetElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const iconsRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<SVGFilterElement>(null);
  const version = useRef(0);

  useEffect(() => {
    setMaps({ body: canBendBackdrop() ? createLensMap(BODY) : null, marker: createLensMap(MARKER) });
  }, []);

  const paintMarker = (position: number) => {
    // From here on the inline value places the marker, or CSS would jump it ahead of the slide.
    markerRef.current?.style.setProperty("--marker-position", String(position));

    const filter = filterRef.current;
    const icons = iconsRef.current;
    if (!filter || !icons) return;
    filter.querySelector("feImage")?.setAttribute("x", String(position * OPTION + MARKER_INSET));
    // WebKit caches a filter's result by its id, so it needs a new one to redraw.
    filter.id = `${id}-marker-${++version.current}`;
    icons.style.filter = `url(#${filter.id})`;
  };

  useMarkerSlide(choice, paintMarker);

  useIsomorphicLayoutEffect(() => {
    // The filter only exists once the maps do, which is after the marker was first placed.
    if (maps) paintMarker(Number(markerRef.current?.style.getPropertyValue("--marker-position")));
  }, [maps]);

  const select = (next: ThemeChoice) => {
    const root = rootRef.current;
    if (!root || next === getThemeChoice()) return;

    // Synchronous, so the reveal's snapshot already has the new theme.
    const update = () => flushSync(() => applyThemeChoice(next));
    const changesTheme = resolveTheme(next) !== getAppliedTheme();

    if (changesTheme && !prefersReducedMotion()) revealTheme(root, update);
    else update();
  };

  return (
    <fieldset
      ref={rootRef}
      className={cn("theme-switch fixed bottom-10 left-10 z-50 h-10 w-30", className)}
      style={{
        marginBottom: "env(safe-area-inset-bottom)",
        marginLeft: "env(safe-area-inset-left)",
      }}
    >
      <legend className="sr-only">Theme</legend>

      <div
        aria-hidden
        className="theme-switch-body"
        style={maps?.body ? { backdropFilter: `blur(4px) saturate(1.5) url(#${id}-body)` } : undefined}
      />
      <div ref={markerRef} aria-hidden className="theme-switch-marker" />
      <div ref={iconsRef} aria-hidden className="absolute inset-0 flex">
        {OPTIONS.map(({ choice, Icon }) => (
          <span key={choice} className="flex size-10 items-center justify-center" data-option={choice}>
            <Icon className="size-4.5" />
          </span>
        ))}
      </div>

      <div className="absolute inset-0 flex">
        {OPTIONS.map((option) => (
          <input
            key={option.choice}
            aria-label={option.label}
            autoComplete="off"
            checked={option.choice === choice}
            className="size-10 cursor-pointer appearance-none rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            data-option={option.choice}
            name="theme"
            onChange={() => select(option.choice)}
            type="radio"
            value={option.choice}
          />
        ))}
      </div>

      <svg aria-hidden className="absolute size-0">
        {maps?.body && <LensFilter id={`${id}-body`} map={maps.body} lens={BODY} bend={BODY_BEND} />}
        {maps?.marker && (
          <LensFilter
            filterRef={filterRef}
            id={`${id}-marker`}
            map={maps.marker}
            lens={MARKER}
            inset={MARKER_INSET}
            bend={MARKER_BEND}
          />
        )}
      </svg>
    </fieldset>
  );
}
