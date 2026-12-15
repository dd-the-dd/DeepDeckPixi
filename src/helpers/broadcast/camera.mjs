/**
 * The broadcast camera: a zoom on the board only (never the DOM HUD), aimed
 * at the focus card. The zoom makes the card fill about 45 % of the view
 * height, between 1.2 and 1.8. The origin starts at the card's centre and is
 * clamped so the zoomed card stays inside the safe area (the view minus the
 * overlay insets) and the zoomed board still covers the whole view.
 */
export const CAMERA_LIMITS = Object.freeze({ fill: 0.45, max: 1.8, min: 1.2 });

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** One axis: the origin that keeps [r0, r1] (zoomed by `zoom`) inside [s0, s1]. */
function axisOrigin(r0, r1, s0, s1, size, zoom) {
    let origin = (r0 + r1) / 2;
    const low = (zoom * r1 - s1) / (zoom - 1);
    const high = (zoom * r0 - s0) / (zoom - 1);
    if (low <= high) origin = clamp(origin, low, high);
    return clamp(origin, 0, size);
}

/**
 * `bounds` is getCardBounds()'s result: `{ x, y, width, height, viewport:
 * { width, height }, insets: { top, right, bottom, left } }`. Returns
 * `{ zoom, x, y }` (origin in canvas pixels) or null without a card.
 */
export function pixiCameraShot(bounds, limits = CAMERA_LIMITS) {
    const view = bounds?.viewport;
    if (!view || !(bounds.height > 0) || !(view.height > 0) || !(view.width > 0)) return null;
    const zoom = Math.round(clamp(limits.fill * view.height / bounds.height, limits.min, limits.max) * 100) / 100;
    const insets = { bottom: 0, left: 0, right: 0, top: 0, ...(bounds.insets ?? {}) };
    return {
        x: axisOrigin(bounds.x, bounds.x + bounds.width, insets.left, view.width - insets.right, view.width, zoom),
        y: axisOrigin(bounds.y, bounds.y + bounds.height, insets.top, view.height - insets.bottom, view.height, zoom),
        zoom,
    };
}
