import { deckLabel, deckOf, planProgress, planShare, readyContext } from './context.mjs';
import { pixiMainPlan, pixiPlanProgress } from './planProgress.mjs';
import {
    alivePlayers,
    battlefield,
    boardPower,
    broadcastLabels,
    cardStats,
    creatures,
    gameOverState,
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
 * players still in). The game is over at the host's outcome, or when one
 * player is left standing.
 */
export function estimateMomentum(scene, context = null) {
    const list = players(scene);
    const factors = {};
    const scores = {};
    const over = gameOverState(scene);
    for (const player of list) {
        if (isEliminated(player)) {
            scores[player.id] = 0;
            continue;
        }
        const result = strength(scene, player, context);
        factors[player.id] = result.factors;
        scores[player.id] = result.score;
    }
    if (over.final) {
        for (const player of list) {
            scores[player.id] = over.winnerId ? Number(player.id === over.winnerId) : Number(!isEliminated(player));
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

/** Longest scorebug sentence (critique 2): shorten the reasons, never ellipsis. */
export const MOMENTUM_TEXT_MAX = 60;

/**
 * One sentence on why the leader of the momentum estimate is ahead, for the
 * scorebug ("Esper devant : létal au prochain tour, Boros à 6 PV"). The leader
 * is compared with the next best player, and only reasons where the leader
 * is actually ahead are named, by priority: lethal next turn, the other's
 * main plan cut, the other at low life, more creatures, more cards in hand,
 * plan progress, more life. At most two reasons and MOMENTUM_TEXT_MAX
 * characters. An even estimate (leader under its fair share + 5 points) has
 * no leader; a finished game names its winner.
 */
export function explainMomentum(scene, context = null, { byPlayer = null, labels } = {}) {
    const text = broadcastLabels(labels);
    const estimate = estimateMomentum(scene, context);
    const over = gameOverState(scene);
    // The leader is read on the series the win bar shows when one is given.
    const shares = byPlayer && Object.keys(byPlayer).length ? byPlayer : estimate.byPlayer;
    const ranked = Object.entries(shares).sort((left, right) => right[1] - left[1]);
    const fair = ranked.length ? 1 / ranked.length : 1;
    if (over.final) {
        return {
            factors: estimate.factors,
            leaderId: over.winnerId,
            reasons: [],
            text: over.winnerId
                ? fitText(text.format(text.explainWon, { deck: deckLabel(context, scene, over.winnerId) }), text.explainEven)
                : text.drawGame,
        };
    }
    if (ranked.length < 2 || ranked[0][1] < fair + 0.05) {
        return { factors: estimate.factors, leaderId: null, reasons: [], text: text.explainEven };
    }
    const leaderId = ranked[0][0];
    const otherId = ranked[1][0];
    const leader = playerById(scene, leaderId);
    const other = playerById(scene, otherId);
    const lead = estimate.factors[leaderId] ?? {};
    const trail = estimate.factors[otherId] ?? {};
    const otherDeck = deckLabel(context, scene, otherId);
    const reasons = [];
    const otherLife = Math.max(0, Number(other?.life) || 0);
    if (otherLife > 0 && boardPower(leader) >= otherLife) reasons.push({ kind: 'lethal', text: text.reasonLethal });
    const otherPlan = pixiMainPlan(deckOf(context, otherId)?.plans ?? []);
    if (otherPlan && pixiPlanProgress(otherPlan, scene, otherId, readyContext(context))?.state === 'cut') {
        reasons.push({ kind: 'planCut', text: text.format(text.reasonPlanCut, { deck: otherDeck }) });
    }
    if (otherLife > 0 && otherLife <= 7 && lead.life > otherLife) {
        reasons.push({ kind: 'lowLife', text: text.format(text.reasonLowLife, { life: otherLife, player: otherDeck }) });
    }
    const ownCreatures = creatures(leader).length;
    const otherCreatures = creatures(other).length;
    if (ownCreatures > otherCreatures) {
        reasons.push({ kind: 'board', text: text.format(text.reasonBoard, { count: ownCreatures, other: otherCreatures }) });
    }
    if ((lead.hand ?? 0) > (trail.hand ?? 0) + 1) {
        reasons.push({ kind: 'cards', text: text.format(text.reasonCards, { count: lead.hand, other: trail.hand }) });
    }
    const plan = planProgress(context, scene, leaderId)
        .filter(entry => entry.total && entry.found / entry.total >= 0.5)
        .sort((left, right) => planShare(right.plan) * right.found / right.total - planShare(left.plan) * left.found / left.total)[0];
    if (plan) reasons.push({ kind: 'plan', text: text.format(text.reasonPlan, { found: plan.found, total: plan.total }) });
    if ((lead.life ?? 0) > (trail.life ?? 0) && !reasons.some(reason => reason.kind === 'lowLife')) {
        reasons.push({ kind: 'life', text: text.format(text.reasonLife, { life: lead.life, other: trail.life }) });
    }
    const deck = deckLabel(context, scene, leaderId);
    const plain = text.format(text.explainLeadPlain, { deck });
    // Two reasons if they fit, else one, else the plain sentence.
    for (const count of [2, 1]) {
        const top = reasons.slice(0, count);
        if (top.length < count) continue;
        const sentence = text.format(text.explainLead, { deck, reasons: top.map(reason => reason.text).join(', ') });
        if (sentence.length <= MOMENTUM_TEXT_MAX) {
            return { factors: estimate.factors, leaderId, reasons: top.map(({ kind, text: reason }) => ({ kind, text: reason })), text: sentence };
        }
    }
    // A lead with no reason a viewer can see: no sentence rather than a tie.
    return { factors: estimate.factors, leaderId, reasons: [], text: reasons.length ? fitText(plain, '') : '' };
}

function fitText(sentence, fallback) {
    return sentence.length <= MOMENTUM_TEXT_MAX ? sentence : fallback;
}

/**
 * What the table's win bar shows: the momentum shares (the director's
 * smoothed ones when given), forced to 100 / 0 once the game is over (the
 * host's outcome, or one player left: the others lost or are at 0 life).
 * `final` says the bar is a result, not an estimate.
 */
export function broadcastWinBar(scene, context = null, byPlayer = null) {
    const over = gameOverState(scene);
    const shares = over.final || !byPlayer ? estimateMomentum(scene, context).byPlayer : { ...byPlayer };
    return { byPlayer: shares, final: over.final, source: 'estimate', winnerId: over.winnerId };
}
