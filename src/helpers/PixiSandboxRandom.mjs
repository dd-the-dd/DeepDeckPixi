import { pixiCardFilterEntries, pixiCardFits } from './PixiSandboxFilter.mjs';

/**
 * Chance in the sandbox: one seeded generator for the shuffles and the random
 * picks, so a seed replays the same game. A random pick takes that many
 * different cards of a zone among those that fit a filter; it never says how
 * many cards of the library fit.
 */
export const PIXI_SANDBOX_RANDOM_ZONES = Object.freeze(['hand', 'graveyard', 'library', 'exile', 'sideboard']);
export const PIXI_SANDBOX_RANDOM_DESTINATIONS = Object.freeze(['hand', 'battlefield', 'graveyard', 'exile', 'libraryTop', 'libraryBottom']);

/** Mulberry32: a small seeded generator, so a seed replays the same shuffle. */
export function nextRandom(state) {
    let t = (state + 0x6d2b79f5) | 0;
    const next = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export function shuffled(ids, rng) {
    const result = [...ids];
    let state = rng;
    for (let index = result.length - 1; index > 0; index -= 1) {
        const [random, next] = nextRandom(state);
        state = next;
        const swap = Math.floor(random * (index + 1));
        [result[index], result[swap]] = [result[swap], result[index]];
    }
    return [result, state];
}

/** `count` different ids of `ids`, by chance (all of them when there are fewer), and the generator after. */
export function pixiTakeAtRandom(ids, count, rng) {
    const left = [...ids];
    const taken = [];
    let state = rng;
    while (left.length && taken.length < count) {
        const [random, next] = nextRandom(state);
        state = next;
        taken.push(...left.splice(Math.floor(random * left.length), 1));
    }
    return [taken, state];
}

/** What the player asked the random panel, cleaned: a zone, a number from 1, a filter and its words. */
export function pixiRandomRequest(event) {
    if (!PIXI_SANDBOX_RANDOM_ZONES.includes(event?.zone)) return null;
    return {
        zone: event.zone,
        count: Math.max(1, Math.min(500, Math.floor(Number(event.count)) || 1)),
        filter: pixiCardFilterEntries(event.filter),
        words: typeof event.words === 'string' ? event.words.slice(0, 200) : '',
    };
}

/** The cards of a zone a random pick may take. */
export const pixiRandomPool = (state, { filter, zone }) => state.zones[zone].filter(id => pixiCardFits(filter, state.cards[id]));

/** The picked cards that still lie where they were picked. */
export const pixiRandomPicked = state => (state.random?.ids ?? []).filter(id => state.zones[state.random.zone].includes(id));
