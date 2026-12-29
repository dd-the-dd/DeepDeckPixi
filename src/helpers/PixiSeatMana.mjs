/**
 * Watching: a player's mana, from what the Engine sent. The Engine pays a cost
 * in the step that casts the spell, so the pool is most often empty in every
 * frame: the mana made and paid between two frames is read from its events.
 */
const ORDER = ['W', 'U', 'B', 'R', 'G', 'C'];

const lastSequence = scene => Number(scene?.events?.at(-1)?.sequence ?? 0);
const playerOf = (scene, id) => (scene?.players ?? []).find(player => player.id === id);

function add(total, symbol, amount) {
    const key = String(symbol ?? '').toUpperCase();
    if (key) total.set(key, (total.get(key) ?? 0) + amount);
}
function poolOf(player) {
    const pool = new Map();
    for (const { amount, symbol } of player?.mana ?? []) add(pool, symbol, Number(amount) || 0);
    return pool;
}
function listed(mana) {
    const rank = symbol => (ORDER.includes(symbol) ? ORDER.indexOf(symbol) : ORDER.length);
    return [...mana].filter(([, amount]) => amount > 0)
        .sort(([a], [b]) => rank(a) - rank(b))
        .map(([symbol, amount]) => ({ amount, symbol }));
}

/** The pool in the order of the colours: `[{ symbol, amount }]`. */
export function pixiManaPool(player) {
    return listed(poolOf(player));
}

/**
 * The mana this player paid between two frames that follow each other: what
 * was in the pool, plus what their mana abilities made, less what is left.
 * A pool that empties as a step ends was lost, not paid.
 */
export function pixiManaPaid(previous, scene, playerId) {
    const since = lastSequence(previous);
    if (!previous || !scene || lastSequence(scene) < since) return [];
    const events = (scene.events ?? []).filter(event => Number(event.sequence) > since);
    const turns = Number(scene.turn?.number ?? 0) - Number(previous.turn?.number ?? 0);
    if (turns > 1) return []; // A seek: not two frames that follow each other.
    const sameStep = !turns && previous.phase === scene.phase;
    const paid = sameStep ? poolOf(playerOf(previous, playerId)) : new Map();
    for (const event of events) {
        if (event.kind !== 'manaAbilityActivated' || event.playerId !== playerId) continue;
        for (const symbol of event.detail?.mana ?? []) add(paid, symbol, 1);
    }
    for (const [symbol, amount] of poolOf(playerOf(scene, playerId))) add(paid, symbol, -amount);
    return listed(paid);
}

const BASIC_LAND = /\bland\b.*\b(?:plains|island|swamp|mountain|forest)\b/iu;

/**
 * The permanents that tap for mana, and those still untapped (a creature that
 * just came is not ready), from the Engine's cards in play. Their own printed
 * abilities only: one another card gives them is not counted.
 */
export function pixiManaSources(battlefield = [], calculatedStats = {}) {
    const sources = battlefield.filter(card => {
        const { rules = [], typeLine = '' } = card?.definition ?? {};
        return BASIC_LAND.test(typeLine) ||
            rules.some(rule => rule?.kind === 'manaAbility' && (rule.costs ?? []).some(cost => cost?.kind === 'tap'));
    });
    const waits = card => card.summoningSick && /\bcreature\b/iu.test(card.definition.typeLine ?? '') &&
        !(calculatedStats?.[card.instanceId]?.keywords ?? []).includes('haste');
    return { ready: sources.filter(card => !card.tapped && !waits(card)).length, total: sources.length };
}
