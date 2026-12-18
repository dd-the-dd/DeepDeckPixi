import { describe, expect, test } from 'vitest';
import { castCostChange, castCostManaValue, castCostText, offeredCastCost } from './castCost.mjs';

describe('cast cost shown on a card', () => {
    test('mana value counts generic, colored, hybrid and X symbols', () => {
        expect(castCostManaValue('{2}{G}{G}')).toBe(4);
        expect(castCostManaValue('{X}{R}')).toBe(1);
        expect(castCostManaValue('{2/W}{W/U}')).toBe(3);
        expect(castCostManaValue('')).toBe(0);
    });

    test('compact text drops braces and shows a free cost as 0', () => {
        expect(castCostText('{1}{U}')).toBe('1U');
        expect(castCostText('')).toBe('0');
    });

    test('a reduced, a taxed and a recolored cost are marked; an equal one is not', () => {
        expect(castCostChange('{3}{U}', '{1}{U}')).toEqual(expect.objectContaining({ direction: 'lower', text: '1U' }));
        expect(castCostChange('{R}', '{2}{R}')).toEqual(expect.objectContaining({ direction: 'higher', text: '2R' }));
        expect(castCostChange('{1}{U}', '{U}{U}')?.direction).toBe('changed');
        expect(castCostChange('{1}{U}', '{1}{u}')).toBeNull();
        expect(castCostChange('{1}{U}', undefined)).toBeNull();
    });

    test('the cost comes from the first offered cast of that card', () => {
        const actions = [
            { cardInstanceId: 'other', id: 'cast:other', kind: 'castSpell' },
            { cardInstanceId: 'card', id: 'play:card', kind: 'playLand' },
            { cardInstanceId: 'card', id: 'cast:card:0', kind: 'castSpell' },
            { cardInstanceId: 'card', id: 'cast:card:1', kind: 'castSpell' },
        ];
        const castCosts = { 'cast:card:0': '{2}', 'cast:card:1': '{5}', 'cast:other': '{1}' };
        expect(offeredCastCost('card', actions, castCosts)).toBe('{2}');
        expect(offeredCastCost('missing', actions, castCosts)).toBeNull();
        expect(offeredCastCost('card', actions, undefined)).toBeNull();
    });
});
