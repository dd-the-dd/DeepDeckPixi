/**
 * A sandbox card's abilities (`deck.cards[].abilities`), as the host projected
 * them from the engine's rule IR: each ability is its steps in order, costs
 * first (tap, sacrifice, lose life, discard), then effects (draw, mill, exile
 * the top N, look, reveal, choose among the revealed cards, move the rest,
 * pick cards of any zone to move, tap, untap or put counters on, move all of a
 * zone, reveal until a card fits, scry and surveil (`sort`), shuffle, create a
 * token, gain or lose life, add mana, search the library, put counters on, tap,
 * untap or move the card itself, do something at the next upkeep (`later`)).
 * A step the projection could
 * not express is `manual`, with the clause's `text` and one-click `hints`: a
 * run pauses there until the player says Done, then goes on. No code per
 * card: the table runs steps, not cards; each step is a generic building block.
 *
 * `when`: `resolve` (a spell), `enters` (when it enters), `activated`, or
 * `entering` (as it would enter: an entry cost such as `entryDiscard`, asked
 * every time the permanent is played). Triggers the table offers and never runs:
 * `upkeep` and `drawStep` (each new turn), `cast` (a spell that fits the
 * ability's `filter`), `arrives` (a permanent that fits it enters, such as
 * landfall; `other`: not the card itself), `dies` and `leaves`.
 */
export const PIXI_SANDBOX_STEP_OPS = Object.freeze([
    'tap', 'sacrifice', 'loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'choose', 'rest',
    'pick', 'sort', 'shuffle', 'token', 'search', 'entryDiscard', 'moveAll', 'revealUntil', 'gainLife', 'addMana',
    'counter', 'untap', 'move', 'loyalty', 'later', 'manual',
]);
// Steps that only pay for an ability: an ability made of these alone is not offered.
const COST_OPS = new Set(['tap', 'sacrifice', 'loseLife', 'discard', 'loyalty', 'manual']);
// Steps whose `who` names a player; `opponent` has no one to act on in a one-player sandbox.
const PLAYER_OPS = new Set(['draw', 'mill', 'exileTop', 'look', 'reveal', 'sort', 'shuffle', 'token', 'moveAll', 'revealUntil']);
const COUNTED_OPS = new Set(['loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'choose', 'pick', 'sort', 'token', 'gainLife', 'counter']);
/** Steps whose cards the player picks among several: `may` is answered by picking none. */
export const PIXI_SANDBOX_CHOICE_OPS = Object.freeze(['choose', 'pick']);
// Steps that ask nothing else: `may` asks yes or no first.
const YES_NO_OPS = new Set(['loseLife', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'sort', 'shuffle', 'token', 'sacrifice', 'tap', 'moveAll', 'revealUntil', 'gainLife', 'counter', 'untap', 'move', 'later']);
// "Life equal to that card's mana value": an amount read on the cards the ability just picked.
const PER_OPS = new Set(['loseLife', 'gainLife', 'draw']);
const PER = ['manaValue', 'power', 'toughness'];
export const PIXI_SANDBOX_SEARCH_DESTINATIONS = Object.freeze(['hand', 'battlefield', 'libraryTop', 'graveyard']);
/** Where a card chosen among the revealed ones goes. */
export const PIXI_SANDBOX_CHOOSE_DESTINATIONS = Object.freeze(['hand', 'battlefield', 'graveyard', 'exile', 'libraryTop', 'libraryBottom']);
/** Where the revealed cards nobody chose go. */
export const PIXI_SANDBOX_REST_DESTINATIONS = Object.freeze(['graveyard', 'libraryBottom', 'exile', 'hand', 'libraryTop']);
/** Where the cards of a `pick` step come from. */
export const PIXI_SANDBOX_PICK_ZONES = Object.freeze(['hand', 'graveyard', 'revealed', 'battlefield', 'exile', 'sideboard']);
/** What a `pick` does to permanents that stay where they are. */
export const PIXI_SANDBOX_PICK_ACTS = Object.freeze(['tap', 'untap', 'counter']);
/** Where `moveAll` takes every card (that fits) from. */
export const PIXI_SANDBOX_ALL_ZONES = Object.freeze(['hand', 'graveyard', 'battlefield', 'exile']);
/** Mana a step adds: one to eight symbols. */
export const PIXI_SANDBOX_MANA_OPTION = /^(?:\{[WUBRGC]\}){1,8}$/u;
const ANY_COLOR = ['{W}', '{U}', '{B}', '{R}', '{G}'];
/** Until when cards exiled from the library may be played: this turn, or the next one too. */
const PLAY_UNTIL = ['turn', 'nextTurn'];
/** Where a looked-at card goes when it does not stay on top: scry, surveil. */
export const PIXI_SANDBOX_SORT_DESTINATIONS = Object.freeze(['libraryBottom', 'graveyard']);
/** The order of the rest: the player's, or random. */
const REST_ORDERS = ['player', 'random'];
/** What a manual step can suggest in one click, on the ability's own card or the player. */
export const PIXI_SANDBOX_HINT_OPS = Object.freeze(['move', 'counter', 'tap', 'untap', 'token', 'life', 'draw', 'mill']);
const HINT_DESTINATIONS = ['hand', 'battlefield', 'graveyard', 'exile', 'libraryTop', 'libraryBottom'];
const TIMINGS = ['resolve', 'enters', 'activated', 'entering', 'upkeep', 'drawStep', 'cast', 'arrives', 'dies', 'leaves'];
// Triggers that look at another card: what it must be.
const WATCHING = new Set(['cast', 'arrives']);
const MAX_ABILITIES = 8;
const MAX_STEPS = 12;
const MAX_HINTS = 4;
const MAX_FILTERS = 10;
export const PIXI_SANDBOX_MAX_STEP_COUNT = 60;
// A card category in one word: the shorthand of a filter.
const PERMANENT_TYPES = ['artifact', 'battle', 'creature', 'enchantment', 'land', 'planeswalker'];
const CATEGORY_TYPES = [...PERMANENT_TYPES, 'instant', 'sorcery'];

const words = (list, max = 6) => (Array.isArray(list) ? list : [])
    .filter(entry => typeof entry === 'string' && entry.trim())
    .map(entry => entry.trim().slice(0, 40))
    .slice(0, max);

const capitalized = word => `${word[0].toUpperCase()}${word.slice(1)}`;

/**
 * What a card must be: every type (or "Basic"), one of the subtypes, and a
 * permanent card when `permanent`; none of `notTypes` nor `notSubtypes`; and
 * with `any`, at least one of those filters ("a creature or land card"). A word stands for one category: `any`,
 * `permanent`, `land`, `creature`, `artifact`, and so on. Null: anything.
 */
export function pixiSandboxCardFilter(filter, depth = 0) {
    if (typeof filter === 'string') {
        const word = filter.trim().toLowerCase();
        if (word === 'permanent') return { types: [], subtypes: [], basic: false, permanent: true };
        return CATEGORY_TYPES.includes(word) ? { types: [capitalized(word)], subtypes: [], basic: false } : null;
    }
    if (!filter || typeof filter !== 'object') return null;
    const types = words(filter.types);
    const subtypes = words(filter.subtypes);
    const basic = filter.basic === true;
    const permanent = filter.permanent === true;
    const notTypes = words(filter.notTypes);
    const notSubtypes = words(filter.notSubtypes);
    const any = depth < 2 && Array.isArray(filter.any) ? filter.any.slice(0, MAX_FILTERS).map(entry => pixiSandboxCardFilter(entry, depth + 1)) : [];
    const alternatives = any.length > 0 && any.every(Boolean);
    if (!types.length && !subtypes.length && !basic && !permanent && !notTypes.length && !notSubtypes.length && !alternatives) return null;
    return {
        types,
        subtypes,
        basic,
        ...(permanent ? { permanent } : {}),
        ...(notTypes.length ? { notTypes } : {}),
        ...(notSubtypes.length ? { notSubtypes } : {}),
        ...(alternatives ? { any } : {}),
    };
}

function text(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function stat(value) {
    return typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, 8) : null;
}

function counted(value) {
    const count = Math.floor(Number(value ?? 1));
    return count >= 1 ? Math.min(count, PIXI_SANDBOX_MAX_STEP_COUNT) : null;
}

/**
 * A token by its name, and its stats when the card defines it: power and
 * toughness, colors, types, subtypes and rules text ("Eldrazi Spawn", 0/1,
 * colorless). Null without a name.
 */
function tokenFields(source) {
    const token = text(source?.token ?? source?.name, 120);
    if (!token) return null;
    const fields = { token };
    const power = stat(source.power);
    const toughness = stat(source.toughness);
    if (power !== null && toughness !== null) Object.assign(fields, { power, toughness });
    for (const key of ['colors', 'types', 'subtypes']) {
        if (Array.isArray(source[key])) fields[key] = words(source[key]);
    }
    const rules = text(source.text, 300);
    if (rules) fields.text = rules;
    return fields;
}

/** One hint of a manual step, cleaned, or null. */
function sandboxHint(hint) {
    if (!PIXI_SANDBOX_HINT_OPS.includes(hint?.op)) return null;
    const op = hint.op;
    if (op === 'tap' || op === 'untap') return { op };
    if (op === 'move') return HINT_DESTINATIONS.includes(hint.to) ? { op, to: hint.to } : null;
    if (op === 'life') {
        const amount = Math.trunc(Number(hint.amount));
        return amount && Math.abs(amount) <= PIXI_SANDBOX_MAX_STEP_COUNT ? { op, amount, ...(hint.repeat === true ? { repeat: true } : {}) } : null;
    }
    const count = counted(hint.count);
    if (!count) return null;
    if (op === 'counter') return { op, counter: text(hint.counter, 20) || '+1/+1', count };
    if (op === 'token') {
        const token = tokenFields(hint);
        return token ? { op, count, ...token } : null;
    }
    return { op, count, ...(hint.repeat === true ? { repeat: true } : {}) };
}

function manualStep(step) {
    const clean = { op: 'manual' };
    const said = text(step?.text, 300);
    if (said) clean.text = said;
    const hints = (Array.isArray(step?.hints) ? step.hints : []).map(sandboxHint).filter(Boolean).slice(0, MAX_HINTS);
    if (hints.length) clean.hints = hints;
    return clean;
}

function sandboxStep(step) {
    if (!PIXI_SANDBOX_STEP_OPS.includes(step?.op) || step.op === 'manual') return manualStep(step);
    const op = step.op;
    if (PLAYER_OPS.has(op) && !['self', 'target', 'each'].includes(step.who ?? 'self')) return manualStep(step);
    const clean = { op };
    if (PER_OPS.has(op) && PER.includes(step.per)) clean.per = step.per;
    else if (COUNTED_OPS.has(op)) {
        const count = counted(step.count);
        if (!count) return manualStep(step);
        clean.count = count;
    }
    if (op === 'token') {
        const token = tokenFields(step);
        if (!token) return manualStep(step);
        Object.assign(clean, token);
    }
    if (op === 'search') {
        clean.filter = pixiSandboxCardFilter(step.filter);
        clean.to = PIXI_SANDBOX_SEARCH_DESTINATIONS.includes(step.to) ? step.to : null;
        clean.tapped = clean.to === 'battlefield' && step.tapped === true;
        clean.shuffle = step.shuffle !== false;
    }
    if (op === 'choose') {
        clean.filter = pixiSandboxCardFilter(step.filter);
        clean.may = step.may === true;
        clean.to = PIXI_SANDBOX_CHOOSE_DESTINATIONS.includes(step.to) ? step.to : 'hand';
        // "A card of each type": one card per filter, as many as the player wants.
        const filters = (Array.isArray(step.filters) ? step.filters : []).slice(0, MAX_FILTERS).map(entry => pixiSandboxCardFilter(entry)).filter(Boolean);
        if (filters.length) Object.assign(clean, { count: filters.length, filters });
    }
    if (op === 'pick') {
        if (!PIXI_SANDBOX_PICK_ZONES.includes(step.from)) return manualStep(step);
        Object.assign(clean, { from: step.from, filter: pixiSandboxCardFilter(step.filter), may: step.may === true });
        if (PIXI_SANDBOX_PICK_ACTS.includes(step.act) && step.from === 'battlefield') {
            clean.act = step.act;
            if (step.act === 'counter') Object.assign(clean, { counter: text(step.counter, 20) || '+1/+1', amount: counted(step.amount) ?? 1 });
        } else if (PIXI_SANDBOX_CHOOSE_DESTINATIONS.includes(step.to) && step.to !== step.from) {
            clean.to = step.to;
            if (step.to === 'battlefield' && step.tapped === true) clean.tapped = true;
        } else return manualStep(step);
        if (step.other === true) clean.other = true;
        // Paid, not kept: cards exiled as a cost do not stay with the permanent.
        if (step.cost === true) clean.cost = true;
    }
    if (op === 'moveAll') {
        if (!PIXI_SANDBOX_ALL_ZONES.includes(step.from) || !PIXI_SANDBOX_CHOOSE_DESTINATIONS.includes(step.to) || step.from === step.to) return manualStep(step);
        Object.assign(clean, { from: step.from, to: step.to, filter: pixiSandboxCardFilter(step.filter) });
        if (step.other === true) clean.other = true;
    }
    if (op === 'revealUntil') {
        clean.filter = pixiSandboxCardFilter(step.filter);
        if (!clean.filter) return manualStep(step);
    }
    if (op === 'exileTop' && PLAY_UNTIL.includes(step.play)) clean.play = step.play;
    if (op === 'counter') clean.counter = text(step.counter, 20) || '+1/+1';
    if (op === 'move') {
        if (!PIXI_SANDBOX_CHOOSE_DESTINATIONS.includes(step.to)) return manualStep(step);
        clean.to = step.to;
    }
    if (op === 'loyalty') {
        const amount = Math.trunc(Number(step.amount ?? NaN));
        if (!Number.isFinite(amount) || Math.abs(amount) > PIXI_SANDBOX_MAX_STEP_COUNT) return manualStep(step);
        clean.amount = amount;
    }
    if (op === 'addMana') {
        if (PIXI_SANDBOX_MANA_OPTION.test(step.mana ?? '')) clean.mana = step.mana;
        else {
            // "Two mana in any combination of colors": one choice per mana.
            const options = Array.isArray(step.options) ? step.options.filter(option => PIXI_SANDBOX_MANA_OPTION.test(option)).slice(0, 6) : ANY_COLOR;
            const count = counted(step.count);
            if (!count || !options.length) return manualStep(step);
            Object.assign(clean, { count, options });
        }
    }
    if (op === 'later') {
        // Only what the next upkeep can offer, one level deep.
        const steps = step.when === 'upkeep' && Array.isArray(step.steps)
            ? mergeManual(step.steps.filter(entry => entry?.op !== 'later').slice(0, MAX_STEPS).map(sandboxStep)) : [];
        if (!steps.length) return manualStep(step);
        clean.steps = steps;
    }
    if (op === 'sort') {
        if (!PIXI_SANDBOX_SORT_DESTINATIONS.includes(step.to)) return manualStep(step);
        clean.to = step.to;
    }
    if (op === 'rest') {
        if (!PIXI_SANDBOX_REST_DESTINATIONS.includes(step.to)) return manualStep(step);
        clean.to = step.to;
        if (REST_ORDERS.includes(step.order)) clean.order = step.order;
        const filter = pixiSandboxCardFilter(step.filter);
        if (filter) clean.filter = filter;
    }
    if (YES_NO_OPS.has(op) && step.may === true) clean.may = true;
    // "If you do": how many of the next steps go with this one when the player declines it.
    const skip = Math.floor(Number(step.skip));
    if (clean.may && skip >= 1) clean.skip = Math.min(skip, MAX_STEPS);
    if (op === 'entryDiscard') {
        clean.filter = pixiSandboxCardFilter(step.filter);
    }
    return clean;
}

/** Two manual steps in a row are one pause: their texts and hints together. */
function mergeManual(steps) {
    return steps.reduce((merged, step) => {
        const last = merged.at(-1);
        if (step.op !== 'manual' || last?.op !== 'manual') return [...merged, step];
        const joined = { op: 'manual' };
        const said = [last.text, step.text].filter(Boolean).join(' ').slice(0, 300);
        if (said) joined.text = said;
        const hints = [...(last.hints ?? []), ...(step.hints ?? [])].slice(0, MAX_HINTS);
        if (hints.length) joined.hints = hints;
        return [...merged.slice(0, -1), joined];
    }, []);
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
        const compact = mergeManual(ability.steps.slice(0, MAX_STEPS).map(sandboxStep));
        if (!compact.some(step => !COST_OPS.has(step.op))) return [];
        const clean = { when: ability.when, steps: compact };
        const filter = WATCHING.has(ability.when) ? pixiSandboxCardFilter(ability.filter) : null;
        if (filter) clean.filter = filter;
        if (ability.when === 'arrives' && ability.other === true) clean.other = true;
        return [clean];
    }).slice(0, MAX_ABILITIES);
}

/** A run of a card's `later` step is offered at the next upkeep: its steps as an ability of their own. */
export function pixiSandboxRunAbility(card, index, later) {
    const ability = card?.abilities?.[index];
    if (!Number.isInteger(later)) return ability ?? null;
    const step = ability?.steps[later];
    return step?.op === 'later' ? { when: 'later', steps: step.steps } : null;
}

/** What a spell without any projected step gets: its rules text and the usual helpers, by hand. */
export function pixiSandboxByHand() {
    return {
        when: 'resolve',
        byHand: true,
        steps: [{
            op: 'manual',
            hints: [
                { op: 'draw', count: 1, repeat: true },
                { op: 'mill', count: 1, repeat: true },
                { op: 'life', amount: 1, repeat: true },
                { op: 'life', amount: -1, repeat: true },
            ],
        }],
    };
}

/** The label of one step: "Mill 3", "Lose 1", "Search". Manual steps have none. */
export function pixiSandboxStepLabel(step, labels) {
    const acts = { tap: 'stepTapOthers', untap: 'stepUntapOthers', counter: 'stepCounterOthers' };
    const key = step.per ? { loseLife: 'stepLoseLifePer', gainLife: 'stepGainLifePer', draw: 'stepDrawPer' }[step.op] : {
        tap: 'stepTap',
        sacrifice: 'stepSacrifice',
        loseLife: 'stepLoseLife',
        discard: 'stepDiscard',
        draw: 'effectDraw',
        mill: 'effectMill',
        exileTop: 'effectExileTop',
        look: 'effectLook',
        reveal: 'effectReveal',
        choose: step.may ? 'stepMayChoose' : 'stepChoose',
        pick: acts[step.act] ?? (step.from === 'battlefield' && step.to === 'graveyard' ? 'stepSacrificeOthers' : step.may ? 'stepMayPick' : 'stepPick'),
        moveAll: step.from === 'hand' && step.to === 'graveyard' ? 'stepDiscardHand' : 'stepMoveAll',
        revealUntil: 'stepRevealUntil',
        gainLife: 'stepGainLife',
        addMana: step.mana ? 'stepAddMana' : 'stepAddManaChoice',
        counter: 'stepCounter',
        untap: 'stepUntap',
        move: 'stepMove',
        loyalty: 'stepLoyalty',
        later: 'stepLater',
        sort: step.to === 'graveyard' ? 'stepSurveil' : 'stepScry',
        shuffle: 'stepShuffle',
        rest: 'stepRest',
        token: step.count > 1 ? 'effectTokens' : 'effectToken',
        search: 'stepSearch',
        entryDiscard: 'stepEntryDiscard',
    }[step.op];
    if (!key) return '';
    const values = {
        count: () => String(step.count ?? ''),
        name: () => pixiSandboxTokenName(step),
        zone: () => labels[`to${capitalized(step.to ?? 'hand')}`] ?? step.to,
        from: () => labels[`to${capitalized(step.from ?? 'hand')}`] ?? step.from,
        counter: () => step.counter,
        amount: () => (step.amount > 0 ? `+${step.amount}` : String(step.amount).replace('-', '−')),
        mana: () => step.mana,
        per: () => labels[`per${capitalized(step.per)}`] ?? step.per,
        effect: () => pixiSandboxAbilityLabel(step, labels),
    };
    const label = String(labels[key] ?? step.op).replace(/\{(\w+)\}/gu, (match, name) => values[name]?.() ?? match);
    const asks = step.may && !['stepMayChoose', 'stepMayPick'].includes(key);
    return asks ? String(labels.stepMay ?? '{effect}').replace('{effect}', () => label) : label;
}

/** A token's name as the table shows it: "Eldrazi Spawn 0/1" when the card gives its stats. */
export function pixiSandboxTokenName(step) {
    const name = step?.token ?? '';
    return step?.power != null && step?.toughness != null ? `${name} ${step.power}/${step.toughness}` : name;
}

/** The label of a whole ability: its steps in order, "…" where the player takes over. */
export function pixiSandboxAbilityLabel(ability, labels) {
    if (ability.byHand) return labels.byHand;
    const parts = ability.steps.map(step => pixiSandboxStepLabel(step, labels)).filter(Boolean);
    const stops = ability.steps.some(step => step.op === 'manual');
    return `${parts.join(', ')}${stops ? ', …' : ''}`;
}

/**
 * Whether a card fits a filter: every type, one of the subtypes, a permanent
 * card when the filter says so, no excluded type or subtype, and one of the
 * `any` filters when there are some, from its (front face's) type line.
 */
export function pixiSandboxSearchMatches(filter, typeLine) {
    if (!filter) return true;
    const line = String(typeLine ?? '').split('//')[0].toLowerCase();
    const [types, subtypes = ''] = line.split(/\s+[—-]\s+/u);
    const has = (part, word) => part.split(/\s+/u).includes(word.toLowerCase());
    if (filter.basic && !has(types, 'basic')) return false;
    if (filter.permanent && !PERMANENT_TYPES.some(type => has(types, type))) return false;
    if ((filter.types ?? []).some(type => !has(types, type))) return false;
    if ((filter.notTypes ?? []).some(type => has(types, type))) return false;
    if ((filter.notSubtypes ?? []).some(subtype => has(subtypes, subtype))) return false;
    if (filter.any?.length && !filter.any.some(entry => pixiSandboxSearchMatches(entry, typeLine))) return false;
    return !filter.subtypes?.length || filter.subtypes.some(subtype => has(subtypes, subtype));
}

/**
 * Whether `typeLines` can each take a filter of their own: "for each card type,
 * you may put a card of that type into your hand" (an artifact creature takes
 * either one, whichever leaves room for the others).
 */
export function pixiSandboxFillsFilters(filters, typeLines) {
    const takenBy = new Map();
    const place = (line, tried) => filters.some((filter, index) => {
        if (tried.has(index) || !pixiSandboxSearchMatches(filter, typeLines[line])) return false;
        tried.add(index);
        if (takenBy.has(index) && !place(takenBy.get(index), tried)) return false;
        takenBy.set(index, line);
        return true;
    });
    return typeLines.every((_, line) => place(line, new Set()));
}
