/**
 * Pure helpers shared by the broadcast overlays: settings presets, labels,
 * seat colours, card lookups in the match context and the momentum curve.
 * Nothing here reads the engine: the overlays only show what the host and the
 * director (Contract 3) pass in.
 */
import { resolvePixiLabels } from '../../helpers/PixiLabels.mjs';
import { BROADCAST_PRESETS, BROADCAST_SETTING_KEYS } from '../../helpers/broadcast/presets.mjs';
import { PIXI_SEAT_COLORS, PIXI_SEAT_GLYPHS, pixiSeatColors } from '../../helpers/PixiTableModes.mjs';

// One source of truth for the setting keys and presets: the director's (Contract 3).
export { BROADCAST_PRESETS, BROADCAST_SETTING_KEYS };

/** Settings with every missing key taken from the broadcast preset. */
export function normalizeBroadcastSettings(settings) {
    const base = BROADCAST_PRESETS.broadcast;
    const merged = { ...base };
    for (const key of BROADCAST_SETTING_KEYS) {
        if (typeof settings?.[key] === 'boolean') merged[key] = settings[key];
    }
    merged.format = settings?.format === '9:16' ? '9:16' : '16:9';
    merged.level = settings?.level === 'expert' ? 'expert' : 'beginner';
    return merged;
}

/** The preset whose values all match, else null (custom settings). */
export function matchingBroadcastPreset(settings, presets = BROADCAST_PRESETS) {
    const current = normalizeBroadcastSettings(settings);
    for (const [id, preset] of Object.entries(presets)) {
        const values = normalizeBroadcastSettings(preset);
        if (BROADCAST_SETTING_KEYS.every(key => values[key] === current[key]) && values.format === current.format) return id;
    }
    return null;
}

/** The broadcast label group, from a full or partial Pixi `labels` value. */
export function broadcastLabels(labels) {
    return resolvePixiLabels(labels ?? {}).broadcast;
}

/**
 * Seats share the table's colour-blind-safe palette and glyphs
 * (`PIXI_SEAT_COLORS` / `PIXI_SEAT_GLYPHS` in PixiTableModes.mjs, the single
 * source of truth), so overlays and table always match.
 */
export const BROADCAST_SEATS = Object.freeze(Object.fromEntries(Object.keys(PIXI_SEAT_COLORS)
    .map(key => [key, Object.freeze({ color: PIXI_SEAT_COLORS[key], glyph: PIXI_SEAT_GLYPHS[key] })])));

/** Map of player id to `{ color, glyph }`; a player's own `color` wins over the palette. */
export function broadcastSeats(players = []) {
    const table = pixiSeatColors(players);
    const keys = Object.keys(BROADCAST_SEATS);
    return new Map(players.map((player, index) => {
        const seat = table.get(player.id) ?? BROADCAST_SEATS[keys[index % keys.length]];
        return [player.id, { color: player.color || player.seatColor || seat.color, glyph: player.glyph || seat.glyph }];
    }));
}

/** Map of player id to seat colour. */
export function broadcastSeatColors(players = []) {
    return new Map([...broadcastSeats(players)].map(([id, seat]) => [id, seat.color]));
}

/** Context entry of a player when the match context is ready, else null. */
export function contextPlayer(matchContext, playerId) {
    if (!matchContext || matchContext.status !== 'ready') return null;
    return matchContext.players?.[playerId] ?? null;
}

/** First card named `name` in any deck of the context: `{ name, imageUrl, playerId }` or null. */
export function findContextCard(matchContext, name, preferredPlayerId = null) {
    if (!name || !matchContext?.players) return null;
    const ids = Object.keys(matchContext.players);
    const order = preferredPlayerId && ids.includes(preferredPlayerId)
        ? [preferredPlayerId, ...ids.filter(id => id !== preferredPlayerId)]
        : ids;
    for (const playerId of order) {
        const deck = matchContext.players[playerId];
        const card = [...(deck?.top ?? []), ...(deck?.main ?? []), ...(deck?.sideboard ?? [])]
            .find(candidate => candidate?.name === name);
        if (card) return { imageUrl: card.imageUrl ?? '', name, playerId, typeLine: cardTypeLine(deck, name) };
    }
    return null;
}

/** The deck's main plan: the one carrying the largest share of its wins. */
export function mainPlan(deck) {
    const plans = Array.isArray(deck?.plans) ? deck.plans : [];
    return plans.reduce((best, plan) => (!best || (plan.share ?? 0) > (best.share ?? 0) ? plan : best), null);
}

export function formatPercent(value, locale = 'fr-FR') {
    if (!Number.isFinite(value)) return '';
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0, style: 'percent' }).format(value);
}

export function formatCount(value, locale = 'fr-FR') {
    return Number.isFinite(value) ? new Intl.NumberFormat(locale).format(value) : '';
}

export function initials(name) {
    const words = String(name ?? '').trim().split(/\s+/u).filter(Boolean);
    if (!words.length) return '?';
    const letters = words.length === 1 ? [...words[0]].slice(0, 2) : [[...words[0]][0], [...words[words.length - 1]][0]];
    return letters.join('').toUpperCase();
}

/**
 * Momentum curve of one player as SVG points in a `width` x `height` box:
 * x follows the frame, y = (1 - share) * height, so the player's good moments
 * rise. Frames without the player are skipped.
 */
export function momentumPoints(frames = [], playerId, width = 300, height = 120) {
    const usable = frames.filter(frame => Number.isFinite(frame?.byPlayer?.[playerId]));
    if (!usable.length) return [];
    const first = usable[0].frame ?? 0;
    const last = usable[usable.length - 1].frame ?? usable.length - 1;
    const span = Math.max(1, last - first);
    return usable.map((frame, index) => {
        const at = Number.isFinite(frame.frame) ? frame.frame - first : index;
        const share = Math.min(1, Math.max(0, frame.byPlayer[playerId]));
        return { frame: frame.frame, x: round((at / span) * width), y: round((1 - share) * height) };
    });
}

export function pointsToPath(points) {
    return points.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' ');
}

function round(value) {
    return Math.round(value * 10) / 10;
}

/**
 * Pieces of a plan for "the line": state `cut` when answered, `have` when in
 * play, else `missing`; images come from the deck's cards.
 */
export function planPieces(plan, cards = [], found = [], cut = [], labels = {}) {
    return (plan?.pieces ?? []).map(name => {
        const state = cut.includes(name) ? 'cut' : found.includes(name) ? 'have' : 'missing';
        const stateLabel = state === 'cut' ? labels.planCut : state === 'have' ? labels.planFound : labels.planMissing;
        return { imageUrl: cards.find(card => card?.name === name)?.imageUrl ?? '', name, state, stateLabel: stateLabel ?? '' };
    });
}

/** Type line of a card in a deck's lists (`typeLine` or `type`), or ''. */
export function cardTypeLine(deck, name) {
    const card = [...(deck?.main ?? []), ...(deck?.sideboard ?? []), ...(deck?.top ?? [])]
        .find(candidate => candidate?.name === name && (candidate.typeLine || candidate.type));
    return card ? String(card.typeLine || card.type) : '';
}

/** Label key of each highlight kind (Contract 3), for reason chips. */
export const HIGHLIGHT_REASON_LABELS = Object.freeze({
    bigBlock: 'reasonBigBlock', comeback: 'reasonComeback', elimination: 'reasonElimination', gameWon: 'reasonGameWon',
    keyCard: 'reasonKeyCard', lethalOnBoard: 'reasonLethalOnBoard', lifeSwing: 'reasonLifeSwing', lineCut: 'reasonLineCut',
    topdeck: 'reasonTopdeck',
});
