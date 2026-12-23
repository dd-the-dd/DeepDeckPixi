import { expect, test } from 'vitest';

import { projectGameSessionView } from './GameSessionClient.mjs';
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
    for (const phase of ['upkeep', 'draw', 'beginningOfCombat', 'firstStrikeDamage', 'combat', 'endOfCombat', 'end']) {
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
    expect(pixiShouldAutoPass(scene({ phase: 'firstStrikeDamage' }), { stops: ['combat'] })).toBe(false);
    expect(pixiShouldAutoPass(scene({ phase: 'end' }), { enabled: false })).toBe(false);
    expect(pixiShouldAutoPass(null)).toBe(false);
});

test('keys one priority window by turn, active player and phase', () => {
    expect(pixiAutoPassKey(scene({ phase: 'draw', turn: 3 }))).toBe('3|me|draw');
    expect(pixiAutoPassKey(scene({ localActive: false, phase: 'draw' }))).toBe('|them|draw');
});

test('keys the two damage windows of a first-strike combat apart', () => {
    const damageScene = (...kinds) => {
        const { step } = projectGameSessionView({
            decision: {
                id: 'priority:3:0:0',
                kind: 'priority',
                options: [{ id: 'pass:me:0', kind: 'passPriority', label: 'Pass priority', playerId: 'me' }],
                playerId: 'me',
            },
            revision: 1,
            schemaVersion: 'mtg-game-session/v1',
            sessionId: 'game-session:1',
            state: {
                activePlayer: 0,
                events: kinds.map((kind, sequence) => ({ kind, sequence, turnNumber: 3 })),
                players: ['me', 'them'].map(id => ({ battlefield: [], exile: [], graveyard: [], hand: [], id, library: [], life: 20, name: id })),
                stack: [],
                step: 'combatDamage',
                turnNumber: 3,
            },
        });
        return scene({ phase: step.phase, turn: step.turn });
    };
    const firstStrike = damageScene('combatPhaseStarted', 'damageDealt');
    const regular = damageScene('combatPhaseStarted', 'damageDealt', 'damageDealt', 'attackResolved');

    expect(firstStrike.phase).toBe('firstStrikeDamage');
    expect(regular.phase).toBe('combat');
    expect(pixiShouldAutoPass(firstStrike)).toBe(true);
    expect(pixiShouldAutoPass(regular)).toBe(true);
    expect(pixiAutoPassKey(firstStrike)).not.toBe(pixiAutoPassKey(regular));
    // The same window drawn again keeps its key: one pass, not two.
    expect(pixiAutoPassKey(damageScene('combatPhaseStarted', 'damageDealt'))).toBe(pixiAutoPassKey(firstStrike));
    // An earlier combat of the turn does not hide the first-strike window.
    expect(damageScene('combatPhaseStarted', 'attackResolved', 'combatPhaseStarted', 'damageDealt').phase)
        .toBe('firstStrikeDamage');
});
