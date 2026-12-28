import { PIXI_CARD_TYPE_ORDER, pixiCardTypes } from './PixiTableLayout.mjs';

/**
 * A filter on cards that the player builds from boxes: a list of entries
 * `{ kind, value, op, state }`, only those that are set.
 *
 * - `kind`: `type` (a card type), `subtype` (a creature type, typed), `color`,
 *   `manaValue`, `power` or `toughness` (with `op`: `=`, `<=` or `>=`).
 * - `state`: a click on a box goes from "or" to "and" to "not", then takes it away.
 *
 * A card fits when it has every "and" entry, none of the "not" ones and, when
 * there are "or" entries, at least one of them. Nothing set: every card fits.
 * Everything here is pure and shared by the zone windows, the library's Search
 * and the random pick; a card is read from its front face.
 */
export const PIXI_FILTER_STATES = Object.freeze(['or', 'and', 'not']);
export const PIXI_FILTER_NUMBERS = Object.freeze(['manaValue', 'power', 'toughness']);
export const PIXI_FILTER_OPERATORS = Object.freeze(['<=', '=', '>=']);
export const PIXI_FILTER_COLORS = Object.freeze(['W', 'U', 'B', 'R', 'G']);
export const PIXI_FILTER_MAX_ENTRIES = 24;
export const PIXI_FILTER_MAX_NUMBER = 99;
const MAX_WORD = 30;

const NONBASIC_LAND_TYPES = ['cave', 'desert', 'gate', 'lair', 'locus', 'mine', 'planet', 'power-plant', 'sphere', 'tower', 'town', 'urza’s', 'urza\'s'];
// Subtypes that are not creature types: a card with every creature type has none of these.
const OTHER_SUBTYPES = new Set([
    'plains', 'island', 'swamp', 'mountain', 'forest', ...NONBASIC_LAND_TYPES,
    'equipment', 'vehicle', 'spacecraft', 'fortification', 'contraption', 'attraction', 'food', 'clue', 'treasure', 'blood', 'map', 'powerstone', 'gold', 'incubator', 'junk',
    'aura', 'background', 'cartouche', 'case', 'class', 'curse', 'role', 'room', 'rune', 'saga', 'shard', 'shrine',
    'adventure', 'arcane', 'lesson', 'omen', 'trap',
]);

/** Text as it is compared: no case, no accent, single spaces. */
export function pixiPlainWord(value) {
    return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim();
}

const frontFace = value => String(value ?? '').split('//')[0];
const halves = typeLine => {
    const [types, ...subtypes] = frontFace(typeLine).split(/\s+[—-]\s+/u);
    return { types: pixiPlainWord(types), subtypes: pixiPlainWord(subtypes.join(' ')) };
};
/** Whole words only: "Elf" is not in "Shelf". */
const hasWord = (line, word) => ` ${line} `.includes(` ${word} `);

/** A power, a toughness or a mana value as a number: "*" counts as 0, "1+*" as 1. Null for a card that has none. */
export function pixiCardNumber(value) {
    if (value == null || value === '') return null;
    const number = Number.parseFloat(String(value).replace(/\*/gu, '0'));
    return Number.isFinite(number) ? number : 0;
}

/** Whether a card has every creature type: changeling, or a text that says so. */
export function pixiEveryCreatureType(oracleText) {
    return /^\s*(?:[a-z][a-z ]*, )*changeling\b|\bis every creature type\b/imu.test(String(oracleText ?? ''));
}

/**
 * What a card's text makes it every one of: `true` for every creature type,
 * `'land'` for every nonbasic land type (Planar Nexus, in every zone), else false.
 */
export function pixiEveryType(oracleText) {
    return pixiEveryCreatureType(oracleText) || (/\bis every nonbasic land type\b/iu.test(String(oracleText ?? '')) && 'land');
}

/** An `everyType` as it is kept: `true`, `'land'` or false. */
export const pixiKeptEveryType = value => (value === 'land' ? value : value === true);

const read = (card, key) => card?.[key] ?? card?.raw?.[key];

/**
 * What a filter reads of a card, from the card or its `raw`: its types,
 * its subtypes, its colours and its numbers. A land's mana value is 0; power
 * and toughness are null for a card that has none.
 */
export function pixiCardFacts(card) {
    const typeLine = typeof card === 'string' ? card : read(card, 'typeLine');
    const { types, subtypes } = halves(typeLine);
    const land = hasWord(types, 'land');
    const colors = read(card, 'colors');
    return {
        types,
        subtypes,
        everyType: pixiKeptEveryType(read(card, 'everyType')),
        colors: Array.isArray(colors) ? colors : null,
        manaValue: land ? 0 : pixiCardNumber(read(card, 'manaValue')),
        power: pixiCardNumber(read(card, 'power')),
        toughness: pixiCardNumber(read(card, 'toughness')),
    };
}

/** Whether a card has a subtype, by its whole word; a changeling has every creature type, some lands every nonbasic land type. */
export function pixiHasSubtype(facts, subtype) {
    const word = pixiPlainWord(subtype);
    if (hasWord(facts.subtypes, word)) return true;
    return facts.everyType === 'land' ? NONBASIC_LAND_TYPES.includes(word) : facts.everyType && !OTHER_SUBTYPES.has(word);
}

export const pixiHasType = (facts, type) => hasWord(facts.types, pixiPlainWord(type));

function entryFits(entry, facts, typeLine) {
    if (entry.kind === 'type') return pixiCardTypes(frontFace(typeLine)).includes(entry.value);
    if (entry.kind === 'subtype') return pixiHasSubtype(facts, entry.value);
    if (entry.kind === 'color') return Boolean(facts.colors?.includes(entry.value));
    const number = facts[entry.kind];
    if (number == null) return false;
    if (entry.op === '=') return number === entry.value;
    return entry.op === '>=' ? number >= entry.value : number <= entry.value;
}

/** What makes two entries the same box: the kind, the comparison and the value, whatever the state. */
export function pixiFilterKey(entry) {
    const value = entry?.kind === 'subtype' ? pixiPlainWord(entry.value) : entry?.value;
    return [entry?.kind, entry?.op ?? '', value].join(':');
}

function filterEntry(entry) {
    const { kind, value } = entry ?? {};
    const state = PIXI_FILTER_STATES.includes(entry?.state) ? entry.state : null;
    if (!state) return null;
    if (kind === 'type') return PIXI_CARD_TYPE_ORDER.includes(value) ? { kind, value, state } : null;
    if (kind === 'color') return PIXI_FILTER_COLORS.includes(value) ? { kind, value, state } : null;
    if (kind === 'subtype') {
        const word = typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim().slice(0, MAX_WORD) : '';
        return word ? { kind, value: word, state } : null;
    }
    if (!PIXI_FILTER_NUMBERS.includes(kind) || value === '' || value == null) return null;
    const number = Math.trunc(Number(value));
    if (!Number.isFinite(number) || Math.abs(number) > PIXI_FILTER_MAX_NUMBER) return null;
    return { kind, op: PIXI_FILTER_OPERATORS.includes(entry.op) ? entry.op : '<=', value: number, state };
}

/** A filter, cleaned: the entries that mean something, each box once. */
export function pixiCardFilterEntries(filter) {
    const seen = new Set();
    return (Array.isArray(filter) ? filter : []).map(filterEntry).filter(entry => {
        const key = entry && pixiFilterKey(entry);
        if (!entry || seen.has(key)) return false;
        seen.add(key);
        return true;
    }).slice(0, PIXI_FILTER_MAX_ENTRIES);
}

/** Whether a card fits a filter (see the top of this file). */
export function pixiCardFits(filter, card) {
    const entries = pixiCardFilterEntries(filter);
    if (!entries.length) return true;
    const facts = pixiCardFacts(card);
    const typeLine = typeof card === 'string' ? card : read(card, 'typeLine');
    const fits = entry => entryFits(entry, facts, typeLine);
    const of = state => entries.filter(entry => entry.state === state);
    return of('and').every(fits) && !of('not').some(fits) && (!of('or').length || of('or').some(fits));
}

/** The state a box is in: null when it is not set. */
export function pixiFilterState(filter, entry) {
    const key = pixiFilterKey(entry);
    return filter.find(other => pixiFilterKey(other) === key)?.state ?? null;
}

/** One click on a box: or, and, not, then gone. */
export function pixiCycleFilter(filter, entry) {
    const key = pixiFilterKey(entry);
    const at = filter.findIndex(other => pixiFilterKey(other) === key);
    if (at < 0) return pixiCardFilterEntries([...filter, { ...entry, state: 'or' }]);
    const next = PIXI_FILTER_STATES[PIXI_FILTER_STATES.indexOf(filter[at].state) + 1];
    return next ? filter.map((other, index) => (index === at ? { ...other, state: next } : other)) : filter.filter((_, index) => index !== at);
}

/** A typed entry joins as "or"; one that is already there keeps its state. */
export function pixiAddFilter(filter, entry) {
    return pixiCardFilterEntries([...filter, { ...entry, state: 'or' }]);
}

/** The words a filter is said with, in English; the table gives its own. */
export const defaultPixiFilterWords = Object.freeze({
    or: 'or',
    and: 'and',
    not: 'not',
    manaValue: 'mana value',
    power: 'power',
    toughness: 'toughness',
    atMost: '{name} at most {value}',
    exactly: '{name} {value}',
    atLeast: '{name} at least {value}',
    types: Object.freeze({}),
    colors: Object.freeze({}),
});

const capitalized = word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

/** One entry in words, without its state: "Instant", "Red", "Goblin", "mana value at most 3". */
export function pixiFilterEntryWords(entry, words = defaultPixiFilterWords) {
    if (entry.kind === 'type') return words.types?.[entry.value] ?? capitalized(entry.value);
    if (entry.kind === 'color') return capitalized(words.colors?.[entry.value] ?? entry.value);
    if (entry.kind === 'subtype') return entry.value;
    const template = { '<=': words.atMost, '=': words.exactly, '>=': words.atLeast }[entry.op];
    return String(template).replace('{name}', () => words[entry.kind]).replace('{value}', String(entry.value));
}

/** A filter in plain words: "(Instant or Sorcery) and mana value at most 3 and not Red". Empty when nothing is set. */
export function pixiFilterWords(filter, words = defaultPixiFilterWords) {
    const entries = pixiCardFilterEntries(filter);
    const said = state => entries.filter(entry => entry.state === state).map(entry => pixiFilterEntryWords(entry, words));
    const either = said('or');
    const others = [...said('and'), ...said('not').map(entry => `${words.not} ${entry}`)];
    const first = either.join(` ${words.or} `);
    return [...(either.length > 1 && others.length ? [`(${first})`] : either.length ? [first] : []), ...others].join(` ${words.and} `);
}

/** The creature types of some cards, once each, by name: what the text box suggests. */
export function pixiCreatureTypes(cards) {
    const found = new Map();
    for (const card of Array.isArray(cards) ? cards : []) {
        const [types, subtypes = ''] = frontFace(typeof card === 'string' ? card : read(card, 'typeLine')).split(/\s+[—-]\s+/u);
        if (!/\b(?:Creature|Kindred|Tribal)\b/iu.test(types)) continue;
        for (const word of subtypes.trim().split(/\s+/u)) {
            if (word && !OTHER_SUBTYPES.has(pixiPlainWord(word))) found.set(pixiPlainWord(word), word);
        }
    }
    return [...found.values()].sort((left, right) => left.localeCompare(right));
}

/**
 * What a filter over `cards` can offer besides their types: the colours, the
 * numbers at least one of them has (a land's 0 is no reason to offer mana
 * values), and the creature types to suggest.
 */
export function pixiFilterOffers(cards) {
    const facts = (Array.isArray(cards) ? cards : []).map(pixiCardFacts);
    return {
        colors: facts.some(fact => fact.colors),
        numbers: PIXI_FILTER_NUMBERS.filter(kind => facts.some(fact => fact[kind] != null && !(kind === 'manaValue' && pixiHasType(fact, 'land')))),
        creatureTypes: pixiCreatureTypes(cards),
    };
}
