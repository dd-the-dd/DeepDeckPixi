import { describe, expect, test } from 'vitest';
import { zoneMoveEvents } from './zoneMoves.mjs';
import { isQuietEvent, transitionEvents } from './events.mjs';

const card = (id, name = id) => ({ id, imageUrl: `https://img/${id}.jpg`, name });

// A seat as an engine projection shows it: the library only as a count; my
// hand by card, an opponent's hand by count only.
function seat(id, { local = false, library = 40, hand = [], handCount, graveyard = [], exile = [], battlefield = [] } = {}) {
    return {
        battlefield,
        hand: local ? hand : [],
        handCount: handCount ?? hand.length,
        id,
        life: 20,
        local,
        zones: [
            { cards: [], count: library, id: 'library' },
            { cards: graveyard, count: graveyard.length, id: 'graveyard' },
            { cards: exile, count: exile.length, id: 'exile' },
        ],
    };
}
const scene = (...players) => ({ players, stack: [], turn: { number: 3 } });
const summary = events => events.map(event => `${event.playerId}:${event.from}>${event.to}×${event.count}${event.ambiguous ? '?' : ''}`);

describe('zone moves', () => {
    test('a draw: the library loses one, my hand gains a card it did not see before', () => {
        const before = scene(seat('me', { local: true, hand: [card('a')] }));
        const after = scene(seat('me', { local: true, library: 39, hand: [card('a'), card('b')] }));
        const moves = zoneMoveEvents(before, after);
        expect(summary(moves)).toEqual(['me:library>hand×1']);
        expect(moves[0].cards).toEqual([{ id: 'b', imageUrl: 'https://img/b.jpg', name: 'b' }]);
    });

    test('a mill and an opponent\'s draw in one step, each from the library', () => {
        const before = scene(seat('me', { local: true }), seat('op', { handCount: 5 }));
        const after = scene(
            seat('me', { local: true, library: 37, graveyard: [card('x'), card('y'), card('z')] }),
            seat('op', { library: 39, handCount: 6 }),
        );
        const moves = zoneMoveEvents(before, after);
        expect(summary(moves)).toEqual(['me:library>graveyard×3', 'op:library>hand×1']);
        expect(moves[0].cards.map(entry => entry.name)).toEqual(['x', 'y', 'z']);
        expect(moves[1].cards, 'an opponent\'s card stays hidden').toEqual([]);
    });

    test('a discard from my hand is exact; a card played from a hidden hand is not a move', () => {
        const before = scene(seat('me', { local: true, hand: [card('a'), card('b')] }), seat('op', { handCount: 4 }));
        const after = scene(
            seat('me', { local: true, hand: [card('a')], graveyard: [card('b')] }),
            seat('op', { handCount: 3, battlefield: [card('land')] }),
        );
        expect(summary(zoneMoveEvents(before, after))).toEqual(['me:hand>graveyard×1']);
    });

    test('an opponent\'s discard and mill together are told apart only by a guess, and say so', () => {
        const before = scene(seat('op', { handCount: 4 }));
        const after = scene(seat('op', { handCount: 3, library: 38, graveyard: [card('d'), card('m1'), card('m2')] }));
        expect(summary(zoneMoveEvents(before, after))).toEqual(['op:library>graveyard×2?', 'op:hand>graveyard×1?']);
    });

    test('a graveyard shuffled into the library, and a token from nowhere, which is no move', () => {
        const before = scene(seat('me', { local: true, library: 10, graveyard: [card('a'), card('b')] }));
        const after = scene(seat('me', { local: true, library: 12, battlefield: [{ ...card('t'), isToken: true }] }));
        expect(summary(zoneMoveEvents(before, after))).toEqual(['me:graveyard>library×2']);
    });

    test('are part of the transition events, as quiet beats; nothing moves between equal scenes', () => {
        const before = scene(seat('me', { local: true }));
        const after = scene(seat('me', { local: true, library: 39, hand: [card('b')] }));
        const moves = transitionEvents(before, after).filter(event => event.type === 'move');
        expect(moves).toHaveLength(1);
        expect(isQuietEvent(moves[0])).toBe(true);
        expect(zoneMoveEvents(before, before)).toEqual([]);
        expect(zoneMoveEvents(null, after)).toEqual([]);
    });
});
