import { describe, expect, test } from 'vitest';
import { pixiManaPaid, pixiManaPool, pixiManaSources } from './PixiSeatMana.mjs';

const made = (sequence, mana, playerId = 'a') => ({ detail: { mana }, kind: 'manaAbilityActivated', playerId, sequence });
const frame = (pool, events = [], { phase = 'Main 1', turn = 1 } = {}) => ({
    events,
    phase,
    players: [{ id: 'a', mana: Object.entries(pool).map(([symbol, amount]) => ({ amount, symbol })) }, { id: 'b', mana: [] }],
    turn: { number: turn },
});

describe('the mana of a watched player', () => {
    test('the pool, in the order of the colours', () => {
        expect(pixiManaPool(frame({ C: 1, R: 3, W: 0 }).players[0])).toEqual([{ amount: 3, symbol: 'R' }, { amount: 1, symbol: 'C' }]);
        expect(pixiManaPool(null)).toEqual([]);
    });

    test('mana made and paid in one step is read from the events, less what is left', () => {
        const next = frame({ C: 1, R: 1 }, [made(4, ['C', 'C']), made(5, ['R', 'R']), made(6, ['U'], 'b')]);
        expect(pixiManaPaid(frame({}), next, 'a')).toEqual([{ amount: 1, symbol: 'R' }, { amount: 1, symbol: 'C' }]);
        expect(pixiManaPaid(frame({}), next, 'b')).toEqual([{ amount: 1, symbol: 'U' }]);
    });

    test('a ritual’s mana, held one frame, is paid by the next spell', () => {
        expect(pixiManaPaid(frame({ B: 3 }), frame({}), 'a')).toEqual([{ amount: 3, symbol: 'B' }]);
    });

    test('a pool that empties as the step ends, a seek and the first frame pay nothing', () => {
        expect(pixiManaPaid(frame({ B: 3 }), frame({}, [], { phase: 'Combat' }), 'a')).toEqual([]);
        expect(pixiManaPaid(frame({ B: 3 }, [made(9, ['B'])]), frame({}, [made(4, ['B'])]), 'a')).toEqual([]);
        expect(pixiManaPaid(frame({}), frame({}, [made(9, ['B'])], { turn: 4 }), 'a')).toEqual([]);
        expect(pixiManaPaid(null, frame({}, [made(9, ['B'])]), 'a')).toEqual([]);
    });

    test('sources: untapped / all; a new creature waits, unless it has haste', () => {
        const tapsForMana = { rules: [{ costs: [{ kind: 'tap' }], kind: 'manaAbility' }] };
        const card = (definition, state = {}) => ({ definition, instanceId: 'x', tapped: false, ...state });
        const cards = [
            card({ typeLine: 'Basic Land — Mountain' }, { summoningSick: true }),
            card({ ...tapsForMana, typeLine: 'Land' }, { tapped: true }),
            card({ ...tapsForMana, typeLine: 'Creature — Elf Druid' }, { instanceId: 'elf', summoningSick: true }),
            card({ rules: [{ costs: [{ kind: 'exileSource' }], kind: 'manaAbility' }], typeLine: 'Creature — Ape Spirit' }),
            card({ typeLine: 'Artifact' }),
        ];
        expect(pixiManaSources(cards)).toEqual({ ready: 1, total: 3 });
        expect(pixiManaSources(cards, { elf: { keywords: ['haste'] } })).toEqual({ ready: 2, total: 3 });
    });
});
