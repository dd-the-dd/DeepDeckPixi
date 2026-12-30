/**
 * Sandbox table: a host that enforces no rules (a goldfish playtest, say)
 * sends `scene.sandbox` and the table shows an action bar, a notice and a
 * menu on each card that carries `menu` items. The table never decides what
 * an action does: it emits the action id and the host updates the scene.
 */
export const PIXI_SANDBOX_MAX_ACTIONS = 16;
export const PIXI_SANDBOX_MAX_MENU_ITEMS = 48;

function text(value, max = 60) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

// What an ability of a card or an answer does may take several steps to say.
const LONG_LABEL = 160;

function item(entry, longest = 60) {
    const id = text(entry?.id, 80);
    const label = text(entry?.label, longest);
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

/** An answer of a pick says what it does: room for a whole effect. A `quiet` one comes after the main one. */
function hintItem(entry) {
    const hint = item(entry, LONG_LABEL);
    return hint && { ...hint, ...(entry.quiet === true ? { quiet: true } : {}) };
}

/** A bar action; one with `items` opens them as a menu (the deck's tokens, say). */
function barItem(entry) {
    const action = item(entry);
    if (!action || !Array.isArray(entry.items)) return action;
    const items = entry.items.map(entry => item(entry)).filter(Boolean).slice(0, PIXI_SANDBOX_MAX_MENU_ITEMS);
    return items.length ? { ...action, items } : null;
}

/** The commands a host puts in the dock (`{ id, label, primary, disabled, shortcut, items }`), checked. */
export function pixiDockActions(entries, max = PIXI_SANDBOX_MAX_ACTIONS) {
    return (Array.isArray(entries) ? entries : []).map(barItem).filter(Boolean).slice(0, max);
}

export const PIXI_SANDBOX_MAX_PICK_HINTS = 32;
/** A number the pick asks for: sent as the action `<id>:<number>`, by the button `action` names. */
function pickedNumber(entry) {
    const [minimum, maximum] = [entry?.minimum, entry?.maximum].map(Number);
    const id = text(entry?.id, 40);
    // The number shown first: the most, unless the pick names another.
    const start = Math.min(maximum, Math.max(minimum, Number(entry?.start ?? maximum)));
    return id && minimum <= maximum ? { action: text(entry.action, 80), id, maximum, minimum, start } : null;
}

const PICK_ZONES = ['library', 'hand', 'revealed', 'graveyard', 'exile', 'sideboard', 'battlefield'];

/**
 * What a parked ability waits for: pick one of `pickable` in `zone`
 * (any zone of the seat), optionally choosing a destination (`each`: every
 * card shows its own buttons, one tap sends it), or answer without a card (`stop`: Stop, Done, Choose none; empty when the
 * ability gives no such way out). `step` names the ability's step, so two in a
 * row in the same zone are two picks. A manual step has no zone: its `text`, the
 * card's rules text (`detail`) and its one-click `hints` (`hint:<index>`). An X asks for a `number`. A draw
 * that dredge may replace has no zone either: a hint per dredge card, `stop` draws.
 */
function sandboxPick(pick) {
    if (!pick || typeof pick !== 'object') return null;
    const zone = PICK_ZONES.includes(pick.zone) ? pick.zone : null;
    if (!zone && pick.zone != null) return null;
    return {
        destinations: (Array.isArray(pick.destinations) ? pick.destinations : []).map(entry => item(entry)).filter(Boolean),
        detail: text(pick.detail, 1000),
        each: pick.each === true,
        hints: (Array.isArray(pick.hints) ? pick.hints : []).map(hintItem).filter(Boolean).slice(0, PIXI_SANDBOX_MAX_PICK_HINTS),
        number: pickedNumber(pick.number),
        pickable: zone && Array.isArray(pick.pickable) ? pick.pickable.map(String) : [],
        step: text(pick.step, 80),
        stop: pick.stop === null ? '' : text(pick.stop) || 'Stop',
        text: text(pick.text, 300),
        title: text(pick.title, 120),
        zone,
    };
}

const names = list => (Array.isArray(list) ? list : []).map(entry => text(entry, 40)).filter(Boolean).slice(0, 200);
const whole = value => Math.max(0, Math.floor(Number(value) || 0));

/**
 * The random panel: the zone picked from, what a filter can ask there, the
 * zone's `cards` to count those that fit (null: not told, for a library) and,
 * once picked, the cards with where they may go.
 */
function sandboxRandom(random) {
    const zones = (Array.isArray(random?.zones) ? random.zones : [])
        .map(zone => ({ id: text(zone?.id, 20), label: text(zone?.label), count: whole(zone?.count) })).filter(zone => zone.id && zone.label);
    if (!zones.some(zone => zone.id === random.zone)) return null;
    return {
        zone: random.zone,
        zones,
        wanted: Math.max(1, whole(random.wanted)),
        words: text(random.words, 200),
        cards: Array.isArray(random.cards) ? random.cards : null,
        types: Array.isArray(random.types) ? random.types : [],
        colors: random.colors === true,
        numbers: names(random.numbers),
        creatureTypes: names(random.creatureTypes),
        picked: Array.isArray(random.picked)
            ? random.picked.map(card => ({ id: text(card?.id, 80), name: text(card?.name, 120), imageUrl: text(card?.imageUrl, 500) })).filter(card => card.id) : null,
        destinations: (Array.isArray(random.destinations) ? random.destinations : []).map(entry => item(entry)).filter(Boolean),
    };
}

/**
 * The sandbox's controls in a scene, or null when the scene is a real game:
 * its commands (the dock, bottom right), the abilities it offers, the
 * player's own menu, and the pick a parked ability waits for.
 */
export function pixiSandboxBar(scene) {
    const sandbox = scene?.sandbox;
    if (!sandbox || typeof sandbox !== 'object') return null;
    return {
        actions: pixiDockActions(sandbox.actions),
        notice: text(sandbox.notice, 200),
        offers: pixiDockActions(sandbox.offers, 5),
        pick: sandboxPick(sandbox.pick),
        playerMenu: pixiDockActions(sandbox.playerMenu, PIXI_SANDBOX_MAX_MENU_ITEMS),
        random: sandboxRandom(sandbox.random),
        creatureTypes: names(sandbox.creatureTypes),
        // The passive opponents (PixiSandboxOpponents.vue), when the host asked for some.
        opponents: Array.isArray(sandbox.opponents?.foes) ? sandbox.opponents : null,
    };
}

export const PIXI_SEAT_MAX_COUNTERS = 4;

/** A seat's counters (`player.counters`: `[{ id, label, count }]`), shown as chips by its zones. */
export function pixiSeatCounters(player) {
    return (Array.isArray(player?.counters) ? player.counters : [])
        .map(counter => ({ id: text(counter?.id, 40), label: text(counter?.label, 24), count: Math.max(0, Math.floor(Number(counter?.count) || 0)) }))
        .filter(counter => counter.id && counter.label)
        .slice(0, PIXI_SEAT_MAX_COUNTERS);
}

/** The menu of a card on a sandbox table: its own `menu` items, nothing in a real game. */
export function pixiSandboxCardMenu(scene, card) {
    if (!pixiSandboxBar(scene)) return [];
    const menu = card?.menu ?? card?.raw?.menu;
    return (Array.isArray(menu) ? menu : [])
        .map(entry => {
            const line = item(entry, LONG_LABEL);
            // An entry with its own number: how many, first and at most.
            return line && entry.counted === true && Number.isInteger(entry.count) && Number.isInteger(entry.maximum)
                ? { ...line, counted: true, count: entry.count, maximum: entry.maximum }
                : line;
        })
        .filter(Boolean)
        .slice(0, PIXI_SANDBOX_MAX_MENU_ITEMS);
}

/**
 * Where a card of a sandbox table may be dragged: its own `drops`, `{ id, label, target }`.
 * `target` is another permanent (an Equipment's creature); without one, `id` is a zone.
 * `anywhere` is the free area: every place no other drop takes.
 */
export function pixiSandboxCardDrops(scene, card) {
    if (!pixiSandboxBar(scene)) return [];
    const drops = card?.drops ?? card?.raw?.drops;
    return (Array.isArray(drops) ? drops : [])
        .map(entry => {
            const drop = item(entry);
            return drop && { id: drop.id, label: drop.label, target: text(entry.target, 80) || null, ...(entry.anywhere === true ? { anywhere: true } : {}) };
        })
        .filter(Boolean);
}

/**
 * Where a floating menu opens: at `anchor`, or above it / to its left when
 * the page lacks room below / to the right, always inside the page with an
 * 8px margin (a menu taller than the page scrolls from its top).
 */
export function pixiFloatingMenuPlacement(anchor, menu, viewport, margin = 8) {
    const width = Math.max(0, Number(viewport?.width) || 0);
    const height = Math.max(0, Number(viewport?.height) || 0);
    const x = Number.isFinite(anchor?.x) ? anchor.x : width / 2;
    const y = Number.isFinite(anchor?.y) ? anchor.y : height / 2;
    const w = Math.max(0, Number(menu?.width) || 0);
    const h = Math.max(0, Number(menu?.height) || 0);
    const left = x + w + margin > width ? x - w : x;
    const top = y + h + margin > height ? y - h : y;
    return {
        left: Math.round(Math.max(margin, Math.min(left, width - w - margin))),
        top: Math.round(Math.max(margin, Math.min(top, height - h - margin))),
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

/** A field the player types in, where letters are text: a check box or a button is not one. */
export function pixiTypesText(element) {
    if (!element) return false;
    if (element.isContentEditable || ['SELECT', 'TEXTAREA'].includes(element.tagName)) return true;
    return element.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'range', 'reset', 'submit'].includes(element.type);
}

/**
 * The card drawn at `point` now, whatever moved since the pointer did: `{ id }` for one shown in the
 * page (`data-card-id`), `{ view }` for one on the `canvas`, found by `hitTest`; null for none.
 * What lies over the canvas hides its cards.
 */
export function pixiSandboxCardAt(point, { canvas, elementAt, hitTest }) {
    const element = point ? elementAt(point) : null;
    const shown = element?.closest?.('[data-card-id]');
    if (shown) return { id: shown.dataset.cardId };
    if (!element || !canvas?.contains(element)) return null;
    let view = hitTest(point);
    while (view && !view.sceneCard) view = view.parent;
    return view ? { view } : null;
}

/**
 * The entry of a card's own menu whose shortcut is `key`: with the pointer on
 * the card, its letters act on it without opening the menu. Null in a real game.
 */
export function pixiSandboxCardShortcut(scene, card, key) {
    return card ? pixiSandboxShortcut(pixiSandboxCardMenu(scene, card), key) : null;
}
