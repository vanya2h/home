import { useEffect, useRef, useState } from "react";

import still from "@/assets/spike-avatar.webp";
import { createSpikeRenderer, REST_POSE, type SpikePose, type SpikeRenderer } from "@/lib/spikeAvatar";
import { cn } from "@/lib/utils";

/** Pause before each consecutive attempt to replace a lost context. Running out means giving up. */
const RETRY_DELAYS_MS = [0, 1000, 4000];
/** A context that lasted this long was healthy, so its loss doesn't count towards giving up. */
const STABLE_AFTER_MS = 10_000;
/** A finger leaves no hover behind, so the character only looks at a touch for this long. */
const TOUCH_ATTENTION_MS = 1500;

/** `[time in ms, value]`, eased in between. */
type Track = readonly (readonly [number, number])[];

const CHOMP_MS = 720;
const CHOMP_MOUTH: Track = [
  [0, 0],
  [130, 1],
  [220, 0.24],
  [340, 0.85],
  [430, 0.24],
  [540, 0.2],
  [620, 0],
];
const CHOMP_STRETCH: Track = [
  [0, 1],
  [130, 1.05],
  [220, 0.93],
  [340, 1.035],
  [430, 0.94],
  [570, 1.015],
  [CHOMP_MS, 1],
];

function sample(track: Track, time: number) {
  for (let i = 1; i < track.length; i++) {
    const [start, from] = track[i - 1]!;
    const [end, to] = track[i]!;
    if (time < end) {
      const x = Math.max(0, (time - start) / (end - start));
      return from + (to - from) * x * x * (3 - 2 * x);
    }
  }
  return track[track.length - 1]![1];
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Turns time and pointer input into poses. Starts from `REST_POSE`, which is what the still shows. */
function createPerformer(host: HTMLElement) {
  const pose: SpikePose = { ...REST_POSE };
  let pointer: { x: number; y: number; until: number } | null = null;
  let chompAt = -Infinity;
  let clock = 0;
  let last = 0;
  let glance = { x: REST_POSE.yaw, y: REST_POSE.pitch };
  let nextGlanceAt = 1200;
  let blinkAt = 1800;

  /** Where to look: x and y are the head turn, up to about half a radian. */
  const aim = (now: number) => {
    if (pointer && now < pointer.until) {
      const rect = host.getBoundingClientRect();
      const dx = pointer.x - (rect.left + rect.width / 2);
      const dy = pointer.y - (rect.top + rect.height / 2);
      const reach = Math.hypot(dx, dy) + 220;
      return { x: (dx / reach) * 0.55, y: (-dy / reach) * 0.34 };
    }
    if (clock > nextGlanceAt) {
      glance = { x: between(-0.32, 0.32), y: between(-0.12, 0.14) };
      nextGlanceAt = clock + between(1400, 3600);
    }
    return glance;
  };

  return {
    lookAt(event: PointerEvent) {
      const until = event.pointerType === "touch" ? performance.now() + TOUCH_ATTENTION_MS : Infinity;
      pointer = { x: event.clientX, y: event.clientY, until };
    },
    lookAway() {
      pointer = null;
    },
    chomp() {
      const now = performance.now();
      if (now - chompAt > CHOMP_MS) chompAt = now;
    },
    /** Call after a pause, so the character carries on instead of jumping ahead. */
    resume() {
      last = 0;
    },
    next(now: number): SpikePose {
      const elapsed = last ? Math.min(now - last, 64) : 0;
      last = now;
      clock += elapsed;

      // The eyes get there first and the head catches up.
      const target = aim(now);
      const head = 1 - Math.exp(-elapsed / 140);
      const eyes = 1 - Math.exp(-elapsed / 50);
      pose.yaw += (target.x - pose.yaw) * head;
      pose.pitch += (target.y - pose.pitch) * head;
      pose.eyeX += (target.x * 0.16 - pose.eyeX) * eyes;
      pose.eyeY += (target.y * 0.2 - pose.eyeY) * eyes;

      const sinceBlink = clock - blinkAt;
      pose.blink = sinceBlink > 0 ? Math.sin(Math.min(sinceBlink / 190, 1) * Math.PI) : 0;
      if (sinceBlink > 190) blinkAt = clock + (Math.random() < 0.2 ? 90 : between(2200, 5200));

      const sinceChomp = Math.max(0, now - chompAt);
      const breath = Math.sin(clock / 620);
      pose.mouth = sample(CHOMP_MOUTH, sinceChomp);
      pose.stretch = sample(CHOMP_STRETCH, sinceChomp) + breath * 0.008;
      pose.lift = pose.mouth * 0.02;
      pose.roll = REST_POSE.roll + Math.sin(clock / 1100) * 0.05;
      return pose;
    },
  };
}

/**
 * The hero character: a spiked steel ball that watches the pointer and snaps when touched.
 *
 * The still image is what the server renders. It stays whenever there is nothing to animate with
 * or no wish for it: before hydration, without WebGL, between a lost context and its replacement,
 * and with reduced motion on.
 */
export function SpikeAvatar({
  className,
  excitedBy,
}: {
  className?: string;
  /** Snaps each time this changes to something new. */
  excitedBy?: unknown;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chompRef = useRef<(() => void) | null>(null);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const performer = createPerformer(host);
    chompRef.current = performer.chomp;
    let canvas: HTMLCanvasElement | null = null;
    let renderer: SpikeRenderer | null = null;
    let isOnScreen = false;
    let failures = 0;
    let liveSince = 0;
    let frame = 0;
    let retry = 0;

    const stopLoop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const unmount = () => {
      stopLoop();
      canvas?.removeEventListener("webglcontextlost", recover);
      canvas?.remove();
      renderer?.dispose();
      canvas = null;
      renderer = null;
      setIsLive(false);
    };

    const mount = () => {
      canvas = document.createElement("canvas");
      // Drawn larger than shown, which smooths the edges inside the shape.
      const density = Math.min(Math.max(window.devicePixelRatio * 1.5, 2), 3);
      canvas.width = canvas.height = Math.round(host.clientWidth * density);
      canvas.className = "absolute inset-0 w-full h-full";
      canvas.setAttribute("aria-hidden", "true");
      renderer = createSpikeRenderer(canvas);
      if (!renderer?.draw(performer.next(performance.now()))) {
        recover();
        return;
      }
      canvas.addEventListener("webglcontextlost", recover);
      host.append(canvas);
      liveSince = performance.now();
      setIsLive(true);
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
      // The loss event isn't guaranteed to reach a suspended page, so a failed draw counts too.
      if (!renderer?.draw(performer.next(now))) recover();
    };

    /** Brings the canvas and the loop in line with whether the animation should be running. */
    const update = () => {
      window.clearTimeout(retry);
      if (reducedMotion.matches) {
        unmount();
        return;
      }
      if (!isOnScreen || document.hidden) {
        stopLoop();
        return;
      }
      if (!renderer) {
        if (failures > RETRY_DELAYS_MS.length) return;
        if (failures > 0) {
          retry = window.setTimeout(start, RETRY_DELAYS_MS[failures - 1]);
          return;
        }
      }
      start();
    };

    const start = () => {
      if (!renderer) mount();
      if (!renderer || frame) return;
      performer.resume();
      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver((entries) => {
      isOnScreen = entries[entries.length - 1]!.isIntersecting;
      update();
    });
    observer.observe(host);

    const root = document.documentElement;
    reducedMotion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pointermove", performer.lookAt, { passive: true });
    window.addEventListener("pointerdown", performer.lookAt, { passive: true });
    root.addEventListener("pointerleave", performer.lookAway);
    host.addEventListener("pointerenter", performer.chomp);
    host.addEventListener("pointerdown", performer.chomp);

    return () => {
      chompRef.current = null;
      observer.disconnect();
      window.clearTimeout(retry);
      unmount();
      reducedMotion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pointermove", performer.lookAt);
      window.removeEventListener("pointerdown", performer.lookAt);
      root.removeEventListener("pointerleave", performer.lookAway);
      host.removeEventListener("pointerenter", performer.chomp);
      host.removeEventListener("pointerdown", performer.chomp);
    };
  }, []);

  useEffect(() => {
    if (excitedBy) chompRef.current?.();
  }, [excitedBy]);

  return (
    <div ref={hostRef} className={cn("relative select-none", className)}>
      <img
        src={still}
        alt="A grinning steel ball with spikes, a stem and a leaf"
        width={384}
        height={384}
        draggable={false}
        // Transparent rather than hidden, so the description stays available while the canvas is up.
        className={cn("w-full h-full", isLive && "opacity-0")}
      />
    </div>
  );
}
