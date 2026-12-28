import { deckLabel, keyCardInfo, planProgress, plansWithPiece } from './context.mjs';
import { isRemoval, transitionEvents } from './events.mjs';
import {
    broadcastLabels,
    cardStats,
    creatures,
    lands,
    listNames,
    playerById,
    players,
    turnNumber,
} from './facts.mjs';
import { pixiSceneChoices } from '../PixiGameChoices.mjs';
import { approximateUnblockedDamage, transitionHighlights } from './highlights.mjs';
import { estimateMomentum, incomingPower } from './momentum.mjs';

/**
 * The plain-language story of one transition between two scenes: one
 * sentence per meaningful event. Beginners also get `detail`, which says why
 * it matters; experts get terse lines and no detail. `highlight` marks the
 * entries a broadcast would underline (key card landing, a line cut, a big
 * hit...), scored 0..1.
 */
export function narrateTransition(previous, next, { context = null, labels, level = 'beginner' } = {}) {
    if (!previous || !next) return [];
    const events = transitionEvents(previous, next);
    return narrateEvents(previous, next, events, { context, labels, level });
}

function bestHighlight(list) {
    const best = list.reduce((top, item) => (!top || item.score > top.score ? item : top), null);
    return best ? { kind: best.kind, score: best.score, text: best.text } : null;
}

/**
 * Narration from already extracted events. `highlights` (from the game
 * analyzer) replace the per-transition scoring; those not tied to an event
 * (comeback, topdeck) get their own entry.
 */
export function narrateEvents(previous, next, events, { context = null, highlights = null, labels, level = 'beginner' } = {}) {
    const text = broadcastLabels(labels);
    const beginner = level !== 'expert';
    const scored = highlights ?? transitionHighlights(previous, next, events, {
        context,
        labels,
        momentumAfter: estimateMomentum(next, context).byPlayer,
        momentumBefore: estimateMomentum(previous, context).byPlayer,
    });
    const turn = turnNumber(next);
    // Deck names everywhere (the pilot is on the table plate).
    const name = id => deckLabel(context, next, id);
    const deck = id => deckLabel(context, next, id);
    const duel = players(next).length <= 2;
    const say = (full, terse, values) => text.format(beginner || !terse ? full : terse, values);
    const planDetail = (playerId, cardName) => {
        const plan = plansWithPiece(context, playerId, cardName)[0];
        if (!plan) return null;
        const progress = planProgress(context, next, playerId, [cardName]).find(entry => entry.plan === plan);
        return text.format(text.detailPlanPiece, {
            deck: deck(playerId),
            found: progress?.found ?? 1,
            plan: plan.label ?? '',
            total: progress?.total ?? (plan.pieces ?? []).length,
        });
    };
    const keyDetail = (playerId, cardName) => {
        const key = keyCardInfo(context, playerId, cardName);
        if (!key) return planDetail(playerId, cardName);
        return key.reason
            ? text.format(text.detailKeyCard, { deck: deck(playerId), reason: key.reason })
            : text.format(text.detailKeyCardPlain, { deck: deck(playerId) });
    };

    const entries = [];
    let choices = null;
    events.forEach((event, index) => {
        const own = scored.filter(item => item.eventIndex === index);
        const line = describe(event);
        if (!line && !own.length) return;
        const highlight = bestHighlight(own);
        entries.push({
            cardName: line?.cardName ?? event.card?.name ?? '',
            detail: beginner ? line?.detail ?? null : null,
            highlight,
            id: `${event.type}:${turn}:${line?.ref ?? event.stackId ?? event.card?.id ?? event.playerId ?? index}`,
            imageUrl: line?.imageUrl ?? event.card?.imageUrl ?? '',
            kind: event.type,
            playerId: event.playerId ?? null,
            text: line?.text ?? highlight?.text ?? '',
        });
    });
    for (const item of scored.filter(entry => entry.eventIndex === null || entry.eventIndex === undefined)) {
        entries.push({
            cardName: item.cardName ?? '',
            detail: null,
            highlight: { kind: item.kind, score: item.score, text: item.text },
            id: `${item.kind}:${turn}:${item.playerId ?? ''}:${item.cardName ?? ''}`,
            imageUrl: item.imageUrl ?? '',
            kind: item.kind,
            playerId: item.playerId ?? null,
            text: item.text,
        });
    }
    return entries;

    function describe(event) {
        switch (event.type) {
        case 'turnStart': {
            const player = playerById(next, event.playerId);
            return {
                detail: player ? text.format(text.detailTurn, {
                    hand: Number(player.handCount ?? player.hand?.length ?? 0),
                    player: name(event.playerId),
                    power: creatures(player).reduce((sum, card) => sum + Math.max(0, cardStats(card).power), 0),
                }) : null,
                ref: event.playerId,
                text: say(text.turnStart, text.turnStartTerse, { player: name(event.playerId), turn: event.turn }),
            };
        }
        case 'land':
            return {
                detail: planDetail(event.playerId, event.card.name) ?? (event.fromHand
                    ? text.format(text.detailLandDrop, { lands: lands(playerById(next, event.playerId)).length, player: name(event.playerId) })
                    : null),
                text: text.format(event.fromHand ? text.playsLand : text.enters, { card: event.card.name, player: name(event.playerId) }),
            };
        case 'enter':
            if (event.viaStack) return null;
            return {
                detail: keyDetail(event.playerId, event.card.name),
                text: text.format(text.enters, { card: event.card.name, player: name(event.playerId) }),
            };
        case 'cast': {
            if (!event.spell) return null;
            const values = { card: event.card.name, player: name(event.playerId), target: (event.targets?.length ? event.targets : [event.target]).map(entry => entry?.name).filter(Boolean).join(', ') };
            return {
                detail: keyDetail(event.playerId, event.card.name),
                text: event.target
                    ? say(text.castsOn, text.castsOnTerse, values)
                    : say(text.casts, text.castsTerse, values),
            };
        }
        case 'choice': {
            const choice = (choices ??= pixiSceneChoices(previous, next, { labels: text }))
                .find(entry => entry.sequence === Number(event.engineEvent.sequence));
            return choice ? { cardName: choice.cardName, detail: null, imageUrl: choice.imageUrl, ref: choice.sequence, text: choice.text } : null;
        }
        case 'counter':
            return {
                cardName: event.source.name,
                detail: text.format(text.detailCounter, { card: event.target.name }),
                imageUrl: event.source.imageUrl,
                text: text.format(text.countered, { card: event.target.name, source: event.source.name }),
            };
        case 'leave': {
            const values = { card: event.card.name, player: name(event.playerId), source: event.by?.name ?? '' };
            if (isRemoval(event)) {
                const threat = creatures(playerById(previous, event.playerId))
                    .reduce((best, card) => Math.max(best, cardStats(card).power), 0);
                const biggest = event.card.creature && event.card.power > 0 && event.card.power >= threat;
                return {
                    detail: biggest ? text.format(text.detailRemoval, values) : event.to === 'exile' ? text.detailExiled : null,
                    text: say(event.to === 'exile' ? text.removedExile : text.removed, text.removedTerse, values),
                };
            }
            if (event.combat) return { detail: null, text: text.format(text.diesInCombat, values) };
            if (!event.card.creature) return null;
            const template = event.to === 'exile' ? text.exiled : event.to === 'hand' ? text.bounced : text.dies;
            return { detail: null, text: text.format(template, values) };
        }
        case 'attack': {
            const attackers = listNames(event.attackers.map(card => card.name), text.and);
            const values = { attackers, defender: name(event.defenderId), player: name(event.playerId), power: event.power };
            const estimate = approximateUnblockedDamage(next, event);
            const after = Math.max(0, estimate.life - event.power);
            const detailValues = { count: estimate.blockers, defender: name(event.defenderId), life: after };
            let detail = null;
            if (event.defenderId) {
                if (estimate.life > 0 && estimate.damage >= estimate.life) detail = text.format(text.detailLethal, detailValues);
                else if (estimate.blockers === 0) detail = text.format(text.detailNoBlocker, detailValues);
                else if (estimate.blockers === 1) detail = text.format(text.detailOneBlocker, detailValues);
                else detail = text.format(text.detailBlockers, detailValues);
            }
            return {
                cardName: event.attackers[0]?.name ?? '',
                detail,
                imageUrl: event.attackers[0]?.imageUrl ?? '',
                ref: `${event.playerId}>${event.defenderId}`,
                text: say(duel || !event.defenderId ? text.attacks : text.attacksPlayer, text.attacksTerse, values),
            };
        }
        case 'block':
            return {
                cardName: event.blocker.name,
                detail: null,
                imageUrl: event.blocker.imageUrl,
                ref: event.blocker.id,
                text: text.format(text.blocks, { attacker: event.attacker.name, blocker: event.blocker.name }),
            };
        case 'life': {
            const values = {
                amount: Math.abs(event.delta),
                delta: event.delta > 0 ? `+${event.delta}` : String(event.delta),
                life: event.to,
                player: name(event.playerId),
            };
            const facing = Math.round(incomingPower(next, event.playerId));
            const detail = event.delta > 0
                ? text.detailGain
                : event.to > 0 && facing >= event.to ? text.format(text.detailLifeLow, { ...values, power: facing }) : null;
            const source = event.by?.name ?? '';
            const full = event.delta > 0 ? text.gains : event.combat ? text.combatDamage : source ? text.lossFrom : text.loses;
            return {
                cardName: source,
                detail,
                imageUrl: event.by?.imageUrl ?? '',
                ref: `${event.playerId}:${event.from}>${event.to}`,
                text: say(full, text.lifeTerse, { ...values, source }),
            };
        }
        case 'eliminated': {
            const left = players(next).filter(player => !player.hasLost && !player.raw?.hasLost && Number(player.life) > 0).length;
            return {
                cardName: '',
                detail: duel ? null : text.format(text.detailPlayersLeft, { count: left }),
                imageUrl: '',
                text: text.format(text.eliminated, { player: name(event.playerId) }),
            };
        }
        case 'gameOver':
            return {
                cardName: '',
                detail: null,
                imageUrl: '',
                ref: 'end',
                text: event.winnerId ? text.format(text.wins, { player: name(event.winnerId) }) : text.drawGame,
            };
        default:
            return null;
        }
    }
}
