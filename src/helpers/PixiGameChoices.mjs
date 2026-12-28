import { broadcastLabels } from './broadcast/facts.mjs';
import { pixiTargetRefs } from './PixiTargetRefs.mjs';

/**
 * What players choose during a game, in words: the name, type or colour a
 * permanent takes as it enters, the targets and modes of spells and
 * abilities, and the cards or options chosen while an effect resolves.
 *
 * Everything is read from what the engine sent (its events and the values
 * stored on a permanent); nothing is derived from the rules. Hidden cards stay
 * "a card": see `known` in `pixiChoiceNarrator`.
 */

const COLOR_KEYS = {
    B: 'choiceBlack', BLACK: 'choiceBlack',
    C: 'choiceColorless', COLORLESS: 'choiceColorless',
    G: 'choiceGreen', GREEN: 'choiceGreen',
    R: 'choiceRed', RED: 'choiceRed',
    U: 'choiceBlue', BLUE: 'choiceBlue',
    W: 'choiceWhite', WHITE: 'choiceWhite',
};
const HIDDEN_NAME = 'Hidden card';
const list = value => (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]);

/**
 * The values a permanent took as it entered, `[{ decisionId, value }]`: the
 * session view's own `chosenValues`, else the ones stored on the permanent.
 */
export function pixiChosenValues(instance, chosenValues = null) {
    const sent = chosenValues?.[instance?.instanceId];
    if (sent && typeof sent === 'object') {
        return Object.entries(sent).filter(([, value]) => typeof value === 'string' && value)
            .map(([decisionId, value]) => ({ decisionId, value }));
    }
    if (Array.isArray(instance?.chosenValues)) return instance.chosenValues;
    return (instance?.definition?.rules ?? [])
        .filter(rule => rule?.kind === 'storedDecisionValue' && typeof rule.value === 'string' && rule.value)
        .map(rule => ({ decisionId: String(rule.decisionId ?? ''), value: rule.value }));
}

/** One chosen value in words: a colour, a player's name, else the value itself. */
export function pixiChoiceValueText(choice, { labels, playerName = () => '' } = {}) {
    const text = broadcastLabels(labels);
    const value = String(choice?.value ?? choice ?? '');
    const color = /colou?r/iu.test(choice?.decisionId ?? '') || value.length === 1 ? COLOR_KEYS[value.toUpperCase()] : null;
    return playerName(value) || (color ? text[color] : value);
}

/** What the label on a permanent says: every value it took, or ''. */
export function pixiCardChoiceText(card, options = {}) {
    const values = card?.chosenValues ?? card?.raw?.chosenValues ?? [];
    return list(values).map(choice => pixiChoiceValueText(choice, options)).filter(Boolean).join(' · ');
}

/** The modes of a card ("Choose one —" bullets), in order, from its text. */
export function pixiModeTexts(oracleText) {
    return String(oracleText ?? '').split('\n').map(line => line.trim()).filter(line => /^[•∙]/u.test(line))
        .map(line => line.replace(/^[•∙]\s*/u, '').replace(/\s*\([^)]*\)/gu, '').replace(/\.$/u, '').trim());
}

const MODE_MAX = 90;
const shorten = text => (text.length <= MODE_MAX ? text : `${text.slice(0, MODE_MAX - 1).replace(/[\s,;:]+\S*$/u, '')}…`);

// Looking at a library or ordering cards: the log says nothing of the order.
const ORDER_DECISION = /order$/iu;
// Told by their own events (a discard, a card name chosen while resolving).
const TOLD_ELSEWHERE = /^discardCards|CardName$/u;
// The instance ids the engine gives cards: "<owner>:<definition id>:<index>".
const INSTANCE_ID = /^\S+:[^:\s]+:\d+$|:token:.*:\d+$/u;
// Events that put a card, or show it, where every player sees it.
const PUBLIC_KINDS = new Set([
    'activatedAbilityPutOnStack', 'cardDiscarded', 'cardMilled', 'landPlayed', 'permanentBecameTarget',
    'permanentDied', 'permanentExiled', 'spellCast', 'tokenCreated', 'triggeredAbilityPutOnStack',
]);
/** The engine events that tell a choice (`sentence` may still find nothing public to say). */
export const PIXI_CHOICE_EVENTS = new Set([
    'basicLandTypeChosen', 'cardNameChosen', 'colorChosen', 'colorsChosen', 'creatureTypeChosen', 'entryChoiceMade',
    'optionalActionChosen', 'resolutionChoiceMade', 'triggeredAbilityTargetsChosen',
]);
const castModes = event => event?.kind === 'spellCast' && list(event.detail?.modes ?? event.detail?.decisions?.chosenModes).length > 0;
/** Whether an engine event tells a choice: one of the kinds above, or a spell cast with modes. */
export const pixiIsChoiceEvent = event => PIXI_CHOICE_EVENTS.has(event?.kind) || castModes(event);
const OPTIONAL_USED = /^Perform the optional/iu;
const OPTIONAL_DECLINED = /^Decline\b/iu;

/**
 * Tells the choices of a game, event by event, in order:
 * - `observe(event)` first, for every event: it learns names and which cards
 *   became public;
 * - `sentence(event)`: the line of a choice event, or null;
 * - `castDetails(event)`: what follows "casts X" (targets, modes, X), or ''.
 *
 * `cardNames` are the cards this viewer may see now. A card another player
 * chose is named only if it was public before the choice, a token, or if the
 * viewer sees every zone (`omniscient`): a card seen later never says what was
 * chosen in secret.
 */
export function pixiChoiceNarrator({
    cardNames = new Map(), cardText = () => '', labels, localPlayerId = null, omniscient = false, playerNames = new Map(),
} = {}) {
    const text = broadcastLabels(labels);
    const names = new Map();
    const publicCards = new Set();
    const stackNames = new Map();
    let lastOptional = null;

    const isYou = id => Boolean(localPlayerId) && id === localPlayerId;
    const tokenName = id => /:token:.*?:([^:]+):\d+$/u.exec(id)?.[1] ?? '';
    const cardName = id => cardNames.get(id) || names.get(id) || tokenName(String(id));
    const player = id => (isYou(id) ? text.choiceYou : playerNames.get(id) ?? '');
    const join = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${text.and} ${items.at(-1)}`);
    const say = (event, key, values) => text.format(isYou(event.playerId) ? text[`${key}You`] : text[key], {
        player: playerNames.get(event.playerId) ?? text.choiceSomeone, ...values,
    });
    const source = event => event.detail?.sourceName || event.detail?.cardName ||
        stackNames.get(event.detail?.stackId) || cardName(String(event.cardInstanceId ?? '')) || text.choiceCard;

    const targetNames = refs => refs.map(ref => {
        if (ref.kind === 'player') return player(ref.id) || text.choiceSomeone;
        if (ref.kind === 'stack') return stackNames.get(ref.id) || text.choiceSpell;
        return cardName(ref.id) || playerNames.get(ref.id) || stackNames.get(ref.id) || text.choiceCard;
    });

    function selectedText(event) {
        const selected = list(event.detail?.selected).map(String);
        const cards = selected.filter(id => !playerNames.has(id) && INSTANCE_ID.test(id));
        const said = selected.filter(id => !cards.includes(id))
            .map(value => pixiChoiceValueText({ decisionId: event.detail?.decisionId, value }, { labels, playerName: player }));
        const known = id => omniscient || isYou(event.playerId) || publicCards.has(id) || Boolean(tokenName(id));
        const named = cards.filter(known).map(cardName).filter(Boolean);
        const hidden = cards.length - named.length;
        if (hidden) {
            said.push(hidden === 1
                ? named.length ? text.choiceOtherCard : text.choiceCard
                : text.format(named.length ? text.choiceOtherCards : text.choiceCards, { count: hidden }));
        }
        return join([...named, ...said]);
    }

    function modesText(event) {
        const modes = list(event.detail?.modes ?? event.detail?.decisions?.chosenModes).map(String);
        if (!modes.length) return '';
        const texts = pixiModeTexts(cardText(source(event)));
        const counted = new Map();
        for (const mode of modes) {
            const number = Number(/(\d+)$/u.exec(mode)?.[1] ?? 0);
            const line = number && texts[number - 1] ? `“${shorten(texts[number - 1])}”` : text.format(text.choiceMode, { number: number || mode });
            counted.set(line, (counted.get(line) ?? 0) + 1);
        }
        return join([...counted].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line)));
    }

    return {
        observe(event) {
            const id = String(event?.cardInstanceId ?? '');
            const detail = event?.detail ?? {};
            if (event?.kind === 'cardDrawn') publicCards.delete(id);
            const name = detail.cardName || cardNames.get(id);
            if (event?.kind !== 'permanentBecameTarget' && detail.stackId && PUBLIC_KINDS.has(event?.kind) && name) {
                stackNames.set(detail.stackId, name);
            }
            if (id && PUBLIC_KINDS.has(event.kind)) {
                publicCards.add(id);
                if (name && name !== HIDDEN_NAME) names.set(id, name);
            }
        },
        castDetails(event, later = []) {
            const detail = event?.detail ?? {};
            const refs = pixiTargetRefs(detail.targets);
            // An ability's event may leave its targets to the "became a target" events that follow it.
            const targets = refs.length ? refs : pixiTargetRefs(later
                .filter(entry => entry.kind === 'permanentBecameTarget' && detail.stackId && entry.detail?.stackId === detail.stackId)
                .map(entry => String(entry.cardInstanceId ?? '')));
            const modes = modesText(event);
            const x = detail.xValue ?? detail.decisions?.xValue;
            return [
                targets.length ? text.format(text.choiceTargeting, { targets: join(targetNames(targets)) }) : '',
                modes ? text.format(text.choiceModes, { modes }) : '',
                Number.isFinite(x) ? text.format(text.choiceX, { x }) : '',
            ].join('');
        },
        /** The modes of a spell just cast, as a line of its own. */
        modesSentence(event) {
            const modes = modesText(event);
            return modes ? say(event, 'choiceMade', { source: source(event), value: modes }) : null;
        },
        sentence(event) {
            const line = choiceLine(event);
            return line ? line[0].toUpperCase() + line.slice(1) : null;
        },
    };

    function choiceLine(event) {
            const detail = event?.detail ?? {};
            const decisionId = String(detail.decisionId ?? '');
            const chosen = value => say(event, 'choiceMade', {
                source: source(event), value: join(list(value).map(entry => pixiChoiceValueText({ decisionId, value: entry }, { labels, playerName: player }))),
            });
            switch (event?.kind) {
            case 'cardNameChosen':
                return detail.name || detail.value
                    ? text.format(text.choiceName, { source: source(event), value: detail.name ?? detail.value }) : null;
            case 'entryChoiceMade':
                return detail.value ? chosen(detail.value) : null;
            case 'creatureTypeChosen':
                return detail.creatureType ? chosen(detail.creatureType) : null;
            case 'basicLandTypeChosen':
                return detail.landType ? chosen(detail.landType) : null;
            case 'colorChosen':
            case 'colorsChosen': {
                const colors = list(detail.color ?? detail.colors);
                return colors.length ? say(event, 'choiceMade', {
                    source: source(event),
                    value: join(colors.map(value => pixiChoiceValueText({ decisionId: 'color', value }, { labels }))),
                }) : null;
            }
            case 'triggeredAbilityTargetsChosen': {
                const refs = pixiTargetRefs(detail.targets);
                const modes = modesText(event);
                if (!refs.length && !modes) return null;
                return refs.length
                    ? text.format(text.choiceTargets, {
                        modes: modes ? text.format(text.choiceModes, { modes }) : '', source: source(event), targets: join(targetNames(refs)),
                    })
                    : say(event, 'choiceMade', { source: source(event), value: modes });
            }
            case 'optionalActionChosen': {
                if (typeof detail.chosen !== 'boolean' || (detail.stackId && lastOptional === detail.stackId)) return null;
                return say(event, detail.chosen ? 'choiceOptionalUsed' : 'choiceOptionalDeclined', { source: source(event) });
            }
            case 'resolutionChoiceMade': {
                if (!('selected' in detail) || ORDER_DECISION.test(decisionId) || TOLD_ELSEWHERE.test(decisionId)) return null;
                const selected = list(detail.selected);
                if (selected.length === 1 && (OPTIONAL_USED.test(selected[0]) || OPTIONAL_DECLINED.test(selected[0]))) {
                    lastOptional = detail.stackId ?? null;
                    return say(event, OPTIONAL_USED.test(selected[0]) ? 'choiceOptionalUsed' : 'choiceOptionalDeclined', { source: source(event) });
                }
                return selected.length ? say(event, 'choiceMade', { source: source(event), value: selectedText(event) }) : null;
            }
            default:
                return null;
            }
    }
}

/** The engine events `next` shows for the first time (`scene.events`, sent by the host). */
export function pixiFreshEvents(previous, next) {
    const sequence = event => Number(event?.sequence ?? -1);
    const last = Math.max(-1, ...(previous?.events ?? []).slice(-1).map(sequence));
    const events = next?.events ?? [];
    // A rewind or another game: nothing is new.
    if (!events.length || !(previous?.events ?? []).length || sequence(events.at(-1)) <= last) return [];
    return events.filter(event => sequence(event) > last);
}

/** A narrator that names what the two scenes show face up. */
export function pixiSceneNarrator(previous, next, { labels } = {}) {
    const cardNames = new Map();
    const texts = new Map();
    const playerNames = new Map();
    const add = card => {
        const name = card?.raw?.name ?? card?.name;
        if (!card?.id || !name || name === HIDDEN_NAME || card.faceDown) return;
        cardNames.set(String(card.id), name);
        const oracle = card.raw?.oracleText ?? card.oracleText;
        if (oracle) texts.set(name, oracle);
    };
    const stack = [];
    for (const scene of [previous, next]) {
        for (const player of scene?.players ?? []) {
            playerNames.set(String(player.id), player.name ?? '');
            [player.hand, player.battlefield, ...(player.zones ?? []).map(zone => zone.cards)].forEach(cards => (cards ?? []).forEach(add));
        }
        for (const item of scene?.stack ?? []) {
            add(item.card);
            stack.push({
                cardInstanceId: item.card?.id ?? item.raw?.card?.id ?? item.id,
                detail: { cardName: item.card?.name ?? item.name, stackId: item.id },
                kind: 'triggeredAbilityPutOnStack',
            });
        }
    }
    const narrator = pixiChoiceNarrator({ cardNames, cardText: name => texts.get(name) ?? '', labels, omniscient: true, playerNames });
    stack.forEach(narrator.observe);
    return narrator;
}

/** The choices made between two scenes, as lines: `[{ playerId, cardName, stackId, text }]`. */
export function pixiSceneChoices(previous, next, { labels } = {}) {
    const fresh = pixiFreshEvents(previous, next);
    if (!fresh.length) return [];
    const narrator = pixiSceneNarrator(previous, next, { labels });
    const stackCard = id => [...(next?.stack ?? []), ...(previous?.stack ?? [])].find(item => item.id === id);
    const cast = new Set(fresh.filter(event => event.kind === 'triggeredAbilityPutOnStack').map(event => event.detail?.stackId));
    return fresh.flatMap(event => {
        narrator.observe(event);
        // A trigger put on the stack with its targets already says them.
        if (event.kind === 'triggeredAbilityTargetsChosen' && cast.has(event.detail?.stackId)) return [];
        const text = castModes(event) ? narrator.modesSentence(event) : narrator.sentence(event);
        if (!text) return [];
        const item = stackCard(event.detail?.stackId);
        return [{
            cardName: event.detail?.sourceName ?? item?.card?.name ?? '',
            imageUrl: item?.imageUrl || item?.card?.imageUrl || '',
            kind: event.kind,
            playerId: event.playerId ?? null,
            sequence: Number(event.sequence),
            stackId: event.detail?.stackId ?? null,
            text,
        }];
    });
}
