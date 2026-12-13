import { describe, expect, test } from 'vitest';
import {
    battlefieldGroupKey,
    groupBattlefieldCards,
    groupStackItems,
} from './cardGroups.mjs';

function token(id, overrides = {}, rawState = {}) {
    return {
        id,
        imageUrl: 'https://img/soldier.png',
        kind: 'creature',
        name: 'Soldier',
        tapped: false,
        ...overrides,
        raw: {
            currentPower: 1,
            currentToughness: 1,
            definitionId: 'token-soldier',
            isToken: true,
            state: { counters: {}, damageMarked: 0, summoningSick: true, tapped: false, ...rawState },
            actionState: { actionable: false, actions: [] },
        },
    };
}

describe('groupBattlefieldCards', () => {
    test('collapses seven identical tokens into one group whose top is the first instance', () => {
        const cards = Array.from({ length: 7 }, (_, index) => token(`t${index}`));
        const groups = groupBattlefieldCards(cards);
        expect(groups).toHaveLength(1);
        expect(groups[0].count).toBe(7);
        expect(groups[0].top.id).toBe('t0');
        expect(groups[0].cards.map(card => card.id)).toEqual(cards.map(card => card.id));
    });

    test('splits on visible state: tapped, counters, damage, sickness, face-down, annotations', () => {
        const cards = [
            token('a'),
            token('b', { tapped: true }),
            token('c', { counters: { '+1/+1': 1 } }),
            token('d', {}, { damageMarked: 1 }),
            token('e', {}, { summoningSick: false }),
            token('f', { faceDown: true }),
            token('g', { chosenColor: 'red' }),
            token('h'),
        ];
        const groups = groupBattlefieldCards(cards);
        expect(groups.map(group => group.count)).toEqual([2, 1, 1, 1, 1, 1, 1]);
        expect(groups[0].cards.map(card => card.id)).toEqual(['a', 'h']);
    });

    test('splits on different legal actions', () => {
        const ready = token('a', { actionable: true });
        ready.raw.actionState = { actionable: true, actions: ['Attack'] };
        const idle = token('b');
        expect(battlefieldGroupKey(ready)).not.toBe(battlefieldGroupKey(idle));
        expect(groupBattlefieldCards([ready, idle, token('c')]).map(group => group.count)).toEqual([1, 2]);
    });

    test('keeps target candidates, selections, attachments, hosts and commanders individual', () => {
        const cards = [
            token('target', { targetable: true }),
            token('target2', { targetable: true }),
            token('picked', { selectionOrder: 1 }),
            token('host'),
            { ...token('aura'), attachedTo: 'host', kind: 'other' },
            token('cmd', { commander: true }),
            token('plain1'),
            token('plain2'),
        ];
        const groups = groupBattlefieldCards(cards);
        expect(groups.map(group => group.count)).toEqual([1, 1, 1, 1, 1, 1, 2]);
    });

    test('keeps creatures in combat links individual so arrows find their view', () => {
        const cards = ['a', 'b', 'c'].map(id => token(id));
        const groups = groupBattlefieldCards(cards, {
            combat: [{ kind: 'attack', sourceCardId: 'b', targetPlayerId: 'p2' }],
        });
        expect(groups.map(group => group.cards.map(card => card.id))).toEqual([['a', 'c'], ['b']]);
    });

    test('expands creatures (not lands) during combat declarations', () => {
        const land = id => ({ id, kind: 'land', name: 'Forest', raw: { definitionId: 'forest' } });
        const cards = [token('a'), token('b'), land('f1'), land('f2')];
        const groups = groupBattlefieldCards(cards, { expandCreatures: true });
        expect(groups.map(group => group.count)).toEqual([1, 1, 2]);
    });

    test('never merges different cards or controllers state', () => {
        const other = token('x', { name: 'Goblin', imageUrl: 'https://img/goblin.png' });
        other.raw.definitionId = 'token-goblin';
        expect(groupBattlefieldCards([token('a'), other])).toHaveLength(2);
        expect(groupBattlefieldCards([])).toEqual([]);
    });
});

describe('groupStackItems', () => {
    const copy = (id, detail = 'Target: Opponent') => ({
        detail,
        id,
        imageUrl: 'https://img/grapeshot.png',
        name: 'Grapeshot',
        type: 'INSTANT',
    });

    test('collapses consecutive identical objects and keeps the topmost as representative', () => {
        const items = [copy('s0'), copy('s1'), copy('s2'), { ...copy('trig'), name: 'Other', type: 'TRIGGER' }];
        const grouped = groupStackItems(items);
        expect(grouped.map(item => [item.id, item.count])).toEqual([['s2', 3], ['trig', 1]]);
        expect(grouped[0].groupedIds).toEqual(['s0', 's1', 's2']);
    });

    test('does not merge different targets, non-consecutive runs or targetable objects', () => {
        const items = [
            copy('a'),
            copy('b', 'Target: Bear'),
            copy('c'),
            { ...copy('d'), targetable: true },
            { ...copy('e'), targetable: true },
        ];
        expect(groupStackItems(items).map(item => item.count)).toEqual([1, 1, 1, 1, 1]);
    });
});
