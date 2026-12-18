import { describe, expect, test } from 'vitest';
import {
    BROADCAST_PRESETS,
    MOMENTUM_TEXT_MAX,
    analyzeGame,
    broadcastWinBar,
    createBroadcastDirector,
    estimateMomentum,
    explainMomentum,
    lowerThirdDuration,
    narrateTransition,
    resolveBroadcastSettings,
    smoothMomentum,
} from '../../index.mjs';
import { coldOpenHighlight } from './analysis.mjs';
import { wordOverlap } from './director.mjs';
import { formatText, frenchDe, pluralCategory } from './facts.mjs';
import { createTable, duelContext as context, fourPlayerScenes, longGame, scriptedDuel } from './__fixtures__/scenes.mjs';

const sum = values => Object.values(values).reduce((total, value) => total + value, 0);
const last = list => list[list.length - 1];

function duelTable() {
    return createTable([{ id: 'ana', name: 'Ana' }, { id: 'eli', name: 'Eli' }]);
}

describe('narrateTransition', () => {
    test('a key card cast is a highlight, explained to beginners and terse for experts', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.snap().cast('ana', 'Adeline, Resplendent Cathar');
        const [before, after] = table.frames;
        const [entry] = narrateTransition(before, after, { context });
        expect(entry).toMatchObject({
            cardName: 'Adeline, Resplendent Cathar',
            kind: 'cast',
            playerId: 'ana',
            text: 'Boros lance Adeline, Resplendent Cathar.',
        });
        expect(entry.detail).toContain('carries 68% of the wins before turn 6');
        expect(entry.highlight).toMatchObject({ kind: 'keyCard', text: 'Carte clé pour Boros : Adeline, Resplendent Cathar.' });
        expect(entry.highlight.score).toBeGreaterThan(0.5);
        const [expert] = narrateTransition(before, after, { context, level: 'expert' });
        expect(expert.text).toBe('Boros : Adeline, Resplendent Cathar.');
        expect(expert.detail).toBeNull();
    });

    test('without a match context there is no key card and no matchup detail', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.snap().cast('ana', 'Adeline, Resplendent Cathar');
        const [entry] = narrateTransition(table.frames[0], table.frames[1], { context: null });
        expect(entry.highlight).toBeNull();
        expect(entry.detail).toBeNull();
        expect(narrateTransition(table.frames[0], table.frames[1], { context: { status: 'pending' } })[0].highlight).toBeNull();
    });

    test('an answer that removes a plan piece cuts the line, with the plan share', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.cast('ana', 'Adeline, Resplendent Cathar').resolve();
        const adeline = table.permanent('ana', 'Adeline, Resplendent Cathar');
        table.give('eli', 'Swords to Plowshares');
        table.cast('eli', 'Swords to Plowshares', [adeline.id]).resolve(t => {
            t.move(adeline.id, 'exile');
            t.setLife('ana', 23);
        });
        const entries = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context });
        const removal = entries.find(entry => entry.kind === 'leave');
        expect(removal.text).toBe('Swords to Plowshares exile Adeline, Resplendent Cathar.');
        expect(removal.highlight).toMatchObject({ kind: 'lineCut', text: 'Coupe le plan qui porte 68 % des victoires de Boros.' });
        expect(entries.find(entry => entry.kind === 'life').text).toBe('Boros gagne 3 points de vie et remonte à 23.');
    });

    test('an attack tells beginners what happens without an answer', () => {
        const table = duelTable();
        for (const name of ['Adeline, Resplendent Cathar', 'Thalia, Guardian of Thraben', 'Ragavan, Nimble Pilferer']) {
            table.give('ana', name);
            table.cast('ana', name).resolve();
        }
        table.give('eli', 'Murktide Regent');
        table.cast('eli', 'Murktide Regent').resolve();
        table.setLife('eli', 14);
        table.snap();
        const attackers = table.state.players[0].battlefield.map(card => card.id);
        table.attack('ana', attackers, 'eli');
        const [entry] = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context });
        expect(entry.kind).toBe('attack');
        expect(entry.text).toBe('Boros attaque avec Adeline, Resplendent Cathar, Thalia, Guardian of Thraben et Ragavan, Nimble Pilferer.');
        expect(entry.detail).toBe('Esper n’a qu’un bloqueur ; sans réponse, il tomberait à 7.');
        expect(entry.highlight).toBeNull();
    });

    test('an attack the defender cannot survive unblocked is lethal on board', () => {
        const table = duelTable();
        table.give('eli', 'Murktide Regent');
        table.cast('eli', 'Murktide Regent').resolve();
        table.setLife('ana', 6);
        table.snap().attack('eli', [table.permanent('eli', 'Murktide Regent').id], 'ana');
        const [entry] = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context });
        expect(entry.detail).toBe('C’est létal sur le plateau : Boros doit répondre tout de suite.');
        expect(entry.highlight).toMatchObject({ kind: 'lethalOnBoard' });
        expect(entry.highlight.score).toBeGreaterThanOrEqual(0.8);
    });

    test('a counterspell that stops a plan piece is a counter and a line cut', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.give('eli', 'Force of Will');
        table.cast('ana', 'Adeline, Resplendent Cathar').cast('eli', 'Force of Will').counterTop();
        const entries = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context });
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({ cardName: 'Force of Will', kind: 'counter', text: 'Force of Will contre Adeline, Resplendent Cathar.' });
        expect(entries[0].detail).toContain('ne se résout jamais');
        expect(entries[0].highlight.kind).toBe('lineCut');
    });

    test('life lost to a resolving spell names the spell', () => {
        const table = duelTable();
        table.give('ana', 'Lightning Bolt');
        table.cast('ana', 'Lightning Bolt', ['eli']).resolve(t => t.setLife('eli', 17));
        const entries = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context });
        expect(entries.map(entry => entry.text)).toEqual(['Lightning Bolt inflige 3 blessures à Esper, qui tombe à 17.']);
    });

    test('host labels translate every template', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.snap().cast('ana', 'Adeline, Resplendent Cathar');
        const labels = { broadcast: { casts: '{player} casts {card}.', highlightKeyCard: 'Key card for {deck}: {card}.' } };
        const [entry] = narrateTransition(table.frames[0], table.frames[1], { context, labels });
        expect(entry.text).toBe('Boros casts Adeline, Resplendent Cathar.');
        expect(entry.highlight.text).toBe('Key card for Boros: Adeline, Resplendent Cathar.');
    });

    test('a priority pass tells nothing; spectator narration only uses player names', () => {
        const { frames } = scriptedDuel();
        expect(narrateTransition(frames[3], frames[4], { context })).toEqual([]);
        const texts = frames.slice(1).flatMap((scene, index) => narrateTransition(frames[index], scene, { context }))
            .flatMap(entry => [entry.text, entry.detail ?? '']);
        expect(texts.length).toBeGreaterThan(30);
        expect(texts.join(' ')).not.toMatch(/\b(Toi|Tu|Vous|You|tu|vous)\b/u);
        expect(narrateTransition(null, frames[0])).toEqual([]);
    });
});

describe('estimateMomentum', () => {
    test('shares sum to 1, favour the stronger side and give the winner everything', () => {
        const { frames } = scriptedDuel();
        for (const scene of frames) {
            const { byPlayer, source } = estimateMomentum(scene, context);
            expect(source).toBe('estimate');
            expect(sum(byPlayer)).toBeCloseTo(1, 10);
        }
        const table = duelTable();
        table.give('ana', 'Murktide Regent');
        table.cast('ana', 'Murktide Regent').resolve();
        expect(estimateMomentum(last(table.frames), context).byPlayer.ana).toBeGreaterThan(0.6);
        expect(estimateMomentum(last(frames), context).byPlayer).toEqual({ ana: 0, eli: 1 });
    });

    test('four players: eliminated players get 0, the rest share 1', () => {
        const frames = fourPlayerScenes();
        const { byPlayer } = estimateMomentum(last(frames), null);
        expect(Object.keys(byPlayer)).toEqual(['p1', 'p2', 'p3', 'p4']);
        expect(byPlayer.p4).toBe(0);
        expect(sum(byPlayer)).toBeCloseTo(1, 10);
        expect(byPlayer.p1).toBeGreaterThan(byPlayer.p2);
        expect(estimateMomentum(frames[0], null).byPlayer.p4).toBeLessThan(estimateMomentum(frames[0], null).byPlayer.p1);
    });

    test('smoothing blends, renormalises and keeps eliminated players at 0', () => {
        expect(smoothMomentum(null, { a: 0.8, b: 0.2 })).toEqual({ a: 0.8, b: 0.2 });
        const smoothed = smoothMomentum({ a: 0.4, b: 0.6 }, { a: 0.8, b: 0.2 }, 0.5);
        expect(smoothed.a).toBeCloseTo(0.6, 10);
        expect(smoothMomentum({ a: 0.5, b: 0.3, c: 0.2 }, { a: 0.7, b: 0.3, c: 0 }).c).toBe(0);
    });

    test('explainMomentum names why the leader is ahead, or calls it even', () => {
        const table = duelTable();
        table.give('eli', 'Murktide Regent');
        table.cast('eli', 'Murktide Regent').resolve();
        table.setLife('ana', 6);
        const explanation = explainMomentum(table.snap().frames.at(-1), context);
        expect(explanation.leaderId).toBe('eli');
        expect(explanation.text).toBe('Esper devant : létal au prochain tour, Boros à 6 PV');
        expect(explanation.reasons.map(reason => reason.kind)).toEqual(['lethal', 'lowLife']);
        expect(explanation.factors.eli.board).toBeGreaterThan(0);
        const even = explainMomentum(duelTable().snap().frames[0], context);
        expect(even).toMatchObject({ leaderId: null, text: 'Partie équilibrée.' });
        const english = explainMomentum(table.frames.at(-1), null, { labels: { explainLead: '{deck} ahead: {reasons}', reasonLethal: 'lethal next turn', reasonLowLife: '{player} at {life} life' } });
        expect(english.text).toBe('Eli ahead: lethal next turn, Ana at 6 life');
    });
});

describe('analyzeGame', () => {
    test('finds the story of a duel: key cards, the cut, the topdeck, the comeback and the win', () => {
        const { frames } = scriptedDuel();
        const analysis = analyzeGame(frames, context, 'broadcast');
        const kinds = new Set(analysis.highlights.map(item => item.kind));
        for (const kind of ['keyCard', 'lineCut', 'lifeSwing', 'topdeck', 'comeback', 'gameWon']) expect(kinds).toContain(kind);
        for (const item of analysis.highlights) {
            expect(item.score).toBeGreaterThanOrEqual(0);
            expect(item.score).toBeLessThanOrEqual(1);
            expect(item.text).toBeTruthy();
        }
        const swords = analysis.highlights.find(item => item.kind === 'lineCut');
        expect(swords).toMatchObject({ cardName: 'Swords to Plowshares', playerId: 'eli' });
        const topdeck = analysis.highlights.find(item => item.kind === 'topdeck');
        expect(topdeck).toMatchObject({ cardName: 'Murktide Regent', playerId: 'eli' });
        expect(analysis.highlights.find(item => item.kind === 'comeback').playerId).toBe('eli');
        expect(last(analysis.highlights)).toMatchObject({ frame: frames.length - 1, kind: 'gameWon', playerId: 'eli' });
        const cold = analysis.highlights.find(item => item.frame === analysis.coldOpenFrame && item.kind !== 'gameWon');
        expect(cold.kind).toBe('lineCut');
        expect(analysis.cardOfTheMatch).toMatchObject({ playerId: 'eli' });
        expect(['Toxic Deluge', 'Swords to Plowshares', 'Murktide Regent']).toContain(analysis.cardOfTheMatch.name);
        expect(analysis.deadSpans[0]).toEqual({ from: 1, to: 18 });
        expect(analysis.momentum).toHaveLength(frames.length);
        for (const point of analysis.momentum) expect(sum(point.byPlayer)).toBeCloseTo(1, 10);
        expect(last(analysis.momentum).byPlayer).toEqual({ ana: 0, eli: 1 });
    });

    test('four players: a lethal attack, then an elimination', () => {
        const analysis = analyzeGame(fourPlayerScenes(), null, 'broadcast');
        expect(analysis.highlights.map(item => [item.kind, item.playerId])).toEqual([
            ['lethalOnBoard', 'p1'],
            ['elimination', 'p4'],
        ]);
        expect(analysis.highlights[0]).toMatchObject({ approximate: true, targetPlayerId: 'p4' });
    });

    test('an empty game has no highlights', () => {
        expect(analyzeGame([], null)).toEqual({ cardOfTheMatch: null, coldOpenFrame: null, deadSpans: [], highlights: [], markers: [], momentum: [] });
    });

    test('a 600-frame replay is analysed quickly and deterministically', () => {
        const frames = longGame(67);
        expect(frames.length).toBeGreaterThanOrEqual(600);
        analyzeGame(structuredClone(frames), context, 'broadcast');
        const copy = structuredClone(frames);
        const started = performance.now();
        const analysis = analyzeGame(copy, context, 'broadcast');
        const elapsed = performance.now() - started;
        // Target < 50 ms. The bound only catches an order-of-magnitude regression
        // (for example a quadratic pass): a shared, busy self-hosted runner has
        // measured 520-560 ms here, so a tighter bound flakes on machine load.
        expect(elapsed).toBeLessThan(2000);
        expect(analyzeGame(structuredClone(frames), context, 'broadcast')).toEqual(analysis);
    });
});

describe('createBroadcastDirector', () => {
    const cueKinds = cues => cues.map(cue => cue.kind);

    function replay(settings = 'broadcast', frames = scriptedDuel().frames) {
        const director = createBroadcastDirector({ context, mode: 'replay', settings });
        director.setScenes(frames);
        return { director, frames };
    }

    test('broadcast replay: cold open on the decisive frame, then the intro on the next frame', () => {
        const { director, frames } = replay();
        const cues = director.cuesAt(0);
        expect(cueKinds(cues)).toContain('coldOpen');
        expect(cueKinds(cues)).not.toContain('intro');
        expect(cues[0]).toMatchObject({ durationMs: 2500, frame: director.analysis().coldOpenFrame, reason: 'lineCut', tag: 'LIGNE COUPÉE' });
        expect(cueKinds(director.cuesAt(1))).toContain('intro');
        expect(frames.slice(2).some((scene, index) => cueKinds(director.cuesAt(index + 2)).includes('intro'))).toBe(false);
        expect(director.cuesAt(frames.length)).toEqual([]);
        expect(director.cuesAt(-1)).toEqual([]);
    });

    test('one lower third at a time, each turn change or highlight, with a readable hold', () => {
        const { director, frames } = replay();
        let turnThirds = 0;
        frames.forEach((scene, frame) => {
            const thirds = director.cuesAt(frame).filter(cue => cue.kind === 'lowerThird');
            expect(thirds.length).toBeLessThanOrEqual(1);
            for (const third of thirds) {
                expect(third.durationMs).toBe(lowerThirdDuration(`${third.tag} ${third.text}`));
                expect(third.durationMs).toBeGreaterThanOrEqual(3500);
                expect(third.durationMs).toBeLessThanOrEqual(6000);
                if (third.tag.startsWith('TOUR')) turnThirds += 1;
            }
        });
        expect(turnThirds).toBeGreaterThan(1);
        expect(director.cuesAt(1).find(cue => cue.kind === 'lowerThird')).toMatchObject({ tag: 'TOUR 1', text: 'Accéléré ×3 : rien de décisif pour l’instant.' });
    });

    test('stingers are rare: high scores only, 20 s of playback apart (the win always gets one)', () => {
        const { director, frames } = replay();
        let time = 0;
        const stingers = [];
        frames.forEach((scene, frame) => {
            for (const cue of director.cuesAt(frame)) if (cue.kind === 'stinger') stingers.push({ cue, frame, time });
            time += director.settings.frameMs / director.playbackRateAt(frame);
        });
        expect(stingers.length).toBeGreaterThanOrEqual(2);
        expect(stingers[0].cue).toMatchObject({ durationMs: 900, text: 'LIGNE COUPÉE', tone: 'cut' });
        expect(last(stingers).cue).toMatchObject({ text: 'VICTOIRE', tone: 'lethal' });
        stingers.slice(0, -1).forEach((entry, index) => {
            if (index > 0) expect(entry.time - stingers[index - 1].time).toBeGreaterThanOrEqual(20000);
        });
    });

    test('time-lapse speeds up dead spans only, never a highlight lead-in', () => {
        const { director, frames } = replay();
        const analysis = director.analysis();
        const rates = frames.map((scene, frame) => director.playbackRateAt(frame));
        expect(new Set(rates)).toEqual(new Set([1, 3]));
        for (let frame = 2; frame <= 15; frame += 1) expect(rates[frame]).toBe(3);
        for (const item of analysis.highlights) {
            for (let frame = Math.max(0, item.frame - 3); frame <= item.frame; frame += 1) expect(rates[frame]).toBe(1);
        }
        const short = replay('short').director;
        expect(short.playbackRateAt(5)).toBe(4);
        expect(cueKinds(short.cuesAt(0))).toContain('coldOpen');
        expect(frames.some((scene, frame) => cueKinds(short.cuesAt(frame)).includes('intro'))).toBe(false);
    });

    test('casters play-by-play and colour, and anticipate from the buffer', () => {
        const { director, frames } = replay('broadcast', longGame(12));
        const lines = frames.flatMap((scene, frame) => director.cuesAt(frame).filter(cue => cue.kind === 'caster'));
        expect(lines.some(line => line.role === 'playByPlay')).toBe(true);
        const duel = replay().director;
        const duelLines = scriptedDuel().frames.flatMap((scene, frame) => duel.cuesAt(frame).filter(cue => cue.kind === 'caster'));
        expect(duelLines.map(line => line.text)).toContain('Surveillez Murktide Regent dans la main d’Esper.');
        frames.forEach((scene, frame) => {
            const roles = director.cuesAt(frame).filter(cue => cue.kind === 'caster').map(cue => cue.role);
            expect(['', 'playByPlay', 'color', 'playByPlay,color']).toContain(roles.join(','));
        });
    });

    test('highlights get focus and sound; tension follows the game; the outro sums it up', () => {
        const { director, frames } = replay();
        const lineCut = director.analysis().highlights.find(item => item.kind === 'lineCut');
        const cues = director.cuesAt(lineCut.frame);
        expect(cues).toContainEqual({ cardId: lineCut.cardId, durationMs: 700, kind: 'focus', zoom: expect.any(Number) });
        expect(cues).toContainEqual({ cue: 'lineCut', kind: 'sound' });
        const zoom = cues.find(cue => cue.kind === 'focus').zoom;
        expect(zoom).toBeGreaterThanOrEqual(1.35);
        expect(zoom).toBeLessThanOrEqual(1.8);
        const tension = frames.flatMap((scene, frame) => director.cuesAt(frame)).filter(cue => cue.kind === 'tension');
        expect(tension[0].level).toBeLessThan(0.4);
        expect(tension.some(cue => cue.level >= 0.75)).toBe(true);
        expect(last(tension).level).toBe(0);
        const end = director.cuesAt(frames.length - 1);
        expect(end).toContainEqual({ cue: 'victory', kind: 'sound' });
        const outro = end.find(cue => cue.kind === 'outro');
        expect(outro.summary).toMatchObject({ text: 'Esper (Eli) gagne au tour 14.', winnerId: 'eli', winnerName: 'Eli' });
        expect(outro.summary.momentum).toHaveLength(frames.length);
        expect(director.momentumAt(frames.length - 2)).toMatchObject({ leaderId: 'eli', source: 'estimate' });
        expect(director.narrationAt(lineCut.frame).some(entry => entry.highlight?.kind === 'lineCut')).toBe(true);
    });

    test('the spectator preset directs nothing', () => {
        const { director, frames } = replay('spectator');
        frames.forEach((scene, frame) => {
            expect(director.cuesAt(frame)).toEqual([]);
            expect(director.playbackRateAt(frame)).toBe(1);
        });
    });

    const storyCue = cue => cue.kind !== 'coldOpen' && cue.kind !== 'intro';

    test('live: frames are decided bufferFrames late, and match the replay once the buffer has passed', () => {
        const { frames } = scriptedDuel();
        // Same horizon in both modes: a replay director with bufferFrames 6.
        const replayWithSameBuffer = createBroadcastDirector({ bufferFrames: 6, context, mode: 'replay', settings: 'broadcast' });
        replayWithSameBuffer.setScenes(frames);
        const live = createBroadcastDirector({ bufferFrames: 6, context, mode: 'live', settings: 'broadcast' });
        expect(live.readyFrame()).toBe(-7);
        frames.forEach((scene, index) => {
            live.pushScene(scene);
            const ready = live.readyFrame();
            expect(ready).toBe(index === frames.length - 1 ? index : index - 6);
            if (ready + 1 <= index) {
                expect(live.cuesAt(ready + 1)).toEqual([]);
                expect(live.playbackRateAt(ready + 1)).toBe(1);
            }
            if (ready >= 0) {
                expect(live.cuesAt(ready).filter(storyCue)).toEqual(replayWithSameBuffer.cuesAt(ready).filter(storyCue));
            }
        });
        frames.forEach((scene, frame) => {
            expect(live.playbackRateAt(frame)).toBe(replayWithSameBuffer.playbackRateAt(frame));
            expect(live.cuesAt(frame).filter(storyCue)).toEqual(replayWithSameBuffer.cuesAt(frame).filter(storyCue));
        });
        // Live: no cold open, the intro on the first frame. Replay: cold open, then the intro.
        expect(cueKinds(live.cuesAt(0))).toContain('intro');
        expect(cueKinds(live.cuesAt(0))).not.toContain('coldOpen');
        expect(cueKinds(replayWithSameBuffer.cuesAt(0))).toContain('coldOpen');
    });

    test('live joined mid-game: the first frame seen gets the intro, never a cold open', () => {
        const { frames } = scriptedDuel();
        const joined = frames.slice(30);
        expect(joined[0].turn.number).toBeGreaterThan(5);
        const live = createBroadcastDirector({ bufferFrames: 4, context, mode: 'live', settings: 'broadcast' });
        for (const scene of joined) live.pushScene(scene);
        expect(cueKinds(live.cuesAt(0))).toContain('intro');
        expect(joined.flatMap((scene, frame) => cueKinds(live.cuesAt(frame)))).not.toContain('coldOpen');
        const fourLive = createBroadcastDirector({ bufferFrames: 2, mode: 'live', settings: 'broadcast' });
        for (const scene of fourPlayerScenes()) fourLive.pushScene(scene);
        expect(cueKinds(fourLive.cuesAt(0))).toEqual(expect.arrayContaining(['intro']));
        expect(cueKinds(fourLive.cuesAt(0))).not.toContain('coldOpen');
    });

    test('directors are deterministic', () => {
        const { frames } = scriptedDuel();
        const first = replay('broadcast', frames).director;
        const second = replay('broadcast', structuredClone(frames)).director;
        frames.forEach((scene, frame) => expect(first.cuesAt(frame)).toEqual(second.cuesAt(frame)));
    });
});

describe('broadcast settings', () => {
    test('presets: spectator directs nothing, broadcast everything, short is a hard-cut 9:16', () => {
        expect(BROADCAST_PRESETS.spectator).toMatchObject({ casters: false, coldOpen: false, decklists: true, lowerThirds: false, stingers: false });
        expect(Object.values(BROADCAST_PRESETS.broadcast).filter(value => value === false)).toEqual([]);
        expect(BROADCAST_PRESETS.short).toMatchObject({ coldOpen: true, format: '9:16', intro: false, stingers: true, timelapse: true, timelapseRate: 4 });
    });

    test('resolveBroadcastSettings merges overrides and clamps the time-lapse rate', () => {
        expect(resolveBroadcastSettings('nonsense').preset).toBe('spectator');
        expect(resolveBroadcastSettings().preset).toBe('spectator');
        const settings = resolveBroadcastSettings({ format: '9:16', intro: 0, level: 'expert', preset: 'broadcast', timelapseRate: 9 });
        expect(settings).toMatchObject({ format: '9:16', intro: false, level: 'expert', preset: 'broadcast', timelapseRate: 4 });
        expect(resolveBroadcastSettings(settings)).toEqual(settings);
    });
});

describe('grammar in templates', () => {
    test('plural forms follow the locale: French counts 0 and 1 as singular', () => {
        const template = '{count} {count|créature|créatures}';
        expect([0, 1, 2, 7].map(count => formatText(template, { count }))).toEqual(['0 créature', '1 créature', '2 créatures', '7 créatures']);
        const english = '{count} {count|creature|creatures}';
        expect([0, 1, 2].map(count => formatText(english, { count }, 'en'))).toEqual(['0 creatures', '1 creature', '2 creatures']);
        expect(pluralCategory(1.5, 'fr')).toBe('one');
        expect(pluralCategory(1, 'no-such-locale-xx')).toBe('one');
        expect(formatText('{count|a|b}', {})).toBe('{count|a|b}');
    });

    test('French elision: "d’" before a vowel, "de" otherwise', () => {
        expect(['Eli', 'Ana', 'Élodie', 'Boros', 'Yann', 'Hugo'].map(frenchDe)).toEqual(['d’', 'd’', 'd’', 'de ', 'd’', 'de ']);
        expect(formatText('la main {de:player}', { player: 'Eli' })).toBe('la main d’Eli');
        expect(formatText('les victoires {de:deck}', { deck: 'Boros' })).toBe('les victoires de Boros');
    });

    test('count-bearing captions are grammatical for 1 and many', () => {
        const table = duelTable();
        table.give('eli', 'Murktide Regent');
        table.cast('eli', 'Murktide Regent').resolve();
        table.setLife('ana', 6);
        table.snap();
        table.give('ana', 'Lightning Bolt');
        table.cast('ana', 'Lightning Bolt', ['eli']).resolve(t => t.setLife('eli', 19));
        const loss = narrateTransition(table.frames.at(-2), table.frames.at(-1), { context })[0];
        expect(loss.text).toBe('Lightning Bolt inflige 1 blessure à Esper, qui tombe à 19.');
        const board = duelTable();
        board.give('eli', 'Murktide Regent');
        board.cast('eli', 'Murktide Regent').resolve();
        const explanation = explainMomentum(board.frames.at(-1), context);
        expect(explanation.text).toBe('Esper devant : 1 créature contre 0, plan 1/1');
        const english = { explainLead: '{deck} ahead: {reasons}', locale: 'en', reasonBoard: '{count} {count|creature|creatures} vs {other}' };
        expect(explainMomentum(board.frames.at(-1), null, { labels: english }).text).toBe('Eli ahead: 1 creature vs 0');
    });

    test('no French default caption shows a singular count with a plural noun, or "de" before a vowel', () => {
        const { frames } = scriptedDuel();
        const director = createBroadcastDirector({ context, mode: 'replay', settings: 'broadcast' });
        director.setScenes(frames);
        const texts = frames.flatMap((scene, frame) => [
            ...director.narrationAt(frame).flatMap(entry => [entry.text, entry.detail ?? '']),
            ...director.cuesAt(frame).map(cue => cue.text ?? ''),
            director.momentumAt(frame).text,
        ]).join('\n');
        expect(texts).not.toMatch(/\b[01] (cartes|créatures|terrains|points|blessures|joueurs|bloqueurs)\b/u);
        expect(texts).not.toMatch(/\bde [AEIOUYÉaeiouyé]/u);
        expect(texts).toContain('1 terrain pour');
    });
});

describe('pass 2: one channel per fact', () => {
    const games = () => [scriptedDuel().frames, longGame(20), fourPlayerScenes()];

    test('casters never share the bottom band with a lower third, nor repeat it', () => {
        for (const frames of games()) {
            const director = createBroadcastDirector({ context, mode: 'replay', settings: 'broadcast' });
            director.setScenes(frames);
            let time = 0;
            let until = -Infinity;
            let lastThird = '';
            frames.forEach((scene, frame) => {
                const cues = director.cuesAt(frame);
                const third = cues.find(cue => cue.kind === 'lowerThird');
                const casters = cues.filter(cue => cue.kind === 'caster');
                if (third) {
                    expect(casters).toEqual([]);
                    until = time + third.durationMs;
                    lastThird = `${third.tag} ${third.text}`;
                } else if (time < until) {
                    expect(casters).toEqual([]);
                }
                for (const line of casters) expect(wordOverlap(line.text, lastThird)).toBeLessThan(0.5);
                time += director.settings.frameMs / director.playbackRateAt(frame);
            });
        }
    });

    test('the colour caster only adds a stat, a plan or a card to watch', () => {
        for (const frames of games()) {
            const director = createBroadcastDirector({ context, mode: 'replay', settings: 'broadcast' });
            director.setScenes(frames);
            const colour = frames.flatMap((scene, frame) => director.cuesAt(frame))
                .filter(cue => cue.kind === 'caster' && cue.role === 'color');
            for (const line of colour) expect(line.text).toMatch(/\d|^Surveillez /u);
        }
    });

    test('word overlap is the share of the caster line found in the lower third', () => {
        expect(wordOverlap('Ana perd 7 points de vie', 'GROS COUP Ana perd 7 points de vie sur 14.')).toBe(1);
        expect(wordOverlap('Eli lance Murktide Regent.', 'TOUR 8 Tour 8 : à Eli de jouer.')).toBe(0.25);
        expect(wordOverlap('', 'x')).toBe(0);
    });
});

describe('pass 2: scorebug and win bar', () => {
    const allFrames = () => [...scriptedDuel().frames, ...longGame(15), ...fourPlayerScenes()];

    test('the scorebug only cites reasons where the leader is ahead, in 60 characters at most', () => {
        const longNames = {
            ...context,
            players: {
                ana: { ...context.players.ana, deckName: 'Boros Humains de Thraben et de Thalia' },
                eli: { ...context.players.eli, deckName: 'Esper Contrôle Murktide de la nuit' },
            },
        };
        for (const ctx of [context, longNames, null]) {
            for (const scene of allFrames()) {
                const explanation = explainMomentum(scene, ctx);
                expect(explanation.text.length).toBeLessThanOrEqual(MOMENTUM_TEXT_MAX);
                if (!explanation.leaderId || !explanation.reasons.length) continue;
                const ids = scene.players.map(player => player.id);
                const ranked = Object.entries(estimateMomentum(scene, ctx).byPlayer).sort((a, b) => b[1] - a[1]);
                const leader = scene.players.find(player => player.id === explanation.leaderId);
                const other = scene.players.find(player => player.id === ranked[1][0]);
                expect(ids).toContain(explanation.leaderId);
                const creatures = player => player.battlefield.filter(card => card.kind === 'creature').length;
                for (const reason of explanation.reasons) {
                    if (reason.kind === 'board') expect(creatures(leader)).toBeGreaterThan(creatures(other));
                    if (reason.kind === 'life') expect(leader.life).toBeGreaterThan(other.life);
                    if (reason.kind === 'lowLife') expect(leader.life).toBeGreaterThan(other.life);
                    if (reason.kind === 'cards') expect(leader.hand.length).toBeGreaterThan(other.hand.length + 1);
                }
            }
        }
    });

    test('a tie is never a reason: equal boards give no sentence', () => {
        const table = duelTable();
        for (const id of ['ana', 'eli']) {
            table.give(id, 'Ragavan, Nimble Pilferer');
            table.cast(id, 'Ragavan, Nimble Pilferer').resolve();
        }
        table.give('ana', 'Lightning Bolt');
        table.give('ana', 'Lightning Bolt');
        const scene = table.snap().frames.at(-1);
        const explanation = explainMomentum(scene, null);
        expect(explanation.text).not.toMatch(/créature/u);
        expect(explanation.reasons.every(reason => reason.kind !== 'board')).toBe(true);
        expect(explainMomentum(duelTable().snap().frames[0], null).text).toBe('Partie équilibrée.');
    });

    test('the win bar is 100 / 0 once the game is over, outcome or not', () => {
        const { frames } = scriptedDuel();
        const end = structuredClone(frames.at(-1));
        delete end.outcome;
        expect(broadcastWinBar(end, context, { ana: 0.4, eli: 0.6 })).toMatchObject({ byPlayer: { ana: 0, eli: 1 }, final: true, winnerId: 'eli' });
        expect(broadcastWinBar(frames[30], context, { ana: 0.6, eli: 0.4 })).toMatchObject({ byPlayer: { ana: 0.6, eli: 0.4 }, final: false });
        const atZero = structuredClone(frames[30]);
        atZero.players[1].life = 0;
        expect(broadcastWinBar(atZero, context).byPlayer).toEqual({ ana: 1, eli: 0 });
        expect(explainMomentum(atZero, context)).toMatchObject({ leaderId: 'ana', text: 'Boros gagne la partie' });
        const director = createBroadcastDirector({ context, settings: 'broadcast' });
        director.setScenes([...frames.slice(0, -1), end]);
        expect(director.momentumAt(frames.length - 1)).toMatchObject({ byPlayer: { ana: 0, eli: 1 }, final: true });
        expect(director.momentumAt(10).final).toBe(false);
        // Four players: one eliminated is not the end.
        expect(broadcastWinBar(fourPlayerScenes().at(-1), null).final).toBe(false);
    });
});

describe('pass 2: cold open and outro', () => {
    test('the cold open is a lethal, cut, elimination or win scoring 0.6+, from the last 40 % of the game', () => {
        const { frames } = scriptedDuel();
        const analysis = analyzeGame(frames, context, 'broadcast');
        const cold = analysis.highlights.find(item => item.frame === analysis.coldOpenFrame && item.kind !== 'gameWon');
        expect(['lethalOnBoard', 'lineCut', 'elimination']).toContain(cold.kind);
        expect(cold.score).toBeGreaterThanOrEqual(0.6);
        expect(analysis.coldOpenFrame).toBeGreaterThanOrEqual(0.6 * (frames.length - 1));
        const at = (kind, frame, score) => ({ frame, kind, score });
        expect(coldOpenHighlight([at('keyCard', 90, 0.9), at('lifeSwing', 95, 0.9)], { frameCount: 100 })).toBeNull();
        expect(coldOpenHighlight([at('lineCut', 30, 1)], { frameCount: 100 })).toBeNull();
        expect(coldOpenHighlight([at('lineCut', 80, 0.55)], { frameCount: 100 })).toBeNull();
        expect(coldOpenHighlight([at('gameWon', 99, 0.95), at('lethalOnBoard', 70, 0.8)], { frameCount: 100 })).toMatchObject({ kind: 'lethalOnBoard' });
        expect(coldOpenHighlight([at('gameWon', 99, 0.95)], { frameCount: 100 })).toMatchObject({ kind: 'gameWon' });
    });

    test('a game whose big moments are early opens on the intro, without a cold open', () => {
        const table = duelTable();
        table.give('ana', 'Adeline, Resplendent Cathar');
        table.cast('ana', 'Adeline, Resplendent Cathar').resolve();
        const adeline = table.permanent('ana', 'Adeline, Resplendent Cathar');
        table.give('eli', 'Swords to Plowshares');
        table.cast('eli', 'Swords to Plowshares', [adeline.id]).resolve(t => t.move(adeline.id, 'exile'));
        for (let turn = 0; turn < 6; turn += 1) table.startTurn(turn % 2 ? 'eli' : 'ana', 'Island').pass().pass();
        const director = createBroadcastDirector({ context, settings: 'broadcast' });
        director.setScenes(table.frames);
        expect(director.analysis().highlights.some(item => item.kind === 'lineCut')).toBe(true);
        expect(director.analysis().coldOpenFrame).toBeNull();
        expect(director.cuesAt(0).map(cue => cue.kind)).toContain('intro');
        expect(table.frames.flatMap((scene, frame) => director.cuesAt(frame).map(cue => cue.kind))).not.toContain('coldOpen');
    });

    test('the outro starts when a player is out of the game, even before the host outcome', () => {
        const { frames } = scriptedDuel();
        const noOutcome = frames.map(scene => {
            const copy = structuredClone(scene);
            delete copy.outcome;
            return copy;
        });
        const director = createBroadcastDirector({ context, settings: 'broadcast' });
        director.setScenes(noOutcome);
        const end = director.cuesAt(frames.length - 1);
        const outro = end.find(cue => cue.kind === 'outro');
        expect(outro.summary).toMatchObject({ text: 'Esper (Eli) gagne au tour 14.', winnerId: 'eli' });
        expect(director.analysis().highlights.at(-1)).toMatchObject({ kind: 'gameWon', playerId: 'eli' });
        // A later outcome frame does not open a second outro.
        const withOutcome = [...noOutcome, frames.at(-1)];
        const later = createBroadcastDirector({ context, settings: 'broadcast' });
        later.setScenes(withOutcome);
        const outros = withOutcome.flatMap((scene, frame) => later.cuesAt(frame)).filter(cue => cue.kind === 'outro');
        expect(outros).toHaveLength(1);
        // Live ends on that frame too.
        const live = createBroadcastDirector({ bufferFrames: 6, context, mode: 'live', settings: 'broadcast' });
        for (const scene of noOutcome) live.pushScene(scene);
        expect(live.readyFrame()).toBe(noOutcome.length - 1);
    });

    test('at most 3 momentum markers for the outro chart, a tenth of the game apart', () => {
        for (const frames of [scriptedDuel().frames, longGame(30), fourPlayerScenes()]) {
            const { markers, highlights } = analyzeGame(frames, context, 'broadcast');
            if (!highlights.length) {
                expect(markers).toEqual([]);
                continue;
            }
            expect(markers.length).toBeLessThanOrEqual(3);
            const gap = Math.max(2, Math.round(frames.length * 0.1));
            markers.forEach((marker, index) => {
                expect(marker.label).toBeTruthy();
                if (index) expect(marker.frame - markers[index - 1].frame).toBeGreaterThanOrEqual(gap);
            });
            expect(Math.max(...markers.map(marker => marker.score))).toBe(Math.max(...highlights.map(item => item.score)));
            if (highlights.length > 3) expect(markers).toHaveLength(Math.min(3, markers.length));
        }
        const director = createBroadcastDirector({ context, settings: 'broadcast' });
        const { frames } = scriptedDuel();
        director.setScenes(frames);
        const outro = director.cuesAt(frames.length - 1).find(cue => cue.kind === 'outro');
        expect(outro.summary.markers).toEqual(director.analysis().markers);
    });
});

describe('pass 2: time-lapse rates', () => {
    test('quiet runs play at the preset rate; Short also trims the action at 2x; highlights stay at 1x', () => {
        const frames = longGame(20);
        const rates = preset => {
            const director = createBroadcastDirector({ context, settings: preset });
            director.setScenes(frames);
            return { director, list: frames.map((scene, frame) => director.playbackRateAt(frame)) };
        };
        expect(new Set(rates('spectator').list)).toEqual(new Set([1]));
        const broadcast = rates('broadcast');
        expect(new Set(broadcast.list)).toEqual(new Set([1, 3]));
        const short = rates('short');
        expect(new Set(short.list)).toEqual(new Set([2, 4]));
        const frameMs = 900;
        const playback = list => list.reduce((total, rate) => total + frameMs / rate, 0);
        expect(playback(short.list)).toBeLessThan(playback(broadcast.list) * 0.7);
        const { frames: duel } = scriptedDuel();
        const directed = createBroadcastDirector({ context, settings: 'short' });
        directed.setScenes(duel);
        for (const item of directed.analysis().highlights) expect(directed.playbackRateAt(item.frame)).toBe(1);
        expect(resolveBroadcastSettings({ activeRate: 9, preset: 'short' }).activeRate).toBe(4);
        expect(resolveBroadcastSettings('broadcast').activeRate).toBe(1);
    });
});

describe('one win series', () => {
    const withFavourite = { ...context, favourite: { playerId: 'eli', samples: 1200, winRate: 0.56 } };

    test('the momentum series starts from the context favourite, then follows the board', () => {
        const { frames } = scriptedDuel();
        const director = createBroadcastDirector({ context: withFavourite, settings: 'broadcast' });
        director.setScenes(frames);
        expect(director.analysis().momentum[0].byPlayer).toEqual({ ana: 0.44, eli: 0.56 });
        expect(director.momentumAt(0).byPlayer).toEqual({ ana: 0.44, eli: 0.56 });
        // The bar and the chart are one series, frame by frame.
        frames.forEach((scene, frame) => {
            if (frame < frames.length - 1) expect(director.momentumAt(frame).byPlayer).toEqual(director.analysis().momentum[frame].byPlayer);
        });
        expect(new Set(director.analysis().momentum.map(entry => entry.byPlayer.eli.toFixed(2))).size).toBeGreaterThan(10);
        // Without a favourite the series starts from the board estimate.
        const plain = createBroadcastDirector({ context, settings: 'broadcast' });
        plain.setScenes(frames);
        expect(plain.analysis().momentum[0].byPlayer).toEqual(estimateMomentum(frames[0], context).byPlayer);
    });

    test('the card of the match quotes the series the chart draws', () => {
        const { frames } = scriptedDuel();
        const analysis = analyzeGame(frames, withFavourite, 'broadcast');
        const best = analysis.cardOfTheMatch;
        const at = frame => Math.round(analysis.momentum[frame].byPlayer.eli * 100);
        const numbers = [...best.reason.matchAll(/(\d+) %/gu)].map(match => Number(match[1]));
        expect(numbers).toEqual([at(best.frame - 1), at(best.frame)]);
    });

    test('the scorebug names the leader of the bar', () => {
        const { frames } = scriptedDuel();
        const director = createBroadcastDirector({ context: withFavourite, settings: 'broadcast' });
        director.setScenes(frames);
        frames.forEach((scene, frame) => {
            const value = director.momentumAt(frame);
            if (!value.leaderId || value.final) return;
            const top = Object.entries(value.byPlayer).sort((a, b) => b[1] - a[1])[0][0];
            expect(value.leaderId).toBe(top);
        });
    });

    test('deck names everywhere; the outro headline gives the pilot second', () => {
        const { frames } = scriptedDuel();
        const director = createBroadcastDirector({ context, settings: 'broadcast' });
        director.setScenes(frames);
        const texts = frames.flatMap((scene, frame) => director.cuesAt(frame))
            .filter(cue => ['lowerThird', 'caster'].includes(cue.kind)).map(cue => cue.text);
        expect(texts.length).toBeGreaterThan(5);
        for (const text of texts) expect(text).not.toMatch(/\b(Ana|Eli)\b/u);
        const outro = director.cuesAt(frames.length - 1).find(cue => cue.kind === 'outro');
        expect(outro.summary.text).toBe('Esper (Eli) gagne au tour 14.');
        const bare = createBroadcastDirector({ settings: 'broadcast' });
        bare.setScenes(frames);
        expect(bare.cuesAt(frames.length - 1).find(cue => cue.kind === 'outro').summary.text).toBe('Eli gagne au tour 14.');
    });
});
