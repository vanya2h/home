import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

/** Fixed cell widths in em, so digits never nudge their neighbours. Tuned to the hero display font
 * (BBH Bartle, which the ETH price uses): its digits measure ~1.29em and its separators 0.4em, so
 * the cells sit a little wider to keep a hair of air between glyphs. */
const DIGIT_WIDTH = 1.35;
const SEPARATOR_WIDTH = 0.44;
/** How far a digit slides, in em, while the next one takes its place. */
const DIGIT_TRAVEL = 0.6;

/** How long the imaginary shutter stays open: a digit is smeared over the distance it covers in this time. */
const SHUTTER_S = 1 / 30;
const MAX_SMEAR = 0.8;
const SMEAR_SAMPLES = 8;

type Spring = { position: number; velocity: number; target: number };

/** One character cell, identified by its place counted from the right, so places survive a change in length. */
type Cell = {
  digit: Spring;
  opacity: Spring;
};

const restAt = (target: number): Spring => ({ position: target, velocity: 0, target });

const isDigit = (char: string) => char >= "0" && char <= "9";

const cellWidth = (char: string) => (isDigit(char) ? DIGIT_WIDTH : SEPARATOR_WIDTH);

const textWidth = (text: string) => [...text].reduce((width, char) => width + cellWidth(char), 0);

const mod10 = (n: number) => ((n % 10) + 10) % 10;

/** Exact step of a critically damped spring: no overshoot, and stable whatever the frame time is. */
function advance(spring: Spring, stiffness: number, dt: number) {
  const offset = spring.position - spring.target;
  const c = spring.velocity + stiffness * offset;
  const decay = Math.exp(-stiffness * dt);

  spring.position = spring.target + (offset + c * dt) * decay;
  spring.velocity = (spring.velocity - stiffness * c * dt) * decay;

  if (Math.abs(spring.position - spring.target) < 0.002 && Math.abs(spring.velocity) < 0.02) {
    Object.assign(spring, restAt(spring.target));
    return true;
  }
  return false;
}

/** Points the cells at `text`. Changed digits always run at least one full lap, in the price's direction. */
function retarget(cells: Cell[], text: string, direction: 1 | -1) {
  const chars = [...text].reverse();

  for (let place = cells.length; place < chars.length; place++) {
    cells.push({ digit: restAt(0), opacity: restAt(0) });
  }

  cells.forEach((cell, place) => {
    const char = chars[place];

    // Places the number no longer reaches fade out where they were.
    cell.opacity.target = char === undefined ? 0 : 1;
    if (char === undefined || !isDigit(char)) return;

    const distance = mod10(direction * (Number(char) - cell.digit.target));
    if (distance > 0) cell.digit.target += direction * (distance + 10);
  });
}

/** Motion blur as evenly spaced copies along the path. Unlike a blur filter, it only smears sideways. */
function paintSmear(element: HTMLElement, velocity: number) {
  const smear = Math.min(Math.abs(velocity) * DIGIT_TRAVEL * SHUTTER_S, MAX_SMEAR);
  if (smear < 0.01) {
    element.style.color = "";
    element.style.textShadow = "";
    return;
  }

  // Fades between one solid glyph and equally faint copies, so the smear has no visible start or end.
  const spread = Math.min(smear / 0.25, 1);
  const ink = (percent: number) => `color-mix(in srgb, var(--foreground) ${percent.toFixed(1)}%, transparent)`;
  const copyInk = ink(30 * spread);

  element.style.color = ink(100 - 70 * spread);
  element.style.textShadow = Array.from({ length: SMEAR_SAMPLES }, (_, i) => {
    const offset = smear * ((i + 0.5) / SMEAR_SAMPLES - 0.5);
    return `${offset.toFixed(3)}em 0 0.03em ${copyInk}`;
  }).join(",");
}

function paint(cells: Cell[], elements: (HTMLElement | null)[]) {
  cells.forEach((cell, place) => {
    const element = elements[place];
    if (!element) return;

    element.style.opacity = cell.opacity.position.toFixed(3);

    const [leaving, arriving] = element.children as HTMLCollectionOf<HTMLElement>;
    if (!leaving || !arriving) return;

    const current = Math.floor(cell.digit.position);
    const progress = cell.digit.position - current;

    leaving.textContent = String(mod10(current));
    leaving.style.transform = `translateX(${(-progress * DIGIT_TRAVEL).toFixed(3)}em)`;
    leaving.style.opacity = (1 - progress).toFixed(3);

    arriving.textContent = progress > 0 ? String(mod10(current + 1)) : "";
    arriving.style.transform = `translateX(${((1 - progress) * DIGIT_TRAVEL).toFixed(3)}em)`;
    arriving.style.opacity = progress.toFixed(3);

    paintSmear(element, cell.digit.velocity);
  });
}

export type SpeedNumberProps = Omit<React.ComponentProps<"span">, "children"> & {
  value: number;
  /** Must return at most a one-character prefix followed by digits and separators, like `$1,234.56` or `1,234.56`. */
  format: (value: number) => string;
  /** Sits before the prefix and moves with it when the digit count changes. */
  label?: React.ReactNode;
};

/**
 * A number whose digits race sideways to each new value, smeared by their own speed.
 *
 * Anchored to its right edge: the last digit never moves, and the number grows to the left. It takes
 * no width of its own, so place it where there is room on the left.
 *
 * The digits are painted outside React and out of layout, so nothing around them moves. They mean
 * nothing to a screen reader: hide this from it, and give it the value as text.
 */
export function SpeedNumber({ value, format, label, className, ...restProps }: SpeedNumberProps) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const formatted = format(value);
  // A one-character prefix, or empty when the formatted value starts with a digit or separator.
  const prefix = /^[0-9.,]/.test(formatted) ? "" : formatted.slice(0, 1);
  const text = formatted.slice(prefix.length);

  // The longest text so far. Cells are kept when the number gets shorter, so they can fade out.
  const [template, setTemplate] = useState(text);
  if (text.length > template.length) setTemplate(text);

  const elements = useRef<(HTMLElement | null)[]>([]);
  const cells = useRef<Cell[]>([]);
  const leadElement = useRef<HTMLSpanElement>(null);
  const width = useRef(restAt(0));
  const shownValue = useRef(value);
  const frame = useRef(0);

  useLayoutEffect(() => {
    const isFirst = cells.current.length === 0;

    retarget(cells.current, text, value < shownValue.current ? -1 : 1);
    width.current.target = textWidth(text);
    shownValue.current = value;
    cancelAnimationFrame(frame.current);

    const paintAll = () => {
      paint(cells.current, elements.current);
      if (leadElement.current) {
        leadElement.current.style.transform = `translateX(${(-width.current.position).toFixed(3)}em)`;
      }
    };

    if (isFirst || reducedMotion) {
      for (const spring of [width.current, ...cells.current.flatMap((cell) => [cell.digit, cell.opacity])]) {
        Object.assign(spring, restAt(spring.target));
      }
      paintAll();
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(now - last, 0) / 1000;
      last = now;

      let moving = !advance(width.current, 9, dt);
      cells.current.forEach((cell, place) => {
        // Higher places are stiffer, so the number settles from left to right.
        const settled = [advance(cell.digit, 5.5 + place * 0.4, dt), advance(cell.opacity, 9, dt)];
        if (settled.includes(false)) moving = true;
      });

      paintAll();
      if (moving) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [value, text, reducedMotion]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return (
    <span className={cn("relative inline-block whitespace-nowrap tabular-nums", className)} {...restProps}>
      {/* Gives the rest, which is out of flow, a line to sit on. */}
      {"\u200b"}
      <span ref={leadElement} className="absolute right-0 top-0">
        {label}
        {prefix}
      </span>
      {[...template].reverse().map((char, place) => (
        <span
          key={place}
          ref={(element) => {
            elements.current[place] = element;
          }}
          className="absolute top-0 text-center"
          style={{
            right: `${textWidth(template.slice(template.length - place)).toFixed(2)}em`,
            width: `${cellWidth(char)}em`,
          }}
        >
          {isDigit(char) ? (
            <>
              <span className="absolute inset-0" />
              <span className="absolute inset-0" />
            </>
          ) : (
            char
          )}
        </span>
      ))}
    </span>
  );
}
