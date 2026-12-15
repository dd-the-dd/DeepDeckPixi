import { deckLabel, planProgress, planShare } from './context.mjs';
import {
    alivePlayers,
    battlefield,
    boardPower,
    broadcastLabels,
    cardStats,
    creatures,
    formatText,
    handCount,
    isCreature,
    isEliminated,
    isLand,
    playerById,
    players,
} from './facts.mjs';

/**
 * A transparent momentum estimate, until an AI evaluation replaces it
 * (`source: 'estimate'`). Each living player gets a strength score from what
 * a viewer can see, then the scores are shared out so they sum to 1:
 *
 * - life, with diminishing returns (life / (life + 8));
 * - board: each creature's current power plus half its toughness;
 * - cards in hand (up to 7), lands (up to 8), other permanents;
 * - plan progress: for each matchup plan, its share of the deck's wins times
 *   the fraction of its pieces on the battlefield (best plan counts);
 * - survival: the whole score shrinks as the power facing the player
 *   approaches their life (opponents' power shared among their targets).
 *
 * The weights are a heuristic, chosen to read well; they are not a model.
 */
export const MOMENTUM_WEIGHTS = Object.freeze({
    base: 0.5,
    board: 0.3,
    hand: 0.4,
    lands: 0.2,
    life: 3,
    others: 0.3,
    plan: 2.5,
    survivalFloor: 0.4,
});

/** Power facing a player each turn: the others' creatures, shared among their possible targets. */
export function incomingPower(scene, playerId) {
    const alive = alivePlayers(scene);
    const targets = Math.max(1, alive.length - 1);
    return alive.filter(player => player.id !== playerId).reduce((sum, player) => sum + boardPower(player), 0) / targets;
}

function strength(scene, player, context) {
    const weights = MOMENTUM_WEIGHTS;
    const life = Math.max(0, Number(player.life) || 0);
    const lifeTerm = life / (life + 8);
    const board = creatures(player).reduce((sum, card) => {
        const { power, toughness } = cardStats(card);
        return sum + Math.max(0, power) + Math.max(0, toughness) / 2;
    }, 0);
    const hand = Math.min(7, handCount(player));
    const lands = Math.min(8, battlefield(player).filter(isLand).length);
    const others = battlefield(player).filter(card => !isLand(card) && !isCreature(card)).length;
    const plan = planProgress(context, scene, player.id)
        .reduce((best, entry) => Math.max(best, entry.total ? planShare(entry.plan) * (entry.found / entry.total) : 0), 0);
    const incoming = incomingPower(scene, player.id);
    const survival = life > 0 ? life / (life + incoming) : 0;
    const raw = weights.base + weights.life * lifeTerm + weights.board * board + weights.hand * hand +
        weights.lands * lands + weights.others * others + weights.plan * plan;
    return {
        factors: { board, hand, incoming, lands, life, others, plan, survival },
        score: raw * (weights.survivalFloor + (1 - weights.survivalFloor) * survival),
    };
}

function normalize(scores) {
    const total = Object.values(scores).reduce((sum, value) => sum + value, 0);
    const ids = Object.keys(scores);
    if (!ids.length) return {};
    if (!(total > 0)) return Object.fromEntries(ids.map(id => [id, 1 / ids.length]));
    return Object.fromEntries(ids.map(id => [id, scores[id] / total]));
}

/**
 * Momentum per player in [0, 1], summing to 1. Eliminated players get 0; a
 * finished game gives everything to the winner (a draw splits it among the
 * players still in).
 */
export function estimateMomentum(scene, context = null) {
    const list = players(scene);
    const factors = {};
    const scores = {};
    const winnerId = scene?.outcome?.winnerId ?? null;
    for (const player of list) {
        if (isEliminated(player)) {
            scores[player.id] = 0;
            continue;
        }
        const result = strength(scene, player, context);
        factors[player.id] = result.factors;
        scores[player.id] = result.score;
    }
    if (scene?.outcome) {
        for (const player of list) {
            scores[player.id] = winnerId ? Number(player.id === winnerId) : Number(!isEliminated(player));
        }
    }
    return { byPlayer: normalize(scores), factors, source: 'estimate' };
}

/**
 * Exponential smoothing between two momentum maps (alpha = weight of the
 * new value), renormalised. A player at 0 now (out of the game) stays at 0.
 */
export function smoothMomentum(previous, next, alpha = 0.5) {
    if (!previous) return { ...next };
    const blended = {};
    for (const [id, value] of Object.entries(next)) {
        blended[id] = value === 0 ? 0 : alpha * value + (1 - alpha) * (previous[id] ?? value);
    }
    return normalize(blended);
}

/**
 * One sentence on why the leader of the momentum estimate is ahead, for the
 * scorebug ("Boros mène : 4 créatures contre 1, Esper à 7"). The leader is
 * compared with the next best player; the two strongest visible reasons are
 * named (lethal next turn, the other at low life, board, plan, cards, life).
 * A near-even estimate (leader under its fair share + 5 points) has no leader.
 */
export function explainMomentum(scene, context = null, { labels } = {}) {
    const text = broadcastLabels(labels);
    const estimate = estimateMomentum(scene, context);
    const ranked = Object.entries(estimate.byPlayer).sort((left, right) => right[1] - left[1]);
    const fair = ranked.length ? 1 / ranked.length : 1;
    if (ranked.length < 2 || ranked[0][1] < fair + 0.05) {
        return { factors: estimate.factors, leaderId: null, reasons: [], text: text.explainEven };
    }
    const leaderId = ranked[0][0];
    const otherId = ranked[1][0];
    const leader = playerById(scene, leaderId);
    const other = playerById(scene, otherId);
    const lead = estimate.factors[leaderId] ?? {};
    const trail = estimate.factors[otherId] ?? {};
    const reasons = [];
    const otherLife = Math.max(0, Number(other?.life) || 0);
    if (otherLife > 0 && boardPower(leader) >= otherLife) {
        reasons.push({ kind: 'lethal', text: text.reasonLethal, weight: 3 });
    }
    if (otherLife > 0 && otherLife <= 7 && lead.life > otherLife) {
        reasons.push({ kind: 'lowLife', text: formatText(text.reasonLowLife, { life: otherLife, player: deckLabel(context, scene, otherId) }), weight: 2.5 });
    }
    const ownCreatures = creatures(leader).length;
    const otherCreatures = creatures(other).length;
    const powerGap = boardPower(leader) - boardPower(other);
    if (ownCreatures > otherCreatures || powerGap >= 3) {
        reasons.push({
            kind: 'board',
            text: formatText(text.reasonBoard, { count: ownCreatures, other: otherCreatures }),
            weight: 1 + Math.max(0, powerGap) / 5,
        });
    }
    const plan = planProgress(context, scene, leaderId)
        .filter(entry => entry.total && entry.found)
        .sort((left, right) => planShare(right.plan) * right.found / right.total - planShare(left.plan) * left.found / left.total)[0];
    if (plan && plan.found / plan.total >= 0.5) {
        reasons.push({
            kind: 'plan',
            text: formatText(text.reasonPlan, { found: plan.found, plan: plan.plan.label ?? '', total: plan.total }),
            weight: 1.2 + planShare(plan.plan),
        });
    }
    if ((lead.hand ?? 0) - (trail.hand ?? 0) >= 2) {
        reasons.push({ kind: 'cards', text: formatText(text.reasonCards, { count: lead.hand, other: trail.hand }), weight: 0.8 });
    }
    if ((lead.life ?? 0) - (trail.life ?? 0) >= 6 && !reasons.some(reason => reason.kind === 'lowLife')) {
        reasons.push({ kind: 'life', text: formatText(text.reasonLife, { life: lead.life, other: trail.life }), weight: 0.7 });
    }
    const top = reasons.sort((left, right) => right.weight - left.weight).slice(0, 2);
    const deck = deckLabel(context, scene, leaderId);
    return {
        factors: estimate.factors,
        leaderId,
        reasons: top.map(({ kind, text: reason }) => ({ kind, text: reason })),
        text: top.length
            ? formatText(text.explainLead, { deck, reasons: top.map(reason => reason.text).join(', ') })
            : formatText(text.explainLeadPlain, { deck }),
    };
}
