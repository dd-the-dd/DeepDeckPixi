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
    };
}

/** The sandbox bar of a scene, or null when the scene is a real game. */
export function pixiSandboxBar(scene) {
    const sandbox = scene?.sandbox;
    if (!sandbox || typeof sandbox !== 'object') return null;
    const actions = (Array.isArray(sandbox.actions) ? sandbox.actions : [])
        .map(item)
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
