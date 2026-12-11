import { expect, test } from 'vitest';

import { pixiAutoPassKey, pixiShouldAutoPass } from './PixiPriorityStops.mjs';

function scene({ phase, localActive = true, stack = [], canPass = true, priority = true, ...rest }) {
    return {
        controls: { canPassPriority: canPass, showPassPriority: canPass },
        phase,
        players: [
            { active: localActive, id: 'me', local: true, priority },
            { active: !localActive, id: 'them', local: false, priority: !priority },
        ],
        stack,
        ...rest,
    };
}

test('passes upkeep, draw, beginning and end of combat and end step with an empty stack', () => {
    for (const phase of ['upkeep', 'draw', 'beginningOfCombat', 'combat', 'endOfCombat', 'end']) {
        expect(pixiShouldAutoPass(scene({ phase })), phase).toBe(true);
        expect(pixiShouldAutoPass(scene({ phase, localActive: false })), phase).toBe(true);
    }
});

test('stops in own main phases but passes the opponent main phases', () => {
    expect(pixiShouldAutoPass(scene({ phase: 'main' }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'secondMain' }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'main', localActive: false }))).toBe(true);
});

test('stops with a non-empty stack, without priority or for other decisions', () => {
    expect(pixiShouldAutoPass(scene({ phase: 'upkeep', stack: [{ id: 's1' }] }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'upkeep', canPass: false }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'upkeep', priority: false }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ decisionKind: 'declareAttackers', phase: 'upkeep' }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'attack' }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'blockers' }))).toBe(false);
    expect(pixiShouldAutoPass(scene({ outcome: { winnerId: 'me' }, phase: 'end' }))).toBe(false);
});

test('honours user stops and the off switch', () => {
    expect(pixiShouldAutoPass(scene({ phase: 'end' }), { stops: ['end'] })).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'end' }), { enabled: false })).toBe(false);
    expect(pixiShouldAutoPass(null)).toBe(false);
});

test('keys one priority window by turn, active player and phase', () => {
    expect(pixiAutoPassKey(scene({ phase: 'draw', turn: 3 }))).toBe('3|me|draw');
    expect(pixiAutoPassKey(scene({ localActive: false, phase: 'draw' }))).toBe('|them|draw');
});
