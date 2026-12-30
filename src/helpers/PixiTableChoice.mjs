/**
 * Choosing objects on the table itself: the permanents, cards and piles are
 * clicked where they are, in any order, and a bar says what is asked and how
 * many are chosen. The host decides what may be chosen (`targetable` cards)
 * and what is (`selectionOrder`); nothing here knows a rule of the game.
 */

import { pixiManaSymbolUrl } from './PixiTableLayout.mjs';
import { pixiLibraryTopCard } from './PixiZoneLists.mjs';

/** The piles a choice may ask to look into, in the order they open. */
const CHOICE_PILES = ['graveyard', 'exile', 'commandZone', 'revealed', 'library', 'sideboard'];

/**
 * A choice of a set among the sets offered (`options`: arrays of ids), with
 * `chosen` already picked, in any order: the ids that may still join them, the
 * fewest and the most that can be chosen, and which options are exactly it.
 */
export function pixiSetChoice(options = [], chosen = []) {
    const picked = new Set(chosen);
    const legal = new Set();
    const complete = [];
    let minimum = Infinity;
    let maximum = 0;
    options.forEach((ids, index) => {
        const option = new Set(ids);
        minimum = Math.min(minimum, option.size);
        maximum = Math.max(maximum, option.size);
        if (![...picked].every(id => option.has(id))) return;
        if (option.size === picked.size) complete.push(index);
        for (const id of option) if (!picked.has(id)) legal.add(id);
    });
    return { complete, legal: [...legal], maximum, minimum: options.length ? minimum : 0 };
}

const valueFor = (constraint, id) => constraint.values?.[id];
const listFor = (constraint, id) => [valueFor(constraint, id) ?? []].flat();
const totalOf = (constraint, ids) => ids.reduce((sum, id) => sum + Number(valueFor(constraint, id) ?? 0), 0);

/** Whether each card can be given a value of its own. */
function oneValueEach(members, used = []) {
    if (!members.length) return true;
    return members[0].some(value => !used.includes(value) && oneValueEach(members.slice(1), [...used, value]));
}

function constraintMet(constraint, ids) {
    const lists = () => ids.map(id => listFor(constraint, id));
    switch (constraint.kind) {
    case 'distinctValues': return new Set(ids.map(id => valueFor(constraint, id))).size === ids.length;
    case 'equalValues': return new Set(ids.map(id => valueFor(constraint, id))).size <= 1;
    case 'totalAtMost': return totalOf(constraint, ids) <= Number(constraint.value);
    case 'totalAtLeast': return totalOf(constraint, ids) >= Number(constraint.value);
    case 'sharedValue': {
        if (constraint.onlyBetweenCards && ids.length < 2) return true;
        const [first = [], ...rest] = lists();
        return first.some(value => rest.every(other => other.includes(value)));
    }
    case 'oneValueEach': return oneValueEach(lists());
    case 'distinctValueCountAtLeast': return new Set(lists().flat()).size >= Number(constraint.value);
    // One this table does not know: the engine alone says.
    default: return true;
    }
}

/**
 * Whether the cards `chosen` answer a card choice of the engine
 * (`resolutionCardChoice`), and the totals it asks for:
 * `{ complete, totals: [{ property, total, value, atLeast }] }`. It reads what
 * the engine sent with the question; the engine still checks the answer.
 */
export function pixiCardSelectionStatus(choice, chosen = []) {
    const constraints = choice?.setConstraints ?? [];
    return {
        complete: Boolean(choice)
            && chosen.length >= Number(choice.minimum ?? 0)
            && chosen.length <= Number(choice.maximum ?? 0)
            && constraints.every(constraint => constraintMet(constraint, chosen)),
        totals: constraints.filter(constraint => /^total/u.test(constraint.kind)).map(constraint => ({
            atLeast: constraint.kind === 'totalAtLeast',
            property: String(constraint.property ?? ''),
            total: totalOf(constraint, chosen),
            value: Number(constraint.value),
        })),
    };
}

/** "Total power: 8 of at least 12", for each total a card choice asks for. */
export function pixiCardSelectionTotals(status, labels) {
    const names = { manaValue: labels.totalManaValue, power: labels.totalPower, toughness: labels.totalToughness };
    return (status?.totals ?? []).map(({ atLeast, property, total, value }) => (atLeast ? labels.totalAtLeast : labels.totalAtMost)
        .replace('{name}', names[property] ?? property).replace('{total}', String(total)).replace('{value}', String(value))).join(' \u00b7 ');
}

/** What is said of the mana being shared: how much is left, and what is chosen already. */
export function pixiManaDistributionText(distribution, labels) {
    if (!distribution) return '';
    const symbols = distribution.chosen.map(symbol => `{${symbol}}`).join('');
    const text = labels.manaLeft.replace('{count}', String(distribution.amount));
    return symbols ? `${text} \u00b7 ${labels.manaChosen.replace('{mana}', symbols)}` : text;
}

/**
 * The bar of `scene.tableChoice`, or null. `step` names the question (a new
 * one opens the pile it is about), `complete` says the chosen set can be sent.
 * One object among others needs no confirmation: its click is the answer.
 */
export function pixiTableChoiceBar(scene) {
    const choice = scene?.tableChoice;
    if (!choice || typeof choice !== 'object') return null;
    const whole = value => Math.max(0, Math.floor(Number(value) || 0));
    const chosen = whole(choice.chosen);
    const minimum = whole(choice.minimum);
    const maximum = Math.max(minimum, whole(choice.maximum));
    return {
        actions: (Array.isArray(choice.actions) ? choice.actions : [])
            .filter(action => action?.id && action.label)
            .map(action => ({ disabled: Boolean(action.disabled), id: String(action.id), label: String(action.label) })),
        cancel: Boolean(choice.cancel),
        chosen,
        complete: Boolean(choice.complete),
        confirm: choice.confirm === undefined ? !(minimum === 1 && maximum === 1) : Boolean(choice.confirm),
        detail: String(choice.detail ?? ''),
        maximum,
        minimum,
        prompt: String(choice.prompt ?? ''),
        step: String(choice.step ?? ''),
        undo: chosen > 0,
    };
}

/** A sentence cut at its mana symbols: `{ text }`, with the `url` of a symbol's picture. */
export function pixiManaTextParts(text = '', baseUrl = '') {
    return String(text).split(/(\{[^{}\s]+\})/u).filter(Boolean).map(part => {
        const symbol = /^\{(.+)\}$/u.exec(part)?.[1];
        return symbol ? { text: part, url: pixiManaSymbolUrl(symbol.replaceAll('/', ''), baseUrl) } : { text: part };
    });
}

/** "1 of 3", or "1 chosen (0 to 2)" when several numbers are allowed; '' for a single click. */
export function pixiTableChoiceCount(bar, labels) {
    if (!bar?.confirm || !bar.maximum) return '';
    const text = bar.minimum === bar.maximum ? labels.exactly : labels.between;
    return text.replace('{chosen}', bar.chosen).replace('{minimum}', bar.minimum).replace('{maximum}', bar.maximum);
}

const asked = card => Boolean(card.targetable) || Number(card.selectionOrder) > 0;
/** What lies on the table on a player's side: the shown top card of a library too, clicked by the seat. */
const onTable = player => [...(player.battlefield ?? []), ...(player.hand ?? []), pixiLibraryTopCard(player)].filter(Boolean);

/** The piles holding cards this choice may take, the shown top of a library aside: `{ playerId, playerName, local, zone, count }`. */
export function pixiTableChoicePiles(scene) {
    return [...(scene?.players ?? [])].sort((left, right) => Number(Boolean(right.local)) - Number(Boolean(left.local)))
        .flatMap(player => (player.zones ?? [])
            .filter(zone => CHOICE_PILES.includes(zone.id))
            .map(zone => ({
                count: (zone.cards ?? []).filter(card => asked(card) && card !== pixiLibraryTopCard(player)).length,
                local: Boolean(player.local),
                playerId: player.id,
                playerName: player.name ?? '',
                zone: zone.id,
            }))
            .filter(pile => pile.count))
        .sort((left, right) => CHOICE_PILES.indexOf(left.zone) - CHOICE_PILES.indexOf(right.zone));
}

/** True when everything to click is on the local player's side: the bar of a small screen then sits across it. */
export function pixiTableChoiceOnOwnSide(scene) {
    const side = player => Boolean(player.targetable) || onTable(player).some(asked);
    const players = scene?.players ?? [];
    return players.some(player => player.local && side(player)) && !players.some(player => !player.local && side(player));
}

/** True when nothing outside the piles can be chosen: the pile then opens by itself. */
export function pixiTableChoiceOnlyInPiles(scene) {
    const players = scene?.players ?? [];
    return !(scene?.stack ?? []).some(item => item.targetable)
        && !players.some(player => player.targetable || onTable(player).some(card => card.targetable))
        && pixiTableChoicePiles(scene).length > 0;
}
