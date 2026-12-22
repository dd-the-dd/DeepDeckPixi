/**
 * Dragging a card on a sandbox table: one press is a tap, a long press (its
 * menu, on a touch screen) or a drag. The table only says which card was
 * dropped where; the host decides what the drop does.
 */
export const PIXI_SANDBOX_DRAG_DISTANCE = 10;
export const PIXI_SANDBOX_LONG_PRESS_MS = 450;

/**
 * Follows one press at a time. `press` starts it, `move` turns it into a drag
 * past the distance, `release` ends it. `consumed` stays true until the next
 * press once the press was a drag or a long press, so the tap that follows it
 * is ignored.
 */
export function pixiSandboxGesture({
    delay = PIXI_SANDBOX_LONG_PRESS_MS,
    distance = PIXI_SANDBOX_DRAG_DISTANCE,
    onDrag = () => {},
    onDrop = () => {},
    onEnd = () => {},
    onLongPress = () => {},
    onStart = () => {},
    timers = globalThis,
} = {}) {
    let press = null;
    let timer = null;
    let consumed = false;
    const stopTimer = () => {
        if (timer !== null) timers.clearTimeout(timer);
        timer = null;
    };
    const end = () => {
        const dragging = press?.dragging;
        stopTimer();
        press = null;
        if (dragging) onEnd();
    };
    return {
        get consumed() { return consumed; },
        get dragging() { return Boolean(press?.dragging); },
        cancel: end,
        move(pointerId, point) {
            if (!press || press.pointerId !== pointerId) return;
            if (!press.dragging) {
                if (consumed || !press.draggable || Math.hypot(point.x - press.point.x, point.y - press.point.y) < distance) return;
                stopTimer();
                press.dragging = true;
                consumed = true;
                onStart(press.subject, point);
            }
            onDrag(press.subject, point);
        },
        press(pointerId, point, subject, { draggable = true, longPress = false } = {}) {
            // A second finger ends the press: neither a drop nor a tap.
            if (press && press.pointerId !== pointerId) {
                consumed = true;
                end();
                return;
            }
            end();
            consumed = false;
            press = { draggable, dragging: false, point, pointerId, subject };
            if (!longPress) return;
            timer = timers.setTimeout(() => {
                timer = null;
                consumed = true;
                onLongPress(subject, point);
            }, delay);
        },
        release(pointerId, point) {
            if (!press || press.pointerId !== pointerId) return;
            // The drop first: the zones are still on screen to be read.
            if (press.dragging) onDrop(press.subject, point);
            end();
        },
    };
}

/** The id of the smallest box under `point`: a permanent wins over the battlefield it lies on. */
export function pixiSandboxDropAt(point, boxes) {
    return (boxes ?? [])
        .filter(({ box }) => point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom)
        .sort((left, right) => (left.box.right - left.box.left) * (left.box.bottom - left.box.top) -
            (right.box.right - right.box.left) * (right.box.bottom - right.box.top))[0]?.id ?? null;
}
