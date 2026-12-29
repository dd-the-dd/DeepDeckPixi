/**
 * The passive opponents of a playtest: seats that never act and take what the
 * deck does. Each one has a life total, poison, the damage of each commander,
 * and counts for its library, hand and graveyard (its cards are not known).
 * Its only turn is the rules': it draws one card, then discards down to seven.
 * One that must draw from an empty library loses then, not before.
 *
 * Pure functions on the sandbox game's state (PixiSandboxGame.mjs):
 * `opponentSetting` (null: the host asked for none, and nothing here shows),
 * `opponents`, `tally` (what happened, turn by turn) and `opponentPanel`.
 */
export const PIXI_SANDBOX_MAX_OPPONENTS = 3;
export const PIXI_SANDBOX_MAX_LIFE = 999;
const MAX_LIBRARY = 250;
const MAX_AMOUNT = 9999;
const HAND_SIZE = 7;
const LETHAL_POISON = 10;
/** What a player's click can do to an opponent with a number. */
export const PIXI_SANDBOX_OPPONENT_ACTS = Object.freeze(['damage', 'mill', 'draw', 'discard']);

export const pixiSandboxOpponentLabels = Object.freeze({
    opponent: 'Opponent',
    opponentNumbered: 'Opponent {number}',
    opponentsButton: 'Opponents',
    attack: 'Attack',
    attackFor: 'Attack for {count}',
    attackFoeFor: 'Attack {foe} for {count}',
    attackChoose: 'Attack…',
    poison: 'Poison',
    foeLost: 'Dead on turn {turn}: {reason}',
    foeLibraryEmpty: 'Library empty: dies on its next draw',
    lostLife: 'life',
    lostPoison: 'poison',
    lostCommander: 'commander damage',
    lostLibrary: 'milled out',
    whoOpponent: 'Opponent: {effect}',
    whoOpponents: 'Each opponent: {effect}',
    pickFoe: '{card}: which player? ({effect})',
    pickFoeSelf: 'You',
    logFoeDamage: '{name}: {count} damage to {foe}, {life} life left.',
    logFoeLife: '{name}: {foe} loses {count} life, {life} left.',
    logFoeByHand: '{foe}: {count} damage, {life} life left.',
    logFoeMill: '{foe} mills {count}, {library} left in library.',
    logFoeDraw: '{foe} draws {count}, {library} left in library.',
    logFoeDiscard: '{foe} discards {count}, {hand} left in hand.',
    logNoFoe: '{name}: an opponent, {effect}.',
    logFoeTurn: 'The opponents drew a card.',
    logFoeLost: '{foe} dies on turn {turn}: {reason}.',
    logFoeBack: '{foe} is back in the game.',
    logAttack: 'Attacked {foe} with {names}: {count} damage, {life} life left.',
    logAttackPoison: '{foe}: {count} poison.',
});

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/gu, (match, key) => (key in values ? String(values[key]) : match));
const say = (state, line) => ({ ...state, log: [...state.log.slice(-49), line] });
const whole = (value, max = MAX_AMOUNT) => Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));

/**
 * What the host asks for: `{ count, life, library, commanderDamage }`, checked. `library` is the size of
 * an opponent's deck; `commanderDamage` what one commander must deal (0: the format has no such rule).
 */
export function pixiSandboxOpponentSetting(given, startingLife) {
    if (!given || typeof given !== 'object') return null;
    return {
        count: whole(given.count, PIXI_SANDBOX_MAX_OPPONENTS),
        life: whole(given.life, PIXI_SANDBOX_MAX_LIFE) || startingLife,
        library: whole(given.library, MAX_LIBRARY) || 60,
        commanderDamage: whole(given.commanderDamage, PIXI_SANDBOX_MAX_LIFE),
    };
}

const newOpponent = (setting, index) => ({
    id: `foe-${index + 1}`,
    number: index + 1,
    life: setting.life,
    poison: 0,
    commander: {},
    library: Math.max(0, setting.library - HAND_SIZE),
    hand: Math.min(HAND_SIZE, setting.library),
    graveyard: 0,
    drewEmpty: false,
    lost: null,
});

/** The opponents' part of a game that begins. */
export const pixiSandboxOpponentsStart = setting => ({
    opponentSetting: setting,
    opponents: Array.from({ length: setting?.count ?? 0 }, (_, index) => newOpponent(setting, index)),
    tally: {},
    opponentPanel: null,
});

export const pixiSandboxFoeName = (state, foe, labels) => (state.opponents.length > 1 ? fill(labels.opponentNumbered, { number: foe.number }) : labels.opponent);

/** Adds to a figure of this turn; nothing is counted before the opening hand is kept. */
export function pixiSandboxCount(state, figure, count) {
    if (!state.opponentSetting || !state.kept || !count) return state;
    const turn = state.tally[state.turn] ?? {};
    return { ...state, tally: { ...state.tally, [state.turn]: { ...turn, [figure]: (turn[figure] ?? 0) + count } } };
}

/** Who can still be aimed at; once all are dead, all of them, so the deck can go on. */
export function pixiSandboxFoes(state) {
    const living = state.opponents.filter(foe => !foe.lost);
    return living.length ? living : state.opponents;
}

function reasonLost(state, foe) {
    const lethal = state.opponentSetting.commanderDamage;
    if (foe.life <= 0) return 'life';
    if (foe.poison >= LETHAL_POISON) return 'poison';
    if (lethal && Object.values(foe.commander).some(count => count >= lethal)) return 'commander';
    return foe.drewEmpty ? 'library' : null;
}

export const pixiSandboxLostReason = (reason, labels) => labels[`lost${reason[0].toUpperCase()}${reason.slice(1)}`];

/** Changes the opponents `ids`, each with its own log line, then says who died, or came back once corrected. */
function changeFoes(state, ids, change, labels, line = null) {
    let next = { ...state, opponents: state.opponents.map(foe => (ids.includes(foe.id) ? change(foe) : foe)) };
    if (line) for (const foe of next.opponents.filter(entry => ids.includes(entry.id))) next = say(next, line(foe, pixiSandboxFoeName(next, foe, labels)));
    for (const foe of next.opponents) {
        const reason = reasonLost(next, foe);
        if (Boolean(reason) === Boolean(foe.lost)) continue;
        const lost = reason ? { reason, turn: Math.max(1, next.turn) } : null;
        const name = pixiSandboxFoeName(next, foe, labels);
        next = say({ ...next, opponents: next.opponents.map(entry => (entry === foe ? { ...foe, lost } : entry)) },
            lost ? fill(labels.logFoeLost, { foe: name, turn: lost.turn, reason: pixiSandboxLostReason(reason, labels) }) : fill(labels.logFoeBack, { foe: name }));
    }
    return next;
}

/** Damage, or life lost (`by`: `life`), from the card `name`, or by the player's own hand without one. */
export function pixiSandboxHitFoes(state, ids, { by = 'damage', count, name = '' }, labels) {
    const amount = whole(count);
    const line = name ? (by === 'life' ? labels.logFoeLife : labels.logFoeDamage) : labels.logFoeByHand;
    return changeFoes(pixiSandboxCount(state, 'damage', amount * ids.length), ids, foe => ({ ...foe, life: foe.life - amount }), labels,
        (foe, who) => fill(line, { name, count: amount, foe: who, life: foe.life }));
}

/** The top cards of a library nobody knows, into the graveyard: only their number. */
export function pixiSandboxMillFoes(state, ids, count, labels) {
    const milled = Object.fromEntries(state.opponents.map(foe => [foe.id, Math.min(whole(count), foe.library)]));
    const counted = pixiSandboxCount(state, 'milled', ids.reduce((sum, id) => sum + (milled[id] ?? 0), 0));
    return changeFoes(counted, ids, foe => ({ ...foe, library: foe.library - milled[foe.id], graveyard: foe.graveyard + milled[foe.id] }), labels,
        (foe, who) => fill(labels.logFoeMill, { foe: who, count: milled[foe.id], library: foe.library }));
}

const draws = count => foe => {
    const drawn = Math.min(whole(count), foe.library);
    return { ...foe, library: foe.library - drawn, hand: foe.hand + drawn, drewEmpty: foe.drewEmpty || drawn < whole(count) };
};

export const pixiSandboxDrawFoes = (state, ids, count, labels) => changeFoes(state, ids, draws(count), labels,
    (foe, who) => fill(labels.logFoeDraw, { foe: who, count: whole(count), library: foe.library }));

const discards = count => foe => {
    const gone = Math.min(whole(count), foe.hand);
    return { ...foe, hand: foe.hand - gone, graveyard: foe.graveyard + gone };
};

export const pixiSandboxDiscardFoes = (state, ids, count, labels) => changeFoes(state, ids, discards(count), labels,
    (foe, who) => fill(labels.logFoeDiscard, { foe: who, count: whole(count), hand: foe.hand }));

/** The opponents' turn, between two of the player's: a draw, and no more than seven cards kept. */
export function pixiSandboxFoesTurn(state, labels) {
    const ids = state.opponents.filter(foe => !foe.lost).map(foe => foe.id);
    if (!ids.length) return state;
    return changeFoes(say(state, labels.logFoeTurn), ids, foe => {
        const drawn = draws(1)(foe);
        return discards(Math.max(0, drawn.hand - HAND_SIZE))(drawn);
    }, labels);
}

/** One step up or down on a seat, by the player: life lost that way is damage, a library count is only corrected. */
function correct(state, { id, key, delta, card }, labels) {
    const foe = state.opponents.find(entry => entry.id === id);
    const step = delta < 0 ? -1 : 1;
    if (!foe) return state;
    if (key === 'life') return changeFoes(pixiSandboxCount(state, 'damage', -step), [id], entry => ({ ...entry, life: entry.life + step }), labels);
    if (key === 'commander') {
        const amount = (foe.commander[card] ?? 0) + step;
        if (amount < 0 || state.cards[card]?.origin !== 'command') return state;
        // Commander damage is damage: the life goes with it.
        return changeFoes(pixiSandboxCount(state, 'damage', step), [id],
            entry => ({ ...entry, life: entry.life - step, commander: { ...entry.commander, [card]: amount } }), labels);
    }
    if (!['poison', 'library', 'hand', 'graveyard'].includes(key) || foe[key] + step < 0) return state;
    return changeFoes(state, [id], entry => ({ ...entry, [key]: entry[key] + step, ...(key === 'library' && step > 0 ? { drewEmpty: false } : {}) }), labels);
}

/** Another number of opponents or another life total, at once: what the seats already took stays taken. */
function changeSetting(state, { count, life }, labels) {
    const before = state.opponentSetting;
    const setting = pixiSandboxOpponentSetting({ ...before, count: count ?? before.count, life: life ?? before.life }, before.life);
    if (setting.count === before.count && setting.life === before.life) return state;
    const kept = state.opponents.slice(0, setting.count).map(foe => ({ ...foe, life: foe.life + setting.life - before.life }));
    const added = Array.from({ length: setting.count - kept.length }, (_, index) => newOpponent(setting, kept.length + index));
    return changeFoes({ ...state, opponentSetting: setting, opponents: [...kept, ...added] }, [], foe => foe, labels);
}

const number = value => (/^-?\d+$/u.test(String(value ?? '').trim()) ? Number(value) : null);
// A keyword of a card's rules text: it opens a line, alone or among other keywords.
const keyword = (card, word) => new RegExp(`^\\s*(?:[a-z][a-z ]*(?: \\d+)?, )*${word}\\b`, 'imu').exec(card.oracleText ?? '');
const isCreature = card => /\bCreature\b/u.test(String(card.typeLine ?? '').split('//')[0]) || (card.token && number(card.power) !== null);

/** The untapped creatures in play, with the damage each one deals now: null when its power is not a number. */
export function pixiSandboxAttackers(state) {
    if (!state.kept || !state.opponents.length) return [];
    return state.zones.battlefield.map(id => state.cards[id]).filter(card => card && !card.tapped && isCreature(card)).map(card => {
        const power = number(card.power);
        const sick = card.arrivedTurn === state.turn && !keyword(card, 'haste');
        return {
            id: card.id,
            name: card.name,
            damage: power === null ? null : Math.max(0, power + card.plusOne) * (keyword(card, 'double strike') ? 2 : 1),
            sick,
            // What the panel proposes; the player decides.
            ready: !sick && !keyword(card, 'defender'),
        };
    });
}

/**
 * Attackers and who each one attacks (`[{ id, foe, damage }]`): nobody blocks, so all the damage is
 * dealt at once. Infect gives poison, toxic adds some, lifelink gains life, and a commander's is counted.
 */
export function pixiSandboxAttack(state, attacks, labels) {
    const able = new Map(pixiSandboxAttackers(state).map(attacker => [attacker.id, attacker]));
    const sent = new Map();
    for (const attack of Array.isArray(attacks) ? attacks : []) {
        if (able.has(attack?.id) && state.opponents.some(foe => foe.id === attack.foe)) {
            sent.set(attack.id, { foe: attack.foe, damage: whole(attack.damage ?? able.get(attack.id).damage) });
        }
    }
    if (!sent.size) return state;
    let next = { ...state, opponentPanel: null };
    const cards = { ...state.cards };
    for (const id of sent.keys()) if (!keyword(cards[id], 'vigilance')) cards[id] = { ...cards[id], tapped: true };
    next.cards = cards;
    for (const { id: foeId } of state.opponents) {
        const mine = [...sent].filter(([, attack]) => attack.foe === foeId).map(([id, attack]) => ({ card: state.cards[id], damage: attack.damage }));
        if (!mine.length) continue;
        const damage = mine.reduce((sum, attack) => sum + attack.damage, 0);
        const infected = mine.filter(({ card }) => keyword(card, 'infect')).reduce((sum, attack) => sum + attack.damage, 0);
        const toxic = mine.filter(attack => attack.damage).reduce((sum, { card }) => sum + (Number(/\btoxic (\d+)/iu.exec(keyword(card, 'toxic \\d+')?.[0] ?? '')?.[1]) || 0), 0);
        const commander = mine.filter(({ card }) => card.origin === 'command');
        next = { ...next, life: next.life + mine.filter(({ card }) => keyword(card, 'lifelink')).reduce((sum, attack) => sum + attack.damage, 0) };
        next = changeFoes(pixiSandboxCount(next, 'damage', damage), [foeId], foe => ({
            ...foe,
            life: foe.life - (damage - infected),
            poison: foe.poison + infected + toxic,
            commander: commander.reduce((sum, attack) => ({ ...sum, [attack.card.id]: (sum[attack.card.id] ?? 0) + attack.damage }), foe.commander),
        }), labels, (foe, who) => [
            fill(labels.logAttack, { foe: who, names: mine.map(({ card }) => card.name).join(', '), count: damage, life: foe.life }),
            ...(infected + toxic ? [fill(labels.logAttackPoison, { foe: who, count: infected + toxic })] : []),
        ].join(' '));
    }
    return next;
}

/** One action on the opponents; the same state when it means nothing. */
export function pixiSandboxOpponentsReduce(state, action, labels) {
    if (!state.opponentSetting) return state;
    const has = id => state.opponents.some(foe => foe.id === id);
    switch (action.verb) {
    case 'open': return ['attack', 'game'].includes(action.panel) || has(action.panel) ? { ...state, opponentPanel: action.panel } : state;
    case 'close': return state.opponentPanel ? { ...state, opponentPanel: null } : state;
    case 'setting': return changeSetting(state, action, labels);
    case 'attack': return pixiSandboxAttack(state, action.attacks, labels);
    case 'change': return state.kept ? correct(state, action, labels) : state;
    case 'act': {
        const count = whole(action.count);
        if (!state.kept || !has(action.id) || !count) return state;
        if (action.act === 'damage') return pixiSandboxHitFoes(state, [action.id], { count }, labels);
        const act = { mill: pixiSandboxMillFoes, draw: pixiSandboxDrawFoes, discard: pixiSandboxDiscardFoes }[action.act];
        return act ? act(state, [action.id], count, labels) : state;
    }
    default: return state;
    }
}

/**
 * Whom a step of an ability is for: null when it is the player's as before, else
 * `{ ids, self }` (opponents, and the player too), or `{ ask, self }` when the player
 * chooses one of `ask`. `aim` is the choice already made for this ability.
 */
export function pixiSandboxAim(state, step, aim = null) {
    const { op, who } = step;
    if (!['hit', 'draw', 'mill', 'discard'].includes(op) || (op !== 'hit' && !who)) return null;
    if (aim === 'self' && who !== 'opponent') return { ids: [], self: true };
    if (!state.opponents.length) return op !== 'hit' && ['opponent', 'targetOpponent'].includes(who) ? { ids: [], self: false } : null;
    const foes = pixiSandboxFoes(state).map(foe => foe.id);
    if (who === 'opponent' || who === 'each') return { ids: foes, self: who === 'each' };
    if (foes.includes(aim)) return { ids: [aim], self: false };
    const self = who === 'target' && op !== 'hit';
    return self || foes.length > 1 ? { ask: foes, self } : { ids: foes, self: false };
}

/** The seats, as the scene's players. */
export function pixiSandboxFoePlayers(state, labels) {
    const asked = state.pending?.op === 'foe' ? state.pending.ids : [];
    return state.opponents.map(foe => {
        const stepper = key => ({ id: key, count: foe[key], disabled: !state.kept });
        return {
            active: false,
            battlefield: [],
            commanderDamage: Object.entries(foe.commander).map(([id, amount]) => ({ amount, commanderId: id, commanderName: state.cards[id]?.name ?? '', ownerId: 'sandbox' })),
            counters: foe.poison ? [{ id: 'poison', label: labels.poison, count: foe.poison }] : [],
            eliminated: Boolean(foe.lost),
            ...(foe.lost ? { eliminatedTurn: foe.lost.turn } : {}),
            hand: [],
            handCount: foe.hand,
            id: foe.id,
            life: foe.life,
            local: false,
            mana: [],
            name: pixiSandboxFoeName(state, foe, labels),
            note: foe.lost
                ? fill(labels.foeLost, { turn: foe.lost.turn, reason: pixiSandboxLostReason(foe.lost.reason, labels) })
                : foe.library ? '' : labels.foeLibraryEmpty,
            // It never acts: no board to draw, and its counts are corrected on the seat.
            passive: true,
            priority: false,
            steppers: [stepper('life'), stepper('library')],
            targetable: asked.includes(foe.id),
            zones: [{ id: 'library', cards: [], count: foe.library }, { id: 'graveyard', cards: [], count: foe.graveyard }],
        };
    });
}

const FIGURES = ['damage', 'milled', 'drawn', 'mana'];

/** What the panels show: the setting, the seats, who can attack, and the figures of this game, turn by turn. */
export function pixiSandboxOpponentsScene(state, labels) {
    if (!state.opponentSetting) return null;
    const { count, life } = state.opponentSetting;
    const row = figures => Object.fromEntries(FIGURES.map(figure => [figure, Math.max(0, figures?.[figure] ?? 0)]));
    const turns = Array.from({ length: state.turn }, (_, index) => ({ turn: index + 1, ...row(state.tally[index + 1]) }));
    const aimed = new Set(pixiSandboxFoes(state).map(foe => foe.id));
    return {
        panel: state.opponentPanel,
        kept: state.kept,
        setting: { count, life },
        attackers: pixiSandboxAttackers(state),
        foes: pixiSandboxFoePlayers(state, labels).map((player, index) => {
            const foe = state.opponents[index];
            return {
                id: foe.id,
                name: player.name,
                note: player.note,
                aimed: aimed.has(foe.id),
                life: foe.life,
                poison: foe.poison,
                library: foe.library,
                hand: foe.hand,
                graveyard: foe.graveyard,
                commanders: Object.values(state.cards).filter(card => card.origin === 'command' && isCreature(card))
                    .map(card => ({ id: card.id, name: card.name, count: foe.commander[card.id] ?? 0 })),
            };
        }),
        turns,
        totals: Object.fromEntries(FIGURES.map(figure => [figure, turns.reduce((sum, turn) => sum + turn[figure], 0)])),
    };
}

const SETTING_KEY = 'deepdeck-pixi.playtest-opponents';
const storage = () => {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
};
const saved = () => {
    try {
        return JSON.parse(storage()?.getItem(SETTING_KEY) ?? '{}') ?? {};
    } catch {
        return {};
    }
};

/** The host's setting with the player's own choice for that format (`given.format`), kept on this device. */
export function loadPixiSandboxOpponents(given) {
    if (!given || typeof given !== 'object') return given;
    const { count, life } = saved()[given.format ?? ''] ?? {};
    return { ...given, ...(Number.isInteger(count) ? { count } : {}), ...(Number.isInteger(life) && life > 0 ? { life } : {}) };
}

export function savePixiSandboxOpponents(format, { count, life }) {
    try {
        storage()?.setItem(SETTING_KEY, JSON.stringify({ ...saved(), [format ?? '']: { count, life } }));
    } catch {
        // Not kept: the format's default comes back next time.
    }
}
