import { useEffect, useState } from "react";

const linkAt = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;

/** The link under the pointer or, without one, the link with keyboard focus. */
export function useActiveLink() {
  const [pointed, setPointed] = useState<HTMLAnchorElement | null>(null);
  const [focused, setFocused] = useState<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const onPointerOver = (event: PointerEvent) => setPointed(linkAt(event.target));
    // Also where a touch ends.
    const onPointerLeave = () => setPointed(null);
    const onFocusIn = (event: FocusEvent) => {
      const link = linkAt(event.target);
      setFocused(link?.matches(":focus-visible") ? link : null);
    };
    const onFocusOut = () => setFocused(null);

    const root = document.documentElement;
    root.addEventListener("pointerover", onPointerOver, { passive: true });
    root.addEventListener("pointerleave", onPointerLeave);
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);
    return () => {
      root.removeEventListener("pointerover", onPointerOver);
      root.removeEventListener("pointerleave", onPointerLeave);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return pointed ?? focused;
}
