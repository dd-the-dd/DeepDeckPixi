/**
 * The broadcast camera: a zoom on the board only (never the DOM HUD), aimed
 * at the focus card. The zoom makes the card fill about 45 % of the view
 * height, between 1.2 and 1.35, and never more than the safe area can hold
 * (min(safeW / cardW, safeH / cardH)). The origin starts at the card's centre and is
 * clamped so the zoomed card stays inside the safe area (the view minus the
 * overlay insets) and the zoomed board still covers the whole view.
 */
export const CAMERA_LIMITS = Object.freeze({ fill: 0.45, max: 1.35, min: 1.2 });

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
    const insets = { bottom: 0, left: 0, right: 0, top: 0, ...(bounds.insets ?? {}) };
    const safeWidth = view.width - insets.left - insets.right;
    const safeHeight = view.height - insets.top - insets.bottom;
    const fit = Math.min(safeWidth / Math.max(1, bounds.width), safeHeight / bounds.height);
    const wanted = clamp(limits.fill * view.height / bounds.height, limits.min, limits.max);
    const zoom = Math.floor(Math.min(wanted, fit) * 100) / 100;
    if (!(zoom > 1)) return null;
    return {
        x: axisOrigin(bounds.x, bounds.x + bounds.width, insets.left, view.width - insets.right, view.width, zoom),
        y: axisOrigin(bounds.y, bounds.y + bounds.height, insets.top, view.height - insets.bottom, view.height, zoom),
        zoom,
    };
}

/**
 * The broadcast safe area at 1080p (scaled with the height): the board may
 * zoom only inside it, clear of the name and priority pills (top), the seat
 * plates (left), the lower-third band (bottom) and the casters (right).
 */
export const BROADCAST_SAFE_AREA = Object.freeze({ bottom: 170, left: 360, right: 360, top: 150 });

export function pixiBroadcastSafeArea(height, area = BROADCAST_SAFE_AREA) {
    const scale = (Number(height) || 0) / 1080;
    return {
        bottom: area.bottom * scale,
        left: area.left * scale,
        right: area.right * scale,
        top: area.top * scale,
    };
}

/**
 * The clip, in the zoomed element's own pixels, that shows exactly the safe
 * area on screen: a point p on screen comes from o + (p - o) / zoom. Returns
 * CSS `inset()` lengths (top right bottom left).
 */
export function pixiCameraClip(shot, viewport, safe) {
    if (!shot || !viewport || !safe) return null;
    const { zoom, x, y } = shot;
    const local = (screen, origin) => origin + (screen - origin) / zoom;
    const top = Math.max(0, local(safe.top, y));
    const left = Math.max(0, local(safe.left, x));
    const bottom = Math.max(0, viewport.height - local(viewport.height - safe.bottom, y));
    const right = Math.max(0, viewport.width - local(viewport.width - safe.right, x));
    return { bottom, left, right, top };
}
