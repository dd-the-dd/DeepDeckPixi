/**
 * The sandbox game: a one-player playtest (a "goldfish") that the table runs by
 * itself, with no engine and no rule. It shuffles a deck, deals an opening hand
 * (London mulligan), draws, and moves cards between the library, the hand, the
 * battlefield, the stack, the graveyard, exile, the command zone and the
 * sideboard, one card or a whole zone at a time (mill, exile the top, look,
 * shuffle a pile back in). It taps and untaps, counts counters, takes extra
 * turns and creates the deck's tokens.
 *
 * Everything here is pure: `createPixiSandboxGame` deals, `pixiSandboxGameReduce`
 * applies an action, `pixiSandboxGameScene` draws the state as a sandbox scene
 * for `PixiGame`, and `pixiSandboxGameAction` turns what the player chose on
 * the table back into an action. `PixiSandboxTable.vue` wires them together.
 */

export const PIXI_SANDBOX_OPENING_HAND = 7;
export const PIXI_SANDBOX_STARTING_LIFE = 20;
export const PIXI_SANDBOX_MAX_CARDS = 500;
export const PIXI_SANDBOX_MAX_TOKEN_CHOICES = 15;

/** The sandbox's own English text. `{count}`, `{name}` and `{turn}` are filled in. */
export const defaultPixiSandboxGameLabels = Object.freeze({
    notice: 'Sandbox: no rules are enforced.',
    subtitle: 'Playtest · sandbox',
    deckName: 'Playtest',
    statusOpening: 'Opening hand',
    statusBottom: 'Choose {count} to put on the bottom',
    statusTurn: 'Turn {turn}',
    keep: 'Keep {count}',
    putOnBottom: 'Put {count} on the bottom',
    mulligan: 'Mulligan',
    nextTurn: 'Next turn',
    extraTurn: 'Extra turn',
    draw: 'Draw',
    untapAll: 'Untap all',
    resolveTop: 'Resolve top',
    shuffle: 'Shuffle',
    tokens: 'Tokens',
    lifeDown: 'Life −1',
    lifeUp: 'Life +1',
    restart: 'Restart',
    play: 'Play',
    takeIt: 'Take it (then shuffle)',
    bottom: 'Put on the bottom',
    resolve: 'Resolve',
    tap: 'Tap',
    untap: 'Untap',
    addPlusOne: 'Add a +1/+1 counter',
    removePlusOne: 'Remove a +1/+1 counter',
    addCounter: 'Add a counter',
    removeCounter: 'Remove a counter',
    tokenCopy: 'Token copy',
    toBattlefield: 'Battlefield',
    toHand: 'Hand',
    toGraveyard: 'Graveyard',
    toExile: 'Exile',
    toLibraryTop: 'Library top',
    toLibraryBottom: 'Library bottom',
    toCommand: 'Command zone',
    toSideboard: 'Sideboard',
    library: 'Library',
    zoneDraw: 'Draw {count}',
    zoneMill: 'Mill {count}',
    zoneExileTop: 'Exile the top {count}',
    zoneLook: 'Look at the top {count}',
    zoneTopToBottom: 'Put the top {count} on the bottom',
    zoneShuffle: 'Shuffle',
    zoneAllTo: 'All to {zone}',
    zoneShuffleIn: 'Shuffle all into the library',
    logDealt: 'Shuffled {count} cards and drew {drawn}.',
    logRestart: 'Restarted: new shuffle, new opening hand.',
    logShuffle: 'Shuffled the library.',
    logDraw: 'Drew a card.',
    logEmpty: 'The library is empty.',
    logMulligan: 'Mulligan to {count}: drew 7, choose the cards to put on the bottom.',
    logKeep: 'Kept {count} cards. Turn 1.',
    logTurn: 'Turn {turn}: untapped and drew a card.',
    logExtraTurn: 'Extra turn (turn {turn}): untapped and drew a card.',
    logZoneMove: '{count} from {from} to {zone}: {names}.',
    logShuffleIn: 'Shuffled {count} from {from} into the library.',
    logLook: 'Looked at the top {count}: {names}.',
    logPlay: 'Played {name}.',
    logCast: 'Cast {name}.',
    logResolve: '{name} resolved.',
    logMove: '{name} moved to {zone}.',
    logTokenGone: '{name} token left the battlefield.',
    logToken: 'Created a token: {name}.',
    logTokenCopy: 'Created a token copy of {name}.',
    logTutor: 'Searched the library for {name}, then shuffled.',
    effectDraw: 'Draw {count}',
    effectMill: 'Mill {count}',
    effectExileTop: 'Exile the top {count}',
    effectLook: 'Look at the top {count}',
    effectToken: 'Create {name}',
    effectTokens: 'Create {count} {name}',
    suggestion: '{card}: {effect}',
    dismiss: 'Dismiss',
});

const ZONES = ['library', 'hand', 'battlefield', 'stack', 'graveyard', 'exile', 'command', 'sideboard'];
const DESTINATIONS = [
    { to: 'battlefield', label: 'toBattlefield', shortcut: 'B' },
    { to: 'hand', label: 'toHand', shortcut: 'H' },
    { to: 'graveyard', label: 'toGraveyard', shortcut: 'G' },
    { to: 'exile', label: 'toExile', shortcut: 'E' },
    { to: 'libraryTop', label: 'toLibraryTop' },
    { to: 'libraryBottom', label: 'toLibraryBottom' },
    { to: 'command', label: 'toCommand' },
    { to: 'sideboard', label: 'toSideboard' },
];
const PLAYABLE_FROM = new Set(['hand', 'graveyard', 'exile', 'command', 'sideboard', 'library']);
// Whole-zone operations: a source zone, a destination, and how many cards.
const ZONE_SOURCES = ['library', 'graveyard', 'exile', 'command', 'sideboard'];
const ZONE_TARGETS = ['hand', 'battlefield', 'graveyard', 'exile', 'libraryTop', 'libraryBottom', 'libraryShuffle', 'command', 'sideboard'];
const LIBRARY_OPERATIONS = [
    { to: 'hand', label: 'zoneDraw' },
    { to: 'graveyard', label: 'zoneMill' },
    { to: 'exile', label: 'zoneExileTop' },
    { to: 'look', label: 'zoneLook' },
    { to: 'libraryBottom', label: 'zoneTopToBottom' },
];
const PILE_TARGETS = ['hand', 'graveyard', 'exile', 'libraryBottom', 'libraryShuffle'];

/**
 * A card's effects (`deck.cards[].effects`, projected by the host from the
 * engine's rule IR) as sandbox actions: one entry per operation, no code per
 * card. `when` is `resolve` (a spell), `enters` (when it enters) or
 * `activated`; `who: opponent` has no one to act on in a one-player sandbox.
 */
const EFFECT_ACTIONS = Object.freeze({
    draw: { label: 'effectDraw', action: op => ({ type: 'zoneMove', from: 'library', to: 'hand', count: op.count }) },
    mill: { label: 'effectMill', action: op => ({ type: 'zoneMove', from: 'library', to: 'graveyard', count: op.count }) },
    exileTop: { label: 'effectExileTop', action: op => ({ type: 'zoneMove', from: 'library', to: 'exile', count: op.count }) },
    look: { label: 'effectLook', action: op => ({ type: 'look', count: op.count }) },
    token: { label: 'effectToken', action: op => ({ type: 'tokenNamed', name: op.token, count: op.count }) },
});
const EFFECT_TIMINGS = ['resolve', 'enters', 'activated'];
// The effects a card offers where it stands, and the arrival that suggests them.
const EFFECTS_BY_ZONE = { stack: ['resolve'], battlefield: ['enters', 'activated'] };
const SUGGESTED_ON = { stack: 'resolve', battlefield: 'enters' };
const MAX_EFFECTS = 8;
const MAX_EFFECT_COUNT = 60;

function sandboxEffects(effects) {
    return (Array.isArray(effects) ? effects : []).flatMap(effect => {
        const count = Math.floor(Number(effect?.count));
        if (!Object.hasOwn(EFFECT_ACTIONS, effect?.op) || !EFFECT_TIMINGS.includes(effect.when)) return [];
        if (!['self', 'target', 'each'].includes(effect.who) || !(count >= 1)) return [];
        const token = effect.op === 'token' ? text(effect.token) : '';
        if (effect.op === 'token' && !token) return [];
        return [{ op: effect.op, count: Math.min(count, MAX_EFFECT_COUNT), when: effect.when, ...(token ? { token } : {}) }];
    }).slice(0, MAX_EFFECTS);
}

/** The label of an effect: "Mill 3", "Create Orc Army". */
export function pixiSandboxEffectLabel(effect, labels = defaultPixiSandboxGameLabels) {
    const key = effect.op === 'token' && effect.count > 1 ? 'effectTokens' : EFFECT_ACTIONS[effect.op]?.label;
    return fill(labels[key] ?? effect.op, { count: effect.count, name: effect.token ?? '' });
}

function fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/gu, (match, key) => (key in values ? String(values[key]) : match));
}

function text(value, max = 120) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** The sandbox labels: the defaults, with the host's strings in place of any it gives. */
export function resolvePixiSandboxGameLabels(labels) {
    const own = {};
    for (const [key, value] of Object.entries(labels ?? {})) {
        if (key in defaultPixiSandboxGameLabels && typeof value === 'string') own[key] = value;
    }
    return { ...defaultPixiSandboxGameLabels, ...own };
}

/** Mulberry32: a small seeded generator, so a seed replays the same shuffle. */
function nextRandom(state) {
    let t = (state + 0x6d2b79f5) | 0;
    const next = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function shuffled(ids, rng) {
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

const emptyZones = () => Object.fromEntries(ZONES.map(zone => [zone, []]));
const frontFace = typeLine => String(typeLine ?? '').split('//')[0];

/** Instants and sorceries go to the stack when played, then to the graveyard. */
export function pixiSandboxIsSpell(typeLine) {
    return /\b(Instant|Sorcery)\b/u.test(frontFace(typeLine));
}

/**
 * The battlefield row of a permanent: lands (a land creature stays with the
 * lands), creatures, then every other permanent.
 */
export function pixiSandboxRow(card) {
    const front = frontFace(card?.typeLine);
    if (/\bLand\b/u.test(front)) return 'land';
    if (/\bCreature\b/u.test(front)) return 'creature';
    if (card?.token && /^\s*\d+\/\d+\b/u.test(card.name ?? '')) return 'creature';
    return 'other';
}

function stat(value) {
    return typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, 8) : null;
}

/** A card of the deck as the table keeps it: name, type, art and power/toughness only. */
function sourceCard(card) {
    const name = text(card?.name);
    if (!name) return null;
    const zone = ['sideboard', 'command'].includes(card.zone) ? card.zone : 'library';
    return {
        name,
        quantity: Math.max(0, Math.min(100, Math.floor(Number(card.quantity) || 0))),
        zone,
        typeLine: text(card.typeLine, 200),
        imageUrl: text(card.imageUrl, 500),
        power: stat(card.power),
        toughness: stat(card.toughness),
        effects: sandboxEffects(card.effects),
    };
}

/**
 * The deck's tokens as "Create" choices: one per distinct token (name, type and
 * power/toughness), whatever the printing, with the cards that make it.
 */
export function pixiSandboxTokenChoices(tokens) {
    const choices = new Map();
    for (const token of Array.isArray(tokens) ? tokens : []) {
        const name = text(token?.name);
        if (!name) continue;
        const typeLine = text(token.typeLine, 200) || 'Token';
        const power = stat(token.power);
        const toughness = stat(token.toughness);
        const key = [name, typeLine, power ?? '', toughness ?? ''].join('|').toLowerCase();
        const makers = (Array.isArray(token.makers) ? token.makers : []).map(maker => text(maker)).filter(Boolean);
        const current = choices.get(key);
        if (current) {
            for (const maker of makers) if (!current.makers.includes(maker)) current.makers.push(maker);
            if (!current.imageUrl) current.imageUrl = text(token.imageUrl, 500);
            continue;
        }
        choices.set(key, { name, typeLine, power, toughness, imageUrl: text(token.imageUrl, 500), makers: [...new Set(makers)] });
    }
    return [...choices.values()]
        .map(choice => ({ ...choice, makers: [...choice.makers].sort() }))
        .sort((left, right) => left.name.localeCompare(right.name))
        .slice(0, PIXI_SANDBOX_MAX_TOKEN_CHOICES);
}

function newCard(id, source, origin, token = false) {
    return {
        id,
        name: source.name,
        typeLine: source.typeLine ?? '',
        imageUrl: source.imageUrl ?? '',
        power: source.power ?? null,
        toughness: source.toughness ?? null,
        tapped: false,
        plusOne: 0,
        counters: 0,
        token,
        origin,
        effects: source.effects ?? [],
    };
}

function log(state, line) {
    return { ...state, log: [...state.log.slice(-49), line] };
}

function drawCards(state, count) {
    const drawn = state.zones.library.slice(0, count);
    return {
        ...state,
        zones: { ...state.zones, library: state.zones.library.slice(drawn.length), hand: [...state.zones.hand, ...drawn] },
    };
}

function homeZones(cards) {
    return {
        sideboard: cards.filter(card => card.origin === 'sideboard').map(card => card.id),
        command: cards.filter(card => card.origin === 'command').map(card => card.id),
    };
}

/**
 * A fresh game of `deck` (`{ name, cards, tokens }`): the library shuffled with
 * `seed`, seven cards in hand, nothing kept yet. A card's `zone` is `library`
 * (the default), `sideboard` or `command` (a commander or a companion).
 */
export function createPixiSandboxGame(deck, seed = 1, labels = defaultPixiSandboxGameLabels) {
    const sources = (Array.isArray(deck?.cards) ? deck.cards : []).map(sourceCard).filter(Boolean);
    const cards = [];
    sources.forEach((source, index) => {
        for (let copy = 0; copy < source.quantity && cards.length < PIXI_SANDBOX_MAX_CARDS; copy += 1) {
            const prefix = source.zone === 'library' ? 'c' : source.zone === 'sideboard' ? 's' : 'k';
            cards.push(newCard(`${prefix}${index}-${copy}`, source, source.zone === 'library' ? 'main' : source.zone));
        }
    });
    const main = cards.filter(card => card.origin === 'main');
    const [library, rng] = shuffled(main.map(card => card.id), Number(seed) | 0);
    const state = {
        name: text(deck?.name) || labels.deckName,
        rng,
        cards: Object.fromEntries(cards.map(card => [card.id, card])),
        zones: { ...emptyZones(), library, ...homeZones(cards) },
        tokenChoices: pixiSandboxTokenChoices(deck?.tokens),
        mulligans: 0,
        toBottom: 0,
        kept: false,
        turn: 0,
        life: PIXI_SANDBOX_STARTING_LIFE,
        nextToken: 1,
        suggestions: [],
        log: [],
    };
    const drawn = Math.min(PIXI_SANDBOX_OPENING_HAND, library.length);
    return log(drawCards(state, PIXI_SANDBOX_OPENING_HAND), fill(labels.logDealt, { count: library.length, drawn }));
}

/** The zone a card is in, or null when it is gone. */
export function pixiSandboxZoneOf(state, id) {
    return ZONES.find(zone => state.zones[zone].includes(id)) ?? null;
}

function withoutCard(zones, id) {
    return Object.fromEntries(Object.entries(zones).map(([zone, ids]) => [zone, ids.filter(item => item !== id)]));
}

function zoneName(to, labels) {
    if (to === 'library') return labels.library;
    const destination = DESTINATIONS.find(entry => entry.to === to);
    return destination ? labels[destination.label] : to;
}

/** How many cards an operation takes: `'all'`, or a whole number from 1 to the zone's size. */
function operationCount(count, size) {
    if (count === 'all') return size;
    const number = Math.floor(Number(count));
    return Number.isFinite(number) ? Math.max(0, Math.min(size, number)) : 0;
}

/**
 * Moves cards from one zone to another in one action: the top of the library
 * (mill, exile, draw, to the bottom), or the newest cards of any other zone;
 * `libraryShuffle` shuffles them into the library. One log line names them.
 */
function zoneMove(state, from, to, count, labels) {
    if (!ZONE_SOURCES.includes(from) || !ZONE_TARGETS.includes(to) || from === to) return state;
    if (from === 'library' && ['libraryTop', 'libraryShuffle'].includes(to)) return state;
    const pile = state.zones[from];
    const taken = operationCount(count, pile.length);
    if (!taken) return state;
    const ids = from === 'library' ? pile.slice(0, taken) : pile.slice(pile.length - taken);
    const names = ids.map(id => state.cards[id]?.name).filter(Boolean).join(', ');
    if (to === 'libraryShuffle') {
        const rest = { ...state.zones, [from]: pile.filter(id => !ids.includes(id)) };
        const [library, rng] = shuffled([...rest.library, ...ids], state.rng);
        return log({ ...state, rng, zones: { ...rest, library } },
            fill(labels.logShuffleIn, { count: ids.length, from: zoneName(from, labels) }));
    }
    // To the top, the last one moved lands on top: move them in reverse to keep their order.
    const order = to === 'libraryTop' ? [...ids].reverse() : ids;
    const moved = order.reduce((current, id) => moveCard(current, id, to, labels, true), state);
    return log(moved, fill(labels.logZoneMove, { count: ids.length, from: zoneName(from, labels), zone: zoneName(to, labels), names }));
}

/** The untap-and-draw of a new turn; `line` is the log template. */
function takeTurn(state, labels, line) {
    if (!state.kept) return state;
    const resolved = state.zones.stack.length
        ? { ...state, zones: { ...state.zones, stack: [], graveyard: [...state.zones.graveyard, ...state.zones.stack] } }
        : state;
    const untapped = untapAll(resolved);
    const turn = state.turn + 1;
    const drawn = untapped.zones.library.length ? drawCards(untapped, 1) : untapped;
    return log({ ...drawn, turn }, untapped.zones.library.length ? fill(line, { turn }) : labels.logEmpty);
}

function moveCard(state, id, to, labels, quiet = false) {
    const from = pixiSandboxZoneOf(state, id);
    const card = state.cards[id];
    if (!from || !card || (!ZONES.includes(to) && to !== 'libraryTop' && to !== 'libraryBottom') || to === 'library') return state;
    const zones = withoutCard(state.zones, id);
    // A token that leaves the battlefield stops existing.
    if (card.token && to !== 'battlefield') {
        const { [id]: _gone, ...cards } = state.cards;
        return log({ ...state, cards, zones }, fill(labels.logTokenGone, { name: card.name }));
    }
    const leavingPlay = from === 'battlefield' && to !== 'battlefield';
    const cards = leavingPlay ? { ...state.cards, [id]: { ...card, tapped: false, plusOne: 0, counters: 0 } } : state.cards;
    if (to === 'libraryTop') zones.library = [id, ...zones.library];
    else if (to === 'libraryBottom') zones.library = [...zones.library, id];
    else zones[to] = [...zones[to], id];
    // Playing and resolving say so themselves: one line per action.
    if (quiet) return { ...state, cards, zones };
    return log({ ...state, cards, zones }, fill(labels.logMove, { name: card.name, zone: zoneName(to, labels) }));
}

function updateCard(state, id, change) {
    const card = state.cards[id];
    return card ? { ...state, cards: { ...state.cards, [id]: change(card) } } : state;
}

function untapAll(state) {
    return {
        ...state,
        cards: Object.fromEntries(Object.entries(state.cards).map(([id, card]) => [id, card.tapped ? { ...card, tapped: false } : card])),
    };
}

function addTokens(state, sources, labels, line) {
    const ids = sources.map((_, index) => `t${state.nextToken + index}`);
    const made = Object.fromEntries(ids.map((id, index) => [id, newCard(id, sources[index], 'main', true)]));
    return log({
        ...state,
        nextToken: state.nextToken + ids.length,
        cards: { ...state.cards, ...made },
        zones: { ...state.zones, battlefield: [...state.zones.battlefield, ...ids] },
    }, line);
}

/**
 * Applies one action to a sandbox game and returns the new state. An action
 * that means nothing where the card stands returns the state unchanged.
 */
export function pixiSandboxGameReduce(state, action, labels = defaultPixiSandboxGameLabels) {
    const next = reduceAction(state, action, labels);
    return next === state ? state : withSuggestions(state, next);
}

/**
 * Triggers are not rules: a card that arrives where its effects apply (a spell
 * on the stack, a permanent with an "enters" effect) only gets its effects
 * suggested on the bar, one click each. A new turn or a restart clears them.
 */
function withSuggestions(previous, next) {
    const kept = next.turn === previous.turn && next.log.length >= previous.log.length && next.kept === previous.kept;
    const suggestions = (kept ? next.suggestions ?? [] : [])
        .filter(entry => next.cards[entry.cardId]?.effects?.[entry.index]);
    for (const [zone, when] of Object.entries(SUGGESTED_ON)) {
        for (const id of next.zones[zone]) {
            if (previous.zones[zone].includes(id)) continue;
            (next.cards[id]?.effects ?? []).forEach((effect, index) => {
                if (effect.when === when) suggestions.push({ cardId: id, index });
            });
        }
    }
    return { ...next, suggestions };
}

function reduceAction(state, action, labels) {
    switch (action?.type) {
    case 'restart': {
        const deck = Object.values(state.cards).filter(card => !card.token);
        const main = deck.filter(card => card.origin === 'main');
        const [library, rng] = shuffled(main.map(card => card.id).sort(), Number(action.seed) | 0);
        const cards = Object.fromEntries(deck.map(card => [card.id, { ...card, tapped: false, plusOne: 0, counters: 0 }]));
        const fresh = {
            ...state,
            rng,
            cards,
            zones: { ...emptyZones(), library, ...homeZones(deck) },
            mulligans: 0,
            toBottom: 0,
            kept: false,
            turn: 0,
            life: PIXI_SANDBOX_STARTING_LIFE,
            nextToken: 1,
            suggestions: [],
            log: [],
        };
        return log(drawCards(fresh, PIXI_SANDBOX_OPENING_HAND), labels.logRestart);
    }
    case 'shuffle': {
        const [library, rng] = shuffled(state.zones.library, state.rng);
        return log({ ...state, rng, zones: { ...state.zones, library } }, labels.logShuffle);
    }
    case 'draw':
        return state.zones.library.length ? log(drawCards(state, 1), labels.logDraw) : log(state, labels.logEmpty);
    case 'mulligan': {
        if (state.kept || state.mulligans >= PIXI_SANDBOX_OPENING_HAND) return state;
        const [library, rng] = shuffled([...state.zones.library, ...state.zones.hand], state.rng);
        const mulligans = state.mulligans + 1;
        const next = drawCards({
            ...state,
            rng,
            zones: { ...state.zones, library, hand: [] },
            mulligans,
            toBottom: Math.min(mulligans, PIXI_SANDBOX_OPENING_HAND),
        }, PIXI_SANDBOX_OPENING_HAND);
        return log(next, fill(labels.logMulligan, { count: Math.max(0, PIXI_SANDBOX_OPENING_HAND - mulligans) }));
    }
    case 'bottom':
        if (state.toBottom <= 0 || !state.zones.hand.includes(action.id)) return state;
        return { ...moveCard(state, action.id, 'libraryBottom', labels), toBottom: state.toBottom - 1 };
    case 'keep':
        if (state.kept || state.toBottom > 0) return state;
        return log({ ...state, kept: true, turn: 1 }, fill(labels.logKeep, { count: state.zones.hand.length }));
    case 'move':
        return moveCard(state, action.id, action.to, labels);
    case 'tap':
        return pixiSandboxZoneOf(state, action.id) === 'battlefield'
            ? updateCard(state, action.id, card => ({ ...card, tapped: !card.tapped }))
            : state;
    case 'untapAll':
        return untapAll(state);
    case 'nextTurn':
        return takeTurn(state, labels, labels.logTurn);
    // In a goldfish an extra turn plays like the next one; the log says which it was.
    case 'extraTurn':
        return takeTurn(state, labels, labels.logExtraTurn);
    case 'zoneMove':
        return zoneMove(state, action.from, action.to, action.count, labels);
    case 'look': {
        const taken = operationCount(action.count, state.zones.library.length);
        if (!taken) return state;
        const names = state.zones.library.slice(0, taken).map(id => state.cards[id].name).join(', ');
        return log(state, fill(labels.logLook, { count: taken, names }));
    }
    case 'play': {
        const card = state.cards[action.id];
        const from = pixiSandboxZoneOf(state, action.id);
        if (!card || !from || !PLAYABLE_FROM.has(from)) return state;
        if (pixiSandboxIsSpell(card.typeLine)) {
            return log(moveCard(state, action.id, 'stack', labels, true), fill(labels.logCast, { name: card.name }));
        }
        return log(moveCard(state, action.id, 'battlefield', labels, true), fill(labels.logPlay, { name: card.name }));
    }
    case 'resolve': {
        const id = action.id ?? state.zones.stack.at(-1);
        if (!id || !state.zones.stack.includes(id)) return state;
        return log(moveCard(state, id, 'graveyard', labels, true), fill(labels.logResolve, { name: state.cards[id].name }));
    }
    // A token by name (a card's effect): the deck's printing when it has one.
    case 'tokenNamed': {
        const name = text(action.name);
        if (!name) return state;
        const choice = state.tokenChoices.find(entry => entry.name.toLowerCase() === name.toLowerCase()) ??
            { name, typeLine: 'Token', imageUrl: '', power: null, toughness: null };
        const count = Math.max(1, Math.min(MAX_EFFECT_COUNT, Math.floor(Number(action.count)) || 1));
        const line = fill(labels.logToken, { name: count > 1 ? `${count} × ${choice.name}` : choice.name });
        return addTokens(state, Array.from({ length: count }, () => choice), labels, line);
    }
    // A card's effect, through the one table of effect actions.
    case 'effect': {
        const effect = state.cards[action.id]?.effects?.[action.index];
        if (!effect) return state;
        const used = { ...state, suggestions: (state.suggestions ?? []).filter(entry => entry.cardId !== action.id || entry.index !== action.index) };
        return reduceAction(used, EFFECT_ACTIONS[effect.op].action(effect), labels);
    }
    case 'dismiss':
        return { ...state, suggestions: [] };
    case 'token': {
        const choice = state.tokenChoices[action.index];
        return choice ? addTokens(state, [choice], labels, fill(labels.logToken, { name: choice.name })) : state;
    }
    case 'copyToken': {
        const source = state.cards[action.id];
        if (!source) return state;
        return addTokens(state, [source], labels, fill(labels.logTokenCopy, { name: source.name }));
    }
    case 'counter': {
        if (pixiSandboxZoneOf(state, action.id) !== 'battlefield' || !['plusOne', 'counters'].includes(action.kind)) return state;
        const delta = Number(action.delta) || 0;
        return updateCard(state, action.id, card => ({ ...card, [action.kind]: Math.max(0, card[action.kind] + delta) }));
    }
    case 'tutor': {
        if (pixiSandboxZoneOf(state, action.id) !== 'library') return state;
        const card = state.cards[action.id];
        const rest = state.zones.library.filter(id => id !== action.id);
        const [library, rng] = shuffled(rest, state.rng);
        return log({
            ...state,
            rng,
            zones: { ...state.zones, library, hand: [...state.zones.hand, action.id] },
        }, fill(labels.logTutor, { name: card.name }));
    }
    case 'life':
        return { ...state, life: state.life + (Number(action.delta) || 0) };
    default:
        return state;
    }
}

/** The menu of a card where it stands: what the player may do with it. */
export function pixiSandboxGameCardMenu(state, card, zone, labels = defaultPixiSandboxGameLabels) {
    if (zone === 'hand' && state.toBottom > 0) return [{ id: 'bottom', label: labels.bottom, primary: true }];
    const items = (card.effects ?? []).flatMap((effect, index) => (EFFECTS_BY_ZONE[zone]?.includes(effect.when)
        ? [{ id: `effect:${index}`, label: pixiSandboxEffectLabel(effect, labels), primary: true }]
        : []));
    if (zone === 'library') items.push({ id: 'tutor', label: labels.takeIt, primary: true });
    else if (PLAYABLE_FROM.has(zone)) items.push({ id: 'play', label: labels.play, primary: true, shortcut: 'P' });
    if (zone === 'stack') items.push({ id: 'resolve', label: labels.resolve, primary: true });
    if (zone === 'battlefield') {
        items.push(
            { id: 'tap', label: card.tapped ? labels.untap : labels.tap, primary: true, shortcut: 'T' },
            { id: 'plus-one:add', label: labels.addPlusOne },
            { id: 'plus-one:remove', label: labels.removePlusOne, disabled: card.plusOne <= 0 },
            { id: 'counter:add', label: labels.addCounter },
            { id: 'counter:remove', label: labels.removeCounter, disabled: card.counters <= 0 },
        );
    }
    for (const move of DESTINATIONS) {
        if (move.to === zone) continue;
        items.push({ id: `move:${move.to}`, label: labels[move.label], shortcut: move.shortcut });
    }
    if (zone === 'battlefield' || zone === 'hand') items.push({ id: 'copy-token', label: labels.tokenCopy });
    return items;
}

/**
 * The menu of a whole zone (the pile's menu in the zone viewer): one generic
 * operation per source and destination, `zone:<from>:<to>`. A `counted` entry
 * takes the number the player sets ({count} in its label); the others take
 * every card of the zone.
 */
export function pixiSandboxGameZoneMenu(state, zone, labels = defaultPixiSandboxGameLabels) {
    const size = state.zones[zone]?.length ?? 0;
    if (!ZONE_SOURCES.includes(zone) || !size) return [];
    if (zone === 'library') {
        return [
            ...LIBRARY_OPERATIONS.map(operation => ({
                id: `zone:library:${operation.to}`,
                label: labels[operation.label],
                counted: true,
            })),
            { id: 'zone:library:shuffle', label: labels.zoneShuffle },
        ];
    }
    return PILE_TARGETS.filter(to => to !== zone).map(to => ({
        id: `zone:${zone}:${to}`,
        label: to === 'libraryShuffle' ? labels.zoneShuffleIn : fill(labels.zoneAllTo, { zone: zoneName(to, labels) }),
    }));
}

/** The table's action bar: the opening hand first, then the turn's actions. */
export function pixiSandboxGameActions(state, labels = defaultPixiSandboxGameLabels) {
    const actions = state.kept
        ? [
            { id: 'next-turn', label: labels.nextTurn, primary: true, shortcut: 'N' },
            { id: 'extra-turn', label: labels.extraTurn, shortcut: 'X' },
            { id: 'draw', label: labels.draw, shortcut: 'D' },
            { id: 'untap-all', label: labels.untapAll, shortcut: 'U' },
        ]
        : [
            {
                id: 'keep',
                label: state.toBottom > 0
                    ? fill(labels.putOnBottom, { count: state.toBottom })
                    : fill(labels.keep, { count: state.zones.hand.length }),
                primary: true,
                disabled: state.toBottom > 0,
            },
            { id: 'mulligan', label: labels.mulligan, disabled: state.mulligans >= PIXI_SANDBOX_OPENING_HAND },
        ];
    // At most four on the bar, the oldest first; the card menus keep every effect.
    const suggestions = (state.suggestions ?? []).filter(entry => state.cards[entry.cardId]?.effects?.[entry.index]).slice(0, 4);
    if (suggestions.length) {
        actions.unshift(
            ...suggestions.map(({ cardId, index }) => ({
                id: `suggest:${cardId}:${index}`,
                label: fill(labels.suggestion, {
                    card: state.cards[cardId].name,
                    effect: pixiSandboxEffectLabel(state.cards[cardId].effects[index], labels),
                }),
                suggested: true,
            })),
            { id: 'dismiss', label: labels.dismiss },
        );
    }
    if (state.zones.stack.length) actions.push({ id: 'resolve', label: labels.resolveTop, shortcut: 'O' });
    actions.push({ id: 'shuffle', label: labels.shuffle, shortcut: 'S' });
    if (state.tokenChoices.length) {
        actions.push({
            id: 'tokens',
            label: labels.tokens,
            items: state.tokenChoices.map((choice, index) => {
                const stats = choice.power != null && choice.toughness != null ? ` ${choice.power}/${choice.toughness}` : '';
                return { id: `token:${index}`, label: `${choice.name}${stats}` };
            }),
        });
    }
    actions.push(
        { id: 'life:-1', label: labels.lifeDown },
        { id: 'life:+1', label: labels.lifeUp },
        { id: 'restart', label: labels.restart, shortcut: 'R' },
    );
    return actions;
}

function sceneCard(state, id, zone, labels) {
    const card = state.cards[id];
    const counters = {};
    if (card.plusOne > 0) counters['+1/+1'] = card.plusOne;
    if (card.counters > 0) counters.charge = card.counters;
    const kind = zone === 'hand' ? 'hand' : zone === 'battlefield' ? pixiSandboxRow(card) : 'zone';
    const raw = { id, name: card.name, token: card.token, typeLine: card.typeLine };
    if (card.power != null) Object.assign(raw, { power: card.power, toughness: card.toughness });
    return {
        actionable: true,
        counters,
        faceDown: false,
        id,
        imageUrl: card.imageUrl,
        kind,
        knownToViewer: true,
        menu: pixiSandboxGameCardMenu(state, card, zone, labels),
        name: card.name,
        raw,
        sourceZone: zone,
        tapped: card.tapped,
        targetable: false,
        token: card.token,
        typeLine: card.typeLine,
    };
}

const TABLE_ZONES = [
    { id: 'library', zone: 'library' },
    { id: 'graveyard', zone: 'graveyard' },
    { id: 'exile', zone: 'exile' },
    { id: 'commandZone', zone: 'command' },
    { id: 'sideboard', zone: 'sideboard' },
];

/** The scene `PixiGame` draws for a sandbox game: one local player and the action bar. */
export function pixiSandboxGameScene(state, labels = defaultPixiSandboxGameLabels) {
    const ids = zone => state.zones[zone].filter(id => state.cards[id]);
    const hand = ids('hand').map(id => sceneCard(state, id, 'hand', labels));
    const status = state.kept
        ? fill(labels.statusTurn, { turn: state.turn })
        : state.toBottom > 0 ? fill(labels.statusBottom, { count: state.toBottom }) : labels.statusOpening;
    return {
        combat: [],
        controls: {
            canAdvance: false,
            canPassPriority: false,
            canPassStack: false,
            showPassPriority: false,
            showPassStack: false,
        },
        log: state.log.slice(-30).map((line, index) => ({ id: `log-${index}`, text: line })),
        phase: 'main1',
        players: [{
            active: true,
            battlefield: ids('battlefield').map(id => sceneCard(state, id, 'battlefield', labels)),
            commanderDamage: [],
            hand,
            handCount: hand.length,
            id: 'sandbox',
            life: state.life,
            local: true,
            mana: [],
            name: state.name,
            priority: false,
            targetable: false,
            zones: TABLE_ZONES.map(({ id, zone }) => ({
                cards: ids(zone).map(cardId => sceneCard(state, cardId, zone, labels)),
                count: state.zones[zone].length,
                id,
                menu: pixiSandboxGameZoneMenu(state, zone, labels),
                // The library reads from its top; the other piles newest first.
                ...(zone === 'library' ? { order: 'top-first' } : {}),
            })),
        }],
        sandbox: { actions: pixiSandboxGameActions(state, labels), notice: labels.notice },
        stack: ids('stack').map(id => {
            const card = sceneCard(state, id, 'stack', labels);
            return { card, detail: card.typeLine, id, imageUrl: card.imageUrl, name: card.name, raw: card.raw, targetable: false, type: 'spell' };
        }),
        status,
        subtitle: labels.subtitle,
        turn: { number: state.turn },
        viewMode: 'player',
    };
}

/**
 * The action for what the player chose on the table: a bar action
 * (`{ kind: 'action', actionId }`), a card menu choice
 * (`{ kind: 'card-action', actionId, cardId }`) or a double-click
 * (`{ kind: 'card-double-click', cardId }`). Null when it means nothing where
 * the card stands. `seed` gives a restart its new shuffle.
 */
export function pixiSandboxGameAction(state, event, seed = () => Math.floor(Math.random() * 2 ** 31)) {
    if (event?.kind === 'action') {
        const [verb, argument] = String(event.actionId ?? '').split(':');
        const bar = {
            keep: () => ({ type: 'keep' }),
            mulligan: () => ({ type: 'mulligan' }),
            'next-turn': () => ({ type: 'nextTurn' }),
            'extra-turn': () => ({ type: 'extraTurn' }),
            draw: () => ({ type: 'draw' }),
            'untap-all': () => ({ type: 'untapAll' }),
            resolve: () => ({ type: 'resolve' }),
            shuffle: () => ({ type: 'shuffle' }),
            life: () => ({ type: 'life', delta: argument === '-1' ? -1 : 1 }),
            restart: () => ({ type: 'restart', seed: seed() }),
            token: () => (/^\d+$/u.test(argument ?? '') ? { type: 'token', index: Number(argument) } : null),
            dismiss: () => ({ type: 'dismiss' }),
            // `suggest:<cardId>:<index>`: only a suggestion still on the bar.
            suggest: () => {
                const [, cardId, index] = String(event.actionId).split(':');
                const offered = (state.suggestions ?? []).some(entry => entry.cardId === cardId && entry.index === Number(index));
                return offered ? { type: 'effect', id: cardId, index: Number(index) } : null;
            },
        };
        return Object.hasOwn(bar, verb) ? bar[verb]() : null;
    }
    if (event?.kind === 'zone-action') {
        // Only what the zone's menu offers now: `zone:<from>:<to>`.
        const [, from, to] = String(event.actionId ?? '').split(':');
        const offered = pixiSandboxGameZoneMenu(state, from).find(item => item.id === event.actionId);
        if (!offered) return null;
        const count = offered.counted ? event.count : 'all';
        if (to === 'shuffle') return { type: 'shuffle' };
        if (to === 'look') return { type: 'look', count };
        return { type: 'zoneMove', from, to, count };
    }
    const id = String(event?.cardId ?? '');
    const zone = pixiSandboxZoneOf(state, id);
    if (!zone || !state.cards[id]) return null;
    if (event.kind === 'card-double-click') {
        if (zone === 'hand' && state.toBottom > 0) return { type: 'bottom', id };
        if (zone === 'battlefield') return { type: 'tap', id };
        if (zone === 'stack') return { type: 'resolve', id };
        if (zone === 'library') return { type: 'tutor', id };
        return PLAYABLE_FROM.has(zone) ? { type: 'play', id } : null;
    }
    if (event.kind !== 'card-action') return null;
    // Only what the card's menu offers where it stands now.
    const offered = pixiSandboxGameCardMenu(state, state.cards[id], zone);
    if (!offered.some(item => item.id === event.actionId && !item.disabled)) return null;
    const [verb, argument] = String(event.actionId).split(':');
    switch (verb) {
    case 'bottom': return { type: 'bottom', id };
    case 'tutor': return { type: 'tutor', id };
    case 'play': return { type: 'play', id };
    case 'resolve': return { type: 'resolve', id };
    case 'tap': return { type: 'tap', id };
    case 'plus-one': return { type: 'counter', id, kind: 'plusOne', delta: argument === 'remove' ? -1 : 1 };
    case 'counter': return { type: 'counter', id, kind: 'counters', delta: argument === 'remove' ? -1 : 1 };
    case 'copy-token': return { type: 'copyToken', id };
    case 'effect': return { type: 'effect', id, index: Number(argument) };
    case 'move': return { type: 'move', id, to: argument };
    default: return null;
    }
}
