/**
 * Matchup context on the spectator table (Contract 2, `matchContext`): each
 * deck's panel data and how far its plan has come, read from where the plan
 * pieces are in the current scene. Pure functions; the host sends the
 * context, the scene says where each card is. Nothing here judges the game.
 */

/** True when the host sent a usable context; panels stay hidden otherwise. */
export function pixiMatchContextReady(context) {
    return Boolean(context && context.status === 'ready' && context.players && typeof context.players === 'object');
}

/** Card names compared loosely: case, curly apostrophes, the front face of "A // B". */
export function pixiCardNameKey(name) {
    return String(name ?? '')
        .split(' // ')[0]
        .replace(/[’‘`]/gu, '\'')
        .normalize('NFKC')
        .trim()
        .toLowerCase();
}

// Where a card can be seen, most present first.
const LOCATION_RANK = ['battlefield', 'stack', 'hand', 'graveyard', 'exile', 'commandZone'];

function stackControllerId(item) {
    return item?.controllerId ?? item?.controllerKey ?? item?.raw?.controllerKey ?? item?.raw?.controller ?? null;
}

/**
 * Every card name a player shows in the scene, with its most present
 * location. Hidden cards (face down, without a name) are skipped;
 * `publicOnly` also skips the hand.
 */
export function pixiPlayerCardLocations(scene, playerId, { publicOnly = false } = {}) {
    const locations = new Map();
    const note = (card, location) => {
        if (!card || card.faceDown) return;
        const key = pixiCardNameKey(card.name ?? card.raw?.name);
        if (!key || key === 'hidden card') return;
        const known = locations.get(key);
        if (!known || LOCATION_RANK.indexOf(location) < LOCATION_RANK.indexOf(known)) locations.set(key, location);
    };
    const player = (scene?.players ?? []).find(candidate => candidate.id === playerId);
    if (!player) return locations;
    for (const card of player.battlefield ?? []) note(card, 'battlefield');
    if (!publicOnly) for (const card of player.hand ?? []) note(card, 'hand');
    for (const zone of player.zones ?? []) {
        if (LOCATION_RANK.includes(zone?.id)) for (const card of zone.cards ?? []) note(card, zone.id);
    }
    for (const item of scene?.stack ?? []) {
        if (stackControllerId(item) === playerId) note({ name: item.card?.name ?? item.name }, 'stack');
    }
    return locations;
}

/**
 * The state of one card the panels follow:
 * - `inPlay` on the battlefield or the stack (lit),
 * - `inHand` drawn but not played (spectators see hands),
 * - `gone` in the graveyard or exile (crossed out),
 * - `missing` not seen yet (still in the library).
 */
export function pixiPieceStatus(location) {
    if (location === 'battlefield' || location === 'stack' || location === 'commandZone') return 'inPlay';
    if (location === 'hand') return 'inHand';
    if (location === 'graveyard' || location === 'exile') return 'gone';
    return 'missing';
}

function opponentIds(context, playerId) {
    return Object.keys(context?.players ?? {}).filter(id => id !== playerId);
}

/**
 * The answers other decks showed against this plan: an answer card listed
 * by an opponent's context (`answers[].cuts` names the plan id) that is
 * now in that opponent's public zones (battlefield, stack, graveyard, exile).
 */
export function pixiPlanCuts(context, scene, playerId, planId) {
    return opponentIds(context, playerId).flatMap(opponentId => {
        const answers = (context.players[opponentId]?.answers ?? []).filter(answer => (answer?.cuts ?? []).includes(planId));
        if (!answers.length) return [];
        const seen = pixiPlayerCardLocations(scene, opponentId, { publicOnly: true });
        return answers.flatMap(answer => {
            return seen.has(pixiCardNameKey(answer.card)) ? [{ card: answer.card, playerId: opponentId, text: answer.text ?? '' }] : [];
        });
    });
}

/**
 * One plan's progress: each piece with its status, how many are found
 * (in play or in hand) and whether an opponent's answer cut it.
 */
export function pixiPlanProgress(plan, scene, playerId, context = null) {
    if (!plan) return null;
    const seen = pixiPlayerCardLocations(scene, playerId);
    const pieces = (plan.pieces ?? []).map(name => {
        const location = seen.get(pixiCardNameKey(name)) ?? 'library';
        return { location, name, status: pixiPieceStatus(location) };
    });
    const found = pieces.filter(piece => piece.status === 'inPlay' || piece.status === 'inHand').length;
    const cuts = context ? pixiPlanCuts(context, scene, playerId, plan.id) : [];
    const state = cuts.length
        ? 'cut'
        : pieces.length && pieces.every(piece => piece.status === 'inPlay')
            ? 'assembled'
            : found ? 'building' : 'waiting';
    return {
        cuts,
        found,
        id: plan.id,
        kind: plan.kind ?? '',
        label: plan.label ?? '',
        pieces,
        share: Number.isFinite(Number(plan.share)) ? Number(plan.share) : 0,
        state,
        total: pieces.length,
        typicalTurn: plan.typicalTurn ?? null,
    };
}

/** The deck's main plan: the one that carries the largest share of its wins. */
export function pixiMainPlan(plans = []) {
    return (Array.isArray(plans) ? plans : [])
        .filter(Boolean)
        .reduce((best, plan) => (!best || Number(plan.share ?? 0) > Number(best.share ?? 0) ? plan : best), null);
}

/**
 * Everything a spectator plate shows for one seat, or null without a
 * ready context for that player: deck identity, the top three cards with
 * their status, the main plan's progress and the full decklist.
 */
export function pixiDeckPanel(context, scene, playerId) {
    if (!pixiMatchContextReady(context)) return null;
    const entry = context.players[playerId];
    if (!entry) return null;
    const seen = pixiPlayerCardLocations(scene, playerId);
    const status = name => pixiPieceStatus(seen.get(pixiCardNameKey(name)));
    const main = (entry.main ?? []).map(card => ({ ...card, status: status(card.name) }));
    const sideboard = (entry.sideboard ?? []).map(card => ({ ...card }));
    const count = cards => cards.reduce((total, card) => total + (Number(card.count) || 0), 0);
    const mainPlan = pixiMainPlan(entry.plans);
    return {
        archetype: entry.archetype ?? null,
        colors: Array.isArray(entry.colors) ? entry.colors : [],
        deckName: entry.deckName ?? '',
        decklist: { main, mainCount: count(main), sideboard, sideboardCount: count(sideboard) },
        favourite: context.favourite?.playerId === playerId ? context.favourite : null,
        pilot: entry.pilot ?? null,
        plan: pixiPlanProgress(mainPlan, scene, playerId, context),
        otherPlans: Math.max(0, (entry.plans ?? []).length - (mainPlan ? 1 : 0)),
        playerId,
        rating: entry.rating ?? null,
        record: entry.record ?? null,
        top: (entry.top ?? []).slice(0, 3).map(card => ({ ...card, status: status(card.name) })),
    };
}

/**
 * Why a card a player just cast matters in this matchup, for the story
 * rail: one of its deck's top cards or main-plan pieces (`keyCard`), or an
 * answer that cuts an opponent's plan (`lineCut`). Null otherwise.
 * `labels` gives `keyCard` and `cuts` texts.
 */
export function pixiCardHighlight(context, playerId, cardName, labels = {}) {
    if (!pixiMatchContextReady(context) || !cardName) return null;
    const entry = context.players[playerId];
    if (!entry) return null;
    const key = pixiCardNameKey(cardName);
    const text = { cuts: 'Cuts the line', keyCard: 'Key card', ...labels };
    const answer = (entry.answers ?? []).find(candidate => pixiCardNameKey(candidate.card) === key);
    if (answer?.cuts?.length) {
        const cutPlans = opponentIds(context, playerId).flatMap(id => context.players[id]?.plans ?? [])
            .filter(plan => answer.cuts.includes(plan.id));
        if (cutPlans.length) {
            return { kind: 'lineCut', score: 0.9, text: `${text.cuts} · ${cutPlans.map(plan => plan.label).join(', ')}` };
        }
    }
    const top = (entry.top ?? []).slice(0, 3).find(card => pixiCardNameKey(card.name) === key);
    if (top) return { kind: 'keyCard', score: 0.8, text: top.reason ? `${text.keyCard} · ${top.reason}` : text.keyCard };
    const plan = pixiMainPlan(entry.plans);
    if (plan && (plan.pieces ?? []).some(name => pixiCardNameKey(name) === key)) {
        return { kind: 'keyCard', score: 0.6, text: `${text.keyCard} · ${plan.label}` };
    }
    return null;
}
