import { describe, expect, test } from 'vitest';
import { pixiSandboxDropAt } from './PixiSandboxDrag.mjs';
import { pixiSandboxDropMeaning, pixiSandboxFreeSpot, pixiSandboxPlace } from './PixiSandboxFree.mjs';
import { createPixiSandboxGame, pixiSandboxGameAction, pixiSandboxGameReduce, pixiSandboxGameScene } from './PixiSandboxGame.mjs';

const start = (cards, tokens) => pixiSandboxGameReduce(createPixiSandboxGame({ name: 'D', cards, tokens }, 3), { type: 'keep' });
const act = (state, event) => {
    const action = pixiSandboxGameAction(state, event, () => 1);
    return action ? pixiSandboxGameReduce(state, action) : null;
};
const drop = (state, cardId, to, x, y) => act(state, { kind: 'card-drop', cardId, to, x, y });
const free = state => pixiSandboxGameScene(state).players[0].zones.find(zone => zone.id === 'free').cards;
const bear = { name: 'Bear', quantity: 20, typeLine: 'Creature — Bear', manaCost: '{1}{G}' };

describe('the free area', () => {
    test('takes a card from any zone where it is dropped, any number of them, moves it again and gives it back', () => {
        let state = start([bear, { name: 'Pyroblast', quantity: 2, typeLine: 'Instant', zone: 'sideboard' }]);
        state = act(state, { kind: 'zone-action', actionId: 'zone:library:graveyard', count: 1 });
        state = act(state, { kind: 'zone-action', actionId: 'zone:library:exile', count: 1 });
        const ids = [state.zones.hand[0], state.zones.graveyard[0], state.zones.exile[0], state.zones.sideboard[0], state.zones.library[0]];
        ids.forEach((id, index) => { state = drop(state, id, 'free', index / 10, 0.2); });
        expect(state.zones.free).toEqual(ids);
        expect(free(state).map(card => card.place.x)).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
        expect(state.log.at(-1)).toBe('Bear set aside.');

        const lines = state.log.length;
        state = drop(state, ids[0], 'free', 0.9, 0.9);
        expect(state.zones.free.at(-1), 'the last one dropped is on top').toBe(ids[0]);
        expect(state.cards[ids[0]].place).toEqual({ x: 0.9, y: 0.9 });
        expect(state.log).toHaveLength(lines);
        for (const [to, zone] of [['hand', 'hand'], ['graveyard', 'graveyard'], ['exile', 'exile'], ['libraryBottom', 'library'], ['battlefield', 'battlefield']]) {
            expect(drop(state, ids[0], to).zones[zone]).toContain(ids[0]);
        }
        expect(drop(state, ids[3], 'battlefield').zones.stack, 'a spell is cast').toEqual([ids[3]]);
    });

    test('is nothing to the game: no cost, no storm, no trigger, kept over the turn, cleared by a restart', () => {
        const gone = { name: 'Relic', quantity: 20, typeLine: 'Artifact', manaCost: '{0}', costChanges: [{ amount: -1 }], abilities: [{ when: 'leaves', steps: [{ op: 'draw', count: 1 }] }] };
        let state = start([gone]);
        const [id] = state.zones.hand;
        state = drop(state, id, 'battlefield');
        const cast = state.spellsThisTurn;
        state = pixiSandboxGameReduce(state, { type: 'tap', id });
        state = drop(state, id, 'free', 0.5, 0.1);
        expect(state.offers).toEqual([]);
        expect(state.zones.battlefield).toEqual([]);
        expect(state.cards[id].tapped).toBe(false);
        expect(act(state, { kind: 'card-action', actionId: 'tap', cardId: id }), 'not in play').toBe(null);
        state = pixiSandboxGameReduce(state, { type: 'nextTurn' });
        expect(state.zones.free).toEqual([id]);
        const back = drop(state, id, 'battlefield');
        expect(back.spellsThisTurn).toBe(0);
        expect(cast).toBe(1);
        expect(back.log.at(-1)).toBe('Relic moved to Battlefield.');
        const fresh = pixiSandboxGameReduce(state, { type: 'restart', seed: 4 });
        expect(fresh.zones.free).toEqual([]);
        expect([...fresh.zones.library, ...fresh.zones.hand]).toHaveLength(20);
    });

    test('keeps a token set aside, which still stops existing in a real zone', () => {
        let state = act(start([bear], [{ name: 'Goblin', typeLine: 'Token Creature — Goblin' }]), { kind: 'action', actionId: 'token:0' });
        const [id] = state.zones.battlefield;
        state = drop(state, id, 'free', 0.2, 0.2);
        expect(free(state).map(card => card.name)).toEqual(['Goblin']);
        expect(drop(state, id, 'battlefield').zones.battlefield).toEqual([id]);
        expect(drop(state, id, 'graveyard').cards[id]).toBeUndefined();
    });

    test('nothing before the opening hand is kept, nothing without a place', () => {
        const dealt = createPixiSandboxGame({ name: 'D', cards: [bear] }, 3);
        expect(drop(dealt, dealt.zones.hand[0], 'free', 0.5, 0.5)).toBe(null);
        expect(pixiSandboxGameReduce(dealt, { type: 'setAside', id: dealt.zones.hand[0], x: 0.5, y: 0.5 })).toBe(dealt);
        const state = start([bear]);
        expect(drop(state, state.zones.hand[0], 'free')).toBe(null);
        expect(pixiSandboxPlace({ x: 2, y: -1 })).toEqual({ x: 1, y: 0 });
        expect(pixiSandboxPlace({ x: 'a', y: 0 })).toBe(null);
    });

    test('a drop on a box means that box, or nothing when it does not take the card; outside them all it is free', () => {
        const boxes = [{ id: 'battlefield', box: { left: 100, right: 500, top: 100, bottom: 300 } }, { id: 'graveyard', box: { left: 0, right: 50, top: 100, bottom: 300 } }, { id: '', box: { left: 0, right: 90, top: 310, bottom: 400 } }];
        const means = (x, y, ids) => pixiSandboxDropMeaning({ x, y }, boxes, ids.map(id => ({ id, ...(id === 'free' ? { anywhere: true } : {}) })), pixiSandboxDropAt);
        expect(means(20, 200, ['graveyard', 'free'])).toBe('graveyard');
        expect(means(200, 200, ['graveyard', 'free']), 'already on the battlefield').toBe(null);
        expect(means(20, 350, ['graveyard', 'free']), 'between the piles of the seat').toBe(null);
        expect(means(700, 50, ['graveyard', 'free'])).toBe('free');
        expect(means(700, 50, ['graveyard'])).toBe(null);
    });

    test('a resize keeps the card whole on the table, clear of the open drawer', () => {
        const card = { height: 140, width: 100 };
        expect(pixiSandboxFreeSpot({ x: 0.5, y: 0.5 }, card, { height: 800, width: 1600 })).toEqual({ x: 800, y: 400 });
        expect(pixiSandboxFreeSpot({ x: 1, y: 1 }, card, { height: 390, width: 844 })).toEqual({ x: 794, y: 320 });
        const drawer = [{ x0: 1200, x1: 1600, y0: 100, y1: 500 }];
        expect(pixiSandboxFreeSpot({ x: 0.9, y: 0.3 }, card, { height: 800, width: 1600 }, drawer).x).toBe(1150);
        expect(pixiSandboxFreeSpot({ x: 0.9, y: 0.9 }, card, { height: 800, width: 1600 }, drawer).x).toBe(1440);
    });
});
