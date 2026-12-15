import { cutPlans, deckLabel, keyCardInfo, planShare } from './context.mjs';
import { isRemoval } from './events.mjs';
import {
    broadcastLabels,
    clamp01,
    creatures,
    formatText,
    isTapped,
    playerById,
    playerName,
    players,
    percent,
} from './facts.mjs';

export const HIGHLIGHT_KINDS = Object.freeze([
    'keyCard', 'lineCut', 'lifeSwing', 'lethalOnBoard', 'bigBlock', 'comeback', 'topdeck', 'elimination', 'gameWon',
]);

/** How much a momentum swing adds to a highlight's score. */
const SWING_WEIGHT = 0.8;

export function largestSwing(before = {}, after = {}) {
    return Object.keys(after).reduce((best, id) => Math.max(best, Math.abs((after[id] ?? 0) - (before[id] ?? after[id] ?? 0))), 0);
}

/**
 * Approximate lethal check for one attack: each untapped, non-attacking
 * creature of the defender is assumed to block the biggest remaining
 * attacker; what is left is compared with the defender's life. It ignores
 * tricks, trample, first strike and evasion: an estimate, not a rules call.
 */
export function approximateUnblockedDamage(scene, attack) {
    const defender = playerById(scene, attack.defenderId);
    if (!defender) return { blockers: 0, damage: 0, life: 0 };
    const attackingIds = new Set(attack.attackers.map(card => card.id));
    const blockers = creatures(defender).filter(card => !isTapped(card) && !attackingIds.has(card.id)).length;
    const powers = attack.attackers.map(card => Math.max(0, card.power)).sort((left, right) => right - left);
    const damage = powers.slice(blockers).reduce((sum, power) => sum + power, 0);
    return { blockers, damage, life: Number(defender.life) || 0 };
}

function make(kind, score, fields) {
    return { approximate: false, cardId: null, cardName: '', imageUrl: '', playerId: null, ...fields, kind, score: clamp01(score) };
}

/**
 * Highlights of one transition, scored 0..1, each tied to the event that
 * caused it (`eventIndex`). Momentum maps are the estimates before and after
 * the transition. History-dependent kinds (comeback, topdeck) come from the
 * game analyzer, which knows the frames before.
 */
export function transitionHighlights(previous, next, events, { context = null, labels, momentumBefore = {}, momentumAfter = {} } = {}) {
    const text = broadcastLabels(labels);
    const swing = largestSwing(momentumBefore, momentumAfter);
    const bonus = SWING_WEIGHT * swing;
    const name = id => playerName(next, id);
    const deck = id => deckLabel(context, next, id);
    const momentum = { momentumAfter, momentumBefore };
    const multiplayer = players(previous).length > 2;
    const outIds = new Set(events.filter(event => event.type === 'eliminated').map(event => event.playerId));
    const gameOver = events.some(event => event.type === 'gameOver');
    const attackerIds = new Set((previous?.combat ?? []).filter(link => link.kind === 'attack').map(link => link.sourceCardId));
    const blockerOf = new Map((previous?.combat ?? []).filter(link => link.kind === 'block').map(link => [link.targetCardId, link.sourceCardId]));
    const results = [];
    const cut = (eventIndex, source, target) => {
        const plans = cutPlans(context, {
            sourceName: source.name,
            sourcePlayerId: source.playerId,
            targetName: target.name,
            targetPlayerId: target.playerId,
        });
        if (!plans.length) return false;
        const plan = plans[0];
        const share = planShare(plan);
        results.push(make('lineCut', 0.6 + 0.4 * share + bonus, {
            ...momentum,
            cardId: source.id,
            cardName: source.name,
            eventIndex,
            imageUrl: source.imageUrl,
            planId: plan.id ?? null,
            playerId: source.playerId,
            targetCardName: target.name,
            targetPlayerId: target.playerId,
            text: share > 0
                ? formatText(text.highlightLineCut, { deck: deck(target.playerId), share: percent(share) })
                : formatText(text.highlightLineCutPlain, { deck: deck(target.playerId), plan: plan.label ?? '' }),
        }));
        return true;
    };

    events.forEach((event, eventIndex) => {
        if (event.type === 'cast' || (event.type === 'land' && event.card)) {
            const key = keyCardInfo(context, event.playerId, event.card.name);
            if (!key) return;
            const rankBonus = key.rank === 1 ? 0.15 : key.rank ? 0.08 : 0;
            results.push(make('keyCard', 0.45 + rankBonus + bonus, {
                ...momentum,
                cardId: event.card.id,
                cardName: event.card.name,
                eventIndex,
                imageUrl: event.card.imageUrl,
                playerId: event.playerId,
                rank: key.rank,
                reason: key.reason,
                text: formatText(text.highlightKeyCard, { card: event.card.name, deck: deck(event.playerId) }),
            }));
        } else if (event.type === 'counter') {
            cut(eventIndex, { ...event.source, playerId: event.playerId }, event.target);
        } else if (isRemoval(event)) {
            cut(eventIndex, { ...event.by, imageUrl: event.by.imageUrl ?? '' }, { name: event.card.name, playerId: event.playerId });
        } else if (event.type === 'leave' && event.combat && attackerIds.has(event.card.id) && event.card.power >= 3) {
            const blockerId = blockerOf.get(event.card.id);
            const blocker = players(previous).flatMap(player => player.battlefield ?? []).find(card => card.id === blockerId);
            if (!blocker) return;
            const blockerPlayer = players(previous).find(player => (player.battlefield ?? []).includes(blocker));
            results.push(make('bigBlock', 0.45 + 0.05 * Math.min(4, event.card.power - 2) + bonus, {
                ...momentum,
                cardId: blocker.id,
                cardName: blocker.name ?? '',
                eventIndex,
                imageUrl: blocker.imageUrl ?? '',
                playerId: blockerPlayer?.id ?? null,
                text: formatText(text.highlightBigBlock, { attacker: event.card.name, blocker: blocker.name ?? '' }),
            }));
        } else if (event.type === 'attack' && event.defenderId) {
            const estimate = approximateUnblockedDamage(next, event);
            if (estimate.life <= 0 || estimate.damage < estimate.life) return;
            const lead = [...event.attackers].sort((left, right) => right.power - left.power)[0];
            results.push(make('lethalOnBoard', 0.8 + (estimate.blockers === 0 ? 0.1 : 0) + bonus, {
                ...momentum,
                approximate: true,
                cardId: lead?.id ?? null,
                cardName: lead?.name ?? '',
                damage: estimate.damage,
                eventIndex,
                imageUrl: lead?.imageUrl ?? '',
                playerId: event.playerId,
                targetPlayerId: event.defenderId,
                text: formatText(text.highlightLethal, { player: name(event.defenderId) }),
            }));
        } else if (event.type === 'life' && !outIds.has(event.playerId) && !gameOver) {
            const loss = -event.delta;
            const ratio = event.from > 0 ? loss / event.from : 0;
            if (loss > 0 && ((loss >= 5 && ratio >= 0.25) || ratio >= 0.4)) {
                results.push(make('lifeSwing', 0.3 + 0.5 * Math.min(1, ratio) + bonus, {
                    ...momentum,
                    eventIndex,
                    playerId: event.playerId,
                    text: formatText(text.highlightLifeSwing, { amount: loss, before: event.from, player: name(event.playerId) }),
                }));
            }
        } else if (event.type === 'eliminated' && multiplayer && !gameOver) {
            results.push(make('elimination', 0.7 + bonus, {
                ...momentum,
                eventIndex,
                playerId: event.playerId,
                text: formatText(text.highlightElimination, { player: name(event.playerId) }),
            }));
        } else if (event.type === 'gameOver') {
            results.push(make('gameWon', 0.95, {
                ...momentum,
                eventIndex,
                playerId: event.winnerId,
                text: event.winnerId ? formatText(text.highlightGameWon, { player: name(event.winnerId) }) : text.drawGame,
            }));
        }
    });
    return results;
}

