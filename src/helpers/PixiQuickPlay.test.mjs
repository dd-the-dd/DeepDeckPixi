import { describe, expect, test } from 'vitest';
import {
    attackAllStep,
    canAttackAll,
    passTurnStep,
    rememberStack,
    startPassTurn,
} from './PixiQuickPlay.mjs';

const pass = { id: 'pass', kind: 'passPriority' };

function priority(overrides = {}) {
    return {
        actions: [pass],
        combat: { attackers: [], blockers: [] },
        decision: { id: 'd1', kind: 'priority', playerId: 'p0' },
        passAction: pass,
        stack: [],
        state: { turnNumber: 3 },
        ...overrides,
    };
}

function attack(id, defender = 'p1', decisions = {}) {
    return {
        attackerId: id,
        decisions,
        id: `attack:${id}:${defender}`,
        kind: 'declareAttacker',
        targets: { defender: { player: { playerId: defender } } },
    };
}

function attackers(actions, declared = []) {
    return {
        actions: [...actions, { id: 'finish', kind: 'finishAttackers' }],
        combat: { attackers: declared.map(attackerId => ({ attackerId })), blockers: [] },
        decision: { id: 'd2', kind: 'attackers', playerId: 'p0' },
        passAction: null,
        stack: [],
        state: { turnNumber: 3 },
    };
}

describe('Pass turn', () => {
    test('passes priority during the turn it started', () => {
        const run = startPassTurn(priority());
        expect(run).toEqual({ playerId: 'p0', seenStackIds: [], turnNumber: 3 });
        expect(passTurnStep(priority(), run)).toEqual({ kind: 'submit', actionId: 'pass' });
    });

    test('stops when the turn ends or the game is over', () => {
        const run = startPassTurn(priority());
        expect(passTurnStep(priority({ state: { turnNumber: 4 } }), run))
            .toEqual({ kind: 'stop', reason: 'turn-ended' });
        expect(passTurnStep(priority({ state: { turnNumber: 3, outcome: { winner: 'p1' } } }), run))
            .toEqual({ kind: 'stop', reason: 'game-over' });
    });

    test('waits while another player decides', () => {
        const run = startPassTurn(priority());
        const theirs = priority({ decision: { id: 'd3', kind: 'priority', playerId: 'p1' } });
        expect(passTurnStep(theirs, run)).toEqual({ kind: 'wait' });
    });

    test('stops for a new opponent spell but not for one already there or its own', () => {
        const before = priority({ stack: [{ id: 's1', controllerKey: 'p1' }] });
        const run = startPassTurn(before);
        expect(passTurnStep(before, run).kind).toBe('submit');
        const own = priority({ stack: [{ id: 's1', controllerKey: 'p1' }, { id: 's2', controllerKey: 'p0' }] });
        expect(passTurnStep(own, run).kind).toBe('submit');
        const theirs = priority({ stack: [{ id: 's3', controllerKey: 'p1' }] });
        expect(passTurnStep(theirs, rememberStack(run, own)))
            .toEqual({ kind: 'stop', reason: 'opponent-stack-object' });
    });

    test('attacks with nothing, but stops for any other decision', () => {
        const run = startPassTurn(priority());
        expect(passTurnStep(attackers([attack('bear')]), run))
            .toEqual({ kind: 'submit', actionId: 'finish' });
        expect(passTurnStep(attackers([attack('bear')], ['bear']), run))
            .toEqual({ kind: 'stop', reason: 'decision' });
        const target = priority({ decision: { id: 'd4', kind: 'resolutionChoice', playerId: 'p0' } });
        expect(passTurnStep(target, run)).toEqual({ kind: 'stop', reason: 'decision' });
    });

    test('does not start without a priority pass', () => {
        expect(startPassTurn(attackers([attack('bear')]))).toBeNull();
    });
});

describe('Attack all', () => {
    test('declares each free attacker on a player, one at a time, and never confirms', () => {
        const actions = [attack('bear'), attack('elk')];
        expect(attackAllStep(attackers(actions), { skipped: [] }))
            .toEqual({ kind: 'submit', actionId: 'attack:bear:p1' });
        expect(attackAllStep(attackers(actions, ['bear']), { skipped: [] }))
            .toEqual({ kind: 'submit', actionId: 'attack:elk:p1' });
        expect(attackAllStep(attackers(actions, ['bear', 'elk']), { skipped: [] }))
            .toEqual({ kind: 'stop', reason: 'all-declared' });
    });

    test('leaves attacks with a tax, exert or a planeswalker defender to the player', () => {
        const planeswalker = {
            ...attack('ox'),
            id: 'attack:ox:pw',
            targets: { defender: { permanent: { instanceId: 'pw' } } },
        };
        const actions = [
            attack('taxed', 'p1', { manaPayment: {} }),
            attack('exerted', 'p1', { exert: true }),
            planeswalker,
            attack('pool', 'p1', { manaPoolPayment: [0] }),
        ];
        expect(attackAllStep(attackers(actions), { skipped: [] }))
            .toEqual({ kind: 'submit', actionId: 'attack:pool:p1' });
        expect(canAttackAll(attackers(actions.slice(0, 3)))).toBe(false);
    });

    test('only runs during a declare-attackers decision', () => {
        expect(attackAllStep(priority(), { skipped: [] }))
            .toEqual({ kind: 'stop', reason: 'not-declaring-attackers' });
    });
});
