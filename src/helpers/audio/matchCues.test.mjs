import { describe, expect, test } from 'vitest';
import { broadcastAudioCue, matchCue, phaseForStep, sceneLayer, sceneThemeCards } from './matchCues.mjs';
import { autoMusicTheme } from './musicThemeChoice.mjs';

const frame = (revision, extra = {}) => ({ sessionId: 'game:1', revision, state: { turnNumber: 1, players: [{ id: 'a', life: 20 }] }, ...extra });

describe('match cues', () => {
    test('follow forward playback only, without inventing initial or repeated actions', () => {
        expect(matchCue(null, frame(1))).toBeNull();
        expect(matchCue(frame(2), frame(1))).toBeNull();
        expect(matchCue(frame(1), frame(1))).toBeNull();
        expect(matchCue(frame(1), frame(2, { sessionId: 'different' }))).toBeNull();
        expect(matchCue(frame(1), frame(2, { state: { turnNumber: 2 } }))).toBe('turn');
        expect(matchCue(frame(1), frame(2, { state: { players: [{ id: 'a', life: 17 }] } }))).toBe('damage');
        expect(matchCue(frame(1), frame(2, { state: { players: [{ id: 'a', life: 23 }] } }))).toBe('lifeGain');
        expect(matchCue(frame(1), frame(2, { state: { outcome: { winner: 'a' } } }))).toBe('finish');
        for (const [kind, cue] of [['castSpell', 'cast'], ['playLand', 'land'], ['declareAttackers', 'attack'], ['activateAbility', 'ability']]) {
            expect(matchCue(frame(1), { ...frame(2), selectedAction: { kind } })).toBe(cue);
        }
    });

    test('the most important new engine event wins, and only real phase changes chime', () => {
        const events = kinds => kinds.map((kind, index) => ({ sequence: index + 1, kind }));
        expect(matchCue(frame(1), frame(2, { state: { turnNumber: 1, players: [{ id: 'a', life: 20 }], events: events(['cardDrawn', 'creatureDied', 'spellCast']) } }))).toBe('death');
        expect(matchCue(frame(1), frame(2, { state: { turnNumber: 1, step: 'upkeep' } }))).toBeNull();
        expect(matchCue(frame(1, { state: { turnNumber: 1, step: 'upkeep' } }), frame(2, { state: { turnNumber: 1, step: 'main1' } }))).toBe('phase');
        expect(phaseForStep('declareBlockers')).toBe('combat');
    });

    test('a scene gives its music layer and its cards', () => {
        expect(sceneLayer(null)).toBe('silent');
        expect(sceneLayer({ players: [{ life: 20 }, { life: 18 }] })).toBe('calm');
        expect(sceneLayer({ players: [{ life: 20 }, { life: 18 }], combat: [{}] })).toBe('tension');
        expect(sceneLayer({ players: [{ life: 9 }, { life: 18 }], combat: [{}] })).toBe('climax');
        expect(sceneLayer({ players: [{ life: 4 }, { life: 18 }], outcome: { winner: 'a' } })).toBe('silent');
        const scene = { players: [{ zones: [{ id: 'battlefield', cards: [{ typeLine: 'Creature — Elf Druid', raw: { manaCost: '{G}' } }, { typeLine: 'Creature — Elf', raw: { manaCost: '{G}' } }] }] }] };
        expect(sceneThemeCards(scene)).toHaveLength(2);
        expect(autoMusicTheme([sceneThemeCards(scene)])).toBe('sylvan');
    });

    test('director cues for the audio: a clamped tension, or a known stinger', () => {
        expect(broadcastAudioCue({ kind: 'tension', level: 1.4 })).toEqual({ kind: 'tension', level: 1 });
        expect(broadcastAudioCue({ kind: 'sound', cue: 'lethal' })).toEqual({ kind: 'sound', cue: 'lethal' });
        expect(broadcastAudioCue({ kind: 'sound', cue: 'unknown' })).toBeNull();
        expect(broadcastAudioCue({ kind: 'focus' })).toBeNull();
        expect(broadcastAudioCue(null)).toBeNull();
    });
});
