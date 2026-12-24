/**
 * Displacement maps for the glass look: a picture whose red and green channels tell an SVG
 * feDisplacementMap how far to shift each pixel. Mid grey means "leave it alone".
 */

/** Map pixels per CSS pixel. The map is smooth, so this only has to hide its own steps. */
const RESOLUTION = 3;

type LensShape = {
  width: number;
  height: number;
  radius: number;
  /** How far the bend reaches in from the edge, in px. Everything further in stays undistorted. */
  rim: number;
};

/**
 * Draws a rounded rectangle of glass with a flat middle and a curved rim. The rim pulls its
 * image from further inside, strongest at the very edge. Returns a data URL, or null without canvas.
 */
export function createLensMap({ width, height, radius, rim }: LensShape): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = width * RESOLUTION;
  canvas.height = height * RESOLUTION;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const image = context.createImageData(canvas.width, canvas.height);
  const encode = (value: number) => Math.round((0.5 + value / 2) * 255);

  for (let row = 0; row < canvas.height; row++) {
    for (let column = 0; column < canvas.width; column++) {
      const x = (column + 0.5) / RESOLUTION - width / 2;
      const y = (row + 0.5) / RESOLUTION - height / 2;

      // Signed distance to the rounded rectangle, and the direction pointing straight out of it.
      const cornerX = Math.abs(x) - (width / 2 - radius);
      const cornerY = Math.abs(y) - (height / 2 - radius);
      const outsideX = Math.max(cornerX, 0);
      const outsideY = Math.max(cornerY, 0);
      const corner = Math.hypot(outsideX, outsideY);
      const distance = corner + Math.min(Math.max(cornerX, cornerY), 0) - radius;

      const normalX = corner > 0 ? outsideX / corner : cornerX > cornerY ? 1 : 0;
      const normalY = corner > 0 ? outsideY / corner : cornerX > cornerY ? 0 : 1;

      const depth = Math.min(Math.max(1 + distance / rim, 0), 1);
      const bend = distance > 0 ? 0 : depth * depth;

      const offset = (row * canvas.width + column) * 4;
      image.data[offset] = encode(-Math.sign(x) * normalX * bend);
      image.data[offset + 1] = encode(-Math.sign(y) * normalY * bend);
      image.data[offset + 2] = 128;
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/**
 * Only Chromium can run an SVG filter over the live page behind an element. Safari and Firefox
 * accept the syntax and then draw nothing, so CSS.supports can't tell; this API is Chromium-only.
 */
export const canBendBackdrop = () => "userAgentData" in navigator;
