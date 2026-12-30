import { pixiSandboxVerbLabels, pixiSandboxVerbLog, pixiSandboxVerbMine } from './PixiSandboxVerbs.mjs';
import { PIXI_OPENING_HAND, defaultPixiMulliganLabels, pixiMulliganActions, pixiMulliganBottom } from './PixiMulligan.mjs';
import {
    PIXI_SANDBOX_CHOICE_OPS,
    PIXI_SANDBOX_MANA_OPTION,
    PIXI_SANDBOX_MAX_STEP_COUNT,
    PIXI_SANDBOX_SEARCH_DESTINATIONS,
    pixiSandboxAbilities,
    pixiSandboxCardFilter,
    pixiSandboxAbilityLabel,
    pixiSandboxByHand,
    pixiSandboxFillsFilters,
    pixiSandboxOptionLabel,
    pixiSandboxRunAbility,
    pixiSandboxSearchMatches,
    pixiSandboxStepLabel,
    pixiSandboxTokenName,
} from './PixiSandboxAbilities.mjs';
import {
    pixiSandboxCostChange,
    pixiSandboxCostChanges,
    pixiSandboxCostText,
    pixiSandboxManaCost,
    pixiSandboxManaNeeds,
    pixiSandboxMaxX,
    pixiSandboxPay,
} from './PixiSandboxMana.mjs';
import { pixiSandboxEnterAnswers, pixiSandboxEntersTapped } from './PixiSandboxEnter.mjs';
import { PIXI_SANDBOX_MAX_FACES, pixiSandboxFaceUp, pixiSandboxFrontUp } from './PixiSandboxFaces.mjs';
import { pixiNextCopy, pixiStormCopies } from './PixiSandboxStorm.mjs';
import { pixiCreatureTypes, pixiEveryType, pixiFilterOffers, pixiKeptEveryType } from './PixiSandboxFilter.mjs';
import {
    PIXI_SANDBOX_RANDOM_DESTINATIONS,
    PIXI_SANDBOX_RANDOM_ZONES,
    pixiRandomPicked,
    pixiRandomPool,
    pixiRandomRequest,
    pixiTakeAtRandom,
    shuffled,
} from './PixiSandboxRandom.mjs';
import { pixiZoneFilters } from './PixiTableLayout.mjs';
import { PIXI_SANDBOX_FREE, pixiSandboxPlace } from './PixiSandboxFree.mjs';
import {
    pixiSandboxAim,
    pixiSandboxAttackers,
    pixiSandboxCount,
    pixiSandboxDiscardFoes,
    pixiSandboxDrawFoes,
    pixiSandboxFoeName,
    pixiSandboxFoePlayers,
    pixiSandboxFoes,
    pixiSandboxFoesTurn,
    pixiSandboxHitFoes,
    pixiSandboxMillFoes,
    pixiSandboxOpponentLabels,
    pixiSandboxOpponentSetting,
    pixiSandboxOpponentsReduce,
    pixiSandboxOpponentsScene,
    pixiSandboxOpponentsStart,
} from './PixiSandboxOpponents.mjs';

/**
 * The sandbox game: a one-player playtest (a "goldfish") that the table runs by
 * itself, with no engine and no rule. It shuffles a deck, deals an opening hand
 * (London mulligan), draws, and moves cards between the library, the hand, the
 * battlefield, the stack, the graveyard, exile, the command zone and the
 * sideboard, one card or a whole zone at a time (mill, exile the top, look,
 * shuffle a pile back in). Revealed cards wait face up in their own zone
 * (`revealed`) until a choice or "the rest" moves them. It taps and untaps, counts counters, takes extra
 * turns and creates the deck's tokens. Tapping a permanent that makes mana
 * fills the mana pool, casting a card from the hand, the command zone or exile spends
 * from it (a cost the pool cannot pay is only said), and a deck with storm counts
 * the spells cast this turn; both start over each turn. A deck sent with `opponents` faces
 * passive ones, which take what it does (PixiSandboxOpponents.mjs).
 *
 * Everything here is pure: `createPixiSandboxGame` deals, `pixiSandboxGameReduce`
 * applies an action, `pixiSandboxGameScene` draws the state as a sandbox scene
 * for `PixiGame`, and `pixiSandboxGameAction` turns what the player chose on
 * the table back into an action. `PixiSandboxTable.vue` wires them together.
 */

export const PIXI_SANDBOX_OPENING_HAND = PIXI_OPENING_HAND;
export const PIXI_SANDBOX_STARTING_LIFE = 20;
export const PIXI_SANDBOX_MAX_CARDS = 500;
export const PIXI_SANDBOX_MAX_TOKEN_CHOICES = 60;

/** The sandbox's own English text. `{count}`, `{name}` and `{turn}` are filled in. */
export const defaultPixiSandboxGameLabels = Object.freeze({
    notice: 'Sandbox: no rules are enforced.',
    subtitle: 'Playtest · sandbox',
    deckName: 'Playtest',
    statusOpening: 'Opening hand',
    statusBottom: 'Choose {count} to put on the bottom',
    statusTurn: 'Turn {turn}',
    ...defaultPixiMulliganLabels,
    ...pixiSandboxVerbLabels,
    ...pixiSandboxOpponentLabels,
    nextTurn: 'Pass turn',
    extraTurn: 'Extra turn',
    draw: 'Draw',
    untapAll: 'Untap all',
    shuffle: 'Shuffle',
    tokens: 'Tokens',
    lifeDown: 'Life −1',
    lifeUp: 'Life +1',
    restart: 'Restart',
    play: 'Play',
    playFor: 'Play for {mana}',
    takeIt: 'Take it (then shuffle)',
    bottom: 'Put on the bottom',
    resolve: 'Resolve',
    tap: 'Tap',
    tapForMana: 'Tap for {mana}',
    emptyMana: 'Empty the mana pool',
    storm: 'Storm',
    untap: 'Untap',
    addPlusOne: 'Add a +1/+1 counter',
    removePlusOne: 'Remove a +1/+1 counter',
    addCounter: 'Add a counter',
    removeCounter: 'Remove a counter',
    tokenCopy: 'Token copy',
    attachTo: 'Attach to {name}',
    unattach: 'Unattach',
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
    zoneSearch: 'Search',
    zoneAllTo: 'All to {zone}',
    zoneShuffleIn: 'Shuffle all into the library',
    zoneRandom: 'Random…',
    random: 'Random',
    randomDiscard: 'Discard at random',
    randomFrom: '{zone}…',
    logRandom: 'Picked at random from {zone}: {names}.',
    logRandomFilter: 'Picked at random from {zone} ({filter}): {names}.',
    logRandomNothing: 'Random pick from {zone}: no card fits.',
    logRandomFewer: 'Only {count} of {wanted} fit.',
    logRandomDiscard: 'Discarded at random: {names}.',
    logDealt: 'Shuffled {count} cards and drew {drawn}.',
    logRestart: 'Restarted: new shuffle, new opening hand.',
    logShuffle: 'Shuffled the library.',
    logDraw: 'Drew a card.',
    logEmpty: 'The library is empty.',
    logMulligan: 'Mulligan to {count}: drew 7, choose the cards to put on the bottom.',
    logKeep: 'Kept {count} cards. Turn 1.',
    logTurn: 'Turn {turn}: untapped and drew a card.',
    logExtraTurn: 'Extra turn (turn {turn}): untapped and drew a card.',
    logTurnWaits: 'Turn {turn}: untapped.',
    logExtraTurnWaits: 'Extra turn (turn {turn}): untapped.',
    pickDredge: 'Draw a card, or dredge instead?',
    pickDredgeMany: '{count} cards to draw, one at a time: draw, or dredge instead?',
    dredge: 'Dredge {count}: {name}',
    dredgeDraw: 'Draw a card',
    logDredge: 'Dredged {name} instead of drawing.',
    logZoneMove: '{count} from {from} to {zone}: {names}.',
    logShuffleIn: 'Shuffled {count} from {from} into the library.',
    logLook: 'Looked at the top {count}: {names}.',
    logPlay: 'Played {name}.',
    logCast: 'Cast {name}.',
    logPaid: 'Paid {mana}.',
    logUnpaid: 'Played without paying, missing {mana}.',
    logPaidLife: '{mana} left to pay with life.',
    pickX: '{card}: choose X',
    pickXValue: 'X = {count}',
    pickXCancel: 'Cancel',
    pickAmount: '{card}: {effect}. How many?',
    pickAmountValue: 'OK',
    logResolve: '{name} resolved.',
    logMove: '{name} moved to {zone}.',
    toFree: 'Set aside',
    logSetAside: '{name} set aside.',
    logTokenGone: '{name} token left the battlefield.',
    logToken: 'Created a token: {name}.',
    logTokenCopy: 'Created a token copy of {name}.',
    logAttach: '{name} attached to {target}.',
    logUnattach: '{name} unattached.',
    logTutor: 'Searched the library for {name}, then shuffled.',
    logMana: '{name}: tapped for {mana}.',
    effectDraw: 'Draw {count}',
    effectMill: 'Mill {count}',
    effectExileTop: 'Exile the top {count}',
    effectLook: 'Look at the top {count}',
    effectToken: 'Create {name}',
    effectTokens: 'Create {count} {name}',
    makeToken: 'Create {name} (free)',
    logLore: '{name}: lore counter {count}.',
    stepTap: 'Tap',
    stepSacrifice: 'Sacrifice',
    stepLoseLife: 'Lose {count}',
    stepDiscard: 'Discard {count}',
    stepSearch: 'Search',
    playThen: 'Play: {effect}',
    suggestion: '{card}: {effect}',
    dismiss: 'Dismiss',
    logTapped: '{name}: tapped.',
    logLifeLost: 'Lost {count} life.',
    logDiscarded: 'Discarded {name}.',
    logSearched: 'Searched the library: {name} to {zone}.',
    logSearchedNothing: 'Searched the library: nothing chosen.',
    logByHand: '{name}: the rest is done by hand.',
    pickSearch: '{card}: search the library',
    pickDiscard: '{card}: discard {count}',
    pickStop: 'Stop here',
    revealed: 'Revealed',
    effectReveal: 'Reveal the top {count}',
    stepChoose: 'Choose {count}',
    stepMayChoose: 'You may choose {count}',
    stepRest: 'The rest',
    stepPick: '{count} to {zone}',
    stepMayPick: 'You may: {count} to {zone}',
    stepScry: 'Scry {count}',
    stepSurveil: 'Surveil {count}',
    stepShuffle: 'Shuffle',
    stepMay: 'You may: {effect}',
    stepEntryDiscard: 'Discard a card or lose it',
    logRevealed: 'Revealed the top {count}: {names}.',
    logChose: 'Chose {name}: to {zone}.',
    logChoseNothing: '{name}: chose nothing.',
    pickChoose: '{card}: choose {count} for {zone}',
    pickSkip: 'Choose none',
    pickEnough: 'That is all',
    pickFrom: '{card}: choose {count} from {from} for {zone}',
    pickHighest: 'The first one you pick is the highest in the library.',
    pickSoFar: 'So far, from the top: {names}.',
    pickKinds: 'One card of each, as many as you want: {kinds}.',
    pickOrder: '{card}: pick the cards in order for {zone}',
    pickOrderKeep: 'Keep this order',
    pickOrderAny: 'Any order',
    pickSort: '{card}: where does each card go?',
    pickSortKeep: 'Keep the rest on top',
    pickConfirm: '{card}: {effect}?',
    pickYes: 'Yes: {effect}',
    pickNo: 'No',
    logOrdered: '{name}: {zone}, from the top down: {names}.',
    logDeclined: '{name}: chose not to: {effect}.',
    pickEntry: '{card}: discard a fitting card, or it goes to the graveyard',
    entryDecline: 'Graveyard instead',
    logEntryPaid: '{name}: discarded {card}, it enters.',
    logEntryDeclined: '{name}: not paid, put into the graveyard.',
    manualTitle: '{card}: by hand',
    manualDone: 'Done',
    logManualDone: '{name}: done by hand.',
    hintMove: 'Move {name} to {zone}',
    hintCounter: 'Put {count} {counter} on {name}',
    hintTap: 'Tap {name}',
    hintUntap: 'Untap {name}',
    hintGainLife: 'Gain {count} life',
    hintLoseLife: 'Lose {count} life',
    logLifeGained: 'Gained {count} life.',
    byHand: 'By hand',
    stepTapOthers: 'Tap {count}',
    stepUntapOthers: 'Untap {count}',
    stepCounterOthers: '{counter} counter on {count}',
    stepMoveAll: 'All {from} to {zone}',
    stepMoveAllOf: 'All {kind} cards from {from} to {zone}',
    fitting: 'fitting',
    stepDiscardHand: 'Discard your hand',
    stepRevealUntil: 'Reveal until one fits',
    stepGainLife: 'Gain {count}',
    stepLoseLifePer: 'Lose life equal to its {per}',
    stepGainLifePer: 'Gain life equal to its {per}',
    stepDrawPer: 'Draw as many as its {per}',
    perManaValue: 'mana value',
    perPower: 'power',
    perToughness: 'toughness',
    stepAddMana: 'Add {mana}',
    stepAddManaChoice: 'Add {count} mana',
    stepCounter: '{count} {counter} on it',
    stepUntap: 'Untap',
    stepMove: 'It goes to {zone}',
    stepLoyalty: 'Loyalty {amount}',
    stepLater: 'Next upkeep: {effect}',
    whenUpkeep: 'Upkeep: {effect}',
    whenDrawStep: 'Draw step: {effect}',
    whenCast: 'You cast a spell: {effect}',
    whenArrives: 'A permanent enters: {effect}',
    whenDies: 'It dies: {effect}',
    whenLeaves: 'It leaves: {effect}',
    whenMainPhase: 'Main phase: {effect}',
    whenCombat: 'Combat: {effect}',
    whenEndStep: 'End step: {effect}',
    whenAttacks: 'It attacks: {effect}',
    whenDamage: 'It deals damage: {effect}',
    whenChapter: 'Chapter {chapters}: {effect}',
    whenTrigger: 'When it triggers: {effect}',
    pickAct: '{card}: {effect}',
    pickMana: '{card}: add mana, {count} to choose',
    offerTimes: '{offer} ×{count}',
    playExiled: 'Play {name} from exile',
    logUntapped: '{name}: untapped.',
    logCounter: '{name}: {count} {counter}.',
    logLoyalty: '{name}: loyalty {amount}.',
    logManaAdded: '{name}: added {mana}.',
    stepRandom: '{count} at random to {zone}',
    stepDiscardRandom: 'Discard {count} at random',
    stepCastFree: 'Cast it for free',
    stepHit: 'Deal {count} damage',
    stepHitLife: 'An opponent loses {count}',
    stepHitLifeEach: 'Each opponent loses {count}',
    stepHitPer: 'Deal damage equal to its {per}',
    stepHitLifePer: 'An opponent loses life equal to its {per}',
    logHit: '{name}: {count} damage.',
    logHitLife: '{name}: an opponent loses {count} life.',
    pickCastFree: '{card}: cast without paying?',
    castFree: 'Cast {name} for free',
    castFreeLeave: 'Leave it in exile',
    logCastFree: 'Cast {name} for free (X is 0, then it goes to exile).',
    logCastFreeLeft: '{name}: nothing cast, left in exile.',
    pickMode: '{card}: choose',
    pickCondition: '{card}: read the card, does it happen?',
    pickConditionYes: 'Yes: {effect}',
    pickConditionNo: 'No: {effect}',
    pickConditionNothing: 'nothing',
    logMode: '{name}: {effect}.',
    copyOf: '{title} (copy {at} of {count})',
    copyLast: '{title} (the spell itself)',
    copyByHand: 'Storm: by hand once for the spell and its {count} copies.',
    copyNext: '{card}: next, copy {at} of {count}',
    copyNextLast: '{card}: next, the spell itself',
    copyStop: 'Stop the copies',
    logCopies: '{name}: {count} copies, then the spell itself.',
    logCopiesStopped: '{name}: the copies stop here.',
    pickEnter: '{card}: tapped or untapped?',
    enterTapped: 'Enter tapped',
    enterUntapped: 'Enter untapped',
    enterPaid: 'Pay {count} life: untapped',
    logEnterTapped: '{name} enters tapped.',
    logEnterUntapped: '{name} enters untapped.',
    logEnterPaid: '{name}: paid {count} life, it enters untapped.',
    playFace: 'Play {name}',
    playFaceFor: 'Play {name} for {mana}',
    logManaByHand: 'Mana pool changed by hand: {change}.',
    logLater: '{name}: offered at the next upkeep.',
});

// `free` holds the cards set aside anywhere around the board: out of the game (PixiSandboxFree.mjs).
const ZONES = ['library', 'hand', 'battlefield', 'stack', 'graveyard', 'exile', 'command', 'sideboard', 'revealed', PIXI_SANDBOX_FREE];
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
const PLAYABLE_FROM = new Set(['hand', 'graveyard', 'exile', 'command', 'sideboard', 'library', 'revealed', PIXI_SANDBOX_FREE]);
// Whole-zone operations: a source zone, a destination, and how many cards.
const ZONE_SOURCES = ['library', 'graveyard', 'exile', 'command', 'sideboard', 'revealed'];
const ZONE_TARGETS = ['hand', 'battlefield', 'graveyard', 'exile', 'libraryTop', 'libraryBottom', 'libraryShuffle', 'command', 'sideboard'];
const LIBRARY_OPERATIONS = [
    { to: 'hand', label: 'zoneDraw' },
    { to: 'graveyard', label: 'zoneMill' },
    { to: 'exile', label: 'zoneExileTop' },
    { to: 'look', label: 'zoneLook' },
    { to: 'libraryBottom', label: 'zoneTopToBottom' },
];
const PILE_TARGETS = ['hand', 'graveyard', 'exile', 'libraryBottom', 'libraryShuffle'];

// The abilities a card offers where it stands, and the arrival that offers them in one click.
const MANA_ORDER = ['W', 'U', 'B', 'R', 'G', 'C'];
const MAX_MANA_OPTIONS = 6;
const BASIC_MANA = [['Plains', '{W}'], ['Island', '{U}'], ['Swamp', '{B}'], ['Mountain', '{R}'], ['Forest', '{G}']];
const ABILITIES_BY_ZONE = {
    stack: ['resolve'],
    battlefield: ['enters', 'activated', 'upkeep', 'drawStep', 'cast', 'arrives', 'dies', 'leaves', 'mainPhase', 'combat', 'endStep', 'attacks', 'damage', 'chapter', 'trigger'],
};
// What a trigger's menu entry says before its steps.
const WHEN_LABELS = {
    upkeep: 'whenUpkeep',
    drawStep: 'whenDrawStep',
    mainPhase: 'whenMainPhase',
    combat: 'whenCombat',
    endStep: 'whenEndStep',
    attacks: 'whenAttacks',
    damage: 'whenDamage',
    chapter: 'whenChapter',
    cast: 'whenCast',
    arrives: 'whenArrives',
    dies: 'whenDies',
    leaves: 'whenLeaves',
    trigger: 'whenTrigger',
};
const OFFERED_ON = { stack: 'resolve', battlefield: 'enters' };
const MAX_OFFERS = 4;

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

/**
 * The library, made of `ids`, shuffled: the one way to shuffle, so the
 * player's knowledge of its top cards (`seen`) always goes with the old order.
 */
function shuffleLibrary(state, ids = state.zones.library) {
    const [library, rng] = shuffled(ids, state.rng);
    return { ...state, rng, seen: [], zones: { ...state.zones, library } };
}

const emptyZones = () => Object.fromEntries(ZONES.map(zone => [zone, []]));
const frontFace = typeLine => String(typeLine ?? '').split('//')[0];

/** An Equipment or an Aura: a permanent that can be attached to another one. */
export function pixiSandboxAttaches(typeLine) {
    return /\b(Equipment|Aura)\b/u.test(frontFace(typeLine));
}

/**
 * The battlefield after `leaving` left it: what was attached to it falls off.
 * An Aura goes to the graveyard; an Equipment stays, unattached.
 */
function dropAttachments(before, leaving, labels) {
    // The cards exiled with it stay in exile, on their own.
    const state = exiledWith(before, leaving).reduce((current, id) => updateCard(current, id, card => ({ ...card, exiledWith: null })), before);
    const riders = state.zones.battlefield.filter(id => state.cards[id]?.attachedTo === leaving);
    return riders.reduce((current, id) => {
        const card = current.cards[id];
        const loose = { ...current, cards: { ...current.cards, [id]: { ...card, attachedTo: null } } };
        return /\bAura\b/u.test(frontFace(card.typeLine)) ? moveCard(loose, id, 'graveyard', labels) : loose;
    }, state);
}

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

/**
 * What a card taps for: the host's `mana` options (`["{G}"]`, `["{C}{C}"]`, one per
 * colour of a choice), else a land's basic land types, which tap for their colour.
 */
export function pixiSandboxManaOptions(card) {
    const given = (Array.isArray(card?.mana) ? card.mana : [])
        .map(option => (typeof option === 'string' ? option.trim().toUpperCase() : ''))
        .filter(option => PIXI_SANDBOX_MANA_OPTION.test(option));
    if (given.length) return [...new Set(given)].slice(0, MAX_MANA_OPTIONS);
    const front = frontFace(card?.typeLine);
    if (!/\bLand\b/u.test(front)) return [];
    return BASIC_MANA.filter(([type]) => new RegExp(`\\b${type}\\b`, 'u').test(front)).map(([, symbol]) => symbol);
}

function stat(value) {
    return typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, 8) : null;
}

/**
 * The N of a card's own "Dredge N", read from its rules text: the keyword opens a
 * line, alone or among other keywords. 0 for a card without it.
 */
export function pixiSandboxDredge(oracleText) {
    const found = /^\s*(?:[a-z][a-z ]*, )*dredge (\d+)\b/imu.exec(typeof oracleText === 'string' ? oracleText : '');
    return found ? Number(found[1]) : 0;
}

/** A card of the deck as the table keeps it: name, type, art and power/toughness only. */
function sourceCard(card) {
    const name = text(card?.name);
    if (!name) return null;
    const zone = ['sideboard', 'command'].includes(card.zone) ? card.zone : 'library';
    const faces = (Array.isArray(card.faces) ? card.faces : []).filter(face => text(face?.name)).slice(0, PIXI_SANDBOX_MAX_FACES)
        .map(face => ({ name: text(face.name), ...cardRules(face) }));
    return {
        name,
        quantity: Math.max(0, Math.min(100, Math.floor(Number(card.quantity) || 0))),
        zone,
        ...cardRules(card),
        storm: card.storm === true,
        dredge: pixiSandboxDredge(card.oracleText),
        ...(faces.length ? { faces } : {}),
    };
}

const MAX_GRANTS = 4;

/**
 * What a card gives other permanents while it is in play: the one it is `attached` to, or yours
 * that fit `filter` (`other`: but not itself), each group with its `abilities` and its `mana`.
 */
function pixiSandboxGrants(card) {
    return (Array.isArray(card?.grants) ? card.grants : []).slice(0, MAX_GRANTS).flatMap(grant => {
        const abilities = pixiSandboxAbilities({ abilities: grant?.abilities });
        const mana = pixiSandboxManaOptions({ mana: grant?.mana });
        if (!abilities.length && !mana.length) return [];
        if (grant.attached === true) return [{ attached: true, abilities, mana }];
        const filter = pixiSandboxCardFilter(grant.filter);
        // A filter the table cannot read gives nothing, rather than an ability to every permanent.
        return grant.filter && !filter ? [] : [{ filter, other: grant.other === true, abilities, mana }];
    });
}

/** What a card, or one of its faces, is and does. */
function cardRules(card) {
    const abilities = pixiSandboxAbilities(card);
    const oracleText = text(card.oracleText, 1000);
    // A spell the projection says nothing about still resolves: by hand, its rules text shown.
    const untold = pixiSandboxIsSpell(card.typeLine) && oracleText && !abilities.some(ability => ability.when === 'resolve');
    return {
        typeLine: text(card.typeLine, 200),
        imageUrl: text(card.imageUrl, 500),
        power: stat(card.power),
        toughness: stat(card.toughness),
        loyalty: stat(card.loyalty),
        manaValue: Math.max(0, Number(card.manaValue) || 0),
        abilities: untold ? [...abilities, pixiSandboxByHand()] : abilities,
        mana: pixiSandboxManaOptions(card),
        grants: pixiSandboxGrants(card),
        manaCost: text(card.manaCost, 100),
        costChanges: pixiSandboxCostChanges(card),
        showsLibraryTop: card.showsLibraryTop === true,
        colors: cardColors(card),
        linkedMana: Math.max(0, Math.min(LINKED_MANA_MAX, Math.floor(Number(card.linkedMana) || 0))),
        everyType: pixiEveryType(oracleText),
        entersTapped: pixiSandboxEntersTapped(card.entersTapped),
        oracleText,
    };
}

const LINKED_MANA_MAX = 8;
const MANA_COLORS = 'WUBRG';

/** A card's colours: the host's `colors`, else those of its mana cost. */
function cardColors(card) {
    const given = Array.isArray(card?.colors) ? card.colors.join('') : text(card?.manaCost, 100);
    return [...MANA_COLORS].filter(color => given.toUpperCase().includes(color));
}

/** The cards exiled with a permanent, still in exile. */
const exiledWith = (state, id) => state.zones.exile.filter(entry => state.cards[entry]?.exiledWith === id);

/**
 * What a card in play taps for now: its own options, or (`linkedMana`, an
 * imprint) that many mana of a colour of the cards exiled with it.
 */
function manaOf(state, card) {
    const own = card?.linkedMana ? linkedMana(state, card) : card?.mana ?? [];
    const given = card ? grantsFor(state, card).flatMap(({ grant }) => grant.mana) : [];
    return given.length ? [...new Set([...own, ...given])] : own;
}

function linkedMana(state, card) {
    const colors = new Set(exiledWith(state, card.id).flatMap(id => state.cards[id].colors ?? []));
    return [...MANA_COLORS].filter(color => colors.has(color)).map(color => `{${color}}`.repeat(card.linkedMana));
}

/** What the permanents in play give this one (`{ source, grant, at }`): by an attachment, or as one of yours that fits. */
function grantsFor(state, card) {
    if (!state.zones.battlefield.includes(card.id)) return [];
    return state.zones.battlefield.flatMap(id => (state.cards[id]?.grants ?? []).map((grant, at) => ({ source: state.cards[id], grant, at })))
        .filter(({ source, grant }) => (grant.attached
            ? source.attachedTo === card.id
            : !(grant.other && source.id === card.id) && pixiSandboxSearchMatches(grant.filter, card)));
}

/**
 * An ability a card can run: its own by its place, or one another permanent gives it, by
 * `<source>~<grant>~<place>`. The steps under way go on when that permanent has left.
 */
function abilityOf(state, cardId, key, later) {
    const [source, grant, place] = String(key).split('~');
    const given = place === undefined ? null : state.cards[source]?.grants?.[grant]?.abilities[place];
    return pixiSandboxRunAbility(place === undefined ? state.cards[cardId] : { abilities: { [key]: given } }, key, later);
}

const abilityKey = argument => (/^\d+$/u.test(argument) ? Number(argument) : argument);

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
        loyalty: source.loyalty ?? null,
        manaValue: source.manaValue ?? 0,
        abilities: source.abilities ?? [],
        mana: source.mana ?? [],
        grants: source.grants ?? [],
        manaCost: source.manaCost ?? '',
        costChanges: source.costChanges ?? [],
        showsLibraryTop: source.showsLibraryTop === true,
        colors: source.colors ?? [],
        linkedMana: source.linkedMana ?? 0,
        everyType: pixiKeptEveryType(source.everyType),
        entersTapped: token ? null : source.entersTapped ?? null,
        ...(source.faces && !token ? { faces: source.faces } : {}),
        exiledWith: null,
        storm: source.storm === true,
        dredge: source.dredge ?? 0,
        oracleText: source.oracleText ?? '',
    };
}

/**
 * What casting a card from `zone` costs now (`{ cost, change }`), with the cost changes of the
 * permanents in play. Null when it pays nothing: a land, a card without a cost, or a card put into
 * play from another zone. Exile pays only for a card an ability lets the player play.
 */
function castCost(state, card, zone) {
    if (/\bLand\b/u.test(frontFace(card.typeLine))) return null;
    if (!['hand', 'command'].includes(zone) && !(zone === 'exile' && canPlayExiled(state, card.id))) return null;
    const cost = pixiSandboxManaCost(card.manaCost);
    if (!cost) return null;
    const changes = state.zones.battlefield.flatMap(id => state.cards[id]?.costChanges ?? []);
    return { cost, change: pixiSandboxCostChange(changes, card, zone) };
}

/** What the other cards of the hand need: the colours a payment keeps when it can. */
const handNeeds = (state, except) => pixiSandboxManaNeeds(state.zones.hand.filter(id => id !== except).map(id => state.cards[id].manaCost));

/** Spends a card's cost from the pool; short of mana it spends nothing, and says what is missing. */
function payCast(state, card, { cost, change }, x, labels) {
    const { life, missing, paid, pool } = pixiSandboxPay(state.mana, cost, { x, change, needs: handNeeds(state, card.id) });
    const said = [[paid, labels.logPaid], [missing, labels.logUnpaid], [life, labels.logPaidLife]]
        .filter(([mana]) => mana).map(([mana, line]) => ` ${fill(line, { mana })}`).join('');
    const unpaid = missing ? { line: said.trim(), name: card.name } : null;
    return [{ ...pixiSandboxCount(state, 'mana', paid.split('{').length - 1), mana: pool, unpaid }, said];
}

/** The pool after adding `symbols` ("{U}{R}"). */
function addMana(pool, symbols) {
    const next = { ...pool };
    for (const [, symbol] of String(symbols).matchAll(/\{([WUBRGC])\}/gu)) next[symbol] = (next[symbol] ?? 0) + 1;
    return next;
}

// The player corrects the pool. Clicks in a row make one line: `manaByHand` holds the last one and its sum.
function changeManaByHand(state, symbol, delta, labels) {
    const amount = state.mana[symbol] ?? 0;
    if (!MANA_ORDER.includes(symbol) || amount + delta < 0) return state;
    const { [symbol]: _, ...others } = state.mana;
    const mana = amount + delta ? { ...others, [symbol]: amount + delta } : others;
    const last = state.manaByHand;
    const goesOn = last && last.line === state.log.at(-1);
    const change = { ...(goesOn ? last.change : {}) };
    change[symbol] = (change[symbol] ?? 0) + delta;
    const parts = MANA_ORDER.filter(entry => change[entry])
        .map(entry => `${change[entry] > 0 ? '+' : '−'}${Math.abs(change[entry])} {${entry}}`);
    const kept = { ...state, mana, log: goesOn ? state.log.slice(0, -1) : state.log, manaByHand: null };
    if (!parts.length) return kept;
    const line = fill(labels.logManaByHand, { change: parts.join(', ') });
    return { ...log(kept, line), manaByHand: { change, line } };
}

function log(state, line) {
    return { ...state, log: [...state.log.slice(-49), line] };
}

function drawCards(state, count) {
    const drawn = state.zones.library.slice(0, count);
    return {
        ...pixiSandboxCount(state, 'drawn', drawn.length),
        zones: { ...state.zones, library: state.zones.library.slice(drawn.length), hand: [...state.zones.hand, ...drawn] },
    };
}

/** The graveyard cards that can replace a draw now, one per name: their N fits in the library. The largest N first. */
function dredgeChoices(state) {
    const byName = new Map();
    for (const id of state.zones.graveyard) {
        const card = state.cards[id];
        if (card?.dredge > 0 && card.dredge <= state.zones.library.length) byName.set(card.name, id);
    }
    return [...byName.values()].sort((left, right) => state.cards[right].dredge - state.cards[left].dredge
        || state.cards[left].name.localeCompare(state.cards[right].name));
}

/**
 * Every draw once the game is under way: `draw` takes the cards at once, unless
 * a card in the graveyard has dredge. Each card is then drawn on its own, and the
 * next one waits for the player: draw it, or dredge. `resume` is what the table
 * was already waiting for, asked again afterwards.
 */
function drawOrAsk(state, count, draw) {
    if (count < 1 || !dredgeChoices(state).length) return draw(state);
    const waiting = state.pending;
    if (waiting?.op === 'dredge') return { ...state, pending: { ...waiting, count: waiting.count + count } };
    return { ...state, pending: { op: 'dredge', zone: null, count, resume: waiting ?? null } };
}

/** The answer to one draw that waits: mill N and take the dredge card `id`, or draw without one. */
function answerDraw(state, id, labels) {
    const run = state.pending;
    if (id != null && !dredgeChoices(state).includes(id)) return state;
    const free = { ...state, pending: null };
    let next;
    if (id != null) {
        const { dredge, name } = state.cards[id];
        const milled = zoneMove(free, 'library', 'graveyard', dredge, labels);
        next = log(moveCard(milled, id, 'hand', labels, true), fill(labels.logDredge, { name }));
    } else next = state.zones.library.length ? log(drawCards(free, 1), labels.logDraw) : log(free, labels.logEmpty);
    const left = run.count - 1;
    next = drawOrAsk(next, left, current => zoneMove(current, 'library', 'hand', left, labels));
    if (next.pending) return { ...next, pending: { ...run, count: left } };
    // A draw of an ability goes on with its next step.
    return run.cardId == null ? { ...next, pending: run.resume ?? null } : finishPick(next, run, labels);
}

function homeZones(cards) {
    return {
        sideboard: cards.filter(card => card.origin === 'sideboard').map(card => card.id),
        command: cards.filter(card => card.origin === 'command').map(card => card.id),
    };
}

/**
 * A fresh game of `deck` (`{ name, cards, tokens, freeMulligans }`): the library shuffled with
 * `seed`, seven cards in hand, nothing kept yet. A card's `zone` is `library`
 * (the default), `sideboard` or `command` (a commander or a companion). `startingLife` is the
 * format's (20), `opponents` the passive ones to face (`{ count, life, library, commanderDamage }`).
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
    const startingLife = Math.max(0, Math.floor(Number(deck?.startingLife) || 0)) || PIXI_SANDBOX_STARTING_LIFE;
    const state = {
        name: text(deck?.name) || labels.deckName,
        rng,
        cards: Object.fromEntries(cards.map(card => [card.id, card])),
        // The cards whose place in the library the player learned (see knownTop).
        seen: [],
        zones: { ...emptyZones(), library, ...homeZones(cards) },
        tokenChoices: pixiSandboxTokenChoices(deck?.tokens),
        // Commander's first mulligan costs no card.
        freeMulligans: Math.max(0, Math.floor(Number(deck?.freeMulligans) || 0)),
        mulligans: 0,
        toBottom: 0,
        kept: false,
        turn: 0,
        life: startingLife,
        startingLife,
        ...pixiSandboxOpponentsStart(pixiSandboxOpponentSetting(deck?.opponents, startingLife)),
        nextToken: 1,
        offers: [],
        // The `later` steps waiting for the next upkeep, and what the last pick took (see amountOf).
        later: [],
        lastPicked: [],
        pending: null,
        // The random pick on screen: its zone and, once picked, its cards (see randomPick).
        random: null,
        // The permanents whose arrival is still to be settled: tapped or not (see settleEntering).
        entering: [],
        mana: {},
        spellsThisTurn: 0,
        storm: cards.some(card => card.storm),
        log: [],
    };
    const drawn = Math.min(PIXI_SANDBOX_OPENING_HAND, library.length);
    return log(drawCards(state, PIXI_SANDBOX_OPENING_HAND), fill(labels.logDealt, { count: library.length, drawn }));
}

/** The zone a card is in, or null when it is gone. */
export function pixiSandboxZoneOf(state, id) {
    return ZONES.find(zone => state.zones[zone].includes(id)) ?? null;
}

/**
 * How many cards of the top of the library the player knows: those looked at or
 * put back there, down to the first one never seen. A shuffle forgets them all.
 */
function knownTop(state) {
    const unknown = state.zones.library.findIndex(id => !state.seen?.includes(id));
    return unknown < 0 ? state.zones.library.length : unknown;
}

/** The card on top of the library while a permanent shows it, or null. */
function shownLibraryTop(state) {
    return state.kept && state.zones.battlefield.some(id => state.cards[id]?.showsLibraryTop) ? state.zones.library[0] ?? null : null;
}

function withoutCard(zones, id) {
    return Object.fromEntries(Object.entries(zones).map(([zone, ids]) => [zone, ids.filter(item => item !== id)]));
}

function zoneName(to, labels) {
    if (to === 'library') return labels.library;
    if (to === 'revealed') return labels.revealed;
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
        return log(shuffleLibrary({ ...state, zones: rest }, [...rest.library, ...ids]),
            fill(labels.logShuffleIn, { count: ids.length, from: zoneName(from, labels) }));
    }
    // To the top, the last one moved lands on top: move them in reverse to keep their order.
    const order = to === 'libraryTop' ? [...ids].reverse() : ids;
    const drawn = from === 'library' && to === 'hand' ? pixiSandboxCount(state, 'drawn', ids.length) : state;
    const moved = order.reduce((current, id) => moveCard(current, id, to, labels, true), drawn);
    return log(moved, fill(labels.logZoneMove, { count: ids.length, from: zoneName(from, labels), zone: zoneName(to, labels), names }));
}

/** What the turn does not pass over: a draw that may be a dredge, a permanent that enters tapped or not. */
const asksFirst = state => ['dredge', 'enterTapped'].includes(state.pending?.op);

/** A Saga: its counters are lore counters, and reaching a chapter offers it. */
const isSaga = card => /—.*\bSaga\b/u.test(frontFace(card?.typeLine));

/** The counters a permanent enters with; one put back from the free area keeps its own. */
function entryCounters(card, from) {
    if (isSaga(card)) return from === PIXI_SANDBOX_FREE ? card.counters : 1;
    return Number(card.loyalty) || card.counters;
}

/** After the draw step, one more lore counter on each Saga (CR 714.3b); its chapters are then offered. */
function addLore(state, labels) {
    return state.zones.battlefield.filter(id => isSaga(state.cards[id])).reduce((current, id) => {
        const count = current.cards[id].counters + 1;
        return log(updateCard(current, id, card => ({ ...card, counters: count })), fill(labels.logLore, { name: current.cards[id].name, count }));
    }, state);
}

/** The untap-and-draw of a new turn; `line` is the log template, `waits` the one when the draw waits for the player (dredge). `foes`: the opponents had theirs before it. */
function takeTurn(state, labels, line, waits, foes = false) {
    // A draw still waiting for its answer is not skipped by passing the turn.
    if (!state.kept || asksFirst(state)) return state;
    const resolved = state.zones.stack.length
        ? state.zones.stack.reduce((current, id) => moveCard(current, id, afterStack(current, id), labels, true), state)
        : state;
    const untapped = untapAll(foes ? pixiSandboxFoesTurn(resolved, labels) : resolved);
    const turn = state.turn + 1;
    // A new turn empties the mana pool and starts storm over.
    const begun = { ...untapped, turn, mana: {}, spellsThisTurn: 0, pending: null };
    const next = drawOrAsk(begun, 1, current => (current.zones.library.length
        ? log(drawCards(current, 1), fill(line, { turn }))
        : log(current, labels.logEmpty)));
    return addLore(next.pending ? log(next, fill(waits, { turn })) : next, labels);
}

/** Where a spell goes once it resolved: exile for one cast by an ability that says so. */
const afterStack = (state, id) => (state.cards[id]?.exileAfter ? 'exile' : 'graveyard');

function moveCard(state, id, to, labels, quiet = false) {
    const from = pixiSandboxZoneOf(state, id);
    // A card that moves is no longer the one exiled with a permanent.
    const own = state.cards[id] && { ...state.cards[id], exiledWith: null };
    // The face played is up on the stack, on the battlefield and set aside only; so are the marks of its casting.
    const { copies: _copies, exileAfter: _after, ...plain } = own ?? {};
    const card = own && (to === 'stack' ? own : ['battlefield', PIXI_SANDBOX_FREE].includes(to) ? plain : pixiSandboxFrontUp(plain));
    if (!from || !card || (!ZONES.includes(to) && to !== 'libraryTop' && to !== 'libraryBottom') || to === 'library') return state;
    const zones = withoutCard(state.zones, id);
    // A token that leaves the battlefield stops existing, but for one only set aside.
    if (card.token && to !== 'battlefield' && to !== PIXI_SANDBOX_FREE) {
        const { [id]: _gone, ...cards } = state.cards;
        const gone = from === 'battlefield' ? dropAttachments({ ...state, cards, zones }, id, labels) : { ...state, cards, zones };
        return log(gone, fill(labels.logTokenGone, { name: card.name }));
    }
    const leavingPlay = from === 'battlefield' && to !== 'battlefield';
    const enteringPlay = from !== 'battlefield' && to === 'battlefield';
    // A permanent remembers the turn it arrived: a creature is summoning sick until the next one.
    const cards = leavingPlay
        ? { ...state.cards, [id]: { ...card, tapped: false, plusOne: 0, counters: 0, arrivedTurn: null, attachedTo: null } }
        : enteringPlay
            // A planeswalker enters with its loyalty, a Saga with its first lore counter.
            ? { ...state.cards, [id]: { ...card, arrivedTurn: state.turn, counters: entryCounters(card, from), playableUntil: null, tapped: false } }
            : { ...state.cards, [id]: card.playableUntil != null ? { ...card, playableUntil: null } : card };
    if (to === 'libraryTop') zones.library = [id, ...zones.library];
    else if (to === 'libraryBottom') zones.library = [...zones.library, id];
    else zones[to] = [...zones[to], id];
    // A card put on top is a card the player knows is there.
    const seen = to === 'libraryTop' ? [...new Set([...state.seen ?? [], id])] : state.seen;
    // Tapped or not is settled once the action is done (see settleEntering); a card put back from the free area did not enter.
    const entering = enteringPlay && from !== PIXI_SANDBOX_FREE && card.entersTapped ? [...state.entering ?? [], id] : state.entering;
    const placed = { ...state, cards, seen, zones, ...(entering ? { entering } : {}) };
    const moved = leavingPlay ? dropAttachments(placed, id, labels) : placed;
    // Playing and resolving say so themselves: one line per action.
    if (quiet) return moved;
    return log(moved, fill(labels.logMove, { name: card.name, zone: zoneName(to, labels) }));
}

/**
 * Moves a card after the `above` cards just put in the same place: what is put
 * in a library one card at a time reads from the top down, the first one highest.
 */
function moveBelow(state, id, to, above, labels) {
    const moved = moveCard(state, id, to, labels, true);
    if (to !== 'libraryTop' || !above) return moved;
    const library = moved.zones.library.filter(entry => entry !== id);
    library.splice(above, 0, id);
    return { ...moved, zones: { ...moved.zones, library } };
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
    const made = Object.fromEntries(ids.map((id, index) => [id, { ...newCard(id, sources[index], 'main', true), arrivedTurn: state.turn }]));
    return log({
        ...state,
        nextToken: state.nextToken + ids.length,
        cards: { ...state.cards, ...made },
        zones: { ...state.zones, battlefield: [...state.zones.battlefield, ...ids] },
    }, line);
}

// Until the opening hand is kept, and its cards for the bottom put back, the game has not begun: only these do anything (the number of opponents may still change).
const OPENING_ACTIONS = new Set(['keep', 'mulligan', 'bottom', 'restart', 'opponents']);

/**
 * Applies one action to a sandbox game and returns the new state. An action
 * that means nothing where the card stands, or before the opening hand is
 * kept, returns the state unchanged.
 */
export function pixiSandboxGameReduce(state, action, labels = defaultPixiSandboxGameLabels) {
    if (!state.kept && !OPENING_ACTIONS.has(action?.type)) return state;
    const next = reduceAction(state, action, labels);
    return next === state ? state : withOffers(state, settleEntering(next, labels), action);
}

/**
 * The permanents that just entered with a rule about it: one that always
 * enters tapped is tapped, one with a condition is asked about, before
 * anything the table was already waiting for. An effect that put it into play
 * tapped has already settled it.
 */
function settleEntering(state, labels) {
    const waiting = state.pending?.op === 'enterTapped' ? state.pending : null;
    const inPlay = id => state.zones.battlefield.includes(id);
    if (!state.entering?.length && (!waiting || waiting.ids.every(inPlay))) return state;
    let next = { ...state, entering: [] };
    const asked = [];
    for (const id of new Set(state.entering ?? [])) {
        const card = next.cards[id];
        if (!inPlay(id) || card.tapped) continue;
        if (card.entersTapped === true) next = enterTapped(next, id, labels);
        else asked.push(id);
    }
    const ids = [...(waiting?.ids ?? []).filter(id => inPlay(id) && !asked.includes(id)), ...asked];
    const resume = waiting ? waiting.resume : state.pending;
    return { ...next, pending: ids.length ? { op: 'enterTapped', zone: null, count: 0, ids, resume } : resume };
}

const enterTapped = (state, id, labels) => log(updateCard(state, id, card => ({ ...card, tapped: true })), fill(labels.logEnterTapped, { name: state.cards[id].name }));

/** The answer for the permanent asked about: tapped, or untapped for the life it costs; then the next one, then what waited. */
function answerEnter(state, index, labels) {
    const run = state.pending;
    const [id, ...ids] = run.ids;
    const answer = pixiSandboxEnterAnswers(state, id)[index];
    if (!answer) return state;
    const { name } = state.cards[id];
    const next = { ...state, pending: ids.length ? { ...run, ids } : run.resume };
    if (answer.tapped) return enterTapped(next, id, labels);
    return log({ ...next, life: next.life - answer.life }, fill(answer.life ? labels.logEnterPaid : labels.logEnterUntapped, { count: answer.life, name }));
}

/**
 * Triggers are not rules: a card that arrives where its abilities apply (a
 * spell on the stack, a permanent with an "enters" ability) only gets them
 * offered, one click each, never run. A new turn or a restart clears them.
 */
function withOffers(previous, next, answered) {
    // X once chosen, the card is played as it was asked.
    const action = answered?.type === 'pickX' ? previous.pending?.then : answered;
    if (action?.type === 'restart') return next;
    const sameTurn = next.turn === previous.turn && next.kept === previous.kept;
    const offers = (sameTurn ? next.offers : []).filter(entry => standingOffer(next, entry));
    const offer = entry => {
        const same = offers.findIndex(other => ['cardId', 'ability', 'later', 'play', 'copy'].every(key => other[key] === entry[key]));
        if (same < 0) offers.push(entry);
        else offers[same] = { ...offers[same], times: (offers[same].times ?? 1) + 1 };
    };
    const offerAll = (ids, when, wanted = () => true) => ids.forEach(cardId => (next.cards[cardId]?.abilities ?? [])
        .forEach((ability, index) => {
            if (ability.when === when && !ability.zone && wanted(ability, cardId)) offer({ cardId, ability: index });
        }));
    // A new turn: what waited for the next upkeep, then the upkeep and the draw step.
    const newTurn = next.kept && next.turn > previous.turn;
    if (newTurn) {
        next.later.forEach(offer);
        offerAll(next.zones.battlefield, 'upkeep');
        offerAll(next.zones.battlefield, 'drawStep');
    }
    for (const [zone, when] of Object.entries(OFFERED_ON)) {
        // A card whose ability the player just ran is not offered it again.
        offerAll(next.zones[zone].filter(id => !previous.zones[zone].includes(id) && !(action?.type === 'ability' && action.id === id)), when);
    }
    // The chapters a Saga just reached, by entering, by the turn or by the player's own counter.
    for (const id of next.zones.battlefield.filter(entry => isSaga(next.cards[entry]))) {
        const before = previous.zones.battlefield.includes(id) ? previous.cards[id].counters : 0;
        const now = next.cards[id].counters;
        if (now > before) offerAll([id], 'chapter', ability => ability.chapters.some(chapter => chapter > before && chapter <= now));
    }
    if (next.spellsThisTurn > previous.spellsThisTurn && action?.id) {
        offerAll(next.zones.battlefield, 'cast', (ability, id) => id !== action.id && pixiSandboxSearchMatches(ability.filter, next.cards[action.id]));
    }
    for (const arrived of next.zones.battlefield.filter(id => !previous.zones.battlefield.includes(id))) {
        offerAll(next.zones.battlefield, 'arrives',
            (ability, id) => !(ability.other && id === arrived) && pixiSandboxSearchMatches(ability.filter, next.cards[arrived]));
    }
    // Creatures sent to attack: nobody blocks, so their damage is dealt too.
    if (action?.type === 'opponents' && action.verb === 'attack' && next.opponents !== previous.opponents) {
        const able = pixiSandboxAttackers(previous).map(attacker => attacker.id);
        const sent = [...new Set(action.attacks.map(attack => attack.id))].filter(id => able.includes(id));
        for (const when of ['attacks', 'damage']) offerAll(sent, when);
    }
    const gone = previous.zones.battlefield.filter(id => !next.zones.battlefield.includes(id));
    offerAll(gone.filter(id => next.zones.graveyard.includes(id)), 'dies');
    // Setting a permanent aside is not a move of the game.
    offerAll(gone.filter(id => !next.zones[PIXI_SANDBOX_FREE].includes(id)), 'leaves');
    // Exiled cards that may be played: when they are exiled, and again each turn they still may.
    for (const id of next.zones.exile) {
        if (canPlayExiled(next, id) && (newTurn || !canPlayExiled(previous, id))) offer({ cardId: id, play: true });
    }
    // A new turn drops what waited, but for its own draw.
    const pending = sameTurn || next.pending?.op === 'dredge' ? next.pending : null;
    return { ...next, offers, later: newTurn ? [] : next.later, pending, random: sameTurn ? next.random : null, opponentPanel: sameTurn ? next.opponentPanel : null };
}

/** An exiled card an ability lets the player play, this turn at least. */
function canPlayExiled(state, id) {
    return state.zones.exile.includes(id) && (state.cards[id]?.playableUntil ?? -1) >= state.turn;
}

/** An offer the table can still run: an ability of a card that exists, or an exiled card to play. */
function standingOffer(state, entry) {
    if (entry.copy) return state.zones.stack.includes(entry.cardId);
    return entry.play ? canPlayExiled(state, entry.cardId) : Boolean(abilityOf(state, entry.cardId, entry.ability, entry.later));
}

const fits = (state, ids, filter, except = null) => ids.filter(id => id !== except && pixiSandboxSearchMatches(filter, state.cards[id]));

/** The cards a choice may still take: those that fit and, with one filter per card, leave each picked card one of its own. */
function choosable(state, step, zone, picked = [], self = null) {
    const taken = picked.map(id => state.cards[id]);
    return fits(state, state.zones[zone], step.filter, step.other ? self : null)
        // A permanent only tapped, untapped or given counters stays there: once each.
        .filter(id => !step.act || !picked.includes(id))
        .filter(id => !step.filters || pixiSandboxFillsFilters(step.filters, [...taken, state.cards[id]]));
}

/** "Choose N": among the cards of `zone`, one pick each, in order; with nothing to take, none is chosen. */
function askCards(state, card, step, zone, labels) {
    const fitting = choosable(state, step, zone, [], card.id);
    // Aimed at any permanent, with none of the player's to take: it was an opponent's, nothing to ask.
    if (!fitting.length && step.anyone) return onTheirs(state, card, step, labels.logNoneOfMine, labels);
    if (!fitting.length) return { ...log(state, fill(labels.logChoseNothing, { name: card.name })), declined: true };
    return { ...state, lastPicked: [], pending: { op: step.op, zone, count: Math.min(step.count, fitting.length), picked: [] } };
}

/** What an ability takes is an opponent's: said, and remembered for a later step that would read that card. */
function onTheirs(state, card, step, template, labels) {
    const effect = pixiSandboxStepLabel({ ...step, may: false }, labels);
    return log({ ...state, lastPicked: [{ theirs: true }] }, fill(template, { name: card.name, effect }));
}

/** A step's amount: its count, or a value of the cards the ability just picked ("its mana value"). */
function amountOf(state, step) {
    return step.per ? state.lastPicked.reduce((sum, card) => sum + Math.max(0, Number(card[step.per]) || 0), 0) : step.count;
}

/** A card a permanent's ability just exiled stays with it, shown under it: an imprint, a hideaway. */
function keepWith(state, source, id) {
    if (source.id === id || !state.zones.exile.includes(id) || pixiSandboxZoneOf(state, source.id) !== 'battlefield') return state;
    return updateCard(state, id, card => ({ ...card, exiledWith: source.id }));
}

/** What a later step may read of a picked card, wherever it goes (a sacrificed token is gone). */
const remember = (state, { id, manaValue, power, toughness }) => ({ ...state, lastPicked: [...state.lastPicked, { id, manaValue, power, toughness }] });

function addCounters(state, id, counter, count) {
    const kind = counter === '+1/+1' ? 'plusOne' : 'counters';
    return updateCard(state, id, card => ({ ...card, [kind]: Math.max(0, card[kind] + count) }));
}

/** What a pick does to a permanent that stays: tapped, untapped, or with counters on it. */
function actOn(state, id, step, labels) {
    const { name } = state.cards[id];
    if (step.act === 'counter') return log(addCounters(state, id, step.counter, step.amount), fill(labels.logCounter, { name, count: step.amount, counter: step.counter }));
    const tapped = step.act === 'tap';
    return log(updateCard(state, id, card => ({ ...card, tapped })), fill(tapped ? labels.logTapped : labels.logUntapped, { name }));
}

/** The revealed cards `ids` go to one place, the first one highest; one log line. */
function putAway(state, card, ids, step, labels, above = 0) {
    const names = ids.map(id => state.cards[id].name).join(', ');
    const moved = ids.reduce((current, id, index) => moveBelow(current, id, step.to, above + index, labels), state);
    return log(moved, fill(labels.logZoneMove, { count: ids.length, from: labels.revealed, zone: zoneName(step.to, labels), names }));
}

/**
 * The token a step or a hint makes: the deck's printing of that name (its
 * art) when its stats agree, else a token built from the stats the card
 * gives ("Eldrazi Spawn", 0/1, Creature — Eldrazi Spawn), else a bare name.
 */
function tokenSource(state, step) {
    const name = text(step.token);
    const printed = state.tokenChoices.find(entry => entry.name.toLowerCase() === name.toLowerCase());
    const stats = step.power != null && step.toughness != null;
    if (printed && (!stats || (printed.power === step.power && printed.toughness === step.toughness))) {
        return { ...printed, oracleText: step.text ?? '' };
    }
    if (!stats && !step.types?.length) return { name, typeLine: 'Token', imageUrl: '', power: null, toughness: null };
    const types = step.types?.length ? step.types : ['Creature'];
    const subtypes = step.subtypes?.length ? ` — ${step.subtypes.join(' ')}` : '';
    return {
        name,
        typeLine: `Token ${types.join(' ')}${subtypes}`,
        imageUrl: printed?.imageUrl ?? '',
        power: stats ? step.power : null,
        toughness: stats ? step.toughness : null,
        oracleText: step.text ?? '',
    };
}

function makeTokens(state, step, labels) {
    if (!text(step.token)) return state;
    const choice = tokenSource(state, step);
    const count = Math.max(1, Math.min(PIXI_SANDBOX_MAX_STEP_COUNT, Math.floor(Number(step.count)) || 1));
    const shown = pixiSandboxTokenName({ ...step, token: choice.name });
    const line = fill(labels.logToken, { name: count > 1 ? `${count} × ${shown}` : shown });
    return addTokens(state, Array.from({ length: count }, () => choice), labels, line);
}

/**
 * One step of an ability, through the one table of steps. A step that needs a
 * choice (a search, a discard, a card among the revealed ones, an entry cost)
 * or the player's hands (a manual step) parks the run until the player acts.
 */
const STEPS = Object.freeze({
    tap: (state, card, step, labels) => (pixiSandboxZoneOf(state, card.id) === 'battlefield'
        ? log(updateCard(state, card.id, current => ({ ...current, tapped: true })), fill(labels.logTapped, { name: card.name }))
        : state),
    sacrifice: (state, card, step, labels) => (pixiSandboxZoneOf(state, card.id) === 'battlefield'
        ? log(moveCard(state, card.id, 'graveyard', labels, true), fill(step.verb === 'destroy' ? labels.logDestroyed : labels.logSacrificed, { name: card.name }))
        : state),
    loseLife: (state, card, step, labels) => {
        const count = amountOf(state, step);
        return log({ ...state, life: state.life - count }, fill(labels.logLifeLost, { count }));
    },
    gainLife: (state, card, step, labels) => {
        const count = amountOf(state, step);
        return log({ ...state, life: state.life + count }, fill(labels.logLifeGained, { count }));
    },
    draw: (state, card, step, labels) => reduceAction(state, { type: 'zoneMove', from: 'library', to: 'hand', count: amountOf(state, step) }, labels),
    mill: (state, card, step, labels) => zoneMove(state, 'library', 'graveyard', step.count, labels),
    // "You may play them this turn" (or until the end of the next one): they are marked, and offered.
    exileTop: (state, card, step, labels) => {
        const ids = state.zones.library.slice(0, step.count);
        const exiled = zoneMove(state, 'library', 'exile', step.count, labels);
        const kept = ids.reduce((current, id) => keepWith(current, card, id), exiled);
        if (!step.play) return kept;
        const playableUntil = state.turn + (step.play === 'nextTurn' ? 1 : 0);
        return ids.reduce((current, id) => updateCard(current, id, entry => ({ ...entry, playableUntil })), kept);
    },
    look: (state, card, step, labels) => reduceAction(state, { type: 'look', count: step.count }, labels),
    // The top N, face up in the revealed zone, until a choice or "the rest" moves them.
    reveal: (state, card, step, labels) => {
        const ids = state.zones.library.slice(0, step.count);
        if (!ids.length) return log(state, labels.logEmpty);
        const zones = { ...state.zones, library: state.zones.library.slice(ids.length), revealed: [...state.zones.revealed, ...ids] };
        const names = ids.map(id => state.cards[id].name).join(', ');
        return log({ ...state, zones }, fill(labels.logRevealed, { count: ids.length, names }));
    },
    // From the top, up to the first card that fits (or the whole library): "the rest" then moves them.
    revealUntil: (state, card, step, labels) => {
        const found = state.zones.library.findIndex(id => pixiSandboxSearchMatches(step.filter, state.cards[id]));
        return STEPS.reveal(state, card, { count: found < 0 ? state.zones.library.length : found + 1 }, labels);
    },
    // Every card of a zone that fits: discard the hand, return all creature cards, exile a graveyard.
    moveAll: (state, card, step, labels) => {
        const ids = fits(state, state.zones[step.from], step.filter, step.other ? card.id : null);
        if (!ids.length) return state;
        const names = ids.map(id => state.cards[id].name).join(', ');
        const moved = ids.reduce((current, id, index) => moveBelow(current, id, step.to, index, labels), state);
        return log(moved, fill(labels.logZoneMove, { count: ids.length, from: zoneName(step.from, labels), zone: zoneName(step.to, labels), names }));
    },
    addMana: (state, card, step, labels) => (step.mana
        ? log({ ...state, mana: addMana(state.mana, step.mana) }, fill(labels.logManaAdded, { name: card.name, mana: step.mana }))
        : { ...state, pending: { op: 'mana', zone: null, count: step.count } }),
    // On the card itself, while it is in play.
    counter: (state, card, step, labels) => (pixiSandboxZoneOf(state, card.id) === 'battlefield'
        ? log(addCounters(state, card.id, step.counter, step.count), fill(labels.logCounter, { name: card.name, count: step.count, counter: step.counter }))
        : state),
    untap: (state, card, step, labels) => (pixiSandboxZoneOf(state, card.id) === 'battlefield'
        ? log(updateCard(state, card.id, current => ({ ...current, tapped: false })), fill(labels.logUntapped, { name: card.name }))
        : state),
    move: (state, card, step, labels) => (pixiSandboxZoneOf(state, card.id) === step.to ? state : moveCard(state, card.id, step.to, labels)),
    loyalty: (state, card, step, labels) => {
        const amount = pixiSandboxStepLabel(step, { stepLoyalty: '{amount}' });
        return log(addCounters(state, card.id, 'loyalty', step.amount), fill(labels.logLoyalty, { name: card.name, amount }));
    },
    choose: (state, card, step, labels) => askCards(state, card, step, 'revealed', labels),
    pick: (state, card, step, labels) => askCards(state, card, step, step.from, labels),
    // What is still revealed (that fits): as it lies, in a random order, or in the player's.
    rest: (state, card, step, labels) => {
        const ids = fits(state, state.zones.revealed, step.filter);
        if (!ids.length) return state;
        if (step.order === 'random') {
            const [mixed, rng] = shuffled(ids, state.rng);
            return putAway({ ...state, rng }, card, mixed, step, labels);
        }
        if (step.order === 'player' && ids.length > 1) {
            return { ...state, pending: { op: 'order', zone: 'revealed', count: ids.length, ids, picked: [] } };
        }
        return putAway(state, card, ids, step, labels);
    },
    // Scry, surveil: the top N, each kept on top or sent to the step's other place.
    sort: (state, card, step, labels) => {
        const ids = state.zones.library.slice(0, step.count);
        if (!ids.length) return log(state, labels.logEmpty);
        const zones = { ...state.zones, library: state.zones.library.slice(ids.length), revealed: [...state.zones.revealed, ...ids] };
        return { ...state, zones, pending: { op: 'sort', zone: 'revealed', count: ids.length, ids, picked: [] } };
    },
    shuffle: (state, card, step, labels) => reduceAction(state, { type: 'shuffle' }, labels),
    token: (state, card, step, labels) => makeTokens(state, step, labels),
    search: state => ({ ...state, pending: { op: 'search', zone: 'library', count: 1 } }),
    discard: (state, card, step) => (state.zones.hand.length
        ? { ...state, pending: { op: 'discard', zone: 'hand', count: Math.min(step.count, state.zones.hand.length) } }
        : state),
    // As it would enter: a fitting card to discard, or the permanent goes to the graveyard.
    entryDiscard: (state, card, step, labels) => (fits(state, state.zones.hand, step.filter, card.id).length
        ? { ...state, pending: { op: 'entryDiscard', zone: 'hand', count: 1 } }
        : log(moveCard(state, card.id, 'graveyard', labels, true), fill(labels.logEntryDeclined, { name: card.name }))),
    // Cards taken by chance among those that fit, moved at once: nothing to choose.
    random: (state, card, step, labels) => {
        const [ids, rng] = pixiTakeAtRandom(fits(state, state.zones[step.from], step.filter, card.id), step.count, state.rng);
        if (!ids.length) return { ...log({ ...state, lastPicked: [] }, fill(labels.logRandomNothing, { zone: zoneName(step.from, labels) })), declined: true };
        const names = ids.map(id => state.cards[id].name).join(', ');
        const known = ids.reduce((current, id) => remember(current, state.cards[id]), { ...state, rng, lastPicked: [] });
        const moved = ids.reduce((current, id, index) => moveBelow(current, id, step.to, index, labels), known);
        if (step.from === 'hand' && step.to === 'graveyard') return log(moved, fill(labels.logRandomDiscard, { names }));
        return log(log(moved, fill(labels.logRandom, { names, zone: zoneName(step.from, labels) })),
            fill(labels.logZoneMove, { count: ids.length, from: zoneName(step.from, labels), zone: zoneName(step.to, labels), names }));
    },
    // The cards the ability just exiled, cast without paying, or left there.
    castFree: (state, card, step) => {
        const ids = state.lastPicked.map(entry => entry.id).filter(id => castableFree(state, id));
        return ids.length ? { ...state, pending: { op: 'castFree', zone: null, count: Math.min(step.max, ids.length), ids } } : { ...state, declined: true };
    },
    // Without an opponent to hit, the log keeps the count.
    hit: (state, card, step, labels) => log(state, fill(step.by === 'life' ? labels.logHitLife : labels.logHit, { name: card.name, count: amountOf(state, step) })),
    either: state => ({ ...state, pending: { op: 'either', zone: null, count: 0 } }),
    // What the projection could not compute: the player does it (hints in one click), then says Done.
    manual: state => ({ ...state, pending: { op: 'manual', zone: null, count: 0, done: [] } }),
});

/**
 * A step for whoever it is about: the player as `STEPS` does it, the
 * opponents of the table, both, or the player chooses whom first (`aim`:
 * already chosen for this ability).
 */
function runFor(state, card, step, labels, aim) {
    const whom = pixiSandboxAim(state, step, aim);
    if (!whom) return STEPS[step.op](state, card, step, labels);
    if (whom.ask) return { ...state, pending: { op: 'foe', zone: null, count: 0, ids: whom.ask, self: whom.self } };
    const count = amountOf(state, step);
    const theirs = {
        hit: () => pixiSandboxHitFoes(state, whom.ids, { by: step.by, count, name: card.name }, labels),
        mill: () => pixiSandboxMillFoes(state, whom.ids, count, labels),
        draw: () => pixiSandboxDrawFoes(state, whom.ids, count, labels),
        discard: () => pixiSandboxDiscardFoes(state, whom.ids, count, labels),
    };
    if (!whom.self && !whom.ids.length) return log(state, fill(labels.logNoFoe, { name: card.name, effect: pixiSandboxStepLabel({ ...step, may: false, who: null }, labels) }));
    const next = whom.ids.length ? theirs[step.op]() : state;
    if (!whom.self) return next;
    // "Target player draws two cards and loses 2 life", aimed at oneself.
    return STEPS[step.op === 'hit' ? 'loseLife' : step.op](next, card, step, labels);
}

/** A card in exile that can be cast: not a land. */
const castableFree = (state, id) => state.zones.exile.includes(id) && !/\bLand\b/u.test(frontFace(state.cards[id].typeLine));

/**
 * Runs an ability from step `from`: every step, or only that one. A spell
 * whose whole resolution ran leaves the stack for the graveyard; one with
 * storm first runs once per copy. Copies in a row stop only where there is
 * something to choose; after one that cast a spell, the next is an offer, so
 * that spell can resolve first.
 */
function runAbility(state, run, labels) {
    const card = state.cards[run.cardId];
    const ability = abilityOf(state, run.cardId, run.ability, run.later);
    if (!ability) return { ...state, pending: null };
    const copy = pixiStormCopies(state, card, ability, run);
    const started = copy && !run.copy ? log(state, fill(labels.logCopies, { name: card.name, count: copy.of })) : state;
    const current = runSteps({ ...started, pending: null }, copy ? { ...run, copy } : run, card, ability, labels);
    if (current.pending || run.only) return current;
    const next = pixiNextCopy(copy);
    if (next) {
        const again = { cardId: card.id, ability: run.ability, copy: next, ...(run.aim ? { aim: run.aim } : {}) };
        if (copy.cast) return { ...current, offers: [...current.offers, again] };
        return runAbility({ ...current, lastPicked: [] }, { ...again, from: 0, only: false }, labels);
    }
    if (ability.when === 'resolve' && current.zones.stack.includes(card.id)) {
        return reduceAction(current, { type: 'resolve', id: card.id }, labels);
    }
    return current;
}

// Steps that take cards off the library: no more than it has.
const FROM_LIBRARY = new Set(['draw', 'mill', 'exileTop', 'look', 'reveal', 'sort']);

/** The number a step with `ask` waits for: the player's answer, or the X the card was cast with; null while unknown. */
function amountAsked(card, ability, step, run) {
    // The `ask` of a choice (`either`) is a mode or a condition.
    if (!step.ask || step.op === 'either') return undefined;
    const cast = step.ask === 'x' && ['resolve', 'enters'].includes(ability.when) ? card.castX : null;
    return run.amounts?.[step.ask] ?? cast ?? null;
}

/** The steps of one run, up to the end or to the first one that waits for the player. */
function runSteps(state, run, card, ability, labels) {
    let current = state;
    for (let index = run.from; index < ability.steps.length; index += 1) {
        const step = ability.steps[index];
        if (step.op === 'goto') {
            index += step.skip;
            continue;
        }
        const amount = amountAsked(card, ability, step, run);
        if (amount === 0) continue;
        const taken = run.chosen?.[index] ?? [];
        if (step.op === 'either' && taken.length >= step.max) {
            index += step.size;
            continue;
        }
        // The part by hand was done for every copy at once.
        if (step.op === 'manual' && run.copy?.done) continue;
        // "Life equal to its mana value", of a card that is not on this table.
        if (step.per && current.lastPicked.some(entry => entry.theirs)) {
            current = log(current, fill(labels.logPerTheirs, { name: card.name, effect: pixiSandboxStepLabel({ ...step, may: false }, labels) }));
            continue;
        }
        // "You may": yes or no first, unless the step's own pick can be none.
        const asks = step.may && !PIXI_SANDBOX_CHOICE_OPS.includes(step.op) && !(run.agreed && index === run.from);
        const { declined, ...done } = asks
            ? { ...current, pending: { op: 'confirm', zone: null, count: 0 } }
            : amount === null
                ? { ...current, pending: { op: 'amount', zone: null, count: FROM_LIBRARY.has(step.op) && ['self', undefined].includes(step.who) ? current.zones.library.length : PIXI_SANDBOX_MAX_STEP_COUNT } }
            : step.op === 'later'
                // Kept by its place in the card: the next upkeep offers it.
                ? log({ ...current, later: [...current.later, { cardId: card.id, ability: run.ability, later: index }] }, fill(labels.logLater, { name: card.name }))
                : runFor(current, card, amount === undefined ? step : { ...step, count: amount }, labels, run.aim);
        current = done;
        // The step's own pick (op, zone, count), in the run it belongs to.
        if (current.pending) {
            const copy = run.copy && (step.op === 'manual' ? { ...run.copy, done: true } : run.copy);
            return {
                ...current,
                pending: {
                    ...current.pending,
                    cardId: run.cardId,
                    ability: run.ability,
                    ...(run.later == null ? {} : { later: run.later }),
                    ...(copy ? { copy } : {}),
                    ...(run.chosen ? { chosen: run.chosen } : {}),
                    ...(run.amounts ? { amounts: run.amounts } : {}),
                    ...(run.aim ? { aim: run.aim } : {}),
                    only: run.only,
                    from: index,
                },
            };
        }
        if (run.only) return current;
        // "If you do": what goes with a choice that took nothing is skipped.
        if (declined) index += step.skip ?? 0;
    }
    return current;
}

/** One option of a choice: its steps run, then what follows them; the player reads the card, the table does the rest. */
function pickOption(state, option, labels) {
    const run = state.pending;
    const card = state.cards[run.cardId];
    const step = runStep(state, run);
    const taken = run.chosen?.[run.from] ?? [];
    if (!step?.options[option] || taken.includes(option)) return state;
    const { steps } = abilityOf(state, run.cardId, run.ability, run.later);
    const effect = pixiSandboxOptionLabel(steps, run.from, option, labels) || labels.pickConditionNothing;
    const said = log({ ...state, pending: null }, fill(labels.logMode, { name: card.name, effect }));
    return runAbility(said, { ...run, agreed: false, chosen: { ...run.chosen, [run.from]: [...taken, option] }, from: run.from + step.options[option].at }, labels);
}

/**
 * A card an ability exiled, cast without paying: X is 0, it counts for storm,
 * and a spell goes back to exile once it resolved.
 */
function castFree(state, id, labels) {
    const run = state.pending;
    if (run?.op !== 'castFree' || !run.ids.includes(id) || !castableFree(state, id)) return state;
    const spell = pixiSandboxIsSpell(state.cards[id].typeLine);
    const cast = { ...state, spellsThisTurn: state.spellsThisTurn + 1, pending: null };
    const placed = moveCard(updateCard(cast, id, card => ({ ...card, copies: state.spellsThisTurn })), id, spell ? 'stack' : 'battlefield', labels, true);
    const next = log(spell ? updateCard(placed, id, card => ({ ...card, exileAfter: true })) : placed, fill(labels.logCastFree, { name: state.cards[id].name }));
    const after = { ...run, ...(run.copy ? { copy: { ...run.copy, cast: true } } : {}), count: run.count - 1, ids: run.ids.filter(entry => entry !== id) };
    return after.count > 0 && after.ids.length ? { ...next, pending: after } : finishPick(next, after, labels);
}

/** The step a parked run waits on. */
function runStep(state, run) {
    return abilityOf(state, run?.cardId, run?.ability, run?.later)?.steps[run.from] ?? null;
}

/** Ends the step a pick answered, then runs the rest of the ability; `skip` more steps when it was declined. */
function finishPick(state, run, labels, skip = 0) {
    const next = { ...state, pending: null };
    return run.only ? next : runAbility(next, { ...run, agreed: false, from: run.from + 1 + skip }, labels);
}

/** One card of an order (`rest`): below those already placed; the last one left goes by itself. */
function pickOrdered(state, run, step, id, labels) {
    if (!run.ids.includes(id) || run.picked.includes(id)) return state;
    const picked = [...run.picked, id];
    const left = run.ids.filter(entry => !picked.includes(entry));
    if (left.length > 1) {
        return { ...moveBelow(state, id, step.to, run.picked.length, labels), pending: { ...run, picked, count: left.length } };
    }
    return finishOrder(moveBelow(state, id, step.to, run.picked.length, labels), { ...run, picked }, step, labels);
}

/** The cards nobody placed keep the order they lie in, below the others. */
function finishOrder(state, run, step, labels) {
    const left = run.ids.filter(id => !run.picked.includes(id));
    const placed = left.reduce((current, id, index) => moveBelow(current, id, step.to, run.picked.length + index, labels), state);
    const names = [...run.picked, ...left].map(id => state.cards[id].name).join(', ');
    return finishPick(log(placed, fill(labels.logOrdered, { name: state.cards[run.cardId].name, zone: zoneName(step.to, labels), names })), run, labels);
}

/** One looked-at card of a scry or a surveil: on top below those kept so far, or away. */
function pickSorted(state, run, step, action, labels) {
    if (!run.ids.includes(action.id) || !['libraryTop', step.to].includes(action.to)) return state;
    const kept = action.to === 'libraryTop';
    const moved = log(moveBelow(state, action.id, action.to, run.picked.length, labels),
        fill(labels.logMove, { name: state.cards[action.id].name, zone: zoneName(action.to, labels) }));
    const next = {
        ...run,
        count: run.count - 1,
        ids: run.ids.filter(id => id !== action.id),
        picked: kept ? [...run.picked, action.id] : run.picked,
    };
    return next.ids.length ? { ...moved, pending: next } : finishPick(moved, run, labels);
}

function pick(state, action, labels) {
    const run = state.pending;
    const card = state.cards[action.id];
    if (!run || !card || !run.zone || pixiSandboxZoneOf(state, action.id) !== run.zone) return state;
    if (run.op === 'discard') {
        const discarded = log(moveCard(state, action.id, 'graveyard', labels, true), fill(labels.logDiscarded, { name: card.name }));
        return run.count > 1 ? { ...discarded, pending: { ...run, count: run.count - 1 } } : finishPick(discarded, run, labels);
    }
    const source = state.cards[run.cardId];
    const step = runStep(state, run);
    if (step && run.op === 'order') return pickOrdered(state, run, step, action.id, labels);
    if (step && run.op === 'sort') return pickSorted(state, run, step, action, labels);
    if (!step || !pixiSandboxSearchMatches(step.filter, card)) return state;
    if (run.op === 'entryDiscard') {
        if (action.id === run.cardId) return state;
        const paid = moveCard(moveCard(state, action.id, 'graveyard', labels, true), run.cardId, 'battlefield', labels, true);
        return finishPick(log(paid, fill(labels.logEntryPaid, { name: source.name, card: card.name })), run, labels);
    }
    if (PIXI_SANDBOX_CHOICE_OPS.includes(run.op)) {
        if (!choosable(state, step, run.zone, run.picked, run.cardId).includes(action.id)) return state;
        const known = remember(state, card);
        const moved = step.act ? known : moveBelow(known, action.id, step.to, run.picked.length, labels);
        const chosen = step.act ? actOn(known, action.id, step, labels) : log(
            step.tapped
                ? updateCard(moved, action.id, current => ({ ...current, tapped: true }))
                : step.cost ? moved : keepWith(moved, source, action.id),
            fill(labels[pixiSandboxVerbLog(step)], { name: card.name, zone: zoneName(step.to, labels) }),
        );
        const picked = [...run.picked, action.id];
        const more = run.count > 1 && choosable(chosen, step, run.zone, picked, run.cardId).length > 0;
        return more ? { ...chosen, pending: { ...run, count: run.count - 1, picked } } : finishPick(chosen, run, labels);
    }
    const to = step.to ?? (PIXI_SANDBOX_SEARCH_DESTINATIONS.includes(action.to) ? action.to : 'hand');
    // To the top of the library, the shuffle comes first, so the card stays on top.
    const shuffledFirst = to === 'libraryTop' && step.shuffle ? reduceAction(state, { type: 'shuffle' }, labels) : state;
    let moved = moveCard(shuffledFirst, action.id, to, labels, true);
    if (to === 'battlefield' && step.tapped) moved = updateCard(moved, action.id, current => ({ ...current, tapped: true }));
    moved = log(moved, fill(labels.logSearched, { name: card.name, zone: zoneName(to, labels) }));
    if (step.shuffle && to !== 'libraryTop') moved = reduceAction(moved, { type: 'shuffle' }, labels);
    return finishPick(moved, run, labels);
}

/**
 * The player's answer without a card: a plain draw rather than a dredge, no X (the card is not played), Done after a manual step, "none" (or
 * "that is all") for a "may" choice, No to a "may" step and "as they lie" for
 * an order go on with the ability; a declined entry cost sends the
 * permanent to the graveyard; Stop on a search or a discard leaves the rest
 * of the ability to the player.
 */
function stopPick(state, labels) {
    const run = state.pending;
    if (run?.op === 'dredge') return answerDraw(state, null, labels);
    // X not chosen: the card stays where it is.
    if (run?.op === 'x') return { ...state, pending: run.resume };
    // Tapped or untapped has its two buttons.
    if (run?.op === 'enterTapped') return state;
    const card = state.cards[run?.cardId];
    if (!card) return state;
    const step = runStep(state, run);
    // "That is all": the choice ends with the options already taken.
    if (run.op === 'either') {
        const taken = run.chosen?.[run.from] ?? [];
        return step.ask === 'mode' && taken.length >= step.min ? finishPick(state, run, labels, step.size) : state;
    }
    if (run.op === 'castFree') return finishPick(log(state, fill(labels.logCastFreeLeft, { name: card.name })), run, labels);
    if (run.op === 'manual') return finishPick(log(state, fill(labels.logManualDone, { name: card.name })), run, labels);
    if (PIXI_SANDBOX_CHOICE_OPS.includes(run.op)) {
        if (!step?.may || (step.anyone && !step.skip && !run.picked.length)) return state;
        return run.picked.length
            ? finishPick(state, run, labels)
            : finishPick(log(state, fill(labels.logChoseNothing, { name: card.name })), run, labels, step.skip);
    }
    if (run.op === 'confirm') {
        const effect = pixiSandboxStepLabel({ ...step, may: false }, labels);
        return finishPick(log(state, fill(labels.logDeclined, { name: card.name, effect })), run, labels, step.skip);
    }
    if (run.op === 'order') return finishOrder(state, run, step, labels);
    if (run.op === 'sort') return finishPick(putAway(state, card, run.ids, { to: 'libraryTop' }, labels, run.picked.length), run, labels);
    if (run.op === 'entryDiscard') {
        return log(moveCard({ ...state, pending: null }, card.id, 'graveyard', labels, true), fill(labels.logEntryDeclined, { name: card.name }));
    }
    return log({ ...state, pending: null }, fill(labels.logByHand, { name: card.name }));
}

/** A manual step's hint, done in one click: on the ability's own card, or the player's. */
function applyHint(state, card, hint, labels) {
    const onField = pixiSandboxZoneOf(state, card.id) === 'battlefield';
    switch (hint.op) {
    case 'move': return moveCard(state, card.id, hint.to, labels);
    case 'tap':
    case 'untap':
        return onField ? updateCard(state, card.id, current => ({ ...current, tapped: hint.op === 'tap' })) : state;
    case 'counter': {
        if (!onField) return state;
        return addCounters(state, card.id, hint.counter, hint.count);
    }
    case 'token': return makeTokens(state, hint, labels);
    case 'life':
        return log({ ...state, life: state.life + hint.amount },
            fill(hint.amount > 0 ? labels.logLifeGained : labels.logLifeLost, { count: Math.abs(hint.amount) }));
    case 'draw': return reduceAction(state, { type: 'zoneMove', from: 'library', to: 'hand', count: hint.count }, labels);
    case 'mill': return zoneMove(state, 'library', 'graveyard', hint.count, labels);
    default: return state;
    }
}

function hintLabel(hint, card, labels) {
    switch (hint.op) {
    case 'move': return fill(labels.hintMove, { name: card.name, zone: zoneName(hint.to, labels) });
    case 'tap': return fill(labels.hintTap, { name: card.name });
    case 'untap': return fill(labels.hintUntap, { name: card.name });
    case 'counter': return fill(labels.hintCounter, { count: hint.count, counter: hint.counter, name: card.name });
    case 'life': return fill(hint.amount > 0 ? labels.hintGainLife : labels.hintLoseLife, { count: Math.abs(hint.amount) });
    case 'token': return pixiSandboxStepLabel({ ...hint, op: 'token' }, labels);
    case 'draw': return pixiSandboxStepLabel({ op: 'draw', count: hint.count }, labels);
    case 'mill': return pixiSandboxStepLabel({ op: 'mill', count: hint.count }, labels);
    default: return '';
    }
}

/**
 * A random pick: that many different cards of a zone among those that fit, or
 * all of them when there are fewer, and the log says so. They stay where they
 * are, shown, until the player sends them somewhere; `discard` sends them to
 * the graveyard at once.
 */
function randomPick(state, request, labels, discard = false) {
    const { count, words, zone } = request;
    const [ids, rng] = pixiTakeAtRandom(pixiRandomPool(state, request), Math.min(count, state.zones[zone].length), state.rng);
    if (!ids.length) {
        return log({ ...state, random: discard ? null : { zone, wanted: count, ids: [], words } }, fill(labels.logRandomNothing, { zone: zoneName(zone, labels) }));
    }
    const names = ids.map(id => state.cards[id].name).join(', ');
    const fewer = ids.length < count ? ` ${fill(labels.logRandomFewer, { count: ids.length, wanted: count })}` : '';
    if (discard) {
        const gone = ids.reduce((current, id) => moveCard(current, id, 'graveyard', labels, true), { ...state, rng, random: null });
        return log(gone, fill(labels.logRandomDiscard, { names }) + fewer);
    }
    return log({ ...state, rng, random: { zone, wanted: count, ids, words } },
        fill(words ? labels.logRandomFilter : labels.logRandom, { filter: words, names, zone: zoneName(zone, labels) }) + fewer);
}

/** Sends cards of the random pick to one place, the first one highest in a library; the others stay on screen. */
function randomMove(state, ids, to, labels) {
    const { zone } = state.random ?? {};
    const moving = pixiRandomPicked(state).filter(id => ids.includes(id));
    if (!moving.length || to === zone || !PIXI_SANDBOX_RANDOM_DESTINATIONS.includes(to)) return state;
    const names = moving.map(id => state.cards[id].name).join(', ');
    const moved = moving.reduce((current, id, index) => moveBelow(current, id, to, index, labels), state);
    const left = pixiRandomPicked(moved).filter(id => !moving.includes(id));
    return log({ ...moved, random: left.length ? { ...moved.random, ids: left } : null },
        fill(labels.logZoneMove, { count: moving.length, from: zoneName(zone, labels), zone: zoneName(to, labels), names }));
}

function canMulligan(state) {
    return !state.kept && state.toBottom === 0 && state.mulligans < PIXI_SANDBOX_OPENING_HAND;
}

/** Turn 1 starts once the kept hand has given its cards to the bottom. */
function startIfReady(state, labels) {
    if (state.toBottom > 0) return state;
    return log({ ...state, kept: true, turn: 1 }, fill(labels.logKeep, { count: state.zones.hand.length }));
}

function reduceAction(state, action, labels) {
    switch (action?.type) {
    case 'restart': {
        const deck = Object.values(state.cards).filter(card => !card.token);
        const main = deck.filter(card => card.origin === 'main');
        const [library, rng] = shuffled(main.map(card => card.id).sort(), Number(action.seed) | 0);
        const cards = Object.fromEntries(deck.map(card => [card.id, {
            ...pixiSandboxFrontUp(card), tapped: false, plusOne: 0, counters: 0, attachedTo: null, exiledWith: null, playableUntil: null, copies: 0, exileAfter: false,
        }]));
        const fresh = {
            ...state,
            rng,
            cards,
            seen: [],
            zones: { ...emptyZones(), library, ...homeZones(deck) },
            mulligans: 0,
            toBottom: 0,
            kept: false,
            turn: 0,
            life: state.startingLife,
            ...pixiSandboxOpponentsStart(state.opponentSetting),
            nextToken: 1,
            offers: [],
            later: [],
            lastPicked: [],
            pending: null,
            random: null,
            entering: [],
            mana: {},
            spellsThisTurn: 0,
            log: [],
        };
        return log(drawCards(fresh, PIXI_SANDBOX_OPENING_HAND), labels.logRestart);
    }
    case 'shuffle':
        return log(shuffleLibrary(state), labels.logShuffle);
    case 'draw':
        // While a draw waits (dredge), Draw is its plain answer.
        if (state.pending?.op === 'dredge') return answerDraw(state, null, labels);
        return drawOrAsk(state, 1, current => (current.zones.library.length ? log(drawCards(current, 1), labels.logDraw) : log(current, labels.logEmpty)));
    // The waiting draw replaced by a dredge card of the graveyard.
    case 'dredge':
        return state.pending?.op === 'dredge' ? answerDraw(state, action.id ?? '', labels) : state;
    case 'mulligan': {
        if (!canMulligan(state)) return state;
        const mulligans = state.mulligans + 1;
        const next = drawCards({
            ...shuffleLibrary({ ...state, zones: { ...state.zones, hand: [] } }, [...state.zones.library, ...state.zones.hand]),
            mulligans,
        }, PIXI_SANDBOX_OPENING_HAND);
        return log(next, fill(labels.logMulligan, { count: PIXI_SANDBOX_OPENING_HAND - pixiMulliganBottom(mulligans, state.freeMulligans) }));
    }
    case 'bottom':
        if (state.toBottom <= 0 || !state.zones.hand.includes(action.id)) return state;
        return startIfReady({ ...moveCard(state, action.id, 'libraryBottom', labels), toBottom: state.toBottom - 1 }, labels);
    case 'keep':
        // As in a match: keep first, then the cards for the bottom, then turn 1.
        if (state.kept || state.toBottom > 0) return state;
        return startIfReady({ ...state, toBottom: Math.min(state.zones.hand.length, pixiMulliganBottom(state.mulligans, state.freeMulligans)) }, labels);
    case 'move':
        return moveCard(state, action.id, action.to, labels);
    // Dropped around the board: it stays there, the last one dropped on top.
    case 'setAside': {
        const place = pixiSandboxPlace(action);
        const from = pixiSandboxZoneOf(state, action.id);
        if (!place || !from) return state;
        const placed = updateCard(moveCard(state, action.id, PIXI_SANDBOX_FREE, labels, true), action.id, card => ({ ...card, place }));
        return from === PIXI_SANDBOX_FREE ? placed : log(placed, fill(labels.logSetAside, { name: state.cards[action.id].name }));
    }
    case 'tap': {
        if (pixiSandboxZoneOf(state, action.id) !== 'battlefield') return state;
        const card = state.cards[action.id];
        // Tapping a permanent that makes one kind of mana makes it.
        if (!card.tapped && manaOf(state, card).length === 1) return reduceAction(state, { type: 'tapForMana', id: action.id, option: 0 }, labels);
        return updateCard(state, action.id, current => ({ ...current, tapped: !current.tapped }));
    }
    case 'tapForMana': {
        const card = state.cards[action.id];
        const symbols = manaOf(state, card)[action.option];
        if (!symbols || card.tapped || pixiSandboxZoneOf(state, action.id) !== 'battlefield') return state;
        const tapped = updateCard(state, action.id, current => ({ ...current, tapped: true }));
        return log({ ...tapped, mana: addMana(state.mana, symbols) }, fill(labels.logMana, { name: card.name, mana: symbols }));
    }
    case 'changeMana':
        return changeManaByHand(state, action.symbol, action.delta === -1 ? -1 : 1, labels);
    case 'emptyMana':
        return Object.keys(state.mana).length ? { ...state, mana: {} } : state;
    case 'untapAll':
        return untapAll(state);
    case 'nextTurn':
        return takeTurn(state, labels, labels.logTurn, labels.logTurnWaits, true);
    // In a goldfish an extra turn plays like the next one; the log says which it was.
    case 'extraTurn':
        return takeTurn(state, labels, labels.logExtraTurn, labels.logExtraTurnWaits);
    case 'zoneMove': {
        const move = current => zoneMove(current, action.from, action.to, action.count, labels);
        // From the library to the hand is a draw.
        return state.kept && action.from === 'library' && action.to === 'hand'
            ? drawOrAsk(state, operationCount(action.count, state.zones.library.length), move)
            : move(state);
    }
    case 'look': {
        const taken = operationCount(action.count, state.zones.library.length);
        if (!taken) return state;
        const top = state.zones.library.slice(0, taken);
        const names = top.map(id => state.cards[id].name).join(', ');
        return log({ ...state, seen: [...new Set([...state.seen ?? [], ...top])] }, fill(labels.logLook, { count: taken, names }));
    }
    case 'play': {
        // Another face than the front one is up from here on.
        const card = pixiSandboxFaceUp(state.cards[action.id], action.face);
        const from = pixiSandboxZoneOf(state, action.id);
        if (!card || !from || !PLAYABLE_FROM.has(from)) return state;
        // Every card but a land is cast: one more spell for storm, which copies it once per spell before it.
        const counted = /\bLand\b/u.test(frontFace(card.typeLine))
            ? updateCard(state, action.id, () => card)
            : updateCard({ ...state, spellsThisTurn: state.spellsThisTurn + 1 }, action.id, () => (card.storm ? { ...card, copies: state.spellsThisTurn } : card));
        const due = castCost(state, card, from);
        // A cost with X the pool can pay for asks which X first.
        if (due?.cost.x && !Number.isInteger(action.x)) {
            const most = pixiSandboxMaxX(state.mana, due.cost, { change: due.change, needs: handNeeds(state, action.id) });
            if (most > 0) return { ...state, pending: { op: 'x', zone: null, count: most, cardId: action.id, then: action, resume: state.pending } };
        }
        const [spent, paid] = due ? payCast(counted, card, due, action.x ?? 0, labels) : [counted, ''];
        // The X it was cast with, for what it does with it.
        const cast = Number.isInteger(action.x) || Number.isInteger(card.castX) ? updateCard(spent, action.id, current => ({ ...current, castX: action.x ?? null })) : spent;
        const say = line => `${fill(line, { name: card.name })}${paid}`;
        if (pixiSandboxIsSpell(card.typeLine)) {
            return log(moveCard(cast, action.id, 'stack', labels, true), say(labels.logCast));
        }
        // An entry cost (Mox Diamond) is asked first: paid, the permanent enters; declined, it goes to the graveyard.
        const entering = (card.abilities ?? []).findIndex(ability => ability.when === 'entering');
        if (entering >= 0 && !state.pending) {
            const asked = runAbility(log(cast, say(labels.logCast)), { cardId: action.id, ability: entering, from: 0, only: false }, labels);
            if (asked.pending || pixiSandboxZoneOf(asked, action.id) !== from) return asked;
            return log(moveCard(asked, action.id, 'battlefield', labels, true), fill(labels.logPlay, { name: card.name }));
        }
        return log(moveCard(cast, action.id, 'battlefield', labels, true), say(labels.logPlay));
    }
    case 'resolve': {
        const id = action.id ?? state.zones.stack.at(-1);
        if (!id || !state.zones.stack.includes(id)) return state;
        return log(moveCard(state, id, afterStack(state, id), labels, true), fill(labels.logResolve, { name: state.cards[id].name }));
    }
    // The random panel: opened on a zone, a pick, what becomes of it, closed.
    case 'randomOpen':
        return PIXI_SANDBOX_RANDOM_ZONES.includes(action.zone) ? { ...state, random: { zone: action.zone, wanted: 1, ids: null, words: '' } } : state;
    case 'randomPick': {
        const request = pixiRandomRequest(action);
        return request ? randomPick(state, request, labels, action.discard === true && request.zone === 'hand') : state;
    }
    case 'randomMove':
        return randomMove(state, action.ids ?? [], action.to, labels);
    case 'randomLeave':
        return state.random ? { ...state, random: null } : state;
    // A token by name (a card's effect): the deck's printing when it has one.
    case 'tokenNamed':
        return makeTokens(state, { token: action.name, count: action.count }, labels);
    // A card's ability: all its steps, or one (`step`), from where the card stands.
    case 'ability': {
        const ability = abilityOf(state, action.id, action.ability, action.later);
        if (!ability || state.pending) return state;
        const only = Number.isInteger(action.step);
        // One of the times it was offered.
        const offers = state.offers.flatMap(entry => {
            if (entry.cardId !== action.id || entry.ability !== action.ability || entry.later !== action.later || (entry.copy && !action.copy)) return [entry];
            return entry.times > 1 ? [{ ...entry, times: entry.times - 1 }] : [];
        });
        const copy = action.copy ? state.offers.find(entry => entry.cardId === action.id && entry.copy)?.copy : null;
        if (action.copy && !copy) return state;
        // An ability that works from the hand is not a play of the card.
        const played = pixiSandboxZoneOf(state, action.id) === 'hand' && ability.zone !== 'hand' ? reduceAction(state, { type: 'play', id: action.id, x: action.x }, labels) : state;
        // X or an entry cost asked while playing it comes first.
        if (played.pending) return played.pending.op === 'x' ? { ...played, pending: { ...played.pending, then: action } } : played;
        const ran = runAbility({ ...played, offers, lastPicked: [] },
            { cardId: action.id, ability: action.ability, ...(Number.isInteger(action.later) ? { later: action.later } : {}), ...(copy ? { copy } : {}), from: only ? action.step : 0, only }, labels);
        // A spell played and run from the hand resolves, unless a pick is still to come.
        const spell = played !== state && ran.zones.stack.includes(action.id) && !ran.pending && !ran.offers.some(entry => entry.cardId === action.id && entry.copy);
        return spell ? reduceAction(ran, { type: 'resolve', id: action.id }, labels) : ran;
    }
    case 'pickOption':
        return state.pending?.op === 'either' ? pickOption(state, action.option, labels) : state;
    case 'castFree':
        return castFree(state, action.id, labels);
    case 'enterTapped':
        return state.pending?.op === 'enterTapped' ? answerEnter(state, action.index, labels) : state;
    // No more copies, whatever this one waits for: the spell leaves the stack.
    case 'stopCopies': {
        const run = state.pending;
        if (!run?.copy) return state;
        const { name } = state.cards[run.cardId];
        return reduceAction(log({ ...state, pending: null }, fill(labels.logCopiesStopped, { name })), { type: 'resolve', id: run.cardId }, labels);
    }
    case 'pick':
        return pick(state, action, labels);
    // A target of any controller: an opponent's, or one of the player's to click.
    case 'pickTheirs': {
        const run = state.pending;
        const step = runStep(state, run);
        if (!step?.anyone || run.op !== 'pick' || run.picked.length) return state;
        return finishPick(onTheirs(state, state.cards[run.cardId], step, labels.logTheirs, labels), run, labels);
    }
    case 'pickMine':
        return runStep(state, state.pending)?.anyone && state.pending.op === 'pick' ? { ...state, pending: { ...state.pending, mine: true } } : state;
    case 'stopPick':
        return stopPick(state, labels);
    // Yes to "you may": the step runs, then the rest.
    case 'confirm':
        return state.pending?.op === 'confirm' ? runAbility(state, { ...state.pending, agreed: true }, labels) : state;
    case 'hint': {
        const run = state.pending;
        const card = state.cards[run?.cardId];
        const hint = runStep(state, run)?.hints?.[action.index];
        if (run?.op !== 'manual' || !hint || run.done.includes(action.index)) return state;
        return applyHint({ ...state, pending: { ...run, done: hint.repeat ? run.done : [...run.done, action.index] } }, card, hint, labels);
    }
    // One mana of a step that lets the player choose; the last one goes on with the ability.
    case 'pickMana': {
        const run = state.pending;
        const symbols = run?.op === 'mana' ? runStep(state, run)?.options?.[action.option] : null;
        if (!symbols) return state;
        const added = log({ ...state, mana: addMana(state.mana, symbols) }, fill(labels.logManaAdded, { name: state.cards[run.cardId].name, mana: symbols }));
        return run.count > 1 ? { ...added, pending: { ...run, count: run.count - 1 } } : finishPick(added, run, labels);
    }
    // Who a step is for: the ability goes on, with that player for the rest of it.
    case 'pickFoe': {
        const { pending: run, ...rest } = state;
        if (run?.op !== 'foe' || !(run.ids.includes(action.id) || (action.id === 'self' && run.self))) return state;
        return runAbility({ ...rest, pending: null }, { ...run, aim: action.id, agreed: true }, labels);
    }
    case 'opponents':
        return pixiSandboxOpponentsReduce(state, action, labels);
    // The X of the card being played: the play that asked goes on with it.
    case 'pickX': {
        const run = state.pending;
        if (run?.op !== 'x' || !Number.isInteger(action.x) || action.x < 0 || action.x > run.count) return state;
        return reduceAction({ ...state, pending: run.resume }, { ...run.then, x: action.x }, labels);
    }
    // A number the card gives and the table does not know: the step runs with it, and so do those that share it.
    case 'pickAmount': {
        const run = state.pending;
        const step = runStep(state, run);
        if (run?.op !== 'amount' || !step?.ask || !Number.isInteger(action.count) || action.count < 0 || action.count > run.count) return state;
        return runAbility({ ...state, pending: null }, { ...run, agreed: true, amounts: { ...run.amounts, [step.ask]: action.count } }, labels);
    }
    case 'dismiss':
        return { ...state, offers: [] };
    case 'token': {
        const choice = state.tokenChoices[action.index];
        if (!choice) return state;
        const count = Math.max(1, Math.min(PIXI_SANDBOX_MAX_STEP_COUNT, Math.floor(Number(action.count)) || 1));
        return addTokens(state, Array.from({ length: count }, () => choice), labels, fill(labels.logToken, { name: count > 1 ? `${count} × ${choice.name}` : choice.name }));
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
        const zones = { ...state.zones, hand: [...state.zones.hand, action.id] };
        return log(shuffleLibrary({ ...state, zones }, rest), fill(labels.logTutor, { name: card.name }));
    }
    case 'attach': {
        const card = state.cards[action.id];
        const target = state.cards[action.target];
        const onField = id => pixiSandboxZoneOf(state, id) === 'battlefield';
        if (!card || !target || action.id === action.target || !onField(action.id) || !onField(action.target)) return state;
        if (!pixiSandboxAttaches(card.typeLine) || target.attachedTo) return state;
        return log(updateCard(state, action.id, current => ({ ...current, attachedTo: action.target })),
            fill(labels.logAttach, { name: card.name, target: target.name }));
    }
    case 'unattach': {
        const card = state.cards[action.id];
        if (!card?.attachedTo) return state;
        return log(updateCard(state, action.id, current => ({ ...current, attachedTo: null })), fill(labels.logUnattach, { name: card.name }));
    }
    case 'life':
        return { ...state, life: state.life + (Number(action.delta) || 0) };
    default:
        return state;
    }
}

/**
 * A card's abilities in its menu, first: one entry per ability that runs all
 * its steps, then each step of a multi-step ability alone. From the hand, a
 * card's spell or "enters" ability plays it first ("Play: Mill 3").
 */
function pixiSandboxAbilityMenu(state, card, zone, labels, freeTokens) {
    const fromHand = zone === 'hand' ? (pixiSandboxIsSpell(card.typeLine) ? 'resolve' : 'enters') : null;
    const wanted = fromHand ? [fromHand] : ABILITIES_BY_ZONE[zone] ?? [];
    // What a chapter gives comes with it; a Saga whose lore counters were all taken off offers everything.
    const reached = ({ chapters, when }) => when !== 'activated' || !chapters || !card.counters || Math.min(...chapters) <= card.counters;
    const abilities = [
        ...(card.abilities ?? []).map((ability, index) => ({ ability, index })),
        ...(zone === 'battlefield' ? grantsFor(state, card) : [])
            .flatMap(({ source, grant, at }) => grant.abilities.map((ability, place) => ({ ability, index: `${source.id}~${at}~${place}`, from: source.name }))),
    ].filter(({ ability }) => (ability.zone ? ability.zone === zone : wanted.includes(ability.when)) && reached(ability));
    const whole = abilities.map(({ ability, index, from }) => ({
        id: `ability:${index}`,
        label: fill(from ? labels.suggestion : fromHand && !ability.zone ? labels.playThen : labels[WHEN_LABELS[ability.chapters ? 'chapter' : ability.when]] ?? '{effect}', {
            card: from,
            chapters: ability.chapters?.join(', '),
            effect: pixiSandboxAbilityLabel(ability, labels),
        }),
        primary: true,
    }));
    // A token the card can always make for free is not offered a second time as a step alone.
    const twice = step => step.op === 'token' && freeTokens.has(step.token.toLowerCase());
    const steps = abilities.flatMap(({ ability, index }) => ((fromHand && !ability.zone) || ability.steps.length < 2 ? [] : ability.steps
        // A choice runs with the whole ability only.
        .map((step, at) => ({ id: `step:${index}:${at}`, label: ability.steps.some(entry => entry.op === 'either') || twice(step) ? '' : pixiSandboxStepLabel(step, labels) }))
        .filter(entry => entry.label)));
    return [...whole, ...steps];
}

/** A creature sent at an opponent from its own menu; one whose power is not a number opens the attack instead. */
function attackItems(state, card, labels) {
    const attacker = pixiSandboxAttackers(state).find(entry => entry.id === card.id);
    if (!attacker) return [];
    if (attacker.damage === null) return [{ id: 'attack', label: labels.attackChoose, primary: true }];
    const foes = pixiSandboxFoes(state);
    return foes.map(foe => ({
        id: `attack:${foe.id}`,
        label: fill(state.opponents.length > 1 ? labels.attackFoeFor : labels.attackFor, { count: attacker.damage, foe: pixiSandboxFoeName(state, foe, labels) }),
        primary: true,
    }));
}

/** The menu of a card where it stands: what the player may do with it. */
export function pixiSandboxGameCardMenu(state, card, zone, labels = defaultPixiSandboxGameLabels) {
    // Before the opening hand is kept, a card only shows itself; then the cards for the bottom are chosen.
    if (!state.kept) return zone === 'hand' && state.toBottom > 0 ? [{ id: 'bottom', label: labels.bottom, primary: true }] : [];
    const tokens = pixiSandboxTokenMenu(state, card, labels);
    const freeTokens = new Set(tokens.map(({ id }) => state.tokenChoices[Number(id.split(':')[1])].name.toLowerCase()));
    const items = pixiSandboxAbilityMenu(state, card, zone, labels, freeTokens);
    if (zone === 'library' && card.id !== shownLibraryTop(state)) items.push({ id: 'tutor', label: labels.takeIt, primary: true });
    else if (PLAYABLE_FROM.has(zone)) {
        const due = castCost(state, card, zone);
        const label = due ? fill(labels.playFor, { mana: pixiSandboxCostText(due.cost, due.change) }) : labels.play;
        items.push({ id: 'play', label, primary: true, shortcut: 'P' });
        (card.faces ?? []).forEach((face, index) => {
            const cost = castCost(state, pixiSandboxFaceUp(card, index), zone);
            const mana = cost && pixiSandboxCostText(cost.cost, cost.change);
            items.push({ id: `face:${index}`, label: fill(cost ? labels.playFaceFor : labels.playFace, { mana, name: face.name }), primary: true });
        });
    }
    if (zone === 'stack') items.push({ id: 'resolve', label: labels.resolve, primary: true });
    if (zone === 'battlefield') {
        const mana = card.tapped ? [] : manaOf(state, card);
        // One entry per kind of mana it makes; with one, Tap (T, a double-click) makes it.
        if (mana.length > 1) mana.forEach((symbols, index) => items.push({ id: `mana:${index}`, label: fill(labels.tapForMana, { mana: symbols }), primary: true }));
        const tapLabel = card.tapped ? labels.untap : mana.length === 1 ? fill(labels.tapForMana, { mana: mana[0] }) : labels.tap;
        items.push(
            { id: 'tap', label: tapLabel, primary: true, shortcut: 'T' },
            ...attackItems(state, card, labels),
            { id: 'plus-one:add', label: labels.addPlusOne },
            { id: 'plus-one:remove', label: labels.removePlusOne, disabled: card.plusOne <= 0 },
            { id: 'counter:add', label: labels.addCounter },
            { id: 'counter:remove', label: labels.removeCounter, disabled: card.counters <= 0 },
        );
        // An Equipment or an Aura: one entry per permanent it can go on (creatures first).
        if (pixiSandboxAttaches(card.typeLine)) {
            const hosts = state.zones.battlefield
                .filter(id => state.cards[id] && state.cards[id] !== card && !state.cards[id].attachedTo && id !== card.attachedTo)
                .sort((left, right) => Number(pixiSandboxRow(state.cards[left]) !== 'creature') - Number(pixiSandboxRow(state.cards[right]) !== 'creature'));
            for (const id of hosts) items.push({ id: `attach:${id}`, label: fill(labels.attachTo, { name: state.cards[id].name }), primary: true });
            if (card.attachedTo) items.push({ id: 'unattach', label: labels.unattach });
        }
    }
    items.push(...tokens);
    for (const move of DESTINATIONS) {
        if (move.to === zone) continue;
        items.push({ id: `move:${move.to}`, label: labels[move.label], shortcut: move.shortcut });
    }
    if (zone === 'battlefield' || zone === 'hand') items.push({ id: 'copy-token', label: labels.tokenCopy });
    return items;
}

/**
 * Where a card may be dragged: the zones of its menu, the battlefield (which
 * plays it, as its menu does) and, for an Equipment or an Aura in play, each
 * permanent it can go on; anywhere else, it is set aside.
 */
export function pixiSandboxGameCardDrops(state, card, zone, labels = defaultPixiSandboxGameLabels) {
    const menu = pixiSandboxGameCardMenu(state, card, zone, labels);
    const has = id => menu.some(item => item.id === id);
    if (has('bottom')) return [{ id: 'libraryBottom', label: labels.toLibraryBottom }];
    return [
        ...DESTINATIONS.filter(({ to }) => has(`move:${to}`)).map(({ label, to }) => ({ id: to, label: labels[label] })),
        ...menu.filter(item => item.id.startsWith('attach:')).map(item => ({ id: item.id, label: item.label, target: item.id.slice('attach:'.length) })),
        ...(state.kept ? [{ id: PIXI_SANDBOX_FREE, label: labels.toFree, anywhere: true }] : []),
    ];
}

/**
 * The menu of a whole zone (the pile's menu in the zone viewer): one generic
 * operation per source and destination, `zone:<from>:<to>`. A `counted` entry
 * takes the number the player sets ({count} in its label); the others take
 * every card of the zone. `shows` turns up cards of a zone that lies face down
 * (the library): the `top` ones just looked at, or `all` of them, in their order.
 */
export function pixiSandboxGameZoneMenu(state, zone, labels = defaultPixiSandboxGameLabels) {
    const size = state.zones[zone]?.length ?? 0;
    if (!state.kept || !ZONE_SOURCES.includes(zone) || !size) return [];
    if (zone === 'library') {
        return [
            ...LIBRARY_OPERATIONS.map(operation => ({
                id: `zone:library:${operation.to}`,
                label: labels[operation.label],
                counted: true,
                ...(operation.to === 'look' ? { shows: 'top' } : {}),
            })),
            { id: 'zone:library:shuffle', label: labels.zoneShuffle },
            // Nothing changes in the game: the table shows the cards.
            { id: 'zone:library:search', label: labels.zoneSearch, shows: 'all' },
            { id: 'zone:library:random', label: labels.zoneRandom },
        ];
    }
    return [
        ...PILE_TARGETS.filter(to => to !== zone).map(to => ({
            id: `zone:${zone}:${to}`,
            label: to === 'libraryShuffle' ? labels.zoneShuffleIn : fill(labels.zoneAllTo, { zone: zoneName(to, labels) }),
        })),
        ...(PIXI_SANDBOX_RANDOM_ZONES.includes(zone) ? [{ id: `zone:${zone}:random`, label: labels.zoneRandom }] : []),
    ];
}

/** "Random" in the dock: discard one card by chance, or open the random panel on a zone. */
function randomAction(state, labels) {
    return {
        id: 'random',
        label: labels.random,
        items: [
            { id: 'random-discard', label: labels.randomDiscard, primary: true, disabled: !state.zones.hand.length },
            ...PIXI_SANDBOX_RANDOM_ZONES.map(zone => ({
                id: `random:${zone}`,
                label: fill(labels.randomFrom, { zone: zoneName(zone, labels) }),
                disabled: !state.zones[zone].length,
            })),
        ],
    };
}

/**
 * The random panel of a scene: the zone, what a filter can ask there and,
 * once picked, the cards. The library only tells what the whole decklist
 * holds, never what is left in it (`cards` null: no count of the cards that fit).
 */
function sandboxRandom(state, labels) {
    if (!state.random) return null;
    const { ids, wanted, words, zone } = state.random;
    const hidden = zone === 'library';
    const cards = hidden ? deckCards(state) : state.zones[zone].map(id => state.cards[id]);
    const facts = ({ colors, everyType, manaValue, power, toughness, typeLine }) => ({ colors, everyType, manaValue, power, toughness, typeLine });
    return {
        zone,
        zones: PIXI_SANDBOX_RANDOM_ZONES.map(entry => ({ id: entry, label: zoneName(entry, labels), count: state.zones[entry].length })),
        wanted,
        words,
        cards: hidden ? null : cards.map(facts),
        types: pixiZoneFilters(cards).map(({ count, type }) => (hidden ? { type } : { type, count })),
        ...pixiFilterOffers(cards),
        creatureTypes: pixiCreatureTypes(deckCards(state)),
        picked: ids && pixiRandomPicked(state).map(id => ({ id, name: state.cards[id].name, imageUrl: state.cards[id].imageUrl, typeLine: state.cards[id].typeLine })),
        destinations: PIXI_SANDBOX_RANDOM_DESTINATIONS.filter(to => to !== zone).map(to => ({ id: to, label: zoneName(to, labels) })),
    };
}

const deckCards = state => Object.values(state.cards).filter(card => !card.token);

/**
 * The table's commands: the opening hand first, then the turn's. The primary one
 * sits where a match's pass button does: Resolve while the stack holds a spell,
 * Pass turn otherwise.
 */
export function pixiSandboxGameActions(state, labels = defaultPixiSandboxGameLabels) {
    const stacked = state.zones.stack.length > 0;
    // The turn does not pass over a question that waits for its answer.
    const disabled = asksFirst(state);
    const actions = state.kept
        ? [
            ...(stacked ? [{ id: 'resolve', label: labels.resolve, primary: true, shortcut: 'O' }] : []),
            { id: 'next-turn', label: labels.nextTurn, primary: !stacked, shortcut: 'N', disabled },
            { id: 'extra-turn', label: labels.extraTurn, shortcut: 'X', disabled },
            ...(state.opponents.length ? [{ id: 'opponents:attack', label: labels.attack, shortcut: 'A', disabled: !pixiSandboxAttackers(state).length }] : []),
            { id: 'draw', label: labels.draw, shortcut: 'D' },
            { id: 'untap-all', label: labels.untapAll, shortcut: 'U' },
            randomAction(state, labels),
        ]
        : pixiMulliganActions({
            bottom: state.toBottom || pixiMulliganBottom(state.mulligans, state.freeMulligans),
            kept: state.toBottom > 0,
            mulliganId: canMulligan(state) ? 'mulligan' : null,
        }, labels);
    if (state.opponentSetting) actions.push({ id: 'opponents:game', label: labels.opponentsButton });
    actions.push({ id: 'restart', label: labels.restart, shortcut: 'R' });
    return actions;
}

/**
 * The abilities offered in one click when their card arrived (a spell cast, a
 * permanent with an "enters" ability), newest last; never run by themselves.
 */
export function pixiSandboxGameOffers(state, labels = defaultPixiSandboxGameLabels) {
    if (state.pending) return [];
    const offers = state.offers.filter(entry => standingOffer(state, entry)).slice(-MAX_OFFERS);
    if (!offers.length) return [];
    return [
        ...offers.map(({ cardId, ability, later, play, copy, times = 1 }) => {
            const card = state.cards[cardId];
            if (copy) {
                const last = copy.at > copy.of;
                return { id: `offer-copy:${cardId}`, label: fill(last ? labels.copyNextLast : labels.copyNext, { card: card.name, at: copy.at, count: copy.of }), suggested: true };
            }
            const label = play ? fill(labels.playExiled, { name: card.name }) : fill(labels.suggestion, {
                card: card.name,
                effect: pixiSandboxAbilityLabel(abilityOf(state, cardId, ability, later), labels),
            });
            return {
                id: play ? `play-exiled:${cardId}` : `offer:${cardId}:${ability}${later == null ? '' : `:${later}`}`,
                label: times > 1 ? fill(labels.offerTimes, { offer: label, count: times }) : label,
                suggested: true,
            };
        }),
        { id: 'dismiss', label: labels.dismiss },
    ];
}

const tokenLabel = ({ name, power, toughness }) => pixiSandboxTokenName({ token: name, power, toughness });

/** How many of a token the card's own text makes at once, when a step says it. */
function tokensMade(card, name) {
    const steps = list => list.flatMap(step => [step, ...(step.options ?? []).flatMap(option => steps(option.steps ?? []))]);
    const made = steps((card.abilities ?? []).flatMap(ability => ability.steps))
        .find(step => step.op === 'token' && !step.ask && step.token.toLowerCase() === name.toLowerCase());
    return made?.count ?? 1;
}

/**
 * The tokens the deck gives this card (`makers`), each to create by hand and for
 * free wherever the card is, whether or not its ability is known (`counted`: how many).
 */
function pixiSandboxTokenMenu(state, card, labels) {
    const maker = (card.front?.name ?? card.name).toLowerCase();
    const made = state.tokenChoices.map((choice, index) => ({ choice, index })).filter(({ choice }) => choice.makers.some(name => name.toLowerCase() === maker));
    const twice = ({ choice, index }) => made.some(other => other.index !== index && tokenLabel(other.choice) === tokenLabel(choice));
    return made.map(entry => ({
        id: `make-token:${entry.index}`,
        // Two tokens of one name and size are told apart by their type.
        label: fill(labels.makeToken, { name: twice(entry) ? `${tokenLabel(entry.choice)}, ${entry.choice.typeLine}` : tokenLabel(entry.choice) }),
        counted: true,
        count: tokensMade(card, entry.choice.name),
        maximum: PIXI_SANDBOX_MAX_STEP_COUNT,
    }));
}

/** The player's own menu (a click on the seat's portrait): life, the mana pool and the deck's tokens. */
export function pixiSandboxGamePlayerMenu(state, labels = defaultPixiSandboxGameLabels) {
    if (!state.kept) return [];
    return [
        { id: 'life:-1', label: labels.lifeDown },
        { id: 'life:+1', label: labels.lifeUp },
        ...(Object.keys(state.mana ?? {}).length ? [{ id: 'empty-mana', label: labels.emptyMana }] : []),
        ...state.tokenChoices.map((choice, index) => ({ id: `token:${index}`, label: fill(labels.effectToken, { name: tokenLabel(choice) }) })),
    ];
}

/**
 * The pick a parked ability waits for: the zone to pick from (none for a
 * manual step), what fits, the destinations to choose from when the ability
 * does not say (`each`: every card has its own), the answer without a card (`stop`, null when there is none),
 * and for a manual step its text, the card's rules text and its hints.
 */
function pixiSandboxGamePick(state, labels = defaultPixiSandboxGameLabels) {
    const pick = waitingPick(state, labels);
    const copy = state.pending?.copy;
    if (!pick || !copy) {
        // All by hand: said once, for every copy.
        const card = state.pending?.op === 'manual' ? state.cards[state.pending.cardId] : null;
        return pick && card?.copies > 0 && state.zones.stack.includes(card.id)
            ? { ...pick, text: [pick.text, fill(labels.copyByHand, { count: card.copies })].filter(Boolean).join(' ') } : pick;
    }
    // A copy of a storm spell says which one it is, and the copies can stop there.
    const stops = { id: 'stop-copies', label: labels.copyStop };
    if (state.pending.op === 'manual') return { ...pick, text: [pick.text, fill(labels.copyByHand, { count: copy.of })].filter(Boolean).join(' '), hints: [...pick.hints, stops] };
    return {
        ...pick,
        step: `${pick.step}:${copy.at}`,
        title: fill(copy.at > copy.of ? labels.copyLast : labels.copyOf, { title: pick.title, at: copy.at, count: copy.of }),
        hints: [...(pick.hints ?? []), stops],
    };
}

function waitingPick(state, labels) {
    // The cards for the bottom after a mulligan: the hand glows, a click sends one; the dock says how many.
    if (state.toBottom > 0) return { zone: 'hand', step: `bottom:${state.toBottom}`, stop: null, destinations: [], matches: () => true, title: '' };
    const run = state.pending;
    // A draw that a graveyard card may replace: one button per dredge card, or draw.
    if (run?.op === 'dredge') return {
        zone: null,
        step: `dredge:${state.turn}:${run.count}`,
        title: fill(run.count > 1 ? labels.pickDredgeMany : labels.pickDredge, { count: run.count }),
        stop: labels.dredgeDraw,
        destinations: [],
        hints: dredgeChoices(state).map(id => ({ id: `dredge:${id}`, label: fill(labels.dredge, { count: state.cards[id].dredge, name: state.cards[id].name }) })),
        matches: () => false,
    };
    // A permanent that enters with a condition: tapped or untapped, the likely answer first.
    if (run?.op === 'enterTapped') {
        const [id] = run.ids;
        const { name, oracleText } = state.cards[id];
        return {
            zone: null,
            step: `enter:${id}:${state.turn}`,
            title: fill(labels.pickEnter, { card: name }),
            detail: oracleText,
            stop: null,
            destinations: [],
            hints: pixiSandboxEnterAnswers(state, id).map(({ life, tapped }, index) => ({
                id: `enter:${index}`,
                label: tapped ? labels.enterTapped : fill(life ? labels.enterPaid : labels.enterUntapped, { count: life }),
            })),
            matches: () => false,
        };
    }
    const card = state.cards[run?.cardId];
    // The X of a card being played, up to what the pool can pay.
    if (run?.op === 'x') return {
        zone: null,
        step: `x:${run.cardId}`,
        title: fill(labels.pickX, { card: card.name }),
        stop: labels.pickXCancel,
        destinations: [],
        number: { id: 'pick-x', action: labels.pickXValue, minimum: 0, maximum: run.count },
        matches: () => false,
    };
    const step = runStep(state, run);
    if (!step) return null;
    const fitting = id => pixiSandboxSearchMatches(step.filter, state.cards[id]);
    // `step` tells one step of a run from the next: two in a row may pick in the same zone.
    const base = { zone: run.zone, step: `${run.cardId}:${run.ability}:${run.from}`, stop: labels.pickStop, destinations: [], matches: fitting };
    const destination = to => ({ id: to, label: zoneName(to, labels) });
    const inLibrary = ['libraryTop', 'libraryBottom'].includes(step.to);
    const soFar = (run.picked ?? []).map((id, index) => `${index + 1}. ${state.cards[id].name}`).join(', ');
    const orderText = soFar ? fill(labels.pickSoFar, { names: soFar }) : labels.pickHighest;
    switch (run.op) {
    case 'search': return {
        ...base,
        title: fill(labels.pickSearch, { card: card.name }),
        destinations: step.to ? [] : PIXI_SANDBOX_SEARCH_DESTINATIONS.map(destination),
    };
    case 'discard': return { ...base, title: fill(labels.pickDiscard, { card: card.name, count: run.count }), matches: () => true };
    case 'choose':
    case 'pick': {
        const allowed = new Set(choosable(state, step, run.zone, run.picked, run.cardId));
        const kinds = (step.filters ?? []).map(filter => [...filter.types, ...filter.subtypes].join(' ')).filter(Boolean).join(', ');
        // The opponent's first: it nearly always is. Then one of the player's, which can also be clicked at once.
        const aims = step.anyone && !run.picked.length;
        return {
            ...base,
            ...(aims ? {
                hints: [
                    { id: 'pick-theirs', label: labels.pickTheirs },
                    ...(run.mine ? [] : [{ id: 'pick-mine', label: labels[pixiSandboxVerbMine(step)], quiet: true }]),
                ],
            } : {}),
            title: step.act || step.verb
                ? fill(labels.pickAct, { card: card.name, effect: pixiSandboxStepLabel({ ...step, count: run.count, may: false }, labels) })
                : fill(run.op === 'pick' ? labels.pickFrom : labels.pickChoose,
                    { card: card.name, count: run.count, from: zoneName(run.zone, labels), zone: zoneName(step.to, labels) }),
            stop: step.may && !(aims && !step.skip) ? (run.picked.length ? labels.pickEnough : labels.pickSkip) : null,
            text: aims && run.mine ? labels.pickMineNow : kinds ? fill(labels.pickKinds, { kinds }) : inLibrary && run.count + run.picked.length > 1 ? orderText : '',
            matches: id => allowed.has(id),
        };
    }
    case 'order': return {
        ...base,
        title: fill(labels.pickOrder, { card: card.name, zone: zoneName(step.to, labels) }),
        stop: step.to === 'libraryBottom' ? labels.pickOrderAny : labels.pickOrderKeep,
        text: orderText,
        matches: id => run.ids.includes(id),
    };
    case 'sort': return {
        ...base,
        title: fill(labels.pickSort, { card: card.name }),
        stop: run.ids.length > 1 || run.picked.length ? labels.pickSortKeep : null,
        text: run.ids.length + run.picked.length > 1 ? orderText : '',
        destinations: ['libraryTop', step.to].map(destination),
        each: true,
        matches: id => run.ids.includes(id),
    };
    case 'confirm': {
        const effect = pixiSandboxStepLabel({ ...step, may: false }, labels);
        return {
            ...base,
            title: fill(labels.pickConfirm, { card: card.name, effect }),
            stop: labels.pickNo,
            hints: [{ id: 'pick-yes', label: fill(labels.pickYes, { effect }) }],
            matches: () => false,
        };
    }
    case 'amount': return {
        ...base,
        title: fill(labels.pickAmount, { card: card.name, effect: pixiSandboxStepLabel({ ...step, may: false }, labels) }),
        detail: card.oracleText ?? '',
        stop: null,
        number: { id: 'pick-amount', action: labels.pickAmountValue, minimum: 0, maximum: run.count, start: 1 },
        matches: () => false,
    };
    case 'foe': {
        const effect = pixiSandboxStepLabel({ ...step, may: false, who: null }, labels);
        const foes = state.opponents.filter(foe => run.ids.includes(foe.id)).map(foe => ({ id: `pick-foe:${foe.id}`, label: pixiSandboxFoeName(state, foe, labels) }));
        const self = run.self ? [{ id: 'pick-foe:self', label: labels.pickFoeSelf }] : [];
        return {
            ...base,
            title: fill(labels.pickFoe, { card: card.name, effect }),
            stop: null,
            // The likely answer first: cards for oneself, the rest for the others.
            hints: step.op === 'draw' ? [...self, ...foes] : [...foes, ...self],
            matches: () => false,
        };
    }
    case 'mana': return {
        ...base,
        title: fill(labels.pickMana, { card: card.name, count: run.count }),
        stop: null,
        hints: step.options.map((option, index) => ({ id: `pick-mana:${index}`, label: option })),
        matches: () => false,
    };
    case 'castFree': return {
        ...base,
        title: fill(labels.pickCastFree, { card: card.name }),
        stop: labels.castFreeLeave,
        hints: run.ids.map(id => ({ id: `cast-free:${id}`, label: fill(labels.castFree, { name: state.cards[id].name }) })),
        matches: () => false,
    };
    case 'either': {
        const taken = run.chosen?.[run.from] ?? [];
        const { steps } = abilityOf(state, run.cardId, run.ability, run.later);
        const mode = step.ask === 'mode';
        const options = step.options.map((option, index) => {
            const effect = pixiSandboxOptionLabel(steps, run.from, index, labels) || labels.pickConditionNothing;
            return { id: `pick-option:${index}`, label: mode ? effect : fill(index ? labels.pickConditionNo : labels.pickConditionYes, { effect }), disabled: taken.includes(index) };
        });
        return {
            ...base,
            step: `${base.step}:${taken.length}`,
            title: fill(mode ? labels.pickMode : labels.pickCondition, { card: card.name }),
            detail: card.oracleText ?? '',
            stop: mode && taken.length >= step.min ? labels.pickEnough : null,
            hints: options,
            matches: () => false,
        };
    }
    case 'entryDiscard': return {
        ...base,
        title: fill(labels.pickEntry, { card: card.name }),
        stop: labels.entryDecline,
        matches: id => id !== card.id && fitting(id),
    };
    case 'manual': return {
        ...base,
        title: fill(labels.manualTitle, { card: card.name }),
        stop: labels.manualDone,
        text: step.text ?? '',
        detail: card.oracleText ?? '',
        hints: (step.hints ?? []).map((hint, index) => ({ id: `hint:${index}`, label: hintLabel(hint, card, labels), disabled: run.done.includes(index) })),
        matches: () => false,
    };
    default: return null;
    }
}

function sceneCard(state, id, zone, labels) {
    const card = state.cards[id];
    const counters = {};
    if (card.plusOne > 0) counters['+1/+1'] = card.plusOne;
    if (card.counters > 0) counters[/\bPlaneswalker\b/u.test(frontFace(card.typeLine)) ? 'loyalty' : isSaga(card) ? 'lore' : 'charge'] = card.counters;
    const kind = zone === 'hand' ? 'hand' : zone === 'battlefield' ? pixiSandboxRow(card) : 'zone';
    const raw = { id, name: card.name, token: card.token, typeLine: card.typeLine };
    if (card.power != null) Object.assign(raw, { power: card.power, toughness: card.toughness });
    // What a filter reads (see PixiSandboxFilter).
    Object.assign(raw, { colors: card.colors, manaValue: card.manaValue, ...(card.everyType ? { everyType: card.everyType } : {}) });
    return {
        actionable: state.kept,
        attachedTo: zone === 'battlefield' ? card.attachedTo ?? null : null,
        counters,
        // Where it may be dragged, and whether a touch opens its menu instead of its quick action.
        drops: pixiSandboxGameCardDrops(state, card, zone, labels),
        faceDown: false,
        id,
        imageUrl: card.imageUrl,
        kind,
        // Shown under the permanent that exiled it.
        linkedTo: zone === 'exile' ? card.exiledWith ?? null : null,
        knownToViewer: true,
        menu: pixiSandboxGameCardMenu(state, card, zone, labels),
        name: card.name,
        // An exiled card an ability lets the player play: marked in its pile.
        ...(zone === 'exile' && canPlayExiled(state, id) ? { playable: true } : {}),
        raw,
        sourceZone: zone,
        // Without an engine: a creature that arrived this turn (the table's own state).
        state: { summoningSick: zone === 'battlefield' && state.kept && card.arrivedTurn === state.turn && pixiSandboxRow(card) === 'creature' },
        tapped: card.tapped,
        targetable: false,
        // On a touch screen one tap taps a permanent; one with a choice of mana asks first.
        tapActs: state.kept && zone === 'battlefield' && (card.tapped || manaOf(state, card).length <= 1),
        token: card.token,
        typeLine: card.typeLine,
        // Set aside: where it lies, with none of the marks of a card in the game.
        ...(zone === PIXI_SANDBOX_FREE ? { actionable: false, knownToViewer: false, place: card.place } : {}),
    };
}

const TABLE_ZONES = [
    { id: 'library', zone: 'library' },
    { id: 'graveyard', zone: 'graveyard' },
    { id: 'exile', zone: 'exile' },
    { id: 'commandZone', zone: 'command' },
    { id: 'sideboard', zone: 'sideboard' },
    // Cards revealed by an ability, face up until they are chosen or put away.
    { id: 'revealed', zone: 'revealed' },
    { id: PIXI_SANDBOX_FREE, zone: PIXI_SANDBOX_FREE },
];

/** The scene `PixiGame` draws for a sandbox game: the local player, the passive opponents and the action bar. */
export function pixiSandboxGameScene(state, labels = defaultPixiSandboxGameLabels) {
    const ids = zone => state.zones[zone].filter(id => state.cards[id]);
    const hand = ids('hand').map(id => sceneCard(state, id, 'hand', labels));
    const pick = pixiSandboxGamePick(state, labels);
    // The cards a pick may take glow where they lie, as targets do in a match.
    const markPick = zone => card => (pick?.zone === zone && pick.matches(card.id) ? { ...card, targetable: true } : card);
    // A cost the pool could not pay is also said by the turn, until something else happens: the log may be folded.
    const unpaid = state.unpaid && state.log.at(-1)?.endsWith(state.unpaid.line) ? `${state.unpaid.name}: ${state.unpaid.line}` : null;
    const status = state.kept
        ? [fill(labels.statusTurn, { turn: state.turn }), unpaid].filter(Boolean).join(' · ')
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
            battlefield: ids('battlefield').map(id => sceneCard(state, id, 'battlefield', labels)).map(markPick('battlefield')),
            commanderDamage: [],
            hand: hand.map(markPick('hand')),
            handCount: hand.length,
            id: 'sandbox',
            life: state.life,
            local: true,
            mana: MANA_ORDER.filter(symbol => state.mana?.[symbol] > 0).map(symbol => ({ symbol, amount: state.mana[symbol] })),
            // The pool as counters the player corrects by hand, one per kind of mana, none left out.
            manaCounters: MANA_ORDER.map(symbol => ({
                symbol,
                amount: state.mana?.[symbol] ?? 0,
                addId: `add-mana:${symbol}`,
                removeId: `remove-mana:${symbol}`,
                disabled: !state.kept,
            })),
            // A deck with storm counts the spells cast this turn.
            counters: state.storm ? [{ id: 'storm', label: labels.storm, count: state.spellsThisTurn ?? 0 }] : [],
            name: state.name,
            priority: false,
            targetable: false,
            zones: TABLE_ZONES.map(({ id, zone }) => ({
                cards: ids(zone).map(cardId => sceneCard(state, cardId, zone, labels)),
                count: state.zones[zone].length,
                id,
                menu: pixiSandboxGameZoneMenu(state, zone, labels),
                // The library lies face down: opened, it shows no card before Look or Search. It reads from its top.
                ...(zone === 'library' ? { closed: true, knownTop: knownTop(state), order: 'top-first', topShown: shownLibraryTop(state) !== null } : {}),
                // Revealed cards lie as they came off the library.
                ...(zone === 'revealed' ? { order: 'top-first' } : {}),
            })),
        }, ...pixiSandboxFoePlayers(state, labels)],
        sandbox: {
            actions: pixiSandboxGameActions(state, labels),
            offers: pixiSandboxGameOffers(state, labels),
            playerMenu: pixiSandboxGamePlayerMenu(state, labels),
            pick: pick ? { ...pick, matches: undefined, pickable: pick.zone ? state.zones[pick.zone].filter(pick.matches) : [] } : null,
            notice: labels.notice,
            random: sandboxRandom(state, labels),
            opponents: pixiSandboxOpponentsScene(state, labels),
            // What the creature type box of a filter suggests.
            creatureTypes: pixiCreatureTypes(deckCards(state)),
        },
        stack: ids('stack').map(id => {
            const card = sceneCard(state, id, 'stack', labels);
            // The one seat controls everything it casts.
            return { card, controllerId: 'sandbox', detail: card.typeLine, id, imageUrl: card.imageUrl, name: card.name, raw: card.raw, targetable: false, type: 'spell' };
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
            'empty-mana': () => ({ type: 'emptyMana' }),
            'add-mana': () => (state.kept && MANA_ORDER.includes(argument) ? { type: 'changeMana', symbol: argument, delta: 1 } : null),
            'remove-mana': () => (state.kept && state.mana[argument] > 0 ? { type: 'changeMana', symbol: argument, delta: -1 } : null),
            resolve: () => ({ type: 'resolve' }),
            shuffle: () => ({ type: 'shuffle' }),
            life: () => ({ type: 'life', delta: argument === '-1' ? -1 : 1 }),
            restart: () => ({ type: 'restart', seed: seed() }),
            token: () => (/^\d+$/u.test(argument ?? '') ? { type: 'token', index: Number(argument) } : null),
            dismiss: () => ({ type: 'dismiss' }),
            random: () => (state.kept && PIXI_SANDBOX_RANDOM_ZONES.includes(argument) && state.zones[argument].length ? { type: 'randomOpen', zone: argument } : null),
            'random-discard': () => (state.kept && state.zones.hand.length ? { type: 'randomPick', zone: 'hand', count: 1, discard: true } : null),
            'pick-yes': () => (state.pending?.op === 'confirm' ? { type: 'confirm' } : null),
            'pick-theirs': () => (state.pending?.op === 'pick' ? { type: 'pickTheirs' } : null),
            'pick-mine': () => (state.pending?.op === 'pick' ? { type: 'pickMine' } : null),
            'pick-stop': () => (state.pending ? { type: 'stopPick' } : null),
            // `dredge:<cardId>`: only a card that can replace the draw that waits.
            dredge: () => (state.pending?.op === 'dredge' && dredgeChoices(state).includes(argument) ? { type: 'dredge', id: argument } : null),
            // `hint:<index>`: one of a manual step's suggested actions.
            hint: () => (state.pending?.op === 'manual' && /^\d+$/u.test(argument ?? '') ? { type: 'hint', index: Number(argument) } : null),
            // `offer:<cardId>:<ability>`: only an ability still offered.
            offer: () => {
                const [, cardId, index, place] = String(event.actionId).split(':');
                const ability = abilityKey(index);
                const later = place === undefined ? undefined : Number(place);
                const offered = state.offers.some(entry => entry.cardId === cardId && entry.ability === ability && entry.later === later);
                return offered && !state.pending ? { type: 'ability', id: cardId, ability, ...(later === undefined ? {} : { later }) } : null;
            },
            'offer-copy': () => {
                const offered = state.offers.find(entry => entry.cardId === argument && entry.copy);
                return offered && !state.pending ? { type: 'ability', id: argument, ability: offered.ability, copy: true } : null;
            },
            'stop-copies': () => (state.pending?.copy ? { type: 'stopCopies' } : null),
            'pick-option': () => (state.pending?.op === 'either' && /^\d+$/u.test(argument ?? '') ? { type: 'pickOption', option: Number(argument) } : null),
            'cast-free': () => (state.pending?.op === 'castFree' && state.pending.ids.includes(argument) ? { type: 'castFree', id: argument } : null),
            enter: () => (state.pending?.op === 'enterTapped' && /^[01]$/u.test(argument ?? '') ? { type: 'enterTapped', index: Number(argument) } : null),
            'pick-x': () => (state.pending?.op === 'x' && /^\d+$/u.test(argument ?? '') ? { type: 'pickX', x: Number(argument) } : null),
            'pick-amount': () => (state.pending?.op === 'amount' && /^\d+$/u.test(argument ?? '') ? { type: 'pickAmount', count: Number(argument) } : null),
            // `play-exiled:<cardId>`: a card an ability exiled and lets the player play.
            'play-exiled': () => (canPlayExiled(state, argument) && !state.pending ? { type: 'play', id: argument } : null),
            // `opponents:attack`, `opponents:game`: their panels.
            opponents: () => ({ type: 'opponents', verb: 'open', panel: argument }),
            'pick-foe': () => (state.pending?.op === 'foe' ? { type: 'pickFoe', id: argument } : null),
            'pick-mana': () => (state.pending?.op === 'mana' && /^\d+$/u.test(argument ?? '') ? { type: 'pickMana', option: Number(argument) } : null),
        };
        return Object.hasOwn(bar, verb) ? bar[verb]() : null;
    }
    // A card picked for a parked ability (a search, a discard), and where it goes when the ability does not say.
    if (event?.kind === 'pick') {
        const pick = pixiSandboxGamePick(state);
        const id = String(event.cardId ?? '');
        if (!pick?.zone || !state.zones[pick.zone].includes(id) || !pick.matches(id)) return null;
        if (state.toBottom > 0) return { type: 'bottom', id };
        return { type: 'pick', id, ...(event.to ? { to: String(event.to) } : {}) };
    }
    if (event?.kind === 'zone-action') {
        // Only what the zone's menu offers now: `zone:<from>:<to>`.
        const [, from, to] = String(event.actionId ?? '').split(':');
        const offered = pixiSandboxGameZoneMenu(state, from).find(item => item.id === event.actionId);
        if (!offered || offered.shows === 'all') return null;
        const count = offered.counted ? event.count : 'all';
        if (to === 'shuffle') return { type: 'shuffle' };
        if (to === 'random') return { type: 'randomOpen', zone: from };
        if (to === 'look') return { type: 'look', count };
        return { type: 'zoneMove', from, to, count };
    }
    if (event?.kind === 'opponents') return state.opponentSetting ? { ...event, type: 'opponents' } : null;
    // The random panel, while it is open.
    if (event?.kind === 'random') {
        if (!state.kept || !state.random) return null;
        if (event.verb === 'open') return { type: 'randomOpen', zone: event.zone };
        if (event.verb === 'pick') return { ...pixiRandomRequest({ ...event, zone: state.random.zone }), type: 'randomPick', discard: event.discard === true };
        if (event.verb === 'move') return { type: 'randomMove', ids: (Array.isArray(event.ids) ? event.ids : []).map(String), to: event.to };
        return event.verb === 'leave' ? { type: 'randomLeave' } : null;
    }
    const id = String(event?.cardId ?? '');
    const zone = pixiSandboxZoneOf(state, id);
    if (!zone || !state.cards[id]) return null;
    if (event.kind === 'card-double-click') {
        if (!state.kept) return zone === 'hand' && state.toBottom > 0 ? { type: 'bottom', id } : null;
        if (zone === 'battlefield') return { type: 'tap', id };
        if (zone === 'stack') return { type: 'resolve', id };
        if (zone === 'library') return { type: 'tutor', id };
        return PLAYABLE_FROM.has(zone) ? { type: 'play', id } : null;
    }
    // Only where the card may be dragged now.
    if (event.kind === 'card-drop') {
        const drop = pixiSandboxGameCardDrops(state, state.cards[id], zone).find(entry => entry.id === event.to);
        if (!drop) return null;
        if (drop.target) return { type: 'attach', id, target: drop.target };
        if (zone === 'hand' && state.toBottom > 0) return { type: 'bottom', id };
        if (drop.anywhere) {
            const place = pixiSandboxPlace(event);
            return place && { type: 'setAside', id, ...place };
        }
        // A permanent set aside is put back, not played; a spell is cast, for nothing.
        if (zone === PIXI_SANDBOX_FREE && !pixiSandboxIsSpell(state.cards[id].typeLine)) return { type: 'move', id, to: drop.id };
        return drop.id === 'battlefield' && PLAYABLE_FROM.has(zone) ? { type: 'play', id } : { type: 'move', id, to: drop.id };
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
    case 'face': return { type: 'play', id, face: Number(argument) };
    case 'resolve': return { type: 'resolve', id };
    case 'tap': return { type: 'tap', id };
    case 'attack': return argument ? { type: 'opponents', verb: 'attack', attacks: [{ id, foe: argument }] } : { type: 'opponents', verb: 'open', panel: 'attack' };
    case 'mana': return { type: 'tapForMana', id, option: Number(argument) };
    case 'plus-one': return { type: 'counter', id, kind: 'plusOne', delta: argument === 'remove' ? -1 : 1 };
    case 'counter': return { type: 'counter', id, kind: 'counters', delta: argument === 'remove' ? -1 : 1 };
    case 'copy-token': return { type: 'copyToken', id };
    case 'make-token': return { type: 'token', index: Number(argument), count: event.count ?? offered.find(item => item.id === event.actionId).count };
    case 'attach': return { type: 'attach', id, target: argument };
    case 'unattach': return { type: 'unattach', id };
    case 'ability': return { type: 'ability', id, ability: abilityKey(argument) };
    case 'step': {
        const [, ability, step] = String(event.actionId).split(':');
        return { type: 'ability', id, ability: abilityKey(ability), step: Number(step) };
    }
    case 'move': return { type: 'move', id, to: argument };
    default: return null;
    }
}
