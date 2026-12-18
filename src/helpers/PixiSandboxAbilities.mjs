/**
 * A sandbox card's abilities (`deck.cards[].abilities`), as the host projected
 * them from the engine's rule IR: each ability is its steps in order, costs
 * first (tap, sacrifice, lose life, discard), then effects (draw, mill, exile
 * the top N, look, create a token, lose life, search the library). A step the
 * projection could not express is `manual`: a run stops there and leaves the
 * rest to the player. No code per card: the table runs steps, not cards.
 *
 * `when`: `resolve` (a spell), `enters` (when it enters), `activated`.
 */
export const PIXI_SANDBOX_STEP_OPS = Object.freeze([
    'tap', 'sacrifice', 'loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'token', 'search', 'manual',
]);
// Steps that only pay for an ability: an ability made of these alone is not offered.
const COST_OPS = new Set(['tap', 'sacrifice', 'loseLife', 'discard', 'manual']);
// Steps whose `who` names a player; `opponent` has no one to act on in a one-player sandbox.
const PLAYER_OPS = new Set(['draw', 'mill', 'exileTop', 'look', 'token']);
const COUNTED_OPS = new Set(['loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'token']);
export const PIXI_SANDBOX_SEARCH_DESTINATIONS = Object.freeze(['hand', 'battlefield', 'libraryTop', 'graveyard']);
const TIMINGS = ['resolve', 'enters', 'activated'];
const MAX_ABILITIES = 8;
const MAX_STEPS = 12;
export const PIXI_SANDBOX_MAX_STEP_COUNT = 60;

const words = (list, max = 6) => (Array.isArray(list) ? list : [])
    .filter(entry => typeof entry === 'string' && entry.trim())
    .map(entry => entry.trim().slice(0, 40))
    .slice(0, max);

function searchFilter(filter) {
    if (!filter || typeof filter !== 'object') return null;
    const types = words(filter.types);
    const subtypes = words(filter.subtypes);
    const basic = filter.basic === true;
    return types.length || subtypes.length || basic ? { types, subtypes, basic } : null;
}

function sandboxStep(step) {
    if (!PIXI_SANDBOX_STEP_OPS.includes(step?.op)) return { op: 'manual' };
    const op = step.op;
    if (PLAYER_OPS.has(op) && !['self', 'target', 'each'].includes(step.who ?? 'self')) return { op: 'manual' };
    const clean = { op };
    if (COUNTED_OPS.has(op)) {
        const count = Math.floor(Number(step.count ?? 1));
        if (!(count >= 1)) return { op: 'manual' };
        clean.count = Math.min(count, PIXI_SANDBOX_MAX_STEP_COUNT);
    }
    if (op === 'token') {
        const name = typeof step.token === 'string' ? step.token.trim().slice(0, 120) : '';
        if (!name) return { op: 'manual' };
        clean.token = name;
    }
    if (op === 'search') {
        clean.filter = searchFilter(step.filter);
        clean.to = PIXI_SANDBOX_SEARCH_DESTINATIONS.includes(step.to) ? step.to : null;
        clean.tapped = clean.to === 'battlefield' && step.tapped === true;
        clean.shuffle = step.shuffle !== false;
    }
    return clean;
}

/**
 * The abilities of a deck card, cleaned. A v1 card's `effects` (one operation
 * each) are read as one-step abilities.
 */
export function pixiSandboxAbilities(card) {
    const declared = Array.isArray(card?.abilities)
        ? card.abilities
        : (Array.isArray(card?.effects) ? card.effects : []).map(effect => ({ when: effect?.when, steps: [effect] }));
    return declared.flatMap(ability => {
        if (!TIMINGS.includes(ability?.when) || !Array.isArray(ability.steps)) return [];
        const steps = ability.steps.slice(0, MAX_STEPS).map(sandboxStep);
        // Two manual steps in a row say the same thing.
        const compact = steps.filter((step, index) => step.op !== 'manual' || steps[index - 1]?.op !== 'manual');
        return compact.some(step => !COST_OPS.has(step.op)) ? [{ when: ability.when, steps: compact }] : [];
    }).slice(0, MAX_ABILITIES);
}

/** The label of one step: "Mill 3", "Lose 1", "Search". Manual steps have none. */
export function pixiSandboxStepLabel(step, labels) {
    const key = {
        tap: 'stepTap',
        sacrifice: 'stepSacrifice',
        loseLife: 'stepLoseLife',
        discard: 'stepDiscard',
        draw: 'effectDraw',
        mill: 'effectMill',
        exileTop: 'effectExileTop',
        look: 'effectLook',
        token: step.count > 1 ? 'effectTokens' : 'effectToken',
        search: 'stepSearch',
    }[step.op];
    if (!key) return '';
    return String(labels[key] ?? step.op).replace(/\{(\w+)\}/gu, (match, name) => (
        name === 'count' ? String(step.count ?? '') : name === 'name' ? step.token ?? '' : match));
}

/** The label of a whole ability: its steps in order, "…" where the player takes over. */
export function pixiSandboxAbilityLabel(ability, labels) {
    const parts = ability.steps.map(step => pixiSandboxStepLabel(step, labels)).filter(Boolean);
    const stops = ability.steps.some(step => step.op === 'manual');
    return `${parts.join(', ')}${stops ? ', …' : ''}`;
}

/** Whether a card fits a search's filter: every type and one of the subtypes, from its type line. */
export function pixiSandboxSearchMatches(filter, typeLine) {
    if (!filter) return true;
    const line = String(typeLine ?? '').toLowerCase();
    const [types, subtypes = ''] = line.split(/\s+[—-]\s+/u);
    const has = (part, word) => part.split(/\s+/u).includes(word.toLowerCase());
    if (filter.basic && !has(types, 'basic')) return false;
    if (filter.types.some(type => !has(types, type))) return false;
    return !filter.subtypes.length || filter.subtypes.some(subtype => has(subtypes, subtype));
}
