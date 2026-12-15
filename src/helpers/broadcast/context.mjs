import { battlefield, cardName, nameKey, playerById, playerName } from './facts.mjs';

/**
 * Lookups in the Learner's match context (prop `matchContext`, contract 2).
 * Everything here degrades to null when the context is missing or not ready.
 */

/** Smallest share of a deck's wins for a plan piece to count as a key card. */
export const KEY_PLAN_SHARE = 0.25;

export function readyContext(context) {
    if (!context || typeof context !== 'object') return null;
    if ((context.status ?? 'ready') !== 'ready') return null;
    return context.players && typeof context.players === 'object' ? context : null;
}

export function deckOf(context, playerId) {
    return readyContext(context)?.players?.[playerId] ?? null;
}

/** How the broadcast names a side: its deck when known, else the player. */
export function deckLabel(context, scene, playerId) {
    return deckOf(context, playerId)?.deckName || playerName(scene, playerId);
}

/** Deck first, pilot second ("Temur Saga (Alpha)"); the player alone without a deck. */
export function deckAndPilot(context, scene, playerId, template = '{deck} ({player})') {
    const deck = deckOf(context, playerId)?.deckName;
    const player = playerName(scene, playerId);
    if (!deck || !player || deck === player) return deck || player;
    return template.replace('{deck}', deck).replace('{player}', player);
}

/**
 * The context favourite as a starting momentum: its win rate for its player,
 * the rest shared evenly. Null without a ready favourite seated in the scene.
 */
export function favouritePrior(context, ids) {
    const favourite = readyContext(context)?.favourite;
    const rate = Number(favourite?.winRate);
    if (!favourite || !Number.isFinite(rate) || !ids.includes(favourite.playerId) || ids.length < 2) return null;
    const clamped = Math.min(1, Math.max(0, rate));
    const rest = Math.round(((1 - clamped) / (ids.length - 1)) * 1e6) / 1e6;
    return Object.fromEntries(ids.map(id => [id, id === favourite.playerId ? clamped : rest]));
}

const plansOf = deck => (Array.isArray(deck?.plans) ? deck.plans : []);
const share = plan => (Number.isFinite(Number(plan?.share)) ? Number(plan.share) : 0);

/** The plans of a player that name this card as a piece, biggest share first. */
export function plansWithPiece(context, playerId, name) {
    const key = nameKey(name);
    if (!key) return [];
    return plansOf(deckOf(context, playerId))
        .filter(plan => (plan.pieces ?? []).some(piece => nameKey(piece) === key))
        .sort((left, right) => share(right) - share(left));
}

/**
 * Why a card is key for its player in this matchup, or null: one of the
 * deck's top three, a main-deck card ranked 1–3, or a piece of a plan that
 * carries at least KEY_PLAN_SHARE of the deck's wins.
 */
export function keyCardInfo(context, playerId, name, { minShare = KEY_PLAN_SHARE } = {}) {
    const deck = deckOf(context, playerId);
    const key = nameKey(name);
    if (!deck || !key) return null;
    const topIndex = (deck.top ?? []).findIndex(entry => nameKey(entry?.name) === key);
    const ranked = (deck.main ?? []).find(entry => nameKey(entry?.name) === key && Number(entry?.rank) >= 1 && Number(entry?.rank) <= 3);
    const plan = plansWithPiece(context, playerId, name)[0] ?? null;
    if (topIndex >= 0) return { plan, rank: topIndex + 1, reason: String(deck.top[topIndex]?.reason ?? '') };
    if (ranked) return { plan, rank: Number(ranked.rank), reason: '' };
    if (plan && share(plan) >= minShare) return { plan, rank: null, reason: '' };
    return null;
}

/** Plan pieces of a player on the battlefield now (plus `extraNames` just found). */
export function planProgress(context, scene, playerId, extraNames = []) {
    const plans = plansOf(deckOf(context, playerId));
    if (!plans.length) return [];
    const present = new Set([
        ...battlefield(playerById(scene, playerId)).map(card => nameKey(cardName(card))),
        ...extraNames.map(nameKey),
    ]);
    return plans.map(plan => {
        const pieces = [...new Set((plan.pieces ?? []).map(nameKey))].filter(Boolean);
        return { found: pieces.filter(piece => present.has(piece)).length, plan, total: pieces.length };
    });
}

/**
 * The plans of `targetPlayerId` that an answer cuts, biggest share first: the
 * plans the answered card is a piece of; failing that, the plans the
 * remover's analysis lists for this answer, when the answered card is a key
 * card of its deck (an answer spent on a token cuts nothing).
 */
export function cutPlans(context, { sourcePlayerId, sourceName, targetPlayerId, targetName }) {
    const piecePlans = plansWithPiece(context, targetPlayerId, targetName);
    if (piecePlans.length) return piecePlans;
    if (!keyCardInfo(context, targetPlayerId, targetName)) return [];
    const answers = deckOf(context, sourcePlayerId)?.answers ?? [];
    const answer = answers.find(entry => nameKey(entry?.card) === nameKey(sourceName));
    if (!answer) return [];
    const ids = new Set(answer.cuts ?? []);
    return plansOf(deckOf(context, targetPlayerId))
        .filter(plan => ids.has(plan.id))
        .sort((left, right) => share(right) - share(left));
}

export const planShare = share;
