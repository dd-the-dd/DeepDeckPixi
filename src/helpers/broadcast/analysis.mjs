import { deckLabel, planProgress, planShare } from './context.mjs';
import { isQuietEvent, transitionEvents } from './events.mjs';
import {
    activePlayerId,
    alivePlayers,
    broadcastLabels,
    clamp01,
    formatText,
    nameKey,
    percent,
    playerName,
    players,
    turnNumber,
    visibleHand,
} from './facts.mjs';
import { transitionHighlights } from './highlights.mjs';
import { estimateMomentum, incomingPower, smoothMomentum } from './momentum.mjs';
import { resolveBroadcastSettings } from './presets.mjs';

/** Smoothing of the momentum series (weight of the newest estimate). */
export const MOMENTUM_SMOOTHING = 0.5;
/** Momentum a drawn-and-cast card must add, the same turn, to be a topdeck. */
const TOPDECK_GAIN = 0.1;

/**
 * Tension in [0, 1] for the music layer: how close a player is to dying
 * (power facing them against their life) and how far the matchup plans are
 * assembled. Calm in the first two turns; a lethal attack in progress lifts
 * it to the climax; a finished game resolves to 0.
 */
export function tensionLevel(scene, context, { lethal = false } = {}) {
    if (scene?.outcome) return 0;
    const alive = alivePlayers(scene);
    const proximity = alive.reduce((best, player) => {
        const life = Math.max(1, Number(player.life) || 0);
        return Math.max(best, Math.min(1, incomingPower(scene, player.id) / life));
    }, 0);
    const plan = alive.reduce((best, player) => {
        return planProgress(context, scene, player.id).reduce((top, entry) => {
            return entry.total && planShare(entry.plan) >= 0.25 ? Math.max(top, entry.found / entry.total) : top;
        }, best);
    }, 0);
    let level = clamp01(0.15 + 0.55 * proximity + 0.3 * plan);
    if (turnNumber(scene) <= 2) level = Math.min(level, 0.35);
    if (lethal) level = Math.max(level, 0.9);
    return Math.round(level * 100) / 100;
}

/**
 * A causal, incremental game analyzer: `push(scene)` analyses the newest
 * frame using only the frames before it, so a replay (all frames at once)
 * and a live stream (frames as they come) get identical per-frame results.
 */
export function createGameAnalyzer(context = null, settings = {}) {
    const resolved = resolveBroadcastSettings(settings);
    const labels = settings?.labels;
    const frames = [];
    let smoothed = null;
    const lowSeen = new Set();
    const cameBack = new Set();
    let drawn = new Map();
    let pending = [];
    let lethalTargets = new Set();

    function push(scene) {
        const index = frames.length;
        const previous = frames.at(-1)?.scene ?? null;
        const raw = estimateMomentum(scene, context).byPlayer;
        const before = frames.at(-1)?.rawMomentum ?? raw;
        const smoothedBefore = smoothed;
        smoothed = scene?.outcome ? { ...raw } : smoothMomentum(smoothed, raw, MOMENTUM_SMOOTHING);
        const events = previous ? transitionEvents(previous, scene) : [];
        const turnChanged = !previous || turnNumber(scene) !== turnNumber(previous);
        if (turnChanged) {
            drawn = new Map();
            pending = [];
            lethalTargets = new Set();
        }
        const highlights = previous
            ? transitionHighlights(previous, scene, events, { context, labels, momentumAfter: raw, momentumBefore: before })
                .filter(item => {
                    if (item.kind !== 'lethalOnBoard') return true;
                    if (lethalTargets.has(item.targetPlayerId)) return false;
                    lethalTargets.add(item.targetPlayerId);
                    return true;
                })
            : [];
        if (previous) historyHighlights(previous, scene, events, highlights, raw, smoothedBefore);
        for (const item of highlights) item.frame = index;
        const quiet = index > 0 && !highlights.length && events.every(isQuietEvent);
        const record = {
            activePlayerId: activePlayerId(scene),
            events,
            frame: index,
            highlights,
            momentum: smoothed,
            quiet,
            rawMomentum: raw,
            scene,
            tension: tensionLevel(scene, context, { lethal: lethalTargets.size > 0 }),
            turn: turnNumber(scene),
            turnChanged,
        };
        frames.push(record);
        return record;
    }

    function historyHighlights(previous, scene, events, highlights, raw, smoothedBefore) {
        const text = broadcastLabels(labels);
        const active = activePlayerId(scene);
        // Cards the active player drew this turn.
        if (active) {
            const before = new Set(visibleHand(players(previous).find(player => player.id === active)).map(card => card.id));
            const set = drawn.get(active) ?? new Set();
            for (const card of visibleHand(players(scene).find(player => player.id === active))) {
                if (!before.has(card.id)) {
                    set.add(card.id);
                    set.add(nameKey(card.name));
                }
            }
            drawn.set(active, set);
        }
        for (const event of events) {
            if (event.type !== 'cast' || !event.spell) continue;
            const set = drawn.get(event.playerId);
            if (!set || !(set.has(event.card.id) || set.has(nameKey(event.card.name)))) continue;
            pending.push({ at: raw[event.playerId] ?? 0, card: event.card, playerId: event.playerId });
        }
        pending = pending.filter(entry => {
            const gain = (raw[entry.playerId] ?? 0) - entry.at;
            if (gain < TOPDECK_GAIN) return true;
            highlights.push({
                approximate: false,
                cardId: entry.card.id,
                cardName: entry.card.name,
                eventIndex: null,
                imageUrl: entry.card.imageUrl,
                kind: 'topdeck',
                momentumAfter: raw,
                momentumBefore: { ...raw, [entry.playerId]: entry.at },
                playerId: entry.playerId,
                score: clamp01(0.55 + gain),
                text: formatText(text.highlightTopdeck, { card: entry.card.name, player: playerName(scene, entry.playerId) }),
            });
            return false;
        });
        // Comebacks: from well under a fair share to over it.
        const count = Object.keys(smoothed).length || 1;
        const fair = 1 / count;
        for (const [id, value] of Object.entries(smoothed)) {
            if (value === 0) continue;
            if (value < 0.6 * fair) lowSeen.add(id);
            if (!lowSeen.has(id) || cameBack.has(id) || value <= fair || scene.outcome) continue;
            cameBack.add(id);
            const from = Math.min(...[smoothedBefore?.[id] ?? value, 0.6 * fair]);
            highlights.push({
                approximate: false,
                cardId: null,
                cardName: '',
                eventIndex: null,
                imageUrl: '',
                kind: 'comeback',
                momentumAfter: smoothed,
                momentumBefore: smoothedBefore ?? smoothed,
                playerId: id,
                score: 0.75,
                text: formatText(text.highlightComeback, { from: percent(from), player: playerName(scene, id), to: percent(value) }),
            });
        }
    }

    return {
        frames,
        push,
        settings: resolved,
    };
}

/** Runs of at least `minFrames` quiet frames, as inclusive frame ranges. */
export function deadSpans(frames, minFrames = 3) {
    const spans = [];
    let start = null;
    frames.forEach((frame, index) => {
        if (frame.quiet && start === null) start = index;
        if (!frame.quiet && start !== null) {
            if (index - start >= minFrames) spans.push({ from: start, to: index - 1 });
            start = null;
        }
    });
    if (start !== null && frames.length - start >= minFrames) spans.push({ from: start, to: frames.length - 1 });
    return spans;
}

/** The decisive moment: the best-scoring highlight that is not the end itself. */
export function coldOpenHighlight(highlights, threshold = 0.5) {
    return highlights
        .filter(item => item.kind !== 'gameWon' && item.score >= threshold)
        .reduce((best, item) => (!best || item.score > best.score ? item : best), null);
}

export function cardOfTheMatch(frames, highlights, context, labels) {
    const last = frames.at(-1);
    if (!last) return null;
    const text = broadcastLabels(labels);
    const scene = last.scene;
    const winnerId = scene?.outcome?.winnerId ??
        Object.entries(last.momentum).reduce((best, entry) => (!best || entry[1] > best[1] ? entry : best), null)?.[0] ?? null;
    const candidates = highlights.filter(item => item.cardName && item.playerId === winnerId);
    if (!candidates.length) return null;
    const gain = item => (item.momentumAfter?.[winnerId] ?? 0) - (item.momentumBefore?.[winnerId] ?? 0);
    const best = candidates.reduce((top, item) => {
        const value = item.score + Math.max(0, gain(item));
        return !top || value > top.value ? { item, value } : top;
    }, null).item;
    const from = best.momentumBefore?.[winnerId] ?? 0;
    const to = best.momentumAfter?.[winnerId] ?? 0;
    return {
        frame: best.frame,
        imageUrl: best.imageUrl ?? '',
        name: best.cardName,
        playerId: winnerId,
        reason: Math.abs(to - from) >= 0.05
            ? formatText(text.cardOfTheMatchReason, { from: percent(from), player: deckLabel(context, scene, winnerId), to: percent(to) })
            : best.text,
    };
}

/**
 * Whole-game analysis (replays, or the buffered window live): every
 * highlight with its frame, the cold-open frame, the dead spans the
 * time-lapse may skip, the card of the match and the momentum series.
 */
export function analyzeGame(scenes = [], context = null, settings = {}) {
    const analyzer = createGameAnalyzer(context, settings);
    for (const scene of scenes ?? []) analyzer.push(scene);
    return summarizeFrames(analyzer.frames, context, analyzer.settings, settings?.labels);
}

export function summarizeFrames(frames, context, settings, labels) {
    const resolved = resolveBroadcastSettings(settings);
    const highlights = frames.flatMap(frame => frame.highlights);
    const cold = coldOpenHighlight(highlights, resolved.coldOpenThreshold);
    return {
        cardOfTheMatch: cardOfTheMatch(frames, highlights, context, labels),
        coldOpenFrame: cold ? cold.frame : null,
        deadSpans: deadSpans(frames, resolved.minDeadFrames),
        highlights: highlights.map(item => ({
            approximate: item.approximate,
            cardId: item.cardId,
            cardName: item.cardName,
            frame: item.frame,
            imageUrl: item.imageUrl,
            kind: item.kind,
            momentumAfter: item.momentumAfter,
            momentumBefore: item.momentumBefore,
            playerId: item.playerId,
            score: item.score,
            ...(item.targetPlayerId ? { targetPlayerId: item.targetPlayerId } : {}),
            text: item.text,
        })),
        momentum: frames.map(frame => ({ byPlayer: frame.momentum, frame: frame.frame })),
    };
}
