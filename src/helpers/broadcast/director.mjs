import { coldOpenHighlight, createGameAnalyzer, summarizeFrames } from './analysis.mjs';
import { broadcastLabels, gameOverState, nameKey, playerName, players, visibleHand } from './facts.mjs';
import { broadcastWinBar, explainMomentum } from './momentum.mjs';
import { deckAndPilot, deckLabel } from './context.mjs';
import { narrateEvents } from './narration.mjs';
import { resolveBroadcastSettings } from './presets.mjs';

/**
 * The broadcast director: turns frames (scenes) into cues for the overlays,
 * the camera and the sound. One code path for replays and live games.
 *
 * - Replay (`setScenes`): every frame is known.
 * - Live (`pushScene`): frames arrive one by one and are shown with a delay
 *   of `bufferFrames` frames (default: `bufferMs` / `frameMs`, 8 s). Frame f is
 *   ready once frame f + bufferFrames has arrived, or once the game is over;
 *   `readyFrame()` gives the last ready frame and `cuesAt` / `playbackRateAt`
 *   answer nothing (no cue, rate 1) beyond it.
 *
 * Every decision about frame f reads frames up to f + bufferFrames and no
 * further, in both modes, so a replay and a delayed live stream of the same
 * frames get the same cues. The exceptions: the cold open needs the whole
 * game, so it is replay only (then the intro moves to frame 1; live puts it
 * on the first frame seen), and the outro needs the end (live: once the
 * final frame is in).
 */

/**
 * Motion timing for the overlays (critique 1, motion tokens): a lower third
 * holds 3.5 s plus 60 ms per word, at most 6 s; a stinger lasts 900 ms; the
 * camera moves in 700 ms to a zoom between 1.35 and 1.8; the cold open lasts
 * 2.5 s. Cues carry `durationMs`; the overlays own the easing.
 */
export const BROADCAST_MOTION = Object.freeze({
    cameraMs: 700,
    coldOpenMs: 2500,
    lowerThirdBaseMs: 3500,
    lowerThirdMaxMs: 6000,
    lowerThirdPerWordMs: 60,
    stingerMs: 900,
    zoomMax: 1.8,
    zoomMin: 1.35,
});
const MOTION = BROADCAST_MOTION;

export function lowerThirdDuration(text) {
    const words = String(text ?? '').trim().split(/\s+/u).filter(Boolean).length;
    return Math.min(MOTION.lowerThirdMaxMs, MOTION.lowerThirdBaseMs + MOTION.lowerThirdPerWordMs * words);
}

function lowerThird(playerId, tag, text) {
    return { durationMs: lowerThirdDuration(`${tag} ${text}`), kind: 'lowerThird', playerId, tag, text };
}

const SOUND_BY_KIND = Object.freeze({
    elimination: 'elimination',
    gameWon: 'victory',
    keyCard: 'bigCast',
    lethalOnBoard: 'lethal',
    lineCut: 'lineCut',
});

const TONE_BY_KIND = Object.freeze({
    elimination: 'lethal',
    gameWon: 'lethal',
    lethalOnBoard: 'lethal',
    lifeSwing: 'lethal',
    lineCut: 'cut',
});

const TAG_BY_KIND = Object.freeze({
    bigBlock: 'tagBigBlock',
    comeback: 'tagComeback',
    elimination: 'tagElimination',
    gameWon: 'tagGameWon',
    keyCard: 'tagKeyCard',
    lethalOnBoard: 'tagLethalOnBoard',
    lifeSwing: 'tagLifeSwing',
    lineCut: 'tagLineCut',
    topdeck: 'tagTopdeck',
});

/** Kinds a caster can see coming from a card already in hand. */
const ANTICIPATED = new Set(['keyCard', 'lineCut', 'topdeck', 'bigBlock']);

/** A caster line sharing this share of its words with the last lower third is dropped. */
export const CASTER_OVERLAP_MAX = 0.5;
/** Caster lines held back by a lower third are still said up to this many frames later. */
const CASTER_STALE_FRAMES = 4;

const words = value => String(value ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Share of the words of `line` that `other` also has (0..1). */
export function wordOverlap(line, other) {
    const own = [...new Set(words(line))];
    if (!own.length) return 0;
    const theirs = new Set(words(other));
    return own.filter(word => theirs.has(word)).length / own.length;
}

export function tensionBand(level) {
    if (level >= 0.75) return 'climax';
    if (level >= 0.4) return 'tension';
    return 'calm';
}

export function createBroadcastDirector({ bufferFrames, context = null, labels, mode = 'replay', settings } = {}) {
    const resolved = resolveBroadcastSettings(settings);
    const text = broadcastLabels(labels);
    const horizon = Math.max(1, Math.round(Number.isFinite(Number(bufferFrames)) && bufferFrames !== null
        ? Number(bufferFrames)
        : resolved.bufferMs / resolved.frameMs));
    const live = mode === 'live';
    let analyzer;
    let ended = false;
    let rates;
    let cues;
    let starts;
    let memory;

    function reset() {
        ended = false;
        analyzer = createGameAnalyzer(context, { ...resolved, labels });
        rates = [];
        cues = [];
        starts = [0];
        memory = { announced: new Set(), band: null, lastLowerThird: '', lastStinger: null, leader: null, lowerThirdUntil: -Infinity, coldOpen: null, pending: null };
    }
    reset();

    const frames = () => analyzer.frames;
    const finished = () => !live || ended || Boolean(frames().at(-1)?.final);
    const readyFrame = () => (finished() ? frames().length - 1 : frames().length - 1 - horizon);
    const windowEnd = frame => Math.min(frame + horizon, frames().length - 1);

    // Time-lapse: quiet runs at `timelapseRate`; other frames without a
    // highlight at `activeRate` (1, Short 2: a clip also trims the action);
    // a highlight and its lead-in always at 1.
    function computeRate(frame) {
        const record = frames()[frame];
        if (!resolved.timelapse || !record || record.highlights.length) return 1;
        const end = windowEnd(frame);
        const leadIn = Math.min(resolved.leadInFrames, horizon);
        for (let index = frame + 1; index <= Math.min(end, frame + leadIn); index += 1) {
            if (frames()[index].highlights.length) return 1;
        }
        if (!record.quiet) return resolved.activeRate;
        let run = 1;
        for (let index = frame - 1; index >= 0 && frames()[index].quiet; index -= 1) run += 1;
        for (let index = frame + 1; index <= end && frames()[index].quiet; index += 1) run += 1;
        return run >= resolved.minDeadFrames ? resolved.timelapseRate : resolved.activeRate;
    }

    function topHighlight(record) {
        return record.highlights.reduce((best, item) => (!best || item.score > best.score ? item : best), null);
    }

    function coldOpenCue() {
        const best = coldOpenHighlight(frames().flatMap(frame => frame.highlights), {
            frameCount: frames().length,
            threshold: resolved.coldOpenThreshold,
        });
        return best
            ? {
                cardName: best.cardName,
                durationMs: MOTION.coldOpenMs,
                frame: best.frame,
                kind: 'coldOpen',
                playerId: best.playerId,
                reason: best.kind,
                tag: text[TAG_BY_KIND[best.kind]] ?? '',
                text: best.text,
            }
            : null;
    }

    function casterLines(frame, record, rate, top) {
        if (!resolved.casters || rate > 1 || frame === 0) return [];
        const previous = frames()[frame - 1].scene;
        const story = narrateEvents(previous, record.scene, record.events, {
            context,
            highlights: record.highlights,
            labels,
            level: resolved.level,
        });
        const lines = [];
        const lead = story.find(entry => !['turnStart', 'land', 'comeback'].includes(entry.kind) && entry.text);
        if (lead) lines.push({ kind: 'caster', role: 'playByPlay', text: lead.text });
        // The colour caster only speaks to add something: a stat or a plan
        // (a figure in the explanation), the momentum lead, or a card to watch.
        let color = lead?.detail && /\d/u.test(lead.detail) ? lead.detail : null;
        if (!color && resolved.momentum && top?.kind !== 'gameWon') color = leaderLine(record);
        if (!color) color = anticipation(frame, record);
        if (color) lines.push({ kind: 'caster', role: 'color', text: color });
        // One channel per fact: nothing the last lower third already said.
        return lines;
    }

    function leaderLine(record) {
        const entries = Object.entries(record.momentum);
        if (entries.length < 2) return null;
        const [id, value] = entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
        const fair = 1 / entries.length;
        if (value < fair + 0.1 || id === memory.leader) return null;
        memory.leader = id;
        return text.format(text.momentumLead, { percent: Math.round(value * 100), player: deckLabel(context, record.scene, id) });
    }

    // A highlight coming within the buffer, from a card already in a hand.
    function anticipation(frame, record) {
        for (let index = frame + 1; index <= windowEnd(frame); index += 1) {
            for (const item of frames()[index].highlights) {
                if (!ANTICIPATED.has(item.kind) || !item.cardName || !item.playerId) continue;
                const key = `${item.playerId}:${nameKey(item.cardName)}`;
                if (memory.announced.has(key)) continue;
                const holder = players(record.scene).find(player => player.id === item.playerId);
                if (!visibleHand(holder).some(card => nameKey(card.name) === nameKey(item.cardName))) continue;
                memory.announced.add(key);
                return text.format(text.watchCard, { card: item.cardName, player: deckLabel(context, record.scene, item.playerId) });
            }
        }
        return null;
    }

    function computeCues(frame) {
        const record = frames()[frame];
        const rate = rates[frame];
        const out = [];
        // Replay: cold open on frame 0, then the intro on the next frame, which
        // the stage plays once the cold open's hold is over: never both at
        // once. Live (possibly joined mid-game): no cold open, the intro on the
        // first frame the director sees, whatever its turn.
        if (frame === 0) {
            memory.coldOpen = resolved.coldOpen && !live && frames().length > 1 ? coldOpenCue() : null;
            if (memory.coldOpen) out.push(memory.coldOpen);
            else if (resolved.intro) out.push({ kind: 'intro' });
        } else if (frame === 1 && memory.coldOpen && resolved.intro) {
            out.push({ kind: 'intro' });
        }
        const top = topHighlight(record);
        const notable = top && top.score >= resolved.lowerThirdThreshold ? top : null;
        // One lower third at a time: a highlight takes the turn's place, and
        // the turn card is the weakest one: it gives way to a lower third
        // still on screen and to caster lines waiting for the band.
        const bandBusy = starts[frame] < memory.lowerThirdUntil ||
            (memory.pending && frame - memory.pending.frame <= CASTER_STALE_FRAMES);
        if (record.turnChanged && resolved.lowerThirds && record.turn && !notable && !bandBusy) {
            const active = record.activePlayerId;
            out.push(lowerThird(
                active,
                text.format(text.tagTurn, { turn: record.turn }),
                rate > 1
                    ? text.format(text.fastForward, { rate })
                    : text.format(text.turnStart, { player: deckLabel(context, record.scene, active), turn: record.turn }),
            ));
        }
        if (notable) {
            const tag = text[TAG_BY_KIND[notable.kind]] ?? '';
            // Rare by design; the end of the game always gets its stamp.
            const spaced = memory.lastStinger === null || starts[frame] - memory.lastStinger >= resolved.stingerSpacingMs;
            if (resolved.stingers && notable.score >= resolved.stingerThreshold && (spaced || notable.kind === 'gameWon')) {
                memory.lastStinger = starts[frame];
                out.push({ durationMs: MOTION.stingerMs, kind: 'stinger', text: tag, tone: TONE_BY_KIND[notable.kind] ?? 'key' });
            }
            if (resolved.lowerThirds) out.push(lowerThird(notable.playerId, tag, notable.text));
            if (resolved.lowerThirds || resolved.stingers || resolved.casters) {
                const zoom = Math.round((MOTION.zoomMin + (MOTION.zoomMax - MOTION.zoomMin) * notable.score) * 100) / 100;
                const focus = { durationMs: MOTION.cameraMs, kind: 'focus', zoom };
                out.push(notable.cardId && notable.kind !== 'lethalOnBoard'
                    ? { ...focus, cardId: notable.cardId }
                    : { ...focus, playerId: notable.targetPlayerId ?? notable.playerId });
            }
            if (resolved.music) out.push({ cue: SOUND_BY_KIND[notable.kind] ?? 'highlight', kind: 'sound' });
        }
        // The bottom band holds a lower third or the casters, never both.
        // Lines written while a lower third holds wait for it to leave, and
        // are dropped once stale (CASTER_STALE_FRAMES).
        const third = out.find(cue => cue.kind === 'lowerThird');
        if (third) {
            memory.lowerThirdUntil = starts[frame] + third.durationMs;
            memory.lastLowerThird = `${third.tag} ${third.text}`;
        }
        const fresh = third ? [] : casterLines(frame, record, rate, notable);
        if (third || starts[frame] < memory.lowerThirdUntil) {
            if (fresh.length) memory.pending = { frame, lines: fresh };
        } else {
            const waiting = memory.pending && frame - memory.pending.frame <= CASTER_STALE_FRAMES ? memory.pending.lines : [];
            memory.pending = null;
            const lines = (fresh.length ? fresh : waiting)
                .filter(line => wordOverlap(line.text, memory.lastLowerThird) < CASTER_OVERLAP_MAX);
            out.push(...lines);
        }
        if (resolved.music) {
            const band = tensionBand(record.tension);
            if (band !== memory.band) {
                memory.band = band;
                out.push({ kind: 'tension', level: record.tension });
            }
        }
        // The outro opens on the first frame of the end: the host's outcome,
        // or one player left standing (the others lost or are at 0 life).
        if (resolved.outro && record.final && !frames()[frame - 1]?.final) {
            out.push({ kind: 'outro', summary: outroSummary(record) });
        }
        return out;
    }

    function outroSummary(record) {
        const analysis = summarizeFrames(frames(), context, resolved, labels);
        const winnerId = gameOverState(record.scene).winnerId;
        return {
            cardOfTheMatch: analysis.cardOfTheMatch,
            markers: analysis.markers,
            momentum: analysis.momentum,
            text: winnerId
                ? text.format(text.outro, { player: deckAndPilot(context, record.scene, winnerId), turn: record.turn })
                : text.format(text.outroDraw, { turn: record.turn }),
            turn: record.turn,
            winnerId,
            winnerName: winnerId ? playerName(record.scene, winnerId) : null,
        };
    }

    // Decide frames in order: stinger spacing needs the playback time before.
    function decideUntil(frame) {
        const limit = Math.min(frame, readyFrame());
        for (let index = cues.length; index <= limit; index += 1) {
            rates[index] = computeRate(index);
            starts[index + 1] = starts[index] + resolved.frameMs / rates[index];
            cues[index] = computeCues(index);
        }
    }

    return {
        /** Whole-game analysis of the frames known so far. */
        analysis: () => summarizeFrames(frames(), context, resolved, labels),
        bufferFrames: horizon,
        cuesAt(frame) {
            if (!Number.isInteger(frame) || frame < 0 || frame > readyFrame()) return [];
            decideUntil(frame);
            return cues[frame].map(cue => ({ ...cue }));
        },
        /** Live: no more frames will come, even without an outcome; the buffered ones may play. */
        finish() {
            ended = true;
        },
        mode: live ? 'live' : 'replay',
        /** The smoothed momentum of a frame, with the scorebug's one-sentence reason. */
        momentumAt(frame) {
            const record = frames()[frame];
            if (!record) return null;
            const bar = broadcastWinBar(record.scene, context, record.momentum);
            const explanation = explainMomentum(record.scene, context, { byPlayer: bar.byPlayer, labels });
            return { byPlayer: bar.byPlayer, final: bar.final, leaderId: explanation.leaderId, source: 'estimate', text: explanation.text };
        },
        /** The story rail of a frame: the narration of the transition into it. */
        narrationAt(frame) {
            const record = frames()[frame];
            if (!record || frame === 0) return [];
            return narrateEvents(frames()[frame - 1].scene, record.scene, record.events, {
                context,
                highlights: record.highlights,
                labels,
                level: resolved.level,
            });
        },
        playbackRateAt(frame) {
            if (!Number.isInteger(frame) || frame < 0 || frame > readyFrame()) return 1;
            decideUntil(frame);
            return rates[frame];
        },
        pushScene(scene) {
            if (scene) analyzer.push(scene);
        },
        readyFrame,
        setScenes(scenes = []) {
            reset();
            for (const scene of scenes ?? []) if (scene) analyzer.push(scene);
        },
        settings: resolved,
    };
}
