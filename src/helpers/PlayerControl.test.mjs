import { describe, expect, test } from 'vitest';
import { projectGameSessionView } from './GameSessionClient.mjs';
import { controllingPlayerId, decidingPlayerId } from './PlayerControl.mjs';
import { passTurnStep, startPassTurn } from './PixiQuickPlay.mjs';

const control = (controllerId, playerId, more = {}) => ({
    controllerId,
    createdAt: 1,
    kind: 'playerControl',
    pending: false,
    playerId,
    window: 'nextTurn',
    ...more,
});
const seats = (...ids) => ids.map(id => ({ hand: [], id, name: id }));
const state = (...ruleModifiers) => ({ players: seats('a', 'b', 'c'), ruleModifiers });

describe('who answers', () => {
    test('is the controller while there is one, else the player asked', () => {
        expect(decidingPlayerId({ playerId: 'b' })).toBe('b');
        expect(decidingPlayerId({ decidedByPlayerId: 'a', playerId: 'b' })).toBe('a');
        expect(decidingPlayerId(null)).toBeNull();
    });

    test('follows the newest control in force, and a chain of them', () => {
        expect(controllingPlayerId(state(), 'b')).toBeNull();
        expect(controllingPlayerId(state(control('a', 'b', { pending: true })), 'b')).toBeNull();
        expect(controllingPlayerId(state(control('c', 'b', { createdAt: 5 }), control('a', 'b')), 'b')).toBe('c');
        expect(controllingPlayerId(state(control('a', 'b'), control('c', 'a')), 'b')).toBe('c');
        const mutual = state(control('a', 'b'), control('b', 'a'));
        expect(controllingPlayerId(mutual, 'b')).toBe('a');
        expect(controllingPlayerId(mutual, 'a')).toBe('b');
    });

    test('ignores a controller who left the game', () => {
        const left = state(control('a', 'b'));
        left.players[0].hasLost = true;
        expect(controllingPlayerId(left, 'b')).toBeNull();
    });
});

describe('the table of a controlled player', () => {
    const card = id => ({ definition: { id, name: id, typeLine: 'Instant' }, instanceId: id });
    const view = {
        decision: {
            decidedByPlayerId: 'a',
            id: 'd',
            kind: 'priority',
            options: [{ id: 'pass', kind: 'passPriority' }],
            playerId: 'b',
        },
        schemaVersion: 'mtg-game-session/v1',
        state: {
            activePlayer: 1,
            players: [
                { hand: [card('a-card')], id: 'a', name: 'Ann' },
                { hand: [card('b-card')], id: 'b', name: 'Bob' },
            ],
            ruleModifiers: [control('a', 'b')],
            turnNumber: 4,
        },
    };
    const known = (projection, id) => projection.players.find(player => player.key === id).zones.hand[0].knownToViewer;

    test('tells the player asked from the one who answers', () => {
        const projection = projectGameSessionView(view);
        expect(projection.decisionPlayer.key).toBe('b');
        expect(projection.decidingPlayer.key).toBe('a');
        expect(projection.players[1].controllerKey).toBe('a');
        expect(projection.players[0].controllerKey).toBeNull();
    });

    test('opens the controlled hand to the controller only', () => {
        const controller = projectGameSessionView(view, { playerRoleById: { a: 'human', b: 'ai' } });
        expect(known(controller, 'b')).toBe(true);
        const controlled = projectGameSessionView(view, { playerRoleById: { a: 'ai', b: 'human' } });
        expect(known(controlled, 'a')).toBe(false);
        const nobody = projectGameSessionView(view, { playerRoleById: { a: 'ai', b: 'ai' } });
        expect(known(nobody, 'b')).toBe(false);
        const waiting = { ...view, state: { ...view.state, ruleModifiers: [control('a', 'b', { pending: true })] } };
        expect(known(projectGameSessionView(waiting, { playerRoleById: { a: 'human', b: 'ai' } }), 'b')).toBe(false);
    });

    test('"Pass turn" goes on through the decisions of both players', () => {
        const projection = projectGameSessionView(view);
        const run = startPassTurn(projection);
        expect(run.playerId).toBe('a');
        expect(passTurnStep(projection, run)).toEqual({ actionId: 'pass', kind: 'submit' });
        const own = projectGameSessionView({ ...view, decision: { ...view.decision, decidedByPlayerId: undefined, playerId: 'a' } });
        expect(passTurnStep(own, run)).toEqual({ actionId: 'pass', kind: 'submit' });
        const other = projectGameSessionView({ ...view, decision: { ...view.decision, decidedByPlayerId: undefined } });
        expect(passTurnStep(other, run)).toEqual({ kind: 'wait' });
    });
});
