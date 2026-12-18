/**
 * Sandbox table: a host that enforces no rules (a goldfish playtest, say)
 * sends `scene.sandbox` and the table shows an action bar, a notice and a
 * menu on each card that carries `menu` items. The table never decides what
 * an action does: it emits the action id and the host updates the scene.
 */
export const PIXI_SANDBOX_MAX_ACTIONS = 16;
export const PIXI_SANDBOX_MAX_MENU_ITEMS = 16;

function text(value, max = 60) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function item(entry) {
    const id = text(entry?.id, 80);
    const label = text(entry?.label);
    if (!id || !label) return null;
    return {
        disabled: entry.disabled === true,
        id,
        label,
        primary: entry.primary === true,
        shortcut: text(entry.shortcut, 12),
        // A card's effect offered on the bar when it arrived (never run by itself).
        ...(entry.suggested === true ? { suggested: true } : {}),
    };
}

/** A bar action; one with `items` opens them as a menu (the deck's tokens, say). */
function barItem(entry) {
    const action = item(entry);
    if (!action || !Array.isArray(entry.items)) return action;
    const items = entry.items.map(item).filter(Boolean).slice(0, PIXI_SANDBOX_MAX_MENU_ITEMS);
    return items.length ? { ...action, items } : null;
}

/** The sandbox bar of a scene, or null when the scene is a real game. */
export function pixiSandboxBar(scene) {
    const sandbox = scene?.sandbox;
    if (!sandbox || typeof sandbox !== 'object') return null;
    const actions = (Array.isArray(sandbox.actions) ? sandbox.actions : [])
        .map(barItem)
        .filter(Boolean)
        .slice(0, PIXI_SANDBOX_MAX_ACTIONS);
    return { actions, notice: text(sandbox.notice, 200) };
}

/** The menu of a card on a sandbox table: its own `menu` items, nothing in a real game. */
export function pixiSandboxCardMenu(scene, card) {
    if (!pixiSandboxBar(scene)) return [];
    const menu = card?.menu ?? card?.raw?.menu;
    return (Array.isArray(menu) ? menu : [])
        .map(item)
        .filter(Boolean)
        .slice(0, PIXI_SANDBOX_MAX_MENU_ITEMS);
}

/**
 * Where the card menu opens: at the pointer, kept inside the table so a
 * card near an edge still shows its whole menu.
 */
export function pixiSandboxMenuPosition(point, table, menu = { height: 240, width: 200 }) {
    const width = Math.max(0, Number(table?.width) || 0);
    const height = Math.max(0, Number(table?.height) || 0);
    const x = Number.isFinite(point?.x) ? point.x : width / 2;
    const y = Number.isFinite(point?.y) ? point.y : height / 2;
    return {
        left: Math.round(Math.max(8, Math.min(x, width - menu.width - 8))),
        top: Math.round(Math.max(8, Math.min(y, height - menu.height - 8))),
    };
}

/** Two taps closer than this are a double-click. */
export const PIXI_SANDBOX_DOUBLE_TAP_MS = 320;

/**
 * Tells a card's single tap from its double tap. The single tap's action (the card menu)
 * waits out the double-tap window, so a menu never opens under the second tap.
 */
export function pixiSandboxTapper(delay = PIXI_SANDBOX_DOUBLE_TAP_MS, timers = globalThis) {
    let pending = null;
    return {
        tap(onSingle, onDouble) {
            if (pending) {
                timers.clearTimeout(pending);
                pending = null;
                onDouble();
                return;
            }
            pending = timers.setTimeout(() => {
                pending = null;
                onSingle();
            }, delay);
        },
        cancel() {
            if (pending) timers.clearTimeout(pending);
            pending = null;
        },
    };
}

/**
 * The enabled entry whose shortcut is `key` (a single letter, any case), or
 * null. The table runs it from the keyboard: the open menu's entries first,
 * then the action bar's.
 */
export function pixiSandboxShortcut(entries, key) {
    const wanted = typeof key === 'string' && key.length === 1 ? key.toUpperCase() : '';
    if (!wanted) return null;
    return (entries ?? []).find(entry => !entry.disabled && entry.shortcut?.toUpperCase() === wanted) ?? null;
}

/**
 * The entry of a card's own menu whose shortcut is `key`: with the pointer on
 * the card, its letters act on it without opening the menu. Null in a real game.
 */
export function pixiSandboxCardShortcut(scene, card, key) {
    return card ? pixiSandboxShortcut(pixiSandboxCardMenu(scene, card), key) : null;
}
