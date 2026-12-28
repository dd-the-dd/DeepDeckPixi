/**
 * The spectator story rail: a plain-language list of what happened, newest
 * first. Entries have the director's shape (Contract 3, `narrateTransition`):
 * `{ id, playerId, cardName, imageUrl, text, detail, highlight }`, plus the
 * `turn` they happened in. Until the director exists they are read from
 * the cinema events (`pixiSpectatorEvents`) of two displayed scenes.
 */
import { pixiCardHighlight } from './broadcast/planProgress.mjs';

/** Most entries the rail keeps. */
export const PIXI_STORY_LIMIT = 60;

export const PIXI_STORY_LEVELS = Object.freeze(['beginner', 'expert']);

/** A valid level, or the fallback. */
export function pixiStoryLevel(value, fallback = 'beginner') {
    return PIXI_STORY_LEVELS.includes(value) ? value : fallback;
}

function stackRulesText(item) {
    const text = item?.raw?.rulesText ?? item?.rulesText ?? item?.card?.oracleText ?? item?.card?.raw?.oracleText ?? '';
    return String(text).replace(/\s+/gu, ' ').trim();
}

/**
 * Story entries for one transition. `events` is pixiSpectatorEvents'
 * result for (previous → next); `serial` makes ids unique. Each newly cast
 * spell or ability is one entry; life losses without a cast are another.
 * `choices` are pixiSceneChoices' lines for the same transition.
 */
export function pixiStoryEntriesFromEvents(events, { choices = [], context = null, labels = {}, next = null, serial = 0 } = {}) {
    const text = {
        abilityDetail: 'An ability waits on the stack; players can respond before it resolves.',
        casts: 'casts',
        cuts: 'Cuts the line',
        keyCard: 'Key card',
        life: 'Life',
        loses: 'loses',
        on: 'on',
        spellDetail: 'The spell waits on the stack; the opponent can respond before it resolves.',
        uses: 'uses',
        ...labels,
    };
    const turn = Number(next?.turn?.number ?? 0) || null;
    const players = next?.players ?? [];
    const playerName = id => players.find(player => player.id === id)?.name ?? '';
    const entries = [];
    const cast = events?.stackCast;
    for (const card of cast?.cards ?? []) {
        if (!card.isNew) continue;
        const item = (next?.stack ?? []).find(candidate => candidate.id === card.id);
        const who = card.caster?.name ?? '';
        const verb = card.kind === 'spell' ? text.casts : text.uses;
        const targets = (card.targets ?? [card.target]).map(entry => entry?.name).filter(Boolean).join(', ');
        const target = targets ? ` ${text.on} ${targets}` : '';
        const rules = stackRulesText(item);
        const concept = card.kind === 'spell' ? text.spellDetail : text.abilityDetail;
        entries.push({
            cardName: card.name,
            // The general rule a beginner needs (the Beginner coach line).
            concept,
            detail: rules || concept,
            highlight: pixiCardHighlight(context, card.caster?.id, card.name, { cuts: text.cuts, keyCard: text.keyCard }),
            id: `story-${serial}-${card.id}`,
            imageUrl: card.imageUrl ?? '',
            playerId: card.caster?.id ?? null,
            text: `${who ? `${who} ${verb} ` : ''}${card.name}${target}`,
            turn,
        });
    }
    // Then what was chosen meanwhile (names, types, modes, cards), as said by pixiSceneChoices.
    for (const choice of choices) {
        const item = (next?.stack ?? []).find(candidate => candidate.id === choice.stackId);
        entries.push({
            cardName: choice.cardName,
            detail: stackRulesText(item),
            highlight: null,
            id: `story-${serial}-choice-${choice.sequence}`,
            imageUrl: choice.imageUrl,
            playerId: choice.playerId,
            text: choice.text,
            turn,
        });
    }
    if (!cast?.cards?.some(card => card.isNew)) {
        for (const delta of events?.lifeDeltas ?? []) {
            if (delta.delta >= 0) continue;
            entries.push({
                cardName: '',
                detail: `${text.life} ${delta.from} → ${delta.to}`,
                highlight: null,
                id: `story-${serial}-life-${delta.playerId}`,
                imageUrl: '',
                playerId: delta.playerId,
                text: `${playerName(delta.playerId)} ${text.loses} ${-delta.delta}`,
                turn,
            });
        }
    }
    return entries;
}

const COACH_MAX = 90;

/**
 * The Beginner coach line, from the stack as the current scene shows it
 * (`stack` bottom first, the top object last): the rule a beginner needs
 * for the top object, or '' when the stack is empty, so the line never
 * contradicts the stack panel. At most 90 characters.
 */
export function pixiCoachLine(stack = [], labels = {}) {
    const top = Array.isArray(stack) ? stack.at(-1) : null;
    if (!top) return '';
    const text = {
        abilityDetail: 'An ability waits on the stack; players can respond before it resolves.',
        spellDetail: 'The spell waits on the stack; the opponent can respond before it resolves.',
        ...labels,
    };
    const type = String(top.type ?? top.kind ?? '');
    const line = String(/^(spell|instant|sorcery)$/iu.test(type) ? text.spellDetail : text.abilityDetail).trim();
    if (line.length <= COACH_MAX) return line;
    const cut = line.slice(0, COACH_MAX - 1);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), COACH_MAX - 20)).replace(/[\s,;:]+$/u, '')}…`;
}

/** The rail after new entries: newest first, at most `limit`. */
export function pixiAppendStory(list = [], entries = [], limit = PIXI_STORY_LIMIT) {
    if (!entries.length) return list;
    return [...[...entries].reverse(), ...list].slice(0, Math.max(1, limit));
}
