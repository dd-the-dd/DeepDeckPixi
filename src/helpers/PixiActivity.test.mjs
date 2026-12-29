import { describe, expect, test } from 'vitest';
import { pixiActivity, pixiActivityKey, pixiActivityNotice } from './PixiActivity.mjs';

const scene = { players: [{ id: 'me', local: true, name: 'Ann' }, { id: 'ai', local: false, name: 'Robo' }] };
const awaiting = playerId => ({ elapsedMs: 40, phase: 'awaitingDecision', playerId, startedAtUnixMs: 7 });

describe('who a live table waits for', () => {
    test('names the player who has a decision, and the Engine when it computes', () => {
        expect(pixiActivityNotice(awaiting('ai'), scene, 'player')).toEqual({ kind: 'thinking', name: 'Robo', playerId: 'ai' });
        expect(pixiActivityNotice({ phase: 'computing' }, scene, 'player')).toEqual({ kind: 'computing', name: '', playerId: null });
    });

    test('says nothing on the viewer’s own turn, but a spectator sees every player think', () => {
        expect(pixiActivityNotice(awaiting('me'), scene, 'player')).toBeNull();
        expect(pixiActivityNotice(awaiting('me'), scene, 'spectator')).toMatchObject({ kind: 'thinking', name: 'Ann' });
    });

    test('says who decides for a controlled player', () => {
        const controlled = { ...awaiting('ai'), forPlayerId: 'me' };
        expect(pixiActivityNotice(controlled, scene, 'player')).toEqual({ forName: 'Ann', kind: 'deciding', name: 'Robo', playerId: 'ai' });
        expect(pixiActivityNotice({ ...awaiting('me'), forPlayerId: 'ai' }, scene, 'player')).toBeNull();
        expect(pixiActivityNotice({ ...awaiting('ai'), forPlayerId: 'unknown' }, scene, 'spectator').kind).toBe('thinking');
        expect(pixiActivityKey(controlled)).not.toBe(pixiActivityKey(awaiting('ai')));
    });

    test('says nothing once the game is over, or without the prop', () => {
        expect(pixiActivityNotice(awaiting('ai'), { ...scene, outcome: { winnerId: 'me' } }, 'spectator')).toBeNull();
        expect(pixiActivityNotice({ phase: 'finished' }, scene, 'spectator')).toBeNull();
        expect(pixiActivityNotice(null, scene, 'spectator')).toBeNull();
    });

    test('an Engine without the field gives a neutral wait since the last frame', () => {
        const wait = pixiActivity(undefined, 1000, 4500);
        expect(wait).toEqual({ elapsedMs: 3500, phase: 'waiting', startedAtUnixMs: 1000 });
        expect(pixiActivityNotice(wait, scene, 'player')).toEqual({ kind: 'waiting', name: '', playerId: null });
        // A phase this table does not know makes no claim either.
        expect(pixiActivity({ phase: 'dreaming' }, 1000, 4500).phase).toBe('waiting');
        expect(pixiActivityNotice(awaiting('stranger'), scene, 'player').kind).toBe('waiting');
        expect(pixiActivity({ phase: 'finished' }, 1000)).toBeNull();
        expect(pixiActivity(awaiting('ai'), 1000)).toEqual(awaiting('ai'));
    });

    test('a wait keeps its key from one read to the next', () => {
        expect(pixiActivityKey({ ...awaiting('ai'), elapsedMs: 900 })).toBe(pixiActivityKey(awaiting('ai')));
        expect(pixiActivityKey({ ...awaiting('ai'), startedAtUnixMs: 8 })).not.toBe(pixiActivityKey(awaiting('ai')));
    });
});
