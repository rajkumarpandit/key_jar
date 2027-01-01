// Cameras that relay another device (e.g. a phone linked to Windows), filter the real
// webcam, or are infrared-only.
const NOT_LOCAL_CAMERA = /virtual|droidcam|iriun|continuity|iphone|ipad|\bir\b/i;

/**
 * Picks the computer's own built-in or USB camera. Returns nothing when labels are still
 * hidden (no camera permission yet) or no such camera exists.
 */
export function pickLocalCamera<T extends { label: string }>(cameras: T[]): T | undefined {
  return cameras.find((c) => c.label && !NOT_LOCAL_CAMERA.test(c.label));
}
