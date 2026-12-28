import { describe, expect, test } from 'vitest';
import { attackAllPlan, attackDefenders, engineAttackActions, sceneAttackOptions } from './attackAll.mjs';

const attack = (creature, defender, extra = {}) => ({
    attackerId: creature,
    cardInstanceId: creature,
    id: `attack:${creature}:${defender}`,
    kind: 'declareAttacker',
    targetOrder: ['defender'],
    targets: {
        defender: defender.startsWith('pw')
            ? { permanent: { instanceId: defender } }
            : { player: { playerId: defender } },
    },
    ...extra,
});
const cancel = creature => ({
    attackerId: creature,
    cardInstanceId: creature,
    id: `cancelAttack:3:${creature}`,
    kind: 'cancelAttacker',
});
const finish = { id: 'finishAttackers:3', kind: 'finishAttackers' };

describe('attackDefenders', () => {
    test('lists players first, then planeswalkers, each with the creatures free to attack it', () => {
        const options = [attack('a', 'pw-1'), attack('a', 'p2'), attack('b', 'pw-1'), cancel('c'), finish];
        expect(attackDefenders(options)).toEqual([
            { declare: ['attack:a:p2'], id: 'p2', kind: 'player' },
            { declare: ['attack:a:pw-1', 'attack:b:pw-1'], id: 'pw-1', kind: 'permanent' },
        ]);
    });

    test('leaves out an attack that costs mana', () => {
        const taxed = attack('a', 'p2', { decisions: { manaPayment: {} }, paymentSources: ['land'] });
        expect(attackDefenders([taxed, attack('a', 'pw-1')]).map(defender => defender.id)).toEqual(['pw-1']);
        expect(attackDefenders()).toEqual([]);
    });
});

describe('attackAllPlan', () => {
    test('declares every offered attacker at the opponent player', () => {
        const plan = attackAllPlan([attack('a', 'p2'), attack('b', 'p2'), finish]);
        expect(plan).toEqual({ allSelected: false, cancel: [], declare: ['attack:a:p2', 'attack:b:p2'] });
    });

    test('defaults to a player over a planeswalker or battle', () => {
        const plan = attackAllPlan([attack('a', 'pw-1'), attack('a', 'p2'), attack('b', 'pw-1')]);
        expect(plan.declare).toEqual(['attack:a:p2']);
    });

    test('prefers the focused opponent in multiplayer, else the first offered player', () => {
        const options = [attack('a', 'p2'), attack('a', 'p3'), attack('b', 'p2')];
        expect(attackAllPlan(options, { preferredPlayerId: 'p3' }).declare)
            .toEqual(['attack:a:p3', 'attack:b:p2']);
        expect(attackAllPlan(options).declare).toEqual(['attack:a:p2', 'attack:b:p2']);
    });

    test('never selects a creature the Engine does not offer, nor an attack that costs mana', () => {
        const taxed = attack('c', 'p2', { decisions: { manaPayment: {} }, paymentSources: ['land'] });
        expect(attackAllPlan([attack('a', 'p2'), taxed, finish]).declare).toEqual(['attack:a:p2']);
    });

    test('offers to clear once every attacker is declared', () => {
        expect(attackAllPlan([cancel('a'), cancel('b'), finish])).toEqual({
            allSelected: true,
            cancel: ['cancelAttack:3:a', 'cancelAttack:3:b'],
            declare: [],
        });
        expect(attackAllPlan([cancel('a'), attack('b', 'p2')]).allSelected).toBe(false);
        expect(attackAllPlan([finish]).allSelected).toBe(false);
    });

    test('reads presented options grouped by defender and scene battlefield cards', () => {
        const grouped = { ...attack('a', 'p2'), engineTargetActions: [attack('a', 'pw-1'), attack('a', 'p2')], targets: {} };
        expect(engineAttackActions([grouped])).toHaveLength(2);
        const player = { battlefield: [
            { id: 'a', raw: { actionState: { options: [grouped] } } },
            { id: 'b', actionState: { options: [cancel('b')] } },
            { id: 'land' },
        ] };
        expect(attackAllPlan(sceneAttackOptions(player))).toEqual({
            allSelected: false,
            cancel: ['cancelAttack:3:b'],
            declare: ['attack:a:p2'],
        });
    });
});
