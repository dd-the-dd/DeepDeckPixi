import { describe, expect, test } from 'vitest';
import { pixiMulliganActions, pixiMulliganDecisionActions } from './PixiMulligan.mjs';
import { createPixiSandboxGame, pixiSandboxGameActions, pixiSandboxGameReduce } from './PixiSandboxGame.mjs';

const decision = (count, kind = 'mulligan') => ({
    id: `${kind}:me:${count}`,
    kind,
    playerId: 'me',
    options: kind === 'mulligan' ? [{ id: `keep:me:${count}`, kind: 'keepHand' }, { id: `mulligan:me:${count}`, kind: 'takeMulligan' }] : [],
});
const taken = count => [...Array(count).fill({ kind: 'mulliganTaken', playerId: 'me' }), { kind: 'mulliganTaken', playerId: 'other' }];
const shown = actions => actions.map(({ label, primary, disabled }) => [label, Boolean(primary), Boolean(disabled)]);

describe('PixiMulligan', () => {
    test('an Engine decision gives its own action ids and the cards finally kept', () => {
        expect(pixiMulliganDecisionActions(decision(0), { events: taken(0) }).map(action => action.id)).toEqual(['keep:me:0', 'mulligan:me:0']);
        expect(pixiMulliganDecisionActions(decision(2), { events: taken(2) })[0].label).toBe('Keep 5');
        expect(pixiMulliganDecisionActions(decision(2), { events: taken(2), freeMulligans: 1 })[0].label).toBe('Keep 6');
        expect(pixiMulliganDecisionActions(decision(1, 'mulliganBottom'), { events: taken(3) })).toEqual([
            { id: 'bottom', label: 'Put 2 on the bottom', primary: true, disabled: true },
        ]);
        expect(pixiMulliganDecisionActions({ kind: 'priority', options: [] })).toEqual([]);
        expect(pixiMulliganActions({ bottom: 7 })[1].disabled, 'no mulligan left').toBe(true);
    });

    test('the playtest shows the very commands of a match, at each step', () => {
        for (const freeMulligans of [0, 1]) {
            const playtest = state => shown(pixiSandboxGameActions(state).filter(action => action.id !== 'restart'));
            let state = createPixiSandboxGame({ name: 'D', freeMulligans, cards: [{ name: 'Forest', quantity: 60, typeLine: 'Basic Land — Forest' }] }, 1);
            for (let count = 0; count < 3; count += 1) {
                expect(playtest(state)).toEqual(shown(pixiMulliganDecisionActions(decision(count), { events: taken(count), freeMulligans })));
                state = pixiSandboxGameReduce(state, { type: 'mulligan' });
            }
            state = pixiSandboxGameReduce(state, { type: 'keep' });
            expect(playtest(state)).toEqual(shown(pixiMulliganDecisionActions(decision(0, 'mulliganBottom'), { events: taken(3), freeMulligans })));
        }
    });
});
