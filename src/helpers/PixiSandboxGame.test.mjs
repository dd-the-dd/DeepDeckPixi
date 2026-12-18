import { describe, expect, test } from 'vitest';
import {
    PIXI_SANDBOX_OPENING_HAND,
    createPixiSandboxGame,
    pixiSandboxGameAction,
    pixiSandboxGameCardMenu,
    pixiSandboxGameReduce,
    pixiSandboxGameScene,
    pixiSandboxRow,
    pixiSandboxTokenChoices,
    pixiSandboxZoneOf,
    resolvePixiSandboxGameLabels,
} from './PixiSandboxGame.mjs';
import { pixiSandboxBar } from './PixiSandbox.mjs';

const deck = {
    name: 'Orcs',
    cards: [
        { name: 'Mountain', quantity: 20, typeLine: 'Basic Land — Mountain' },
        { name: 'Orcish Bowmasters', quantity: 4, typeLine: 'Creature — Orc Archer', power: '1', toughness: '1' },
        { name: 'Lightning Bolt', quantity: 36, typeLine: 'Instant' },
        { name: 'Pyroblast', quantity: 2, zone: 'sideboard', typeLine: 'Instant' },
        { name: 'Lurrus of the Dream-Den', quantity: 1, zone: 'command', typeLine: 'Legendary Creature — Cat Nightmare' },
        { name: '', quantity: 3 },
    ],
    tokens: [
        { name: 'Orc Army', typeLine: 'Token Creature — Orc Army', power: '0', toughness: '0', makers: ['Orcish Bowmasters'], imageUrl: 'https://img/orc.jpg' },
        { name: 'Orc Army', typeLine: 'Token Creature — Orc Army', power: '0', toughness: '0', makers: ['Bitterblossom', 'Orcish Bowmasters'] },
        { name: 'Treasure', typeLine: 'Token Artifact — Treasure' },
        { name: ' ', typeLine: 'Token' },
    ],
};

const play = (state, ...actions) => actions.reduce((current, action) => pixiSandboxGameReduce(current, action), state);
const findIn = (state, zone, name) => state.zones[zone].find(id => state.cards[id].name === name);

describe('sandbox game', () => {
    test('deals a shuffled library and seven cards, the sideboard and command zone apart', () => {
        const state = createPixiSandboxGame(deck, 7);
        expect(state.name).toBe('Orcs');
        expect(state.zones.hand).toHaveLength(PIXI_SANDBOX_OPENING_HAND);
        expect(state.zones.library).toHaveLength(60 - PIXI_SANDBOX_OPENING_HAND);
        expect(state.zones.sideboard).toHaveLength(2);
        expect(state.zones.command).toHaveLength(1);
        expect(createPixiSandboxGame(deck, 7).zones.hand, 'one seed, one shuffle').toEqual(state.zones.hand);
        expect(createPixiSandboxGame(deck, 8).zones.library).not.toEqual(state.zones.library);
    });

    test('London mulligan: seven again, then the chosen cards to the bottom before keeping', () => {
        let state = play(createPixiSandboxGame(deck, 3), { type: 'mulligan' });
        expect(state.zones.hand).toHaveLength(7);
        expect(state.toBottom).toBe(1);
        expect(play(state, { type: 'keep' }).kept, 'not before the bottom').toBe(false);
        const bottom = state.zones.hand[2];
        state = play(state, { type: 'bottom', id: bottom }, { type: 'keep' });
        expect(state.zones.library.at(-1)).toBe(bottom);
        expect(state.zones.hand).toHaveLength(6);
        expect(state.kept).toBe(true);
        expect(state.turn).toBe(1);
        expect(play(state, { type: 'mulligan' }), 'no mulligan once kept').toBe(state);
    });

    test('draw, shuffle, next turn and the empty library', () => {
        let state = play(createPixiSandboxGame(deck, 3), { type: 'keep' }, { type: 'draw' });
        expect(state.zones.hand).toHaveLength(8);
        const before = state.zones.library;
        state = play(state, { type: 'shuffle' });
        expect([...state.zones.library].sort()).toEqual([...before].sort());
        state = play(state, { type: 'nextTurn' });
        expect(state.turn).toBe(2);
        expect(state.zones.hand).toHaveLength(9);
        const empty = { ...state, zones: { ...state.zones, library: [] } };
        expect(play(empty, { type: 'draw' }).zones.hand).toHaveLength(9);
    });

    test('a land and a creature take their rows, a spell goes on the stack then to the graveyard', () => {
        let state = createPixiSandboxGame({ cards: [
            { name: 'Mountain', quantity: 3, typeLine: 'Basic Land — Mountain' },
            { name: 'Orcish Bowmasters', quantity: 2, typeLine: 'Creature — Orc Archer' },
            { name: 'Lightning Bolt', quantity: 2, typeLine: 'Instant' },
        ] }, 1);
        const land = findIn(state, 'hand', 'Mountain');
        const creature = findIn(state, 'hand', 'Orcish Bowmasters');
        const bolt = findIn(state, 'hand', 'Lightning Bolt');
        state = play(state, { type: 'keep' }, { type: 'play', id: land }, { type: 'play', id: creature }, { type: 'play', id: bolt });
        expect(state.zones.battlefield).toEqual([land, creature]);
        expect(state.zones.stack).toEqual([bolt]);
        const scene = pixiSandboxGameScene(state);
        expect(scene.players[0].battlefield.map(card => card.kind)).toEqual(['land', 'creature']);
        expect(scene.stack[0].name).toBe('Lightning Bolt');
        state = play(state, { type: 'resolve' });
        expect(state.zones.graveyard).toEqual([bolt]);
        expect(state.log.slice(-4), 'one line per action').toEqual([
            'Played Mountain.', 'Played Orcish Bowmasters.', 'Cast Lightning Bolt.', 'Lightning Bolt resolved.',
        ]);
    });

    test('tap, untap, counters, and leaving play clears them', () => {
        let state = createPixiSandboxGame({ cards: [{ name: 'Orcish Bowmasters', quantity: 8, typeLine: 'Creature — Orc Archer' }] }, 1);
        const id = state.zones.hand[0];
        state = play(state, { type: 'play', id }, { type: 'tap', id },
            { type: 'counter', id, kind: 'plusOne', delta: 1 }, { type: 'counter', id, kind: 'plusOne', delta: 1 },
            { type: 'counter', id, kind: 'counters', delta: -1 });
        expect(state.cards[id]).toEqual(expect.objectContaining({ tapped: true, plusOne: 2, counters: 0 }));
        expect(pixiSandboxGameScene(state).players[0].battlefield[0]).toEqual(expect.objectContaining({ tapped: true, counters: { '+1/+1': 2 } }));
        state = play(state, { type: 'untapAll' });
        expect(state.cards[id].tapped).toBe(false);
        state = play(state, { type: 'move', id, to: 'exile' });
        expect(state.zones.exile).toEqual([id]);
        expect(state.cards[id].plusOne).toBe(0);
        expect(play(state, { type: 'tap', id }), 'no tap outside the battlefield').toBe(state);
    });

    test('moves to every zone, the library top and bottom included', () => {
        let state = createPixiSandboxGame(deck, 5);
        const [a, b, c] = state.zones.hand;
        state = play(state, { type: 'move', id: a, to: 'graveyard' }, { type: 'move', id: b, to: 'libraryTop' },
            { type: 'move', id: c, to: 'libraryBottom' });
        expect(state.zones.graveyard).toEqual([a]);
        expect(state.zones.library[0]).toBe(b);
        expect(state.zones.library.at(-1)).toBe(c);
        expect(play(state, { type: 'move', id: a, to: 'nowhere' })).toBe(state);
        state = play(state, { type: 'tutor', id: c });
        expect(state.zones.hand).toContain(c);
        expect(state.zones.library).not.toContain(c);
    });

    test('the deck tokens: one choice per distinct token, made on the battlefield, gone when they leave', () => {
        expect(pixiSandboxTokenChoices(deck.tokens)).toEqual([
            { name: 'Orc Army', typeLine: 'Token Creature — Orc Army', power: '0', toughness: '0', imageUrl: 'https://img/orc.jpg', makers: ['Bitterblossom', 'Orcish Bowmasters'] },
            { name: 'Treasure', typeLine: 'Token Artifact — Treasure', power: null, toughness: null, imageUrl: '', makers: [] },
        ]);
        let state = createPixiSandboxGame(deck, 2);
        const tokens = pixiSandboxGameScene(state).sandbox.actions.find(action => action.id === 'tokens');
        expect(tokens.items).toEqual([{ id: 'token:0', label: 'Orc Army 0/0' }, { id: 'token:1', label: 'Treasure' }]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'token:0' }), { type: 'token', index: 9 });
        const [orc] = state.zones.battlefield;
        expect(state.log.at(-1)).toBe('Created a token: Orc Army.');
        expect(state.cards[orc]).toEqual(expect.objectContaining({ name: 'Orc Army', token: true, imageUrl: 'https://img/orc.jpg' }));
        expect(pixiSandboxRow(state.cards[orc])).toBe('creature');
        state = play(state, { type: 'copyToken', id: orc }, { type: 'move', id: orc, to: 'graveyard' });
        expect(state.cards[orc]).toBeUndefined();
        expect(state.zones.graveyard).toEqual([]);
        expect(state.zones.battlefield).toHaveLength(1);
    });

    test('a deck without tokens has no token button', () => {
        const state = createPixiSandboxGame({ cards: deck.cards }, 2);
        expect(pixiSandboxGameScene(state).sandbox.actions.map(action => action.id)).not.toContain('tokens');
    });

    test('restart puts everything back, tokens gone, a new opening hand', () => {
        let state = createPixiSandboxGame(deck, 4);
        state = play(state, { type: 'keep' }, { type: 'token', index: 0 }, { type: 'play', id: state.zones.hand[0] }, { type: 'life', delta: -3 });
        state = play(state, { type: 'restart', seed: 99 });
        expect(state.zones.hand).toHaveLength(7);
        expect(state.zones.library).toHaveLength(53);
        expect(state.zones.battlefield).toEqual([]);
        expect(state.zones.sideboard).toHaveLength(2);
        expect(state.life).toBe(20);
        expect(state.kept).toBe(false);
        expect(Object.values(state.cards).some(card => card.token)).toBe(false);
    });

    test('the scene: one local seat, an action bar the table accepts, a menu on every card', () => {
        const state = createPixiSandboxGame(deck, 4);
        const scene = pixiSandboxGameScene(state);
        expect(scene.players).toHaveLength(1);
        expect(scene.players[0]).toEqual(expect.objectContaining({ local: true, life: 20, name: 'Orcs', handCount: 7 }));
        expect(scene.players[0].zones.map(zone => [zone.id, zone.count])).toEqual([
            ['library', 53], ['graveyard', 0], ['exile', 0], ['commandZone', 1], ['sideboard', 2],
        ]);
        expect(pixiSandboxBar(scene).actions.map(action => action.id)).toEqual(['keep', 'mulligan', 'shuffle', 'tokens', 'life:-1', 'life:+1', 'restart']);
        expect(scene.players[0].hand.every(card => card.menu[0].id === 'play')).toBe(true);
        expect(scene.status).toBe('Opening hand');
        expect(JSON.parse(JSON.stringify(scene)), 'the scene is plain data').toEqual(scene);
    });

    test('maps the table events to actions, and only what the card offers where it stands', () => {
        let state = createPixiSandboxGame(deck, 4);
        const id = state.zones.hand[0];
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'restart' }, () => 5)).toEqual({ type: 'restart', seed: 5 });
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'life:-1' })).toEqual({ type: 'life', delta: -1 });
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'toString' })).toBeNull();
        expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: id })).toEqual({ type: 'play', id });
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'tap', cardId: id }), 'no tap in hand').toBeNull();
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'move:exile', cardId: id })).toEqual({ type: 'move', id, to: 'exile' });
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'play', cardId: 'gone' })).toBeNull();
        state = play(state, { type: 'mulligan' });
        const inHand = state.zones.hand[0];
        expect(pixiSandboxGameCardMenu(state, state.cards[inHand], 'hand').map(item => item.id)).toEqual(['bottom']);
        expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: inHand })).toEqual({ type: 'bottom', id: inHand });
        state = play(state, { type: 'bottom', id: inHand }, { type: 'keep' }, { type: 'play', id: findIn(state, 'hand', 'Mountain') ?? state.zones.hand[1] });
        const permanent = state.zones.battlefield[0] ?? state.zones.stack[0];
        expect(pixiSandboxZoneOf(state, permanent)).toMatch(/battlefield|stack/u);
    });

    test('the host replaces any sandbox text', () => {
        const labels = resolvePixiSandboxGameLabels({ keep: 'Garder {count}', notice: 'Bac à sable', unknown: 'x', draw: 3 });
        expect(labels.draw).toBe('Draw');
        expect(labels.unknown).toBeUndefined();
        const scene = pixiSandboxGameScene(createPixiSandboxGame(deck, 4, labels), labels);
        expect(scene.sandbox.notice).toBe('Bac à sable');
        expect(scene.sandbox.actions[0].label).toBe('Garder 7');
    });
});
