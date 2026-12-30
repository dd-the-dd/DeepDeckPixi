/**
 * The storm count of a match: the spells cast this turn, by every player,
 * copies aside. The Engine's state holds no such number, but it records one
 * `spellCast` event per spell cast (a copy is not cast): those are counted,
 * nothing is guessed from the cards that moved.
 */

/** The spells cast this turn from the Engine's events; null when the state carries none. */
export function pixiSpellsCastThisTurn(state) {
    if (!Array.isArray(state?.events)) return null;
    const turn = Number(state.turnNumber ?? 1);
    let count = 0;
    // The log is in order and holds the whole game: read this turn only.
    for (let index = state.events.length - 1; index >= 0; index -= 1) {
        const event = state.events[index];
        if (Number(event?.turnNumber) < turn) break;
        if (event?.kind === 'spellCast' && Number(event.turnNumber) === turn) count += 1;
    }
    return count;
}

const rulesOf = instance => instance?.definition?.rules ?? [];
const hasStorm = instance => rulesOf(instance).some(rule => rule?.kind === 'keywordAbility' && rule.ability?.kind === 'storm');

// A permanent that gives storm to spells names the keyword inside its own rules.
function givesStorm(value) {
    if (Array.isArray(value)) return value.some(givesStorm);
    if (!value || typeof value !== 'object') return false;
    if (value.keyword === 'storm' || (Array.isArray(value.keywords) && value.keywords.includes('storm'))) return true;
    return Object.values(value).some(givesStorm);
}

/**
 * What one player's cards say about storm, for the table to choose from:
 * `seen` by everyone (face up in play, in a pile or on the stack, or in a hand
 * the viewer knows), or anywhere in their `deck`, hidden cards included. The
 * table tells `deck` only of the viewer's own cards, or to a spectator.
 */
export function pixiPlayerStorm(state, player, knownHandIds = new Set()) {
    const faceUp = instance => !instance?.flags?.faceDown;
    const battlefield = player?.battlefield ?? [];
    const piles = [...(player?.graveyard ?? []), ...(player?.exile ?? []), ...(player?.commandZone ?? [])];
    const stack = (state?.stack ?? []).filter(item => item?.controller === player?.id).map(item => item.card);
    const hand = player?.hand ?? [];
    const library = player?.library ?? [];
    const top = library.at(-1);
    const seen = [
        ...[...battlefield, ...piles, ...stack].filter(faceUp),
        ...hand.filter(instance => knownHandIds.has(instance?.instanceId)),
        ...(top?.flags?.knownToViewer ? [top] : []),
    ].some(hasStorm) || battlefield.filter(faceUp).some(instance => givesStorm(rulesOf(instance)));
    return {
        castThisTurn: pixiSpellsCastThisTurn(state),
        deck: seen || [...battlefield, ...piles, ...stack, ...hand, ...library].some(hasStorm),
        seen,
    };
}

const stormOf = player => player?.storm ?? player?.raw?.storm ?? null;

/**
 * The counter to show, `{ count, id, label }`, or null: only when a storm card
 * is known to the viewer. An opponent's hidden cards never bring it up.
 */
export function pixiStormCounter(scene, viewMode, label) {
    const players = scene?.players ?? [];
    const known = players.some(player => {
        const storm = stormOf(player);
        return storm && (storm.seen || (storm.deck && (viewMode === 'spectator' || player.local === true)));
    });
    const count = players.map(player => stormOf(player)?.castThisTurn).find(Number.isFinite);
    return known && count !== undefined ? { count, id: 'storm', label } : null;
}
