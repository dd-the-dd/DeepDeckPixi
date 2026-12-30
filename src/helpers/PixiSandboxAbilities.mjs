import { PIXI_SANDBOX_VERBS, pixiSandboxVerbStep } from './PixiSandboxVerbs.mjs';
import { PIXI_FILTER_NUMBERS, pixiCardFacts, pixiHasSubtype, pixiHasType } from './PixiSandboxFilter.mjs';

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
 * run pauses there until the player says Done, then goes on. `random` takes
 * cards by chance, `castFree` offers to cast the cards the ability just took
 * without paying, `hit` says what it does to an opponent the sandbox does not
 * have, and `either` asks which of its `options` (each a list of steps)
 * happens: the modes of a spell, or a condition the table does not read. No code per
 * card: the table runs steps, not cards; each step is a generic building block.
 *
 * `when`: `resolve` (a spell), `enters` (when it enters), `activated`, or
 * `entering` (as it would enter: an entry cost such as `entryDiscard`, asked
 * every time the permanent is played). Triggers the table offers and never runs:
 * `upkeep` and `drawStep` (each new turn), `cast` (a spell that fits the
 * ability's `filter`), `arrives` (a permanent that fits it enters, such as
 * landfall; `other`: not the card itself), `dies` and `leaves`. Triggers only
 * found on the card's menu, since the table does not see them happen:
 * `mainPhase`, `combat` and `endStep` (their beginning), `attacks`, `damage`
 * (dealt by the card), `chapter` (of a Saga, its `chapters`) and `trigger`
 * (anything else the card's text says). `zone` is where the card must be for
 * the ability, when that is not in play: `hand` (cycling), `graveyard`, `exile`
 * or `stack` ("when you cast this"); it is then on the menu there, and only there.
 *
 * A step with `ask` in place of a count ("draw X cards", "for each artifact you
 * control") asks the player for the number; steps of one ability with the same
 * `ask` share the answer.
 */
export const PIXI_SANDBOX_STEP_OPS = Object.freeze([
    'tap', 'sacrifice', 'loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'choose', 'rest',
    'pick', 'sort', 'shuffle', 'token', 'search', 'entryDiscard', 'moveAll', 'revealUntil', 'gainLife', 'addMana',
    'counter', 'untap', 'move', 'loyalty', 'later', 'random', 'castFree', 'hit', 'either', 'manual',
]);
// Steps whose `who` names a player; `opponent` has no one to act on in a one-player sandbox.
const PLAYER_OPS = new Set(['draw', 'mill', 'exileTop', 'look', 'reveal', 'sort', 'shuffle', 'token', 'moveAll', 'revealUntil']);
const COUNTED_OPS = new Set(['loseLife', 'discard', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'choose', 'pick', 'sort', 'token', 'gainLife', 'counter', 'random', 'hit']);
// Steps whose amount the player can give when the table does not know it.
const ASK_OPS = new Set(['loseLife', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'sort', 'token', 'gainLife', 'counter', 'hit']);
/** The zones a card's ability may work from, other than in play. */
const ABILITY_ZONES = ['hand', 'graveyard', 'exile', 'stack'];
/** Steps whose cards the player picks among several: `may` is answered by picking none. */
export const PIXI_SANDBOX_CHOICE_OPS = Object.freeze(['choose', 'pick']);
// Steps that ask nothing else: `may` asks yes or no first.
const YES_NO_OPS = new Set(['loseLife', 'draw', 'mill', 'exileTop', 'look', 'reveal', 'sort', 'shuffle', 'token', 'sacrifice', 'tap', 'moveAll', 'revealUntil', 'gainLife', 'counter', 'untap', 'move', 'later', 'random']);
// "Life equal to that card's mana value": an amount read on the cards the ability just picked.
// Done to other players too: the host's `who` is kept (see PixiSandboxOpponents.mjs).
const FOE_OPS = new Set(['draw', 'mill', 'discard', 'hit']);
const WHO = ['target', 'targetOpponent', 'opponent', 'each'];
const PER_OPS = new Set(['loseLife', 'gainLife', 'draw', 'hit']);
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
/** Where a `random` step takes its cards from. */
export const PIXI_SANDBOX_RANDOM_STEP_ZONES = Object.freeze(['hand', 'graveyard', 'library', 'exile', 'sideboard']);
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
const TIMINGS = ['resolve', 'enters', 'activated', 'entering', 'upkeep', 'drawStep', 'cast', 'arrives', 'dies', 'leaves',
    'mainPhase', 'combat', 'endStep', 'attacks', 'damage', 'chapter', 'trigger'];
// Triggers that look at another card: what it must be.
const WATCHING = new Set(['cast', 'arrives']);
const MAX_ABILITIES = 8;
const MAX_STEPS = 12;
const MAX_HINTS = 4;
const MAX_FILTERS = 10;
const MAX_OPTIONS = 6;
const MAX_DEPTH = 3;
export const PIXI_SANDBOX_MAX_STEP_COUNT = 60;
// A card category in one word: the shorthand of a filter.
const PERMANENT_TYPES = ['artifact', 'battle', 'creature', 'enchantment', 'land', 'planeswalker'];
const CATEGORY_TYPES = [...PERMANENT_TYPES, 'instant', 'sorcery'];

const words = (list, max = 6) => (Array.isArray(list) ? list : [])
    .filter(entry => typeof entry === 'string' && entry.trim())
    .map(entry => entry.trim().slice(0, 40))
    .slice(0, max);

const capitalized = word => `${word[0].toUpperCase()}${word.slice(1)}`;

/** `{ min, max }`, whole numbers, one of them at least; null otherwise. */
function bounds(range) {
    const clean = Object.fromEntries(['min', 'max'].filter(key => Number.isInteger(range?.[key])).map(key => [key, range[key]]));
    return Object.keys(clean).length ? clean : null;
}

/**
 * What a card must be: every type (or "Basic"), one of the subtypes, and a
 * permanent card when `permanent`; none of `notTypes` nor `notSubtypes`; and
 * with `any`, at least one of those filters ("a creature or land card"). A word stands for one category: `any`,
 * `permanent`, `land`, `creature`, `artifact`, and so on. `manaValue`, `power` and
 * `toughness` bound a number: `{ min, max }`. Null: anything.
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
    const numbers = PIXI_FILTER_NUMBERS.map(key => [key, bounds(filter[key])]).filter(([, range]) => range);
    if (!numbers.length && !types.length && !subtypes.length && !basic && !permanent && !notTypes.length && !notSubtypes.length && !alternatives) return null;
    return {
        types,
        subtypes,
        basic,
        ...(permanent ? { permanent } : {}),
        ...(notTypes.length ? { notTypes } : {}),
        ...(notSubtypes.length ? { notSubtypes } : {}),
        ...(alternatives ? { any } : {}),
        ...Object.fromEntries(numbers),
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

function sandboxStep(step, depth = 0) {
    if (!PIXI_SANDBOX_STEP_OPS.includes(step?.op) || step.op === 'manual') return manualStep(step);
    const op = step.op;
    const foes = FOE_OPS.has(op) && WHO.includes(step.who);
    if (PLAYER_OPS.has(op) && !foes && !['self', 'target', 'each'].includes(step.who ?? 'self')) return manualStep(step);
    const clean = { op, ...(foes ? { who: step.who } : {}) };
    if (PER_OPS.has(op) && PER.includes(step.per)) clean.per = step.per;
    else if (ASK_OPS.has(op) && text(step.ask, 20)) clean.ask = text(step.ask, 20);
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
        // Aimed at any permanent: an opponent's, which is not on this table, or one of the player's.
        if (step.anyone === true && step.from === 'battlefield' && clean.to) clean.anyone = true;
        // Paid, not kept: cards exiled as a cost do not stay with the permanent.
        if (step.cost === true) clean.cost = true;
    }
    if (op === 'random') {
        if (!PIXI_SANDBOX_RANDOM_STEP_ZONES.includes(step.from) || !PIXI_SANDBOX_CHOOSE_DESTINATIONS.includes(step.to) || step.from === step.to) return manualStep(step);
        Object.assign(clean, { from: step.from, to: step.to, filter: pixiSandboxCardFilter(step.filter) });
    }
    if (op === 'castFree') clean.max = counted(step.max) ?? 1;
    if (op === 'hit') clean.by = step.by === 'life' ? 'life' : 'damage';
    if (op === 'either') return eitherStep(step, depth);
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
    if (['pick', 'sacrifice'].includes(op) && !clean.act && PIXI_SANDBOX_VERBS.includes(step.verb)) clean.verb = step.verb;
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
            ? sandboxSteps(step.steps.filter(entry => entry?.op !== 'later'), depth + 1) : [];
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

/**
 * `either`: its options one after the other behind it, so a run reads them as
 * any other steps. Each ends with a jump (`goto`): out of the choice, or back
 * to it while more options may be taken (`max`). Without an option that the
 * table can run, the clause stays by hand.
 */
function eitherStep(step, depth) {
    const given = (Array.isArray(step.options) ? step.options : []).slice(0, MAX_OPTIONS);
    if (given.length < 2 || depth >= MAX_DEPTH) return manualStep(step);
    const lists = given.map(option => sandboxSteps(option?.steps, depth + 1));
    if (!lists.some(steps => steps.some(entry => entry.op !== 'manual'))) return manualStep(step);
    const mode = step.ask === 'mode';
    const max = mode ? Math.min(counted(step.max) ?? 1, given.length) : 1;
    const size = lists.reduce((sum, steps) => sum + steps.length + 1, 0);
    let at = 1;
    const options = lists.map((steps, index) => {
        const option = { at, size: steps.length, text: text(given[index]?.text, 200) };
        at += steps.length + 1;
        return option;
    });
    const body = lists.flatMap((steps, index) => {
        const here = options[index].at + steps.length;
        return [...steps, { op: 'goto', skip: (max > 1 ? 0 : size + 1) - 1 - here }];
    });
    return [{ op: 'either', ask: mode ? 'mode' : 'condition', max, min: mode ? Math.min(counted(step.min) ?? 1, max) : 1, options, size }, ...body];
}

function sandboxSteps(given, depth = 0) {
    const steps = mergeManual((Array.isArray(given) ? given : []).slice(0, MAX_STEPS).map(step => sandboxStep(step, depth)));
    // "If you do" counts the steps as the host sent them: a choice among them is longer here.
    return steps.flatMap((step, index) => (step.skip
        ? [{ ...step, skip: steps.slice(index + 1, index + 1 + step.skip).flat().length }]
        : step));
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
        const compact = sandboxSteps(ability.steps);
        // "Sacrifice it" is a price in one ability and all another one does: the host tells them
        // apart, and sends no ability that only pays. One left whole to the player is not offered.
        if (!compact.some(step => step.op !== 'manual')) return [];
        const clean = { when: ability.when, steps: compact };
        if (ABILITY_ZONES.includes(ability.zone)) clean.zone = ability.zone;
        const filter = WATCHING.has(ability.when) ? pixiSandboxCardFilter(ability.filter) : null;
        if (filter) clean.filter = filter;
        if (ability.when === 'arrives' && ability.other === true) clean.other = true;
        const chapters = (Array.isArray(ability.chapters) ? ability.chapters : []).filter(chapter => Number.isInteger(chapter) && chapter > 0).slice(0, MAX_FILTERS);
        if (ability.when === 'chapter' && !chapters.length) return [];
        // On an activated one: the chapters of the Saga that give it.
        if (chapters.length && ['chapter', 'activated'].includes(ability.when)) clean.chapters = chapters;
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

/** What a spell without any projected step gets: its rules text and Done, no button for what the card does not say. */
export function pixiSandboxByHand() {
    return {
        when: 'resolve',
        byHand: true,
        steps: [{ op: 'manual' }],
    };
}

/** The label of one step: "Mill 3", "Lose 1", "Search". Manual steps have none. */
export function pixiSandboxStepLabel(step, labels) {
    const acts = { tap: 'stepTapOthers', untap: 'stepUntapOthers', counter: 'stepCounterOthers' };
    // Aimed at any permanent, it can always miss the player's: that is no "you may", unless something goes with it.
    const asksNone = step.may && !(step.anyone && !step.skip);
    const key = step.per ? { loseLife: 'stepLoseLifePer', gainLife: 'stepGainLifePer', draw: 'stepDrawPer', hit: step.by === 'life' ? 'stepHitLifePer' : 'stepHitPer' }[step.op] : {
        tap: 'stepTap',
        sacrifice: step.verb === 'destroy' ? 'stepDestroy' : 'stepSacrifice',
        loseLife: 'stepLoseLife',
        discard: 'stepDiscard',
        draw: 'effectDraw',
        mill: 'effectMill',
        exileTop: 'effectExileTop',
        look: 'effectLook',
        reveal: 'effectReveal',
        choose: step.may ? 'stepMayChoose' : 'stepChoose',
        pick: acts[step.act] ?? pixiSandboxVerbStep(step) ?? (asksNone ? 'stepMayPick' : 'stepPick'),
        moveAll: step.from === 'hand' && step.to === 'graveyard' ? 'stepDiscardHand' : step.filter ? 'stepMoveAllOf' : 'stepMoveAll',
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
        token: step.ask || step.count > 1 ? 'effectTokens' : 'effectToken',
        search: 'stepSearch',
        entryDiscard: 'stepEntryDiscard',
        random: step.from === 'hand' && step.to === 'graveyard' ? 'stepDiscardRandom' : 'stepRandom',
        castFree: 'stepCastFree',
        hit: step.by !== 'life' ? 'stepHit' : step.who === 'opponent' ? 'stepHitLifeEach' : 'stepHitLife',
    }[step.op];
    if (!key) return '';
    const values = {
        count: () => (step.ask ? 'X' : String(step.count ?? '')),
        name: () => pixiSandboxTokenName(step),
        zone: () => labels[`to${capitalized(step.to ?? 'hand')}`] ?? step.to,
        from: () => labels[`to${capitalized(step.from ?? 'hand')}`] ?? step.from,
        counter: () => step.counter,
        amount: () => (step.amount > 0 ? `+${step.amount}` : String(step.amount).replace('-', '−')),
        mana: () => step.mana,
        kind: () => filterWords(step.filter, labels),
        per: () => labels[`per${capitalized(step.per)}`] ?? step.per,
        effect: () => pixiSandboxAbilityLabel(step, labels),
    };
    const own = String(labels[key] ?? step.op).replace(/\{(\w+)\}/gu, (match, name) => values[name]?.() ?? match);
    const theirs = step.op !== 'hit' && ['opponent', 'targetOpponent'].includes(step.who);
    const label = theirs ? String(labels[step.who === 'opponent' ? 'whoOpponents' : 'whoOpponent'] ?? '{effect}').replace('{effect}', () => own) : own;
    const asks = asksNone && !['stepMayChoose', 'stepMayPick'].includes(key);
    return asks ? String(labels.stepMay ?? '{effect}').replace('{effect}', () => label) : label;
}

/** What a filter keeps, in a few words: "Creature", "non-Land", "fitting" when it takes more than that to say. */
function filterWords(filter, labels) {
    const { types = [], subtypes = [], notTypes = [], notSubtypes = [], basic, permanent } = filter;
    const simple = subtypes.length < 2 && !filter.any && !PIXI_FILTER_NUMBERS.some(key => filter[key]);
    const said = [...(basic ? ['Basic'] : []), ...[...notTypes, ...notSubtypes].map(word => `non-${word}`), ...subtypes, ...types, ...(permanent ? ['permanent'] : [])];
    return simple && said.length ? said.join(' ') : labels.fitting;
}

/** A token's name as the table shows it: "Eldrazi Spawn 0/1" when the card gives its stats. */
export function pixiSandboxTokenName(step) {
    const name = step?.token ?? '';
    return step?.power != null && step?.toughness != null ? `${name} ${step.power}/${step.toughness}` : name;
}

/** The labels of the steps from `from` to `to`; the options of a choice are one part: "Draw 2 / Search". */
function stepsLabel(steps, from, to, labels) {
    const parts = [];
    for (let index = from; index < to; index += 1) {
        const step = steps[index];
        if (step.op !== 'either') {
            parts.push(pixiSandboxStepLabel(step, labels));
            continue;
        }
        parts.push(step.options.map((_, option) => pixiSandboxOptionLabel(steps, index, option, labels)).filter(Boolean).join(' / '));
        index += step.size;
    }
    return parts.filter(Boolean);
}

/** One option of the choice at `index`: its own words, else what its steps do. Empty when it does nothing. */
export function pixiSandboxOptionLabel(steps, index, option, labels) {
    const { at, size, text: said } = steps[index].options[option];
    const stops = steps.slice(index + at, index + at + size).some(step => step.op === 'manual');
    return said || [...stepsLabel(steps, index + at, index + at + size, labels), ...(stops ? ['…'] : [])].join(', ');
}

/** The label of a whole ability: its steps in order, "…" where the player takes over. */
export function pixiSandboxAbilityLabel(ability, labels) {
    if (ability.byHand) return labels.byHand;
    const parts = stepsLabel(ability.steps, 0, ability.steps.length, labels);
    const stops = ability.steps.some(step => step.op === 'manual');
    return `${parts.join(', ')}${stops ? ', …' : ''}`;
}

/**
 * Whether a card (or a type line) fits a filter: every type, one of the subtypes, a permanent
 * card when the filter says so, no excluded type or subtype, and one of the
 * `any` filters when there are some, from its (front face's) type line; and
 * its numbers within the filter's, which a card without that number never is.
 */
export function pixiSandboxSearchMatches(filter, card) {
    if (!filter) return true;
    const facts = pixiCardFacts(card);
    const has = type => pixiHasType(facts, type);
    if (filter.basic && !has('basic')) return false;
    if (filter.permanent && !PERMANENT_TYPES.some(has)) return false;
    if ((filter.types ?? []).some(type => !has(type))) return false;
    if ((filter.notTypes ?? []).some(has)) return false;
    if ((filter.notSubtypes ?? []).some(subtype => pixiHasSubtype(facts, subtype))) return false;
    if (filter.any?.length && !filter.any.some(entry => pixiSandboxSearchMatches(entry, card))) return false;
    if (PIXI_FILTER_NUMBERS.some(key => filter[key] && !within(facts[key], filter[key]))) return false;
    return !filter.subtypes?.length || filter.subtypes.some(subtype => pixiHasSubtype(facts, subtype));
}

const within = (number, { max = Infinity, min = -Infinity }) => number != null && number >= min && number <= max;

/**
 * Whether `cards` can each take a filter of their own: "for each card type,
 * you may put a card of that type into your hand" (an artifact creature takes
 * either one, whichever leaves room for the others).
 */
export function pixiSandboxFillsFilters(filters, cards) {
    const takenBy = new Map();
    const place = (line, tried) => filters.some((filter, index) => {
        if (tried.has(index) || !pixiSandboxSearchMatches(filter, cards[line])) return false;
        tried.add(index);
        if (takenBy.has(index) && !place(takenBy.get(index), tried)) return false;
        takenBy.set(index, line);
        return true;
    });
    return cards.every((_, line) => place(line, new Set()));
}
