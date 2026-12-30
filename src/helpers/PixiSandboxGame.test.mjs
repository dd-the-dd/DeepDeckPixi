import { describe, expect, test } from 'vitest';
import {
    PIXI_SANDBOX_OPENING_HAND,
    createPixiSandboxGame,
    pixiSandboxDredge,
    pixiSandboxGameAction,
    pixiSandboxGameCardMenu,
    pixiSandboxGameReduce,
    pixiSandboxGameScene,
    pixiSandboxGameZoneMenu,
    pixiSandboxGameOffers,
    pixiSandboxGameActions,
    pixiSandboxGamePlayerMenu,
    pixiSandboxRow,
    pixiSandboxTokenChoices,
    pixiSandboxZoneOf,
    resolvePixiSandboxGameLabels,
} from './PixiSandboxGame.mjs';
import { pixiSandboxBar } from './PixiSandbox.mjs';
import { pixiSandboxAbilities, pixiSandboxAbilityLabel, pixiSandboxFillsFilters, pixiSandboxSearchMatches } from './PixiSandboxAbilities.mjs';
import { pixiSummoningSick } from './PixiTableModes.mjs';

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

    test('London mulligan: seven again, keep, then the chosen cards to the bottom, then turn 1', () => {
        let state = play(createPixiSandboxGame(deck, 3), { type: 'mulligan' });
        expect(state.zones.hand).toHaveLength(7);
        const bottom = state.zones.hand[2];
        expect(play(state, { type: 'bottom', id: bottom }), 'keep first').toBe(state);
        state = play(state, { type: 'keep' });
        expect(state.toBottom).toBe(1);
        expect(state.kept, 'not before the bottom').toBe(false);
        expect(play(state, { type: 'mulligan' }), 'no mulligan once kept').toBe(state);
        expect(pixiSandboxBar(pixiSandboxGameScene(state)).pick.pickable, 'the hand glows').toEqual(state.zones.hand);
        expect(pixiSandboxGameAction(state, { kind: 'pick', cardId: bottom })).toEqual({ type: 'bottom', id: bottom });
        state = play(state, { type: 'bottom', id: bottom });
        expect(state.zones.library.at(-1)).toBe(bottom);
        expect(state.zones.hand).toHaveLength(6);
        expect(state.kept).toBe(true);
        expect(state.turn).toBe(1);
        expect(play(state, { type: 'mulligan' }), 'no mulligan once kept').toBe(state);
    });

    test('nothing is playable before the opening hand is kept and its cards for the bottom put back', () => {
        const opening = createPixiSandboxGame({ ...deck, freeMulligans: 1 }, 3);
        const closed = (state, handMenu) => {
            const { sandbox, players: [seat] } = pixiSandboxGameScene(state);
            const cards = [...seat.zones.flatMap(zone => zone.cards), ...seat.hand];
            expect(seat.hand.map(card => card.menu.map(item => item.id))).toEqual(seat.hand.map(() => handMenu));
            expect(seat.zones.flatMap(zone => [...zone.menu, ...zone.cards.flatMap(card => [...card.menu, ...card.drops])])).toEqual([]);
            expect(cards.some(card => card.actionable || card.playable || card.tapActs), 'no hint that a card can be played').toBe(false);
            expect([sandbox.playerMenu, sandbox.offers]).toEqual([[], []]);
            const [id] = state.zones.hand;
            const [boss] = state.zones.command;
            for (const action of [
                { type: 'play', id }, { type: 'play', id: boss }, { type: 'ability', id, ability: 0 }, { type: 'move', id, to: 'battlefield' },
                { type: 'tap', id }, { type: 'draw' }, { type: 'nextTurn' }, { type: 'extraTurn' }, { type: 'untapAll' }, { type: 'shuffle' },
                { type: 'look', count: 1 }, { type: 'zoneMove', from: 'library', to: 'hand', count: 1 }, { type: 'tutor', id: state.zones.library[0] },
                { type: 'token', index: 0 }, { type: 'copyToken', id }, { type: 'life', delta: 1 },
            ]) expect(play(state, action), action.type).toBe(state);
            expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: boss })).toBeNull();
            expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: state.zones.library[0] })).toBeNull();
            expect(pixiSandboxGameAction(state, { kind: 'card-drop', cardId: id, to: 'battlefield' })).toBeNull();
            expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:hand', count: 1 })).toBeNull();
        };
        closed(opening, []);
        expect(pixiSandboxGameAction(opening, { kind: 'card-double-click', cardId: opening.zones.hand[0] })).toBeNull();
        // The free mulligan changes nothing to it.
        closed(play(opening, { type: 'mulligan' }), []);
        const owing = play(opening, { type: 'mulligan' }, { type: 'mulligan' }, { type: 'keep' });
        closed(owing, ['bottom']);
        for (const state of [play(opening, { type: 'keep' }), play(owing, { type: 'bottom', id: owing.zones.hand[0] })]) {
            expect(state.kept).toBe(true);
            expect(pixiSandboxGameScene(state).players[0].hand.every(card => card.menu.some(item => item.id === 'play') && card.drops.length)).toBe(true);
            expect(play(state, { type: 'play', id: state.zones.command[0] }).zones.battlefield).toHaveLength(1);
            expect(play(state, { type: 'nextTurn' }).turn).toBe(2);
        }
    });

    test('Commander: the first mulligan is free', () => {
        const free = createPixiSandboxGame({ ...deck, freeMulligans: 1 }, 3);
        const state = play(free, { type: 'mulligan' }, { type: 'keep' });
        expect(state.kept).toBe(true);
        expect(state.zones.hand).toHaveLength(7);
        expect(play(free, { type: 'mulligan' }, { type: 'mulligan' }, { type: 'keep' }).toBottom).toBe(1);
        expect(play(state, { type: 'restart', seed: 4 }, { type: 'mulligan' }, { type: 'keep' }).kept, 'after a restart too').toBe(true);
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
        state = play(state, { type: 'keep' }, { type: 'play', id }, { type: 'tap', id },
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
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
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
        let state = play(createPixiSandboxGame(deck, 2), { type: 'keep' });
        // The deck's tokens and life live in the seat's own menu, not in a bar.
        expect(pixiSandboxGameScene(state).sandbox.playerMenu).toEqual([
            { id: 'life:-1', label: 'Life −1' }, { id: 'life:+1', label: 'Life +1' },
            { id: 'token:0', label: 'Create Orc Army 0/0' }, { id: 'token:1', label: 'Create Treasure' },
        ]);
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
            ['library', 53], ['graveyard', 0], ['exile', 0], ['commandZone', 1], ['sideboard', 2], ['revealed', 0], ['free', 0],
        ]);
        expect(pixiSandboxBar(scene).actions.map(action => action.id), 'game commands only: the dock').toEqual(['keep', 'mulligan', 'restart']);
        expect(scene.status).toBe('Opening hand');
        expect(pixiSandboxGameScene(play(state, { type: 'keep' })).players[0].hand.every(card => card.menu[0].id === 'play')).toBe(true);
        expect(JSON.parse(JSON.stringify(scene)), 'the scene is plain data').toEqual(scene);
    });

    test('maps the table events to actions, and only what the card offers where it stands', () => {
        const opening = createPixiSandboxGame(deck, 4);
        let state = play(opening, { type: 'keep' });
        const id = state.zones.hand[0];
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'restart' }, () => 5)).toEqual({ type: 'restart', seed: 5 });
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'life:-1' })).toEqual({ type: 'life', delta: -1 });
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'toString' })).toBeNull();
        expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: id })).toEqual({ type: 'play', id });
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'tap', cardId: id }), 'no tap in hand').toBeNull();
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'move:exile', cardId: id })).toEqual({ type: 'move', id, to: 'exile' });
        expect(pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'play', cardId: 'gone' })).toBeNull();
        state = play(opening, { type: 'mulligan' }, { type: 'keep' });
        const inHand = state.zones.hand[0];
        expect(pixiSandboxGameCardMenu(state, state.cards[inHand], 'hand').map(item => item.id)).toEqual(['bottom']);
        expect(pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: inHand })).toEqual({ type: 'bottom', id: inHand });
        state = play(state, { type: 'bottom', id: inHand }, { type: 'play', id: findIn(state, 'hand', 'Mountain') ?? state.zones.hand[1] });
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

    test('takes an extra turn: one more turn, untapped, a card drawn, its own log line', () => {
        let state = play(createPixiSandboxGame(deck, 3), { type: 'keep' });
        const land = findIn(state, 'hand', 'Mountain') ?? state.zones.hand[0];
        state = play(state, { type: 'move', id: land, to: 'battlefield' }, { type: 'tap', id: land });
        const before = state.zones.hand.length;
        state = play(state, { type: 'extraTurn' });
        expect(state.turn).toBe(2);
        expect(state.cards[land].tapped).toBe(false);
        expect(state.zones.hand).toHaveLength(before + 1);
        expect(state.log.at(-1)).toBe('Extra turn (turn 2): untapped and drew a card.');
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'extra-turn' })).toEqual({ type: 'extraTurn' });
        expect(pixiSandboxGameScene(state).sandbox.actions.map(action => action.id)).toContain('extra-turn');
        expect(play(createPixiSandboxGame(deck, 3), { type: 'extraTurn' }).turn, 'not before keeping').toBe(0);
    });

    test('mills, exiles, draws and bottoms the top N of the library in one action and one log line', () => {
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
        const top = state.zones.library.slice(0, 3);
        const lines = state.log.length;
        state = play(state, { type: 'zoneMove', from: 'library', to: 'graveyard', count: 3 });
        expect(state.zones.graveyard).toEqual(top);
        expect(state.zones.library).not.toContain(top[0]);
        expect(state.log).toHaveLength(lines + 1);
        expect(state.log.at(-1)).toBe(`3 from Library to Graveyard: ${top.map(id => state.cards[id].name).join(', ')}.`);

        const next = state.zones.library.slice(0, 2);
        state = play(state, { type: 'zoneMove', from: 'library', to: 'exile', count: 2 });
        expect(state.zones.exile).toEqual(next);
        const drawn = state.zones.library.slice(0, 2);
        state = play(state, { type: 'zoneMove', from: 'library', to: 'hand', count: 2 });
        expect(state.zones.hand.slice(-2)).toEqual(drawn);
        const bottomed = state.zones.library.slice(0, 2);
        state = play(state, { type: 'zoneMove', from: 'library', to: 'libraryBottom', count: 2 });
        expect(state.zones.library.slice(-2)).toEqual(bottomed);

        const size = state.zones.library.length;
        expect(play(state, { type: 'zoneMove', from: 'library', to: 'graveyard', count: 999 }).zones.library).toEqual([]);
        expect(play(state, { type: 'zoneMove', from: 'library', to: 'graveyard', count: 0 })).toBe(state);
        expect(play(state, { type: 'zoneMove', from: 'library', to: 'libraryShuffle', count: 2 })).toBe(state);
        expect(play(state, { type: 'zoneMove', from: 'hand', to: 'graveyard', count: 2 }), 'not a pile source').toBe(state);
        expect(state.zones.library).toHaveLength(size);
    });

    test('looks at the top N without moving them, then a card goes to the top or the bottom', () => {
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
        const library = state.zones.library;
        state = play(state, { type: 'look', count: 3 });
        expect(state.zones.library).toEqual(library);
        expect(state.log.at(-1)).toBe(`Looked at the top 3: ${library.slice(0, 3).map(id => state.cards[id].name).join(', ')}.`);
        const second = library[1];
        const menu = pixiSandboxGameCardMenu(state, state.cards[second], 'library').map(item => item.id);
        expect(menu).toEqual(expect.arrayContaining(['tutor', 'move:libraryTop', 'move:libraryBottom']));
        state = play(state, { type: 'move', id: second, to: 'libraryBottom' });
        expect(state.zones.library.at(-1)).toBe(second);
        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'move:libraryTop', cardId: second }));
        expect(state.zones.library[0]).toBe(second);
    });

    test('the library lies face down, in its real order, and the table knows which top cards the player saw', () => {
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
        const view = current => pixiSandboxGameScene(current).players[0].zones.find(zone => zone.id === 'library');
        expect(view(state).knownTop).toBe(0);
        expect(view(state)).toEqual(expect.objectContaining({ closed: true, order: 'top-first' }));
        expect(view(state).cards.map(card => card.id)).toEqual(state.zones.library);
        expect(view(play(state, { type: 'draw' })).knownTop, 'drawing tells nothing about the next one').toBe(0);

        // Looking at the top.
        const [first, second, third] = state.zones.library;
        state = play(state, { type: 'look', count: 3 });
        expect(view(state).knownTop).toBe(3);
        expect(view(state).cards.slice(0, 3).map(card => card.id)).toEqual([first, second, third]);

        // What the player knows follows the cards: one drawn, one to the bottom, one back on top.
        state = play(state, { type: 'draw' });
        expect([view(state).knownTop, view(state).cards[0].id]).toEqual([2, second]);
        state = play(state, { type: 'move', id: second, to: 'libraryBottom' });
        expect([view(state).knownTop, view(state).cards[0].id]).toEqual([1, third]);
        state = play(state, { type: 'move', id: first, to: 'libraryTop' });
        expect(view(state).cards.slice(0, 2).map(card => card.id)).toEqual([first, third]);

        // Every shuffle forgets it.
        for (const shuffle of [{ type: 'shuffle' }, { type: 'tutor', id: third }, { type: 'restart', seed: 3 }]) {
            expect(view(play(state, shuffle)).knownTop, shuffle.type).toBe(0);
        }
        expect(view(play(state, { type: 'zoneMove', from: 'sideboard', to: 'libraryShuffle', count: 'all' })).knownTop).toBe(0);
    });

    test('moves a whole pile at once, or shuffles it into the library', () => {
        let state = play(createPixiSandboxGame(deck, 9), { type: 'keep' }, { type: 'zoneMove', from: 'library', to: 'graveyard', count: 4 });
        const milled = state.zones.graveyard;
        state = play(state, { type: 'zoneMove', from: 'graveyard', to: 'exile', count: 'all' });
        expect(state.zones.graveyard).toEqual([]);
        expect(state.zones.exile).toEqual(milled);
        const size = state.zones.library.length;
        state = play(state, { type: 'zoneMove', from: 'exile', to: 'libraryShuffle', count: 'all' });
        expect(state.zones.exile).toEqual([]);
        expect(state.zones.library).toHaveLength(size + 4);
        expect(state.zones.library).toEqual(expect.arrayContaining(milled));
        expect(state.log.at(-1)).toBe('Shuffled 4 from Exile into the library.');
        state = play(state, { type: 'zoneMove', from: 'sideboard', to: 'hand', count: 'all' });
        expect(state.zones.sideboard).toEqual([]);
        expect(state.zones.hand.filter(id => state.cards[id].name === 'Pyroblast')).toHaveLength(2);
    });

    test('the zone menu is generic: one entry per source and destination, applied only when offered', () => {
        let state = play(createPixiSandboxGame(deck, 4), { type: 'keep' });
        expect(pixiSandboxGameZoneMenu(state, 'library').map(item => [item.id, item.label, Boolean(item.counted)])).toEqual([
            ['zone:library:hand', 'Draw {count}', true],
            ['zone:library:graveyard', 'Mill {count}', true],
            ['zone:library:exile', 'Exile the top {count}', true],
            ['zone:library:look', 'Look at the top {count}', true],
            ['zone:library:libraryBottom', 'Put the top {count} on the bottom', true],
            ['zone:library:shuffle', 'Shuffle', false],
            ['zone:library:search', 'Search', false],
            ['zone:library:random', 'Random…', false],
        ]);
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:search' }), 'the table opens it').toBeNull();
        expect(pixiSandboxGameZoneMenu(state, 'graveyard'), 'an empty pile has no menu').toEqual([]);
        expect(pixiSandboxGameZoneMenu(state, 'sideboard').map(item => item.label)).toEqual([
            'All to Hand', 'All to Graveyard', 'All to Exile', 'All to Library bottom', 'Shuffle all into the library', 'Random…',
        ]);
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:graveyard', count: 2 }))
            .toEqual({ type: 'zoneMove', from: 'library', to: 'graveyard', count: 2 });
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:sideboard:exile', count: 1 }))
            .toEqual({ type: 'zoneMove', from: 'sideboard', to: 'exile', count: 'all' });
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:look', count: 3 })).toEqual({ type: 'look', count: 3 });
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:shuffle' })).toEqual({ type: 'shuffle' });
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:graveyard:hand' }), 'empty').toBeNull();
        expect(pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:hand:graveyard' })).toBeNull();

        const player = pixiSandboxGameScene(state).players[0];
        const library = player.zones.find(zone => zone.id === 'library');
        expect(library.menu.map(item => item.id)).toContain('zone:library:graveyard');
        expect(player.zones.find(zone => zone.id === 'graveyard').menu).toEqual([]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:graveyard', count: 2 }));
        expect(state.zones.graveyard).toHaveLength(2);
    });

    test('a card\'s abilities lead its menu and run step by step, through one table', () => {
        const fetch = { when: 'activated', steps: [
            { op: 'tap' }, { op: 'loseLife', count: 1 }, { op: 'sacrifice' },
            { op: 'search', filter: { subtypes: ['Island', 'Swamp'] }, to: 'battlefield', tapped: false, shuffle: true },
        ] };
        const abilities = {
            name: 'Abilities',
            cards: [
                { name: 'Polluted Delta', quantity: 4, typeLine: 'Land', abilities: [fetch, { when: 'activated', steps: [{ op: 'daydream' }] }] },
                { name: 'Island', quantity: 20, typeLine: 'Basic Land — Island' },
                { name: 'Mountain', quantity: 16, typeLine: 'Basic Land — Mountain' },
                { name: 'Tome Scour', quantity: 4, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'mill', count: 5, who: 'target' }] }] },
                { name: 'Cathartic Reunion', quantity: 4, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'discard', count: 2 }, { op: 'draw', count: 3 }] }] },
                { name: 'Tutor', quantity: 4, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'search', filter: null, to: null }, { op: 'manual' }, { op: 'draw', count: 1 }] }] },
                { name: 'Stitcher', quantity: 8, typeLine: 'Creature — Zombie', abilities: [
                    { when: 'enters', steps: [{ op: 'mill', count: 99, who: 'self' }] },
                    { when: 'enters', steps: [{ op: 'mill', count: 2, who: 'opponent' }, { op: 'daydream' }] },
                ] },
            ],
        };
        let state = play(createPixiSandboxGame(abilities, 2), { type: 'keep' });
        const named = name => Object.values(state.cards).filter(card => card.name === name).map(card => card.id);
        expect(state.cards[named('Polluted Delta')[0]].abilities.map(ability => ability.steps.map(step => step.op)), 'one left whole to the player is not offered')
            .toEqual([['tap', 'loseLife', 'sacrifice', 'search']]);
        expect(state.cards[named('Polluted Delta')[0]].abilities[0].steps[3]).toEqual({
            op: 'search', filter: { types: [], subtypes: ['Island', 'Swamp'], basic: false }, to: 'battlefield', tapped: false, shuffle: true,
        });
        expect(state.cards[named('Stitcher')[0]].abilities, 'unknown op is manual; 60 at most')
            .toEqual([{ when: 'enters', steps: [{ op: 'mill', count: 60 }] }, { when: 'enters', steps: [{ op: 'mill', who: 'opponent', count: 2 }, { op: 'manual' }] }]);

        // The fetchland: one entry runs every step, each step stays on its own.
        const delta = named('Polluted Delta')[0];
        state = play(state, { type: 'move', id: delta, to: 'battlefield' });
        expect(pixiSandboxGameCardMenu(state, state.cards[delta], 'battlefield').slice(0, 5).map(item => [item.id, item.label])).toEqual([
            ['ability:0', 'Tap, Lose 1, Sacrifice, Search'], ['step:0:0', 'Tap'], ['step:0:1', 'Lose 1'], ['step:0:2', 'Sacrifice'], ['step:0:3', 'Search'],
        ]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: delta, actionId: 'ability:0' }));
        expect([state.life, state.zones.graveyard]).toEqual([19, [delta]]);
        const pick = pixiSandboxGameScene(state).sandbox.pick;
        expect(pick).toEqual(expect.objectContaining({ zone: 'library', title: 'Polluted Delta: search the library', destinations: [] }));
        expect(pick.pickable.every(id => state.cards[id].name === 'Island')).toBe(true);
        expect(pixiSandboxGameAction(state, { kind: 'pick', cardId: named('Mountain').find(id => state.zones.library.includes(id)) }), 'not a fit').toBeNull();
        const island = pick.pickable[0];
        state = play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: island }));
        expect(state.pending).toBeNull();
        expect(state.zones.battlefield).toEqual([island]);
        expect(state.cards[island].tapped).toBe(false);
        expect(state.log.slice(-5)).toEqual([
            'Polluted Delta: tapped.', 'Lost 1 life.', 'Polluted Delta: sacrificed.', 'Searched the library: Island to Battlefield.', 'Shuffled the library.',
        ]);

        // From the hand, a spell plays, runs and resolves in one click.
        const scour = named('Tome Scour')[0];
        state = play(state, { type: 'move', id: scour, to: 'hand' });
        expect(pixiSandboxGameCardMenu(state, state.cards[scour], 'hand')[0]).toEqual({ id: 'ability:0', label: 'Play: Mill 5', primary: true });
        const top = state.zones.library.slice(0, 5);
        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: scour, actionId: 'ability:0' }));
        expect(state.zones.graveyard).toEqual([delta, ...top, scour]);
        expect(state.offers, 'run, so not offered').toEqual([]);

        // A discard waits for the player's picks in hand, then draws.
        const reunion = named('Cathartic Reunion')[0];
        state = play(state, { type: 'move', id: reunion, to: 'stack' });
        expect(pixiSandboxGameOffers(state).map(offer => offer.label)).toEqual(['Cathartic Reunion: Discard 2, Draw 3', 'Dismiss']);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: `offer:${reunion}:0` }));
        expect(pixiSandboxGameScene(state).sandbox.pick).toEqual(expect.objectContaining({ zone: 'hand', title: 'Cathartic Reunion: discard 2' }));
        const handBefore = state.zones.hand.length;
        state = play(state, { type: 'pick', id: state.zones.hand[0] });
        state = play(state, { type: 'pick', id: state.zones.hand[0] });
        expect(state.pending).toBeNull();
        expect(state.zones.hand).toHaveLength(handBefore - 2 + 3);

        // An unknown destination is the player's; a manual step pauses the run until Done, then it goes on.
        const tutor = named('Tutor')[0];
        state = play(state, { type: 'move', id: tutor, to: 'stack' }, { type: 'ability', id: tutor, ability: 0 });
        expect(pixiSandboxGameScene(state).sandbox.pick.destinations.map(entry => entry.id)).toEqual(['hand', 'battlefield', 'libraryTop', 'graveyard']);
        const wanted = named('Mountain').find(id => state.zones.library.includes(id));
        state = play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: wanted, to: 'libraryTop' }));
        expect(state.zones.library[0], 'shuffled first, then on top').toBe(wanted);
        expect(state.pending).toEqual(expect.objectContaining({ op: 'manual', cardId: tutor }));
        expect(state.zones.stack, 'the spell stays on the stack while the player works').toEqual([tutor]);
        expect(pixiSandboxGameScene(state).sandbox.pick).toEqual(expect.objectContaining({ zone: null, title: 'Tutor: by hand', stop: 'Done', pickable: [] }));
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
        expect(state.zones.hand.at(-1), 'Done: the draw after it runs').toBe(wanted);
        expect(state.zones.graveyard.at(-1), 'then the spell resolves').toBe(tutor);

        // Stop leaves the rest to the player.
        state = play(state, { type: 'move', id: delta, to: 'battlefield' }, { type: 'ability', id: delta, ability: 0, step: 3 });
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
        expect([state.pending, state.log.at(-1)]).toEqual([null, 'Polluted Delta: the rest is done by hand.']);

        // Triggers are not rules: an "enters" ability is offered, never run; a new turn clears it.
        const stitcher = named('Stitcher')[0];
        const library = state.zones.library.length;
        state = play(state, { type: 'move', id: stitcher, to: 'battlefield' });
        expect(state.zones.library).toHaveLength(library);
        expect(pixiSandboxGameOffers(state)[0]).toEqual({ id: `offer:${stitcher}:0`, label: 'Stitcher: Mill 60', suggested: true });
        state = play(state, { type: 'nextTurn' });
        expect(pixiSandboxGameOffers(state)).toEqual([]);
    });
});

describe('sandbox game: progressing like a match', () => {
    const storm = {
        name: 'Storm',
        cards: [
            { name: 'Mountain', quantity: 10, typeLine: 'Basic Land — Mountain' },
            { name: 'Volcanic Island', quantity: 4, typeLine: 'Land — Island Mountain' },
            { name: 'Spirebluff Canal', quantity: 4, typeLine: 'Land', mana: ['{U}', '{r}', '{U}', '{X}', 3] },
            { name: 'Ancient Tomb', quantity: 4, typeLine: 'Land', mana: ['{C}{C}'] },
            { name: 'Ruby Medallion', quantity: 4, typeLine: 'Artifact' },
            { name: 'Grapeshot', quantity: 4, typeLine: 'Sorcery', storm: true },
            { name: 'Rite of Flame', quantity: 30, typeLine: 'Sorcery' },
        ],
    };
    const kept = () => play(createPixiSandboxGame(storm, 3), { type: 'keep' });
    const tutored = (state, name) => play(state, { type: 'tutor', id: findIn(state, 'library', name) });

    test('what a card taps for: the host\'s options, else its basic land types', () => {
        const state = createPixiSandboxGame(storm, 3);
        const of = name => state.cards[Object.keys(state.cards).find(id => state.cards[id].name === name)].mana;
        expect(of('Mountain')).toEqual(['{R}']);
        expect(of('Volcanic Island')).toEqual(['{U}', '{R}']);
        expect(of('Spirebluff Canal'), 'cleaned, deduplicated, only real mana').toEqual(['{U}', '{R}']);
        expect(of('Ancient Tomb')).toEqual(['{C}{C}']);
        expect(of('Ruby Medallion')).toEqual([]);
    });

    test('tapping a permanent that makes mana fills the pool; a new turn empties it', () => {
        let state = kept();
        for (const name of ['Mountain', 'Volcanic Island', 'Ancient Tomb', 'Ruby Medallion']) {
            state = tutored(state, name);
            state = play(state, { type: 'play', id: findIn(state, 'hand', name) });
        }
        const on = name => findIn(state, 'battlefield', name);
        const menu = name => pixiSandboxGameCardMenu(state, state.cards[on(name)], 'battlefield').map(item => item.label);
        expect(menu('Mountain')[0]).toBe('Tap for {R}');
        expect(menu('Volcanic Island').slice(0, 3)).toEqual(['Tap for {U}', 'Tap for {R}', 'Tap']);
        expect(menu('Ruby Medallion')[0]).toBe('Tap');

        state = play(state,
            pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: on('Mountain') }),
            pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'mana:0', cardId: on('Volcanic Island') }),
            { type: 'tap', id: on('Ancient Tomb') },
            { type: 'tap', id: on('Ruby Medallion') });
        expect(state.mana).toEqual({ R: 1, U: 1, C: 2 });
        expect(state.log.at(-1)).toBe('Ancient Tomb: tapped for {C}{C}.');
        expect(pixiSandboxGameScene(state).players[0].mana).toEqual([
            { symbol: 'U', amount: 1 }, { symbol: 'R', amount: 1 }, { symbol: 'C', amount: 2 }]);
        expect(play(state, { type: 'tapForMana', id: on('Mountain'), option: 0 }), 'a tapped land makes nothing').toBe(state);
        // Untapping gives nothing back; tapping again makes it again.
        state = play(state, { type: 'tap', id: on('Mountain') }, { type: 'tap', id: on('Mountain') });
        expect(state.mana.R).toBe(2);

        expect(pixiSandboxGamePlayerMenu(state).map(item => item.id)).toContain('empty-mana');
        expect(play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'empty-mana' })).mana).toEqual({});
        state = play(state, { type: 'nextTurn' });
        expect(state.mana).toEqual({});
        expect(pixiSandboxGameScene(state).players[0].mana).toEqual([]);
        expect(pixiSandboxGamePlayerMenu(state).map(item => item.id)).not.toContain('empty-mana');
    });

    test('a creature that arrived this turn is summoning sick until the next turn; nothing else is', () => {
        const creatures = {
            name: 'Goblins',
            cards: [
                { name: 'Mountain', quantity: 20, typeLine: 'Basic Land — Mountain' },
                { name: 'Goblin Guide', quantity: 20, typeLine: 'Creature — Goblin Scout' },
                { name: 'Ruby Medallion', quantity: 20, typeLine: 'Artifact' },
            ],
        };
        let state = play(createPixiSandboxGame(creatures, 2), { type: 'keep' });
        for (const name of ['Goblin Guide', 'Mountain', 'Ruby Medallion']) {
            state = tutored(state, name);
            state = play(state, { type: 'play', id: findIn(state, 'hand', name) });
        }
        const sick = current => Object.fromEntries(pixiSandboxGameScene(current).players[0].battlefield
            .map(card => [card.name, pixiSummoningSick(card)]));
        expect(sick(state)).toEqual({ 'Goblin Guide': true, Mountain: false, 'Ruby Medallion': false });
        state = play(state, { type: 'nextTurn' });
        expect(sick(state)['Goblin Guide'], 'the mark goes at the next turn').toBe(false);
        // Leaving play and coming back makes it new again.
        const guide = findIn(state, 'battlefield', 'Goblin Guide');
        state = play(state, { type: 'move', id: guide, to: 'hand' }, { type: 'move', id: guide, to: 'battlefield' });
        expect(sick(state)['Goblin Guide']).toBe(true);
    });

    test('storm counts the spells cast this turn, never a land, from 0 each turn', () => {
        let state = kept();
        const stormOf = current => pixiSandboxGameScene(current).players[0].counters;
        expect(stormOf(state)).toEqual([{ id: 'storm', label: 'Storm', count: 0 }]);
        state = tutored(tutored(tutored(state, 'Rite of Flame'), 'Ruby Medallion'), 'Mountain');
        state = play(state,
            { type: 'play', id: findIn(state, 'hand', 'Mountain') },
            { type: 'play', id: findIn(state, 'hand', 'Ruby Medallion') },
            { type: 'play', id: findIn(state, 'hand', 'Rite of Flame') });
        expect(stormOf(state)[0].count).toBe(2);
        state = play(state, { type: 'nextTurn' });
        expect(stormOf(state)[0].count).toBe(0);
        state = tutored(state, 'Grapeshot');
        state = play(state, { type: 'play', id: findIn(state, 'hand', 'Grapeshot') });
        expect(stormOf(state)[0].count).toBe(1);
        state = play(state, { type: 'restart', seed: 4 });
        expect(stormOf(state)[0].count, 'a restart starts over').toBe(0);
        expect(pixiSandboxGameScene(createPixiSandboxGame(deck, 1)).players[0].counters, 'no storm card, no counter').toEqual([]);
    });

    test('the primary command: Resolve while a spell waits, Pass turn otherwise', () => {
        let state = kept();
        const primary = current => pixiSandboxGameActions(current).find(action => action.primary);
        expect(primary(state)).toMatchObject({ id: 'next-turn', label: 'Pass turn' });
        const hand = state.zones.hand.length;
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'next-turn' }));
        expect([state.turn, state.zones.hand.length]).toEqual([2, hand + 1]);

        state = tutored(state, 'Grapeshot');
        state = play(state, { type: 'play', id: findIn(state, 'hand', 'Grapeshot') });
        expect(primary(state)).toMatchObject({ id: 'resolve', label: 'Resolve' });
        expect(pixiSandboxGameActions(state).filter(action => action.id === 'next-turn' && !action.primary)).toHaveLength(1);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: primary(state).id }));
        expect(state.zones.stack).toEqual([]);
        expect(findIn(state, 'graveyard', 'Grapeshot')).toBeTruthy();
        expect(primary(state).id).toBe('next-turn');
    });
});

describe('sandbox attachments', () => {
    const gear = {
        cards: [
            { name: 'Grizzly Bears', quantity: 1, typeLine: 'Creature — Bear', power: '2', toughness: '2' },
            { name: 'Bonesplitter', quantity: 1, typeLine: 'Artifact — Equipment' },
            { name: 'Rancor', quantity: 1, typeLine: 'Enchantment — Aura' },
            { name: 'Forest', quantity: 1, typeLine: 'Basic Land — Forest' },
        ],
    };
    const onField = () => {
        let state = play(createPixiSandboxGame(gear, 1), { type: 'keep' });
        for (const name of ['Grizzly Bears', 'Bonesplitter', 'Rancor', 'Forest']) {
            const where = ['hand', 'library'].find(zone => findIn(state, zone, name));
            state = play(state, { type: 'move', id: findIn(state, where, name), to: 'battlefield' });
        }
        return state;
    };

    test('an Equipment is attached from its menu, shown on its creature, and unattached', () => {
        let state = onField();
        const bears = findIn(state, 'battlefield', 'Grizzly Bears');
        const splitter = findIn(state, 'battlefield', 'Bonesplitter');
        const menu = pixiSandboxGameCardMenu(state, state.cards[splitter], 'battlefield');
        expect(menu.find(item => item.id.startsWith('attach:')), 'creatures first').toEqual(expect.objectContaining({ id: `attach:${bears}`, label: 'Attach to Grizzly Bears' }));
        expect(pixiSandboxGameCardMenu(state, state.cards[bears], 'battlefield').some(item => item.id.startsWith('attach:')), 'a creature attaches to nothing').toBe(false);
        const action = pixiSandboxGameAction(state, { kind: 'card-action', cardId: splitter, actionId: `attach:${bears}` });
        state = play(state, action);
        expect(state.cards[splitter].attachedTo).toBe(bears);
        expect(state.log.at(-1)).toBe('Bonesplitter attached to Grizzly Bears.');
        const scene = pixiSandboxGameScene(state);
        expect(scene.players[0].battlefield.find(card => card.id === splitter).attachedTo).toBe(bears);
        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: splitter, actionId: 'unattach' }));
        expect(state.cards[splitter].attachedTo).toBeNull();
    });

    test('when the creature leaves, an Equipment stays unattached and an Aura goes to the graveyard', () => {
        let state = onField();
        const bears = findIn(state, 'battlefield', 'Grizzly Bears');
        const splitter = findIn(state, 'battlefield', 'Bonesplitter');
        const rancor = findIn(state, 'battlefield', 'Rancor');
        state = play(state, { type: 'attach', id: splitter, target: bears }, { type: 'attach', id: rancor, target: bears }, { type: 'move', id: bears, to: 'graveyard' });
        expect(pixiSandboxZoneOf(state, splitter)).toBe('battlefield');
        expect(state.cards[splitter].attachedTo).toBeNull();
        expect(pixiSandboxZoneOf(state, rancor)).toBe('graveyard');
    });

    test('an attachment cannot go on itself, on a card off the battlefield, or on another attachment', () => {
        const state = onField();
        const splitter = findIn(state, 'battlefield', 'Bonesplitter');
        const rancor = findIn(state, 'battlefield', 'Rancor');
        expect(play(state, { type: 'attach', id: splitter, target: splitter })).toBe(state);
        const attached = play(state, { type: 'attach', id: rancor, target: findIn(state, 'battlefield', 'Forest') });
        expect(play(attached, { type: 'attach', id: splitter, target: rancor })).toBe(attached);
        expect(pixiSandboxGameAction(state, { kind: 'card-action', cardId: splitter, actionId: 'attach:nowhere' })).toBeNull();
    });
});

describe('sandbox game: reveal, choose, the rest, tokens by stats, entry costs and manual steps', () => {
    const spawn = {
        op: 'token', count: 1, who: 'self', token: 'Eldrazi Spawn', power: 0, toughness: 1,
        colors: [], types: ['Creature'], subtypes: ['Eldrazi', 'Spawn'], text: 'Sacrifice this token: Add {C}.',
    };
    const rumble = { when: 'resolve', steps: [
        { op: 'reveal', count: 4, who: 'self' },
        { op: 'choose', count: 1, filter: 'permanent', may: true, to: 'hand' },
        { op: 'rest', to: 'graveyard' },
        spawn,
    ] };
    const mox = { when: 'entering', steps: [{ op: 'entryDiscard', filter: { types: ['Land'] } }] };
    const growth = { when: 'resolve', steps: [
        { op: 'draw', count: 1 },
        { op: 'manual', text: 'Put two +1/+1 counters on target creature.', hints: [
            { op: 'life', amount: 3 },
            { op: 'token', count: 2, token: 'Soldier', power: '1', toughness: '1', types: ['Creature'], subtypes: ['Soldier'], colors: ['white'] },
            { op: 'teleport' },
        ] },
        { op: 'mill', count: 2 },
    ] };
    const deck = {
        name: 'Rumble',
        cards: [
            { name: 'Malevolent Rumble', quantity: 4, typeLine: 'Sorcery', abilities: [rumble] },
            { name: 'Mox Diamond', quantity: 3, typeLine: 'Artifact', abilities: [mox], mana: ['{W}', '{U}'] },
            { name: 'Growth Spell', quantity: 2, typeLine: 'Sorcery', abilities: [growth], oracleText: 'Draw a card. Put two +1/+1 counters on target creature. Mill two cards.' },
            { name: 'Forest', quantity: 20, typeLine: 'Basic Land — Forest' },
            { name: 'Lightning Bolt', quantity: 20, typeLine: 'Instant' },
        ],
    };
    const named = (state, name) => Object.values(state.cards).filter(card => card.name === name).map(card => card.id);
    const inZone = (state, zone, name) => named(state, name).filter(id => state.zones[zone].includes(id));
    const toHand = (state, name) => {
        const id = named(state, name).find(card => !state.zones.hand.includes(card));
        return [play(state, { type: 'move', id, to: 'hand' }), id];
    };
    // Puts these cards on top of the library, the first one on top.
    const stack = (state, ids) => [...ids].reverse().reduce((current, id) => play(current, { type: 'move', id, to: 'libraryTop' }), state);

    test('Malevolent Rumble: reveals four face up, picks a permanent among them, mills the rest, makes a 0/1 Spawn', () => {
        let state = play(createPixiSandboxGame(deck, 7), { type: 'keep' });
        let rumbleId;
        [state, rumbleId] = toHand(state, 'Malevolent Rumble');
        const bolts = inZone(state, 'library', 'Lightning Bolt').slice(0, 2);
        const forests = inZone(state, 'library', 'Forest').slice(0, 2);
        const top = [bolts[0], forests[0], bolts[1], forests[1]];
        state = stack(state, top);
        expect(pixiSandboxGameCardMenu(state, state.cards[rumbleId], 'hand')[0].label)
            .toBe('Play: Reveal the top 4, You may choose 1, The rest, Create Eldrazi Spawn 0/1');

        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: rumbleId, actionId: 'ability:0' }));
        expect(state.zones.revealed, 'face up in their own zone, in order').toEqual(top);
        expect(state.zones.stack, 'the spell waits on the stack').toEqual([rumbleId]);
        const scene = pixiSandboxGameScene(state);
        expect(scene.players[0].zones.find(zone => zone.id === 'revealed').cards.map(card => card.faceDown)).toEqual([false, false, false, false]);
        const pick = pixiSandboxBar(scene).pick;
        expect(pick).toEqual(expect.objectContaining({ zone: 'revealed', title: 'Malevolent Rumble: choose 1 for Hand', stop: 'Choose none' }));
        expect(pick.pickable).toEqual(forests);
        expect(pixiSandboxGameAction(state, { kind: 'pick', cardId: bolts[0] }), 'an instant is no permanent').toBeNull();

        state = play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: forests[1] }));
        expect(state.pending).toBeNull();
        expect(state.zones.hand).toContain(forests[1]);
        expect(state.zones.revealed).toEqual([]);
        expect(state.zones.graveyard).toEqual([bolts[0], forests[0], bolts[1], rumbleId]);
        const [token] = state.zones.battlefield.map(id => state.cards[id]);
        expect(token).toEqual(expect.objectContaining({
            name: 'Eldrazi Spawn', power: '0', toughness: '1', token: true, typeLine: 'Token Creature — Eldrazi Spawn', oracleText: 'Sacrifice this token: Add {C}.',
        }));
        expect(pixiSandboxRow(token)).toBe('creature');
        expect(state.log.slice(-5)).toEqual([
            'Revealed the top 4: Lightning Bolt, Forest, Lightning Bolt, Forest.',
            'Chose Forest: to Hand.',
            '3 from Revealed to Graveyard: Lightning Bolt, Forest, Lightning Bolt.',
            'Created a token: Eldrazi Spawn 0/1.',
            'Malevolent Rumble resolved.',
        ]);
    });

    test('a "may" choice can take none, the rest still moves and the token still comes; a choice with nothing that fits goes on', () => {
        let state = play(createPixiSandboxGame(deck, 7), { type: 'keep' });
        let rumbleId;
        [state, rumbleId] = toHand(state, 'Malevolent Rumble');
        const top = [...inZone(state, 'library', 'Forest').slice(0, 1), ...inZone(state, 'library', 'Lightning Bolt').slice(0, 3)];
        state = stack(state, top);
        state = play(state, { type: 'ability', id: rumbleId, ability: 0 });
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
        expect(state.zones.graveyard).toEqual([...top, rumbleId]);
        expect(state.zones.battlefield.map(id => state.cards[id].name)).toEqual(['Eldrazi Spawn']);

        [state, rumbleId] = toHand(state, 'Malevolent Rumble');
        const bolts = inZone(state, 'library', 'Lightning Bolt').slice(0, 4);
        state = stack(state, bolts);
        state = play(state, { type: 'ability', id: rumbleId, ability: 0 });
        expect(state.pending, 'no permanent among them: no pick').toBeNull();
        expect(state.log).toContain('Malevolent Rumble: chose nothing.');
        expect(state.zones.graveyard.slice(-5)).toEqual([...bolts, rumbleId]);
    });

    test('a choice the card does not let you decline has no way out but a card', () => {
        const must = { ...deck, cards: [{ name: 'Impulse', quantity: 4, typeLine: 'Instant', abilities: [{ when: 'resolve', steps: [
            { op: 'reveal', count: 2 }, { op: 'choose', count: 1, filter: null, to: 'hand' }, { op: 'rest', to: 'libraryBottom' },
        ] }] }, ...deck.cards.slice(3)] };
        let state = play(createPixiSandboxGame(must, 3), { type: 'keep' });
        let impulse;
        [state, impulse] = toHand(state, 'Impulse');
        const top = state.zones.library.slice(0, 2);
        state = play(state, { type: 'ability', id: impulse, ability: 0 });
        expect(pixiSandboxBar(pixiSandboxGameScene(state)).pick.stop).toBe('');
        expect(play(state, { type: 'stopPick' })).toBe(state);
        state = play(state, { type: 'pick', id: top[1] });
        expect(state.zones.hand).toContain(top[1]);
        expect(state.zones.library.at(-1), 'the other one to the bottom').toBe(top[0]);
    });

    test('Chrome Mox: the imprinted card stays under it and gives its colours, until either leaves', () => {
        const imprint = { when: 'enters', steps: [{ op: 'pick', from: 'hand', count: 1, filter: null, may: true, to: 'exile' }] };
        const lavamancer = { when: 'activated', steps: [{ op: 'pick', from: 'hand', count: 1, filter: null, cost: true, to: 'exile' }, { op: 'draw', count: 1 }] };
        let state = play(createPixiSandboxGame({ name: 'Mox', cards: [
            { name: 'Chrome Mox', quantity: 1, typeLine: 'Artifact', abilities: [imprint], linkedMana: 1 },
            { name: 'Paid', quantity: 1, typeLine: 'Creature', abilities: [lavamancer] },
            { name: 'Baleful Strix', quantity: 1, typeLine: 'Creature', manaCost: '{U}{B}' },
            { name: 'Bolt', quantity: 1, typeLine: 'Instant', colors: ['R'], manaCost: '{R}' },
        ] }, 3), { type: 'keep' });
        const [mox, paid, strix, bolt] = ['Chrome Mox', 'Paid', 'Baleful Strix', 'Bolt'].map(name => named(state, name)[0]);
        state = play(state, { type: 'play', id: mox });
        expect(pixiSandboxGameCardMenu(state, state.cards[mox], 'battlefield').some(item => item.id.startsWith('mana:')), 'nothing imprinted: no mana').toBe(false);
        state = play(play(state, { type: 'ability', id: mox, ability: 0 }), { type: 'pick', id: strix });
        const linkOf = id => pixiSandboxGameScene(state).players[0].zones.find(zone => zone.id === 'exile').cards.find(card => card.id === id)?.linkedTo;
        expect(linkOf(strix)).toBe(mox);
        expect(pixiSandboxGameCardMenu(state, state.cards[mox], 'battlefield').filter(item => item.id.startsWith('mana:')).map(item => item.label))
            .toEqual(['Tap for {U}', 'Tap for {B}']);
        expect(play(state, { type: 'tapForMana', id: mox, option: 1 }).mana).toEqual({ B: 1 });

        // Exiled as a cost: paid, not kept.
        state = play(state, { type: 'play', id: paid });
        state = play(play(state, { type: 'ability', id: paid, ability: 0 }), { type: 'pick', id: bolt });
        expect([pixiSandboxZoneOf(state, bolt), linkOf(bolt)]).toEqual(['exile', null]);

        const before = state;
        state = play(before, { type: 'move', id: mox, to: 'graveyard' });
        expect([pixiSandboxZoneOf(state, strix), linkOf(strix)], 'the Mox left: the card stays in exile alone').toEqual(['exile', null]);
        state = play(play(before, { type: 'move', id: strix, to: 'hand' }), { type: 'move', id: strix, to: 'exile' });
        expect(linkOf(strix), 'it left exile: no longer the same exile').toBeNull();
    });

    test('Mox Diamond: discard a land as it enters, or it goes to the graveyard', () => {
        let state = play(createPixiSandboxGame(deck, 11), { type: 'keep' });
        const handLands = () => inZone(state, 'hand', 'Forest');
        for (const id of state.zones.hand.filter(card => state.cards[card].name !== 'Forest')) state = play(state, { type: 'move', id, to: 'libraryBottom' });
        while (handLands().length < 1) state = play(state, { type: 'move', id: inZone(state, 'library', 'Forest')[0], to: 'hand' });
        const [first, second, third] = named(state, 'Mox Diamond');
        for (const id of [first, second, third]) state = play(state, { type: 'move', id, to: 'hand' });
        const land = handLands()[0];
        for (const id of handLands().slice(1)) state = play(state, { type: 'move', id, to: 'libraryBottom' });

        state = play(state, pixiSandboxGameAction(state, { kind: 'card-double-click', cardId: first }));
        expect(state.zones.hand, 'it waits in the hand while the player answers').toContain(first);
        const pick = pixiSandboxBar(pixiSandboxGameScene(state)).pick;
        expect(pick).toEqual(expect.objectContaining({
            zone: 'hand', title: 'Mox Diamond: discard a fitting card, or it goes to the graveyard', stop: 'Graveyard instead', pickable: [land],
        }));
        expect(pixiSandboxGameAction(state, { kind: 'pick', cardId: second }), 'another Mox is no land').toBeNull();
        state = play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: land }));
        expect([state.pending, pixiSandboxZoneOf(state, first), pixiSandboxZoneOf(state, land)]).toEqual([null, 'battlefield', 'graveyard']);
        expect(state.log.at(-1)).toBe('Mox Diamond: discarded Forest, it enters.');

        // No land left in hand: straight to the graveyard.
        state = play(state, { type: 'play', id: second });
        expect([state.pending, pixiSandboxZoneOf(state, second)]).toEqual([null, 'graveyard']);

        // Declined: to the graveyard too.
        state = play(state, { type: 'move', id: inZone(state, 'library', 'Forest')[0], to: 'hand' });
        state = play(state, { type: 'play', id: third });
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
        expect([state.pending, pixiSandboxZoneOf(state, third)]).toEqual([null, 'graveyard']);
        expect(state.log.at(-1)).toBe('Mox Diamond: not paid, put into the graveyard.');
    });

    test('a manual step pauses with its text, the rules text and one-click hints, then Done runs the rest', () => {
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
        let growthId;
        [state, growthId] = toHand(state, 'Growth Spell');
        const hand = state.zones.hand.length;
        state = play(state, { type: 'ability', id: growthId, ability: 0 });
        expect(state.zones.hand).toHaveLength(hand);
        expect(state.zones.stack).toEqual([growthId]);
        let pick = pixiSandboxBar(pixiSandboxGameScene(state)).pick;
        expect(pick).toEqual(expect.objectContaining({
            zone: null,
            title: 'Growth Spell: by hand',
            text: 'Put two +1/+1 counters on target creature.',
            detail: 'Draw a card. Put two +1/+1 counters on target creature. Mill two cards.',
            stop: 'Done',
        }));
        expect(pick.hints.map(hint => [hint.id, hint.label, hint.disabled])).toEqual([
            ['hint:0', 'Gain 3 life', false], ['hint:1', 'Create 2 Soldier 1/1', false],
        ]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'hint:0' }));
        expect(state.life).toBe(23);
        expect(play(state, { type: 'hint', index: 0 }), 'once').toBe(state);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'hint:1' }));
        expect(state.zones.battlefield.map(id => state.cards[id].typeLine)).toEqual(['Token Creature — Soldier', 'Token Creature — Soldier']);
        pick = pixiSandboxBar(pixiSandboxGameScene(state)).pick;
        expect(pick.hints.every(hint => hint.disabled)).toBe(true);
        const milled = state.zones.library.slice(0, 2);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
        expect(state.pending).toBeNull();
        expect(state.zones.graveyard).toEqual([...milled, growthId]);
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'hint:0' }), 'no manual step: no hint').toBeNull();
    });

    test('the steps a host sends are cleaned: filters, destinations, token stats, hints, manual texts merged', () => {
        const [ability] = pixiSandboxAbilities({ abilities: [{ when: 'resolve', steps: [
            { op: 'reveal', count: 99, who: 'opponent' },
            { op: 'reveal', count: 3 },
            { op: 'choose', count: 2, filter: 'land', to: 'nowhere' },
            { op: 'choose', filter: { types: ['Creature'], permanent: true }, may: true, to: 'battlefield' },
            { op: 'rest', to: 'nowhere' },
            { op: 'manual', text: 'Shuffle.', hints: [{ op: 'move', to: 'exile' }, { op: 'life', amount: 0 }, { op: 'counter', count: 2 }] },
            { op: 'rest', to: 'libraryBottom' },
            { op: 'token', token: ' Spawn ', power: 0, toughness: 1, colors: ['', 'green'], text: 7 },
        ] }] });
        expect(ability.steps).toEqual([
            { op: 'manual' },
            { op: 'reveal', count: 3 },
            { op: 'choose', count: 2, filter: { types: ['Land'], subtypes: [], basic: false }, may: false, to: 'hand' },
            { op: 'choose', count: 1, filter: { types: ['Creature'], subtypes: [], basic: false, permanent: true }, may: true, to: 'battlefield' },
            { op: 'manual', text: 'Shuffle.', hints: [{ op: 'move', to: 'exile' }, { op: 'counter', counter: '+1/+1', count: 2 }] },
            { op: 'rest', to: 'libraryBottom' },
            { op: 'token', count: 1, token: 'Spawn', power: '0', toughness: '1', colors: ['green'] },
        ]);
        expect(pixiSandboxAbilities({ abilities: [{ when: 'entering', steps: [{ op: 'entryDiscard', filter: 'land' }] }] }))
            .toEqual([{ when: 'entering', steps: [{ op: 'entryDiscard', filter: { types: ['Land'], subtypes: [], basic: false } }] }]);
        expect(pixiSandboxAbilityLabel(ability, resolvePixiSandboxGameLabels())).toContain('Reveal the top 3');
        expect(pixiSandboxSearchMatches({ permanent: true }, 'Artifact Creature — Golem')).toBe(true);
        expect(pixiSandboxSearchMatches({ permanent: true }, 'Instant')).toBe(false);
        expect(pixiSandboxSearchMatches({ permanent: true }, 'Sorcery // Land')).toBe(false);
    });
});

describe('sandbox game: cards picked in order, scry and surveil, yes or no', () => {
    const type = value => ({ types: [value] });
    const spell = (name, steps, typeLine = 'Sorcery') => ({ name, quantity: 1, typeLine, abilities: [{ when: 'resolve', steps }] });
    const deck = {
        name: 'Steps',
        cards: [
            spell('Brainstorm', [{ op: 'draw', count: 3 }, { op: 'pick', from: 'hand', count: 2, to: 'libraryTop' }], 'Instant'),
            spell('Ponder', [
                { op: 'reveal', count: 3 }, { op: 'rest', to: 'libraryTop', order: 'player' }, { op: 'shuffle', may: true }, { op: 'draw', count: 1 },
            ]),
            spell('Preordain', [{ op: 'sort', count: 2, to: 'libraryBottom' }, { op: 'draw', count: 1 }]),
            { name: 'Undercity Sewers', quantity: 1, typeLine: 'Land — Island Swamp', abilities: [{ when: 'enters', steps: [{ op: 'sort', count: 1, to: 'graveyard' }] }] },
            {
                name: 'Atraxa, Grand Unifier',
                quantity: 1,
                typeLine: 'Legendary Creature — Phyrexian Angel',
                abilities: [{ when: 'enters', steps: [
                    { op: 'reveal', count: 10 },
                    { op: 'choose', may: true, to: 'hand', filters: ['Artifact', 'Creature', 'Enchantment', 'Instant', 'Land', 'Planeswalker', 'Sorcery'].map(type) },
                    { op: 'rest', to: 'libraryBottom', order: 'random' },
                ] }],
            },
            spell('Once Upon a Time', [
                { op: 'reveal', count: 5 },
                { op: 'choose', count: 1, may: true, to: 'hand', filter: { any: [type('Creature'), type('Land')] } },
                { op: 'rest', to: 'libraryBottom', order: 'random' },
            ], 'Instant'),
            spell('Impulse', [{ op: 'reveal', count: 4 }, { op: 'choose', count: 1, to: 'hand' }, { op: 'rest', to: 'libraryBottom', order: 'player' }], 'Instant'),
            spell('Mulch', [{ op: 'reveal', count: 4 }, { op: 'rest', to: 'hand', filter: 'land' }, { op: 'rest', to: 'graveyard' }]),
            spell('Balemurk', [{ op: 'mill', count: 2 }, { op: 'pick', from: 'graveyard', count: 1, may: true, to: 'hand', filter: { any: [{ types: ['Creature'], notSubtypes: ['Avatar'] }, 'planeswalker'] } }]),
            spell('Bargain', [{ op: 'pick', from: 'hand', count: 1, may: true, skip: 1, to: 'graveyard' }, { op: 'draw', count: 2 }, { op: 'loseLife', count: 1 }]),
            { name: 'Golem', quantity: 4, typeLine: 'Artifact Creature — Golem' },
            { name: 'Relic', quantity: 4, typeLine: 'Artifact' },
            { name: 'Bear', quantity: 4, typeLine: 'Creature — Bear' },
            { name: 'Horror', quantity: 4, typeLine: 'Enchantment Creature — Avatar Horror' },
            { name: 'Forest', quantity: 20, typeLine: 'Basic Land — Forest' },
            { name: 'Bolt', quantity: 20, typeLine: 'Instant' },
        ],
    };
    const named = (state, name) => Object.values(state.cards).filter(card => card.name === name).map(card => card.id);
    const pickOf = state => pixiSandboxBar(pixiSandboxGameScene(state)).pick;
    const stop = state => play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-stop' }));
    const yes = state => play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'pick-yes' }));
    const choose = (state, id, to) => play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: id, to }));
    /** The card cast (or played) with these names on top of the library: the state, its id and the top cards. */
    function cast(name, top) {
        let state = play(createPixiSandboxGame(deck, 5), { type: 'keep' });
        const [id] = named(state, name);
        const taken = new Set([id]);
        const ids = top.map(entry => {
            const found = named(state, entry).find(card => !taken.has(card));
            taken.add(found);
            return found;
        });
        state = [...ids].reverse().reduce((current, card) => play(current, { type: 'move', id: card, to: 'libraryTop' }), play(state, { type: 'move', id, to: 'hand' }));
        return [play(state, { type: 'ability', id, ability: 0 }), id, ids];
    }
    const manualless = state => Object.values(state.cards).every(card => card.abilities.every(ability => ability.steps.every(step => step.op !== 'manual')));

    test('Brainstorm: draws three, then two cards of the hand go on top, the first one picked highest', () => {
        let [state, id] = cast('Brainstorm', ['Bolt', 'Forest', 'Bear', 'Relic']);
        expect(manualless(state), 'every step of these cards is one the table runs').toBe(true);
        const [bolt, forest] = [named(state, 'Bolt'), named(state, 'Forest')].map(ids => ids.find(card => state.zones.hand.includes(card)));
        const size = state.zones.hand.length;
        expect(pickOf(state)).toEqual(expect.objectContaining({
            zone: 'hand', title: 'Brainstorm: choose 2 from Hand for Library top', stop: '', text: 'The first one you pick is the highest in the library.',
        }));
        const scene = pixiSandboxGameScene(state);
        expect(scene.players[0].hand.every(card => card.targetable), 'the cards to pick from glow').toBe(true);
        state = choose(state, bolt);
        expect(pickOf(state).text).toBe('So far, from the top: 1. Bolt.');
        state = choose(state, forest);
        expect(state.zones.library.slice(0, 2)).toEqual([bolt, forest]);
        expect(state.zones.hand).toHaveLength(size - 2);
        expect([state.pending, pixiSandboxZoneOf(state, id)]).toEqual([null, 'graveyard']);
        const library = pixiSandboxGameScene(state).players[0].zones.find(zone => zone.id === 'library');
        expect(library.knownTop, 'the player knows the two on top').toBeGreaterThanOrEqual(2);
    });

    test('Ponder: the three go back in the picked order, the shuffle is a yes or no, then it draws', () => {
        let [state, id, [a, b, c]] = cast('Ponder', ['Bolt', 'Forest', 'Bear']);
        expect(pickOf(state)).toEqual(expect.objectContaining({ zone: 'revealed', stop: 'Keep this order', pickable: [a, b, c] }));
        state = choose(choose(state, c), a);
        expect(state.zones.library.slice(0, 3), 'the last one left goes by itself').toEqual([c, a, b]);
        expect(state.log).toContain('Ponder: Library top, from the top down: Bear, Bolt, Forest.');
        expect(pickOf(state)).toEqual(expect.objectContaining({ zone: null, title: 'Ponder: Shuffle?', stop: 'No' }));
        expect(pickOf(state).hints.map(hint => hint.id)).toEqual(['pick-yes']);
        const no = stop(state);
        expect(no.zones.hand).toContain(c);
        expect(no.log).not.toContain('Shuffled the library.');
        expect([no.pending, pixiSandboxZoneOf(no, id)]).toEqual([null, 'graveyard']);
        const shuffled = yes(state);
        expect(shuffled.log).toContain('Shuffled the library.');
        expect([shuffled.pending, pixiSandboxZoneOf(shuffled, id), shuffled.zones.hand.length]).toEqual([null, 'graveyard', no.zones.hand.length]);
        expect(pixiSandboxGameAction(shuffled, { kind: 'action', actionId: 'pick-yes' }), 'nothing asked any more').toBeNull();
        const [kept, , order] = cast('Ponder', ['Bolt', 'Forest', 'Bear']);
        expect(stop(kept).zones.library.slice(0, 3), 'one click keeps them as they lie').toEqual(order);
        // One card placed, the others left as they lie, below it.
        expect(stop(choose(kept, order[2])).zones.library.slice(0, 3)).toEqual([order[2], order[0], order[1]]);
    });

    test('scry and surveil: one tap per card, those kept stay in the order they are kept', () => {
        let [state, id, [a, b, c]] = cast('Preordain', ['Bolt', 'Forest', 'Bear']);
        expect(pickOf(state)).toEqual(expect.objectContaining({ each: true, zone: 'revealed', pickable: [a, b], stop: 'Keep the rest on top' }));
        expect(pickOf(state).destinations.map(entry => entry.id)).toEqual(['libraryTop', 'libraryBottom']);
        expect(play(state, { type: 'pick', id: a, to: 'exile' }), 'only the two places of a scry').toBe(state);
        const bottomed = choose(choose(state, a, 'libraryBottom'), b, 'libraryTop');
        expect([bottomed.zones.library.at(-1), bottomed.zones.hand.includes(b), bottomed.zones.library[0]]).toEqual([a, true, c]);
        expect(pixiSandboxZoneOf(bottomed, id)).toBe('graveyard');
        expect(choose(choose(state, b, 'libraryTop'), a, 'libraryTop').zones.hand, 'swapped: the first one kept is the highest').toContain(b);
        expect(stop(state).zones.hand, 'both kept as they lie').toContain(a);

        let land, top;
        [state, land, top] = cast('Undercity Sewers', ['Bolt']);
        expect(pixiSandboxZoneOf(state, land)).toBe('battlefield');
        expect(pickOf(state)).toEqual(expect.objectContaining({ each: true, pickable: top, stop: '' }));
        const binned = choose(state, top[0], 'graveyard');
        expect([binned.pending, binned.zones.graveyard, binned.zones.revealed]).toEqual([null, top, []]);
        expect(choose(state, top[0], 'libraryTop').zones.library[0]).toBe(top[0]);
    });

    test('Atraxa: one card of each type among the ten, in one go, and the rest to the bottom at random', () => {
        let [state, , top] = cast('Atraxa, Grand Unifier', ['Golem', 'Bear', 'Relic', 'Forest', 'Forest', 'Bolt', 'Bolt', 'Bolt', 'Bolt', 'Bolt']);
        const [golem, bear, relic, forest, otherForest, bolt] = top;
        expect(pickOf(state)).toEqual(expect.objectContaining({ zone: 'revealed', stop: 'Choose none', pickable: top }));
        expect(pickOf(state).text).toBe('One card of each, as many as you want: Artifact, Creature, Enchantment, Instant, Land, Planeswalker, Sorcery.');
        state = choose(state, golem);
        expect(pickOf(state).pickable, 'an artifact creature leaves room for an artifact or a creature').toEqual(expect.arrayContaining([bear, relic]));
        state = choose(state, bear);
        expect(pickOf(state).pickable, 'the Golem is the artifact now').not.toContain(relic);
        state = choose(state, forest);
        expect(pickOf(state).pickable).not.toContain(otherForest);
        expect(pickOf(state).stop).toBe('That is all');
        const early = stop(state);
        expect([early.pending, early.zones.revealed]).toEqual([null, []]);
        state = choose(state, bolt);
        expect(state.pending, 'nothing else fits: it goes on').toBeNull();
        expect([golem, bear, forest, bolt].every(card => state.zones.hand.includes(card))).toBe(true);
        expect([...state.zones.library.slice(-6)].sort()).toEqual([relic, otherForest, ...top.slice(6)].sort());
        expect(state.zones.revealed).toEqual([]);
    });

    test('Once Upon a Time and Overlord of the Balemurk: "a … or … card" is one filter, revealed cards or the graveyard', () => {
        let [state, id, top] = cast('Once Upon a Time', ['Bolt', 'Forest', 'Bear', 'Relic', 'Bolt']);
        expect(pickOf(state).pickable).toEqual([top[1], top[2]]);
        state = choose(state, top[2]);
        expect([state.pending, pixiSandboxZoneOf(state, id), state.zones.hand.includes(top[2])]).toEqual([null, 'graveyard', true]);
        expect([...state.zones.library.slice(-4)].sort()).toEqual([top[0], top[1], top[3], top[4]].sort());

        [state, id, top] = cast('Balemurk', ['Horror', 'Bear']);
        expect(pickOf(state)).toEqual(expect.objectContaining({ zone: 'graveyard', pickable: [top[1]], title: 'Balemurk: choose 1 from Graveyard for Hand' }));
        expect(choose(state, top[1]).zones.hand).toContain(top[1]);
        expect(stop(state).zones.graveyard).toEqual([...top, id]);
    });

    test('the bottom in the player\'s order or any order; a filtered rest; "if you do" skipped when declined', () => {
        let [state, , [a, b, c, d]] = cast('Impulse', ['Bolt', 'Forest', 'Bear', 'Relic']);
        state = choose(state, b);
        expect(pickOf(state).stop).toBe('Any order');
        expect(choose(choose(state, d), a).zones.library.slice(-3), 'the last one is at the very bottom').toEqual([d, a, c]);
        expect(stop(state).zones.library.slice(-3)).toEqual([a, c, d]);

        let id, top;
        [state, id, top] = cast('Mulch', ['Bolt', 'Forest', 'Bear', 'Forest']);
        expect([state.pending, state.zones.graveyard]).toEqual([null, [top[0], top[2], id]]);
        expect([top[1], top[3]].every(card => state.zones.hand.includes(card))).toBe(true);

        [state, id] = cast('Bargain', []);
        const hand = state.zones.hand.length;
        const declined = stop(state);
        expect([declined.zones.hand.length, declined.life], 'no discard, no draw; the rest runs').toEqual([hand, 19]);
        const done = choose(state, state.zones.hand[0]);
        expect([done.zones.hand.length, done.life]).toEqual([hand + 1, 19]);
    });

    test('new steps are cleaned like the others, named in the menu, and one card takes one filter', () => {
        const [ability] = pixiSandboxAbilities({ abilities: [{ when: 'resolve', steps: [
            { op: 'pick', from: 'moon', count: 1, to: 'hand' },
            { op: 'pick', from: 'hand', count: 2, to: 'libraryTop', filter: { notTypes: ['Land'], any: ['creature', { types: [] }] } },
            { op: 'sort', count: 2, to: 'hand' },
            { op: 'sort', count: 2, to: 'graveyard' },
            { op: 'rest', to: 'libraryBottom', order: 'sideways' },
            { op: 'shuffle', may: true, skip: 99 },
        ] }] });
        expect(ability.steps).toEqual([
            { op: 'manual' },
            { op: 'pick', count: 2, from: 'hand', to: 'libraryTop', may: false, filter: { types: [], subtypes: [], basic: false, notTypes: ['Land'] } },
            { op: 'manual' },
            { op: 'sort', count: 2, to: 'graveyard' },
            { op: 'rest', to: 'libraryBottom' },
            { op: 'shuffle', may: true, skip: 0 },
        ]);
        expect(pixiSandboxAbilityLabel(ability, resolvePixiSandboxGameLabels())).toBe('2 to Library top, Surveil 2, The rest, You may: Shuffle, …');
        const filters = [type('Artifact'), type('Creature')];
        expect(pixiSandboxFillsFilters(filters, ['Artifact Creature — Golem', 'Artifact'])).toBe(true);
        expect(pixiSandboxFillsFilters(filters, ['Creature — Bear', 'Creature — Bear'])).toBe(false);
        expect(pixiSandboxFillsFilters(filters, ['Instant'])).toBe(false);
    });
});

describe('sandbox game: other zones, amounts, mana, exiled cards to play, triggers', () => {
    const spell = (name, steps, typeLine = 'Sorcery') => ({ name, quantity: 1, typeLine, abilities: [{ when: 'resolve', steps }] });
    const permanent = (name, typeLine, ...abilities) => ({ name, quantity: 1, typeLine, abilities });
    const deck = {
        name: 'Primitives',
        cards: [
            spell('Reanimate', [{ op: 'pick', from: 'graveyard', count: 1, filter: 'creature', to: 'battlefield' }, { op: 'loseLife', per: 'manaValue' }]),
            spell('Crop Rotation', [{ op: 'pick', from: 'battlefield', count: 1, filter: 'land', to: 'graveyard' }, { op: 'draw', count: 1 }], 'Instant'),
            spell('Life from the Loam', [{ op: 'pick', from: 'graveyard', count: 3, filter: 'land', may: true, to: 'hand' }]),
            spell('Burning Wish', [{ op: 'pick', from: 'sideboard', count: 1, filter: 'sorcery', may: true, to: 'hand' }, { op: 'move', to: 'exile' }]),
            spell('Treasure Hunt', [{ op: 'revealUntil', filter: { notTypes: ['Land'] } }, { op: 'rest', to: 'hand' }]),
            spell('Frantic Search', [{ op: 'pick', from: 'battlefield', count: 2, filter: 'land', act: 'untap', may: true }]),
            spell('Manamorphose', [{ op: 'addMana', count: 2 }, { op: 'draw', count: 1 }], 'Instant'),
            spell('Dark Ritual', [{ op: 'addMana', mana: '{B}{B}{B}' }], 'Instant'),
            spell('Wheel', [{ op: 'moveAll', from: 'hand', to: 'graveyard' }, { op: 'draw', count: 7 }, { op: 'gainLife', count: 2 }]),
            spell('Reckless Impulse', [{ op: 'exileTop', count: 2, play: 'nextTurn' }]),
            permanent('Chrome Mox', 'Artifact', { when: 'enters', steps: [{ op: 'pick', from: 'hand', count: 1, may: true, filter: { notTypes: ['Artifact', 'Land'] }, to: 'exile' }] }),
            permanent('Bauble', 'Artifact', { when: 'activated', steps: [
                { op: 'tap' }, { op: 'sacrifice' }, { op: 'look', count: 1, who: 'target' }, { op: 'later', when: 'upkeep', steps: [{ op: 'draw', count: 1 }] },
            ] }),
            permanent('Tamiyo', 'Legendary Planeswalker — Tamiyo', { when: 'activated', steps: [{ op: 'loyalty', amount: -3 }, { op: 'draw', count: 1 }] }),
            permanent('Watcher', 'Creature — Wizard',
                { when: 'upkeep', steps: [{ op: 'mill', count: 1 }] },
                { when: 'cast', filter: { any: ['instant', 'sorcery'] }, steps: [{ op: 'counter', counter: '+1/+1', count: 1 }] },
                { when: 'arrives', filter: 'land', steps: [{ op: 'gainLife', count: 1 }] },
                { when: 'dies', steps: [{ op: 'draw', count: 1 }] }),
            { name: 'Old Spell', quantity: 1, typeLine: 'Instant', oracleText: 'Counter target spell.' },
            { name: 'Giant', quantity: 2, typeLine: 'Creature — Giant', manaValue: 7 },
            { name: 'Forest', quantity: 20, typeLine: 'Basic Land — Forest' },
            { name: 'Bolt', quantity: 20, typeLine: 'Instant' },
            { name: 'Bribe', quantity: 1, typeLine: 'Sorcery', zone: 'sideboard' },
            { name: 'Trap', quantity: 1, typeLine: 'Instant', zone: 'sideboard' },
        ].map(card => (card.name === 'Tamiyo' ? { ...card, loyalty: '4' } : card)),
    };
    const zoneOf = pixiSandboxZoneOf;
    const names = (state, zone) => state.zones[zone].map(id => state.cards[id].name);
    const put = (state, name, zone) => {
        const id = Object.values(state.cards).find(card => card.name === name && zoneOf(state, card.id) !== zone).id;
        const zones = Object.fromEntries(Object.entries(state.zones).map(([key, ids]) => [key, ids.filter(entry => entry !== id)]));
        return [{ ...state, zones: { ...zones, [zone]: zone === 'library' ? [id, ...zones.library] : [...zones[zone], id] } }, id];
    };
    const setUp = (...cards) => cards.reduce(([state, ids], [name, zone]) => {
        const [next, id] = put(state, name, zone);
        return [next, [...ids, id]];
    }, [play(createPixiSandboxGame(deck, 5), { type: 'keep' }), []]);
    const cast = (state, id) => play(state, { type: 'ability', id, ability: 0 });
    const act = (state, event) => {
        const action = pixiSandboxGameAction(state, event);
        expect(action, JSON.stringify(event)).not.toBeNull();
        return play(state, action);
    };
    const choose = (state, id) => act(state, { kind: 'pick', cardId: id });
    const click = (state, actionId) => act(state, { kind: 'action', actionId });
    const pickOf = state => pixiSandboxBar(pixiSandboxGameScene(state)).pick;
    const offered = state => pixiSandboxGameOffers(state).filter(entry => entry.suggested).map(entry => entry.label);

    test('Reanimate: a creature card of the graveyard enters, and its mana value is the life lost', () => {
        let [state, [spellId, giant, bolt]] = setUp(['Reanimate', 'hand'], ['Giant', 'graveyard'], ['Bolt', 'graveyard']);
        state = cast(state, spellId);
        expect(pickOf(state)).toEqual(expect.objectContaining({ zone: 'graveyard', pickable: [giant] }));
        state = choose(state, giant);
        expect([zoneOf(state, giant), state.life, state.pending, zoneOf(state, spellId)]).toEqual(['battlefield', 13, null, 'graveyard']);
        expect(zoneOf(state, bolt)).toBe('graveyard');
    });

    test('Crop Rotation sacrifices a land picked on the battlefield; Frantic Search untaps two, once each', () => {
        let [state, [spellId, land, giant]] = setUp(['Crop Rotation', 'hand'], ['Forest', 'battlefield'], ['Giant', 'battlefield']);
        state = cast(state, spellId);
        expect(pixiSandboxGameScene(state).players[0].battlefield.filter(card => card.targetable).map(card => card.id), 'lands glow where they lie').toEqual([land]);
        expect(pixiSandboxGameAction(state, { kind: 'pick', cardId: giant })).toBeNull();
        state = choose(state, land);
        expect([zoneOf(state, land), state.pending]).toEqual(['graveyard', null]);

        let first, second;
        [state, [spellId, first, second]] = setUp(['Frantic Search', 'hand'], ['Forest', 'battlefield'], ['Forest', 'battlefield']);
        state = play(state, { type: 'tapForMana', id: first, option: 0 }, { type: 'tapForMana', id: second, option: 0 });
        state = cast(state, spellId);
        expect(pickOf(state).title).toBe('Frantic Search: Untap 2');
        state = choose(state, first);
        expect(pickOf(state).pickable, 'not the same land twice').toEqual([second]);
        state = choose(state, second);
        expect([state.cards[first].tapped, state.cards[second].tapped, state.pending]).toEqual([false, false, null]);
    });

    test('Life from the Loam, Burning Wish and Chrome Mox pick from the graveyard, the sideboard and the hand', () => {
        let [state, [spellId, a, b]] = setUp(['Life from the Loam', 'hand'], ['Forest', 'graveyard'], ['Forest', 'graveyard']);
        state = choose(choose(cast(state, spellId), a), b);
        expect([zoneOf(state, a), zoneOf(state, b), state.pending]).toEqual(['hand', 'hand', null]);

        [state, [spellId]] = setUp(['Burning Wish', 'hand']);
        state = cast(state, spellId);
        expect(pickOf(state).pickable.map(id => state.cards[id].name)).toEqual(['Bribe']);
        state = choose(state, pickOf(state).pickable[0]);
        expect([names(state, 'hand').includes('Bribe'), zoneOf(state, spellId)], 'it exiles itself').toEqual([true, 'exile']);

        let mox, bolt;
        [state, [mox, bolt]] = setUp(['Chrome Mox', 'hand'], ['Bolt', 'hand']);
        state = choose(cast(state, mox), bolt);
        expect([zoneOf(state, mox), zoneOf(state, bolt)]).toEqual(['battlefield', 'exile']);
    });

    test('Treasure Hunt reveals lands until a nonland card, all to the hand', () => {
        let [state, [spellId, bolt, second, first]] = setUp(['Treasure Hunt', 'hand'], ['Bolt', 'library'], ['Forest', 'library'], ['Forest', 'library']);
        const size = state.zones.library.length;
        state = cast(state, spellId);
        expect([first, second, bolt].every(id => state.zones.hand.includes(id))).toBe(true);
        expect([state.zones.library.length, state.zones.revealed, state.pending]).toEqual([size - 3, [], null]);
    });

    test('mana goes to the pool, one colour chosen at a time; the hand is discarded; life is gained', () => {
        let [state, [ritual, morph]] = setUp(['Dark Ritual', 'hand'], ['Manamorphose', 'hand']);
        state = cast(state, ritual);
        expect(state.mana).toEqual({ B: 3 });
        state = cast(state, morph);
        const { hints, stop, title } = pickOf(state);
        expect([title, stop, hints.map(hint => hint.label)]).toEqual(['Manamorphose: add mana, 2 to choose', '', ['{W}', '{U}', '{B}', '{R}', '{G}']]);
        state = click(click(state, 'pick-mana:1'), 'pick-mana:3');
        expect([state.mana, state.pending, zoneOf(state, morph)]).toEqual([{ B: 3, U: 1, R: 1 }, null, 'graveyard']);

        let wheel;
        [state, [wheel]] = setUp(['Wheel', 'hand']);
        const hand = state.zones.hand.filter(id => id !== wheel);
        state = cast(state, wheel);
        expect([state.zones.hand.length, state.life, hand.every(id => zoneOf(state, id) === 'graveyard')]).toEqual([7, 22, true]);
    });

    test('Reckless Impulse: the exiled cards are marked and offered to play, until the end of the next turn', () => {
        let [state, [spellId, second, first]] = setUp(['Reckless Impulse', 'hand'], ['Bolt', 'library'], ['Forest', 'library']);
        state = cast(state, spellId);
        expect(offered(state)).toEqual(['Play Forest from exile', 'Play Bolt from exile']);
        const exile = () => pixiSandboxGameScene(state).players[0].zones.find(zone => zone.id === 'exile').cards;
        expect(exile().every(card => card.playable)).toBe(true);
        state = click(state, `play-exiled:${first}`);
        expect([zoneOf(state, first), offered(state)]).toEqual(['battlefield', ['Play Bolt from exile']]);
        state = play(state, { type: 'nextTurn' });
        expect(offered(state), 'again on the next turn').toEqual(['Play Bolt from exile']);
        state = play(state, { type: 'nextTurn' });
        expect([offered(state), exile().some(card => card.playable)]).toEqual([[], false]);
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: `play-exiled:${second}` })).toBeNull();
    });

    test('a delayed draw is offered at the next upkeep, once, though its card is gone', () => {
        let [state, [bauble]] = setUp(['Bauble', 'battlefield']);
        state = cast(state, bauble);
        expect([zoneOf(state, bauble), offered(state)]).toEqual(['graveyard', []]);
        state = play(state, { type: 'nextTurn' });
        expect(offered(state)).toEqual(['Bauble: Draw 1']);
        const size = state.zones.hand.length;
        state = click(state, `offer:${bauble}:0:3`);
        expect([state.zones.hand.length, offered(state)]).toEqual([size + 1, []]);
        expect(offered(play(state, { type: 'nextTurn' }))).toEqual([]);
    });

    test('upkeep, a spell cast, a land that enters and a death offer their triggers, never run them', () => {
        let [state, [watcher, bolt, one, two]] = setUp(['Watcher', 'battlefield'], ['Bolt', 'hand'], ['Forest', 'hand'], ['Forest', 'hand']);
        state = play(state, { type: 'play', id: bolt });
        expect(offered(state)).toEqual(['Watcher: 1 +1/+1 on it']);
        expect(state.cards[watcher].plusOne).toBe(0);
        state = click(state, `offer:${watcher}:1`);
        expect([state.cards[watcher].plusOne, offered(state)]).toEqual([1, []]);
        state = play(state, { type: 'play', id: one }, { type: 'play', id: two });
        expect(offered(state)).toEqual(['Watcher: Gain 1 ×2']);
        state = click(state, `offer:${watcher}:2`);
        expect([state.life, offered(state)]).toEqual([21, ['Watcher: Gain 1']]);
        state = play(state, { type: 'nextTurn' });
        expect(offered(state)).toEqual(['Watcher: Mill 1']);
        state = play(state, { type: 'dismiss' }, { type: 'move', id: watcher, to: 'graveyard' });
        expect(offered(state)).toEqual(['Watcher: Draw 1']);
        const menu = pixiSandboxGameCardMenu(state, state.cards[watcher], 'battlefield').map(item => item.label);
        expect(menu.slice(0, 4)).toEqual(['Upkeep: Mill 1', 'You cast a spell: 1 +1/+1 on it', 'A permanent enters: Gain 1', 'It dies: Draw 1']);
    });

    test('a planeswalker enters with its loyalty and pays it', () => {
        let [state, [tamiyo]] = setUp(['Tamiyo', 'hand']);
        state = play(state, { type: 'play', id: tamiyo });
        const counters = () => pixiSandboxGameScene(state).players[0].battlefield.find(card => card.id === tamiyo).counters;
        expect(counters()).toEqual({ loyalty: 4 });
        state = cast(state, tamiyo);
        expect(counters()).toEqual({ loyalty: 1 });
    });

    test('a spell the projection says nothing about shows its text and no button for what it does not say', () => {
        let [state, [id]] = setUp(['Old Spell', 'hand']);
        state = play(state, { type: 'play', id });
        expect(offered(state)).toEqual(['Old Spell: By hand']);
        state = click(state, `offer:${id}:0`);
        expect(pickOf(state)).toEqual(expect.objectContaining({ detail: 'Counter target spell.', stop: 'Done' }));
        expect(pickOf(state).hints).toEqual([]);
        state = click(state, 'pick-stop');
        expect(zoneOf(state, id)).toBe('graveyard');
    });

    test('steps the table cannot read stay by hand', () => {
        const [ability] = pixiSandboxAbilities({ abilities: [{ when: 'resolve', steps: [
            { op: 'pick', from: 'hand', count: 1, act: 'untap' },
            { op: 'loseLife', count: 0, per: 'price' },
            { op: 'moveAll', from: 'library', to: 'hand' },
            { op: 'revealUntil' },
            { op: 'addMana', mana: '{Q}', options: [] },
            { op: 'loyalty' },
            { op: 'later', when: 'someday', steps: [{ op: 'draw' }] },
            { op: 'draw', count: 1 },
        ] }] });
        expect(ability.steps).toEqual([{ op: 'manual' }, { op: 'draw', count: 1 }]);
        expect(pixiSandboxAbilities({ abilities: [{ when: 'activated', steps: [{ op: 'daydream' }] }] }), 'all of it by hand').toEqual([]);
    });

    test('every loyalty ability is offered, at zero and by hand too', () => {
        const kaito = {
            name: 'Kaito', quantity: 1, loyalty: '4', typeLine: 'Legendary Planeswalker — Kaito',
            abilities: [
                { when: 'activated', steps: [{ op: 'loyalty', amount: 1 }, { op: 'manual', text: 'Create an emblem.' }] },
                { when: 'activated', steps: [{ op: 'loyalty', amount: 0 }, { op: 'sort', count: 2, to: 'graveyard', who: 'self' }, { op: 'manual', text: 'Draw cards.' }] },
            ],
        };
        let state = createPixiSandboxGame({ name: 'Walker', cards: [kaito, { name: 'Swamp', quantity: 30, typeLine: 'Basic Land — Swamp' }] }, 3);
        state = pixiSandboxGameReduce(state, { type: 'keep' });
        const id = Object.values(state.cards).find(card => card.name === 'Kaito').id;
        state = play(state, { type: 'move', id, to: 'battlefield' });
        const labels = pixiSandboxGameCardMenu(state, state.cards[id], 'battlefield').map(item => item.label);
        expect(labels.slice(0, 2)).toEqual(['Loyalty +1, …', 'Loyalty 0, Surveil 2, …']);
    });
});

describe('sandbox game: dredge replaces a draw', () => {
    const dredgeDeck = {
        name: 'Dredge',
        cards: [
            { name: 'Swamp', quantity: 30, typeLine: 'Basic Land — Swamp' },
            { name: 'Big Troll', quantity: 2, typeLine: 'Creature — Troll', oracleText: 'Trample\nDredge 6 (If you would draw a card, you may mill six cards instead.)' },
            { name: 'Small Imp', quantity: 2, typeLine: 'Creature — Imp', oracleText: 'Flying\nDredge 5' },
            { name: 'Looting', quantity: 2, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'draw', count: 2 }, { op: 'discard', count: 2 }] }] },
            { name: 'Odd Job', quantity: 2, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'manual', hints: [{ op: 'draw', count: 1 }] }, { op: 'gainLife', count: 1 }] }] },
        ],
    };
    /** Turn 1, with the named cards in the graveyard and `library` Swamps left to draw. */
    function setUp(graveyard = [], library = 20, hand = []) {
        const state = play(createPixiSandboxGame(dredgeDeck, 4), { type: 'keep' });
        const all = Object.keys(state.cards);
        const take = names => names.map((name, index) => all.filter(id => state.cards[id].name === name)[names.slice(0, index).filter(other => other === name).length]);
        const used = [...take(hand), ...take(graveyard)];
        const swamps = all.filter(id => state.cards[id].name === 'Swamp' && !used.includes(id)).slice(0, library);
        return { ...state, zones: { ...state.zones, library: swamps, hand: take(hand), graveyard: take(graveyard) } };
    }
    const pickOf = state => pixiSandboxBar(pixiSandboxGameScene(state)).pick;
    const click = (state, actionId) => play(state, pixiSandboxGameAction(state, { kind: 'action', actionId }));
    const sizes = state => [state.zones.library.length, state.zones.hand.length, state.zones.graveyard.length];
    const choices = state => pickOf(state)?.hints.map(hint => hint.label);

    test('N is read from the card\'s own keyword, never from a mention of dredge', () => {
        expect(pixiSandboxDredge('Dredge 3')).toBe(3);
        expect(pixiSandboxDredge('Flying\r\nDredge 5 (reminder)')).toBe(5);
        expect(pixiSandboxDredge('Flying, dredge 2')).toBe(2);
        expect(pixiSandboxDredge('Cards in your graveyard have dredge 2.')).toBe(0);
        expect(pixiSandboxDredge('Creature cards you own gain “Dredge 2”.')).toBe(0);
        expect(pixiSandboxDredge(undefined)).toBe(0);
    });

    test('no dredge card in the graveyard: the turn draws as before, no question', () => {
        const state = play(setUp(['Swamp'], 20, ['Big Troll']), { type: 'nextTurn' });
        expect([state.turn, sizes(state), state.pending, pickOf(state)]).toEqual([2, [19, 2, 1], null, null]);
        expect(state.log.at(-1)).toBe('Turn 2: untapped and drew a card.');
    });

    test('dredge chosen: N milled, the card in hand, no draw', () => {
        let state = play(setUp(['Big Troll']), { type: 'nextTurn' });
        const [troll] = state.zones.graveyard;
        const top = state.zones.library.slice(0, 6);
        expect([state.turn, sizes(state)], 'nothing drawn yet').toEqual([2, [20, 0, 1]]);
        expect([pickOf(state).title, pickOf(state).stop, choices(state)]).toEqual(['Draw a card, or dredge instead?', 'Draw a card', ['Dredge 6: Big Troll']]);
        state = click(state, `dredge:${troll}`);
        expect([state.zones.hand, state.zones.graveyard, state.zones.library.length, state.pending]).toEqual([[troll], top, 14, null]);
        expect(state.log.slice(-3)).toEqual([
            'Turn 2: untapped.',
            '6 from Library to Graveyard: Swamp, Swamp, Swamp, Swamp, Swamp, Swamp.',
            'Dredged Big Troll instead of drawing.',
        ]);
    });

    test('draw chosen: one card drawn, the graveyard untouched', () => {
        const waiting = play(setUp(['Big Troll']), { type: 'nextTurn' });
        const state = click(waiting, 'pick-stop');
        expect([sizes(state), state.pending, state.log.at(-1)]).toEqual([[19, 1, 1], null, 'Drew a card.']);
        expect(sizes(click(waiting, 'draw')), 'the Draw command answers too').toEqual([19, 1, 1]);
    });

    test('a library smaller than N: not offered; exactly N: offered', () => {
        expect(sizes(play(setUp(['Big Troll'], 5), { type: 'nextTurn' }))).toEqual([4, 1, 1]);
        expect(choices(play(setUp(['Big Troll', 'Small Imp'], 5), { type: 'nextTurn' }))).toEqual(['Dredge 5: Small Imp']);
        const state = play(setUp(['Big Troll'], 6), { type: 'nextTurn' });
        expect(sizes(click(state, `dredge:${state.zones.graveyard[0]}`))).toEqual([0, 1, 6]);
    });

    test('two different dredge cards are two choices, two copies are one', () => {
        const state = play(setUp(['Small Imp', 'Big Troll', 'Big Troll']), { type: 'extraTurn' });
        expect(choices(state)).toEqual(['Dredge 6: Big Troll', 'Dredge 5: Small Imp']);
        expect(state.log.at(-1)).toBe('Extra turn (turn 2): untapped.');
    });

    test('the turn does not pass over a waiting draw, and only an offered card dredges', () => {
        const state = play(setUp(['Big Troll'], 20, ['Small Imp']), { type: 'nextTurn' });
        expect(play(state, { type: 'nextTurn' })).toBe(state);
        const disabled = pixiSandboxGameActions(state).filter(action => action.disabled).map(action => action.id);
        expect(disabled).toEqual(['next-turn', 'extra-turn']);
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: `dredge:${state.zones.hand[0]}` })).toBeNull();
        expect(play(state, { type: 'dredge', id: state.zones.hand[0] })).toBe(state);
        expect(play(state, { type: 'restart', seed: 1 }).pending).toBeNull();
    });

    test('Draw and Draw N ask too, one card at a time, until nothing can be dredged', () => {
        expect(choices(play(setUp(['Small Imp']), { type: 'draw' }))).toEqual(['Dredge 5: Small Imp']);
        let state = play(setUp(['Small Imp']), { type: 'zoneMove', from: 'library', to: 'hand', count: 3 });
        const [imp] = state.zones.graveyard;
        expect(pickOf(state).title).toBe('3 cards to draw, one at a time: draw, or dredge instead?');
        state = click(state, 'pick-stop');
        expect([state.pending.count, sizes(state)]).toEqual([2, [19, 1, 1]]);
        state = click(state, `dredge:${imp}`);
        expect([sizes(state), state.pending], 'the last one is drawn').toEqual([[13, 3, 5], null]);
    });

    test('a draw of an ability asks, then the ability goes on; a manual step waits again after its draw', () => {
        let state = setUp(['Big Troll'], 20, ['Looting', 'Swamp']);
        const [troll] = state.zones.graveyard;
        const looting = state.zones.hand[0];
        state = click(play(state, { type: 'ability', id: looting, ability: 0 }), `dredge:${troll}`);
        expect([state.pending.op, state.pending.count, state.zones.hand.length]).toEqual(['discard', 2, 3]);
        state = play(state, { type: 'pick', id: troll }, { type: 'pick', id: state.zones.hand[0] });
        expect([state.pending, state.zones.stack, state.zones.graveyard.includes(looting)]).toEqual([null, [], true]);

        state = setUp(['Big Troll'], 20, ['Odd Job']);
        const job = state.zones.hand[0];
        state = click(play(state, { type: 'ability', id: job, ability: 0 }), 'hint:0');
        expect(state.pending.op).toBe('dredge');
        state = click(state, 'pick-stop');
        expect([state.pending.op, state.pending.done, state.zones.hand.length]).toEqual(['manual', [0], 1]);
        expect(click(state, 'pick-stop').zones.graveyard).toContain(job);
    });
});

describe('sandbox game: casting pays from the mana pool', () => {
    const ruby = { typeLine: 'Artifact', manaCost: '{2}', costChanges: [{ amount: -1, colors: ['R'] }] };
    // The named cards in hand (seven at most), the others where the entry says, turn 1.
    const game = (cards, mana = {}) => {
        const sources = Object.entries(cards).map(([name, card]) => ({ name, quantity: 1, typeLine: 'Instant', ...card }));
        const state = play(createPixiSandboxGame({ cards: sources }, 1), { type: 'keep' });
        const zones = { ...state.zones, library: [], hand: [] };
        for (const id of [...state.zones.library, ...state.zones.hand]) zones[cards[state.cards[id].name].at ?? 'hand'].push(id);
        zones.battlefield ??= [];
        return { ...state, zones, mana };
    };
    const idOf = (state, name) => Object.values(state.cards).find(card => card.name === name).id;
    const cast = (state, name, extra = {}) => play(state, { type: 'play', id: idOf(state, name), ...extra });
    const zoneOfCard = (state, name) => pixiSandboxZoneOf(state, idOf(state, name));

    test('the exact cost leaves the pool, and the log says what was paid', () => {
        const state = cast(game({ Bolt: { manaCost: '{R}' } }, { R: 1, U: 1 }), 'Bolt');
        expect(state.mana).toEqual({ U: 1 });
        expect(zoneOfCard(state, 'Bolt')).toBe('stack');
        expect(state.log.at(-1)).toBe('Cast Bolt. Paid {R}.');
    });

    test('the pool shows as six counters, corrected by hand after the keep, and a cast pays from it', () => {
        const deck = { cards: [{ name: 'Bolt', quantity: 8, typeLine: 'Instant', manaCost: '{R}' }] };
        const press = (state, actionId) => {
            const action = pixiSandboxGameAction(state, { kind: 'action', actionId });
            return action ? play(state, action) : state;
        };
        const counters = state => pixiSandboxGameScene(state).players[0].manaCounters;
        const opening = createPixiSandboxGame(deck, 1);
        expect(counters(opening).map(({ amount, disabled, symbol }) => [symbol, amount, disabled]))
            .toEqual(['W', 'U', 'B', 'R', 'G', 'C'].map(symbol => [symbol, 0, true]));
        expect(press(opening, 'add-mana:R')).toBe(opening);
        expect(play(opening, { type: 'changeMana', symbol: 'R', delta: 1 })).toBe(opening);

        let state = play(opening, { type: 'keep' });
        const lines = state.log.length;
        expect(press(state, 'remove-mana:R'), 'never below 0').toBe(state);
        expect(play(state, { type: 'changeMana', symbol: 'R', delta: -1 })).toBe(state);
        expect(press(state, 'add-mana:X')).toBe(state);
        for (const id of ['add-mana:R', 'add-mana:R', 'add-mana:G', 'add-mana:C', 'remove-mana:C']) state = press(state, id);
        expect(state.mana).toEqual({ R: 2, G: 1 });
        expect(counters(state).map(({ amount }) => amount)).toEqual([0, 0, 0, 2, 1, 0]);
        expect(state.log.slice(lines), 'one line for the clicks in a row').toEqual(['Mana pool changed by hand: +2 {R}, +1 {G}.']);

        state = play(state, { type: 'play', id: state.zones.hand[0] });
        expect(state.mana).toEqual({ R: 1, G: 1 });
        state = press(state, 'remove-mana:G');
        expect(state.log.slice(lines + 1)).toEqual(['Cast Bolt. Paid {R}.', 'Mana pool changed by hand: −1 {G}.']);
        // Clicks that cancel out leave no line.
        expect(press(state, 'add-mana:G').log).toHaveLength(lines + 2);
        expect(play(state, { type: 'nextTurn' }).mana).toEqual({});
    });

    test('what is missing also shows by the turn, until something else happens', () => {
        const state = cast(game({ Bolt: { manaCost: '{R}' } }), 'Bolt');
        expect(pixiSandboxGameScene(state).status).toBe('Turn 1 · Bolt: Played without paying, missing {R}.');
        expect(pixiSandboxGameScene(play(state, { type: 'resolve' })).status).toBe('Turn 1');
    });

    test('generic mana is paid with what the rest of the hand needs least', () => {
        const cards = { Bear: { typeLine: 'Creature', manaCost: '{1}{G}' }, Counter: { manaCost: '{U}{U}' } };
        expect(cast(game(cards, { G: 2, U: 2 }), 'Bear').mana).toEqual({ U: 2 });
        expect(cast(game(cards, { G: 1, U: 2, R: 1 }), 'Bear').mana).toEqual({ U: 2 });
        expect(cast(game(cards, { G: 1, U: 2, C: 1 }), 'Bear').mana, 'colourless first').toEqual({ U: 2 });
        expect(cast(game({ ...cards, Mind: { manaCost: '{C}' } }, { G: 1, W: 1, C: 1 }), 'Bear').mana, '{C} is a need too').toEqual({ C: 1 });
    });

    test('short of mana, the card is played, the pool is left alone and the log says what is missing', () => {
        let state = cast(game({ Bolt: { manaCost: '{2}{R}' } }, { U: 1 }), 'Bolt');
        expect(zoneOfCard(state, 'Bolt')).toBe('stack');
        expect(state.mana).toEqual({ U: 1 });
        expect(state.log.at(-1)).toBe('Cast Bolt. Played without paying, missing {1}{R}.');
        state = cast(game({ Bear: { typeLine: 'Creature', manaCost: '{1}{G}' } }), 'Bear');
        expect(zoneOfCard(state, 'Bear')).toBe('battlefield');
        expect(state.log.at(-1)).toBe('Played Bear. Played without paying, missing {1}{G}.');
    });

    test('hybrid, two or a colour, Phyrexian, snow and {C}', () => {
        const paying = (manaCost, mana) => {
            const state = cast(game({ Spell: { manaCost }, Counter: { manaCost: '{U}' } }, mana), 'Spell');
            return [state.mana, state.log.at(-1)];
        };
        expect(paying('{W/U}', { W: 1, U: 1 }), 'keeps the blue').toEqual([{ U: 1 }, 'Cast Spell. Paid {W}.']);
        expect(paying('{2/W}', { W: 1, R: 2 })[0], 'the fewest').toEqual({ R: 2 });
        expect(paying('{2/W}', { R: 2 })[0]).toEqual({});
        expect(paying('{U/P}', { U: 1 })).toEqual([{}, 'Cast Spell. Paid {U}.']);
        expect(paying('{1}{U/P}', { R: 1 })).toEqual([{}, 'Cast Spell. Paid {R}. {U/P} left to pay with life.']);
        expect(paying('{S}', { R: 1 })[0]).toEqual({});
        expect(paying('{C}', { R: 1 })).toEqual([{ R: 1 }, 'Cast Spell. Played without paying, missing {C}.']);
        expect(paying('{1}{R} // {5}{U}', { R: 2 })[0], 'the front face').toEqual({});
        expect(paying('{0}', { R: 1 })).toEqual([{ R: 1 }, 'Cast Spell.']);
    });

    test('X is chosen up to the mana available, then the card is played as asked', () => {
        const blaze = { manaCost: '{X}{R}', typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'mill', count: 1 }] }] };
        const start = game({ Blaze: blaze, Other: { at: 'library' } }, { R: 2, U: 2 });
        const asked = cast(start, 'Blaze');
        const { pick } = pixiSandboxBar(pixiSandboxGameScene(asked));
        expect(zoneOfCard(asked, 'Blaze'), 'nothing moved yet').toBe('hand');
        expect(pick.title).toBe('Blaze: choose X');
        expect(pick.number).toEqual({ action: 'X = {count}', id: 'pick-x', maximum: 3, minimum: 0, start: 3 });
        expect(play(asked, { type: 'pickX', x: 4 }), 'no more than the pool').toBe(asked);
        const done = play(asked, pixiSandboxGameAction(asked, { kind: 'action', actionId: 'pick-x:2' }));
        expect(done.mana).toEqual({ R: 1 });
        expect(done.pending).toBeNull();
        expect(zoneOfCard(done, 'Blaze')).toBe('stack');
        expect(done.spellsThisTurn).toBe(1);
        expect(pixiSandboxGameOffers(done).map(offer => offer.label), 'offered as for any spell').toContain('Blaze: Mill 1');
        const cancelled = play(asked, pixiSandboxGameAction(asked, { kind: 'action', actionId: 'pick-stop' }));
        expect(cancelled.pending).toBeNull();
        expect(zoneOfCard(cancelled, 'Blaze')).toBe('hand');
        // "Play: Mill 1" from the hand asks too, then runs the ability, offered no more.
        const ran = play(start, { type: 'ability', id: idOf(start, 'Blaze'), ability: 0 }, { type: 'pickX', x: 3 });
        expect(ran.mana).toEqual({});
        expect(zoneOfCard(ran, 'Blaze')).toBe('graveyard');
        expect(ran.offers).toEqual([]);
        // Nothing left for X: no question.
        expect(cast(game({ Blaze: blaze }, { R: 1 }), 'Blaze').mana).toEqual({});
        expect(cast(game({ Blaze: blaze }), 'Blaze').log.at(-1)).toContain('missing {R}');
    });

    test('a Ruby Medallion in play takes one generic off red spells, two take two, never a colour nor below none', () => {
        const cards = {
            One: { ...ruby, at: 'battlefield' }, Storm: { manaCost: '{3}{R}' }, Bolt: { manaCost: '{R}' }, Think: { manaCost: '{1}{U}' },
        };
        const mana = { R: 2, U: 2 };
        const label = (state, name) => pixiSandboxGameCardMenu(state, state.cards[idOf(state, name)], 'hand').find(item => item.id === 'play').label;
        const one = game(cards, mana);
        expect(label(one, 'Storm')).toBe('Play for {2}{R}');
        expect(cast(one, 'Storm').log.at(-1)).toMatch(/Paid (\{.\}){3}\.$/u);
        expect(cast(one, 'Bolt').mana, 'the red symbol stays').toEqual({ R: 1, U: 2 });
        expect(label(one, 'Think'), 'a blue spell costs the same').toBe('Play for {1}{U}');
        const two = game({ ...cards, Two: { ...ruby, at: 'battlefield' } }, mana);
        expect(label(two, 'Storm')).toBe('Play for {1}{R}');
        expect(label(two, 'Bolt')).toBe('Play for {R}');
        // Out of play, it changes nothing.
        const left = play(two, { type: 'move', id: idOf(two, 'One'), to: 'graveyard' });
        expect(label(left, 'Storm')).toBe('Play for {2}{R}');
        // It comes off the generic mana of X too.
        const blaze = game({ One: { ...ruby, at: 'battlefield' }, Blaze: { manaCost: '{X}{R}' } }, { R: 2 });
        expect(cast(cast(blaze, 'Blaze'), 'Blaze', { x: 2 }).mana).toEqual({});
    });

    test('other conditions: types, colourless, the zone cast from, and an increase; one that cannot be read is dropped', () => {
        const label = (costChanges, spell, zone = 'hand') => {
            const state = game({ Source: { typeLine: 'Artifact', costChanges, at: 'battlefield' }, Spell: { manaCost: '{3}', ...spell, ...(zone === 'hand' ? {} : { zone }) } });
            return pixiSandboxGameCardMenu(state, state.cards[idOf(state, 'Spell')], zone).find(item => item.id === 'play').label;
        };
        const spells = [{ amount: -1, filter: { any: [{ types: ['Instant'] }, { types: ['Sorcery'] }] } }];
        expect(label(spells, {})).toBe('Play for {2}');
        expect(label(spells, { typeLine: 'Artifact' })).toBe('Play for {3}');
        const eldrazi = [{ amount: -2, colorless: true, filter: { subtypes: ['Eldrazi'] } }];
        expect(label(eldrazi, { typeLine: 'Creature — Eldrazi' })).toBe('Play for {1}');
        expect(label(eldrazi, { typeLine: 'Creature — Eldrazi', colors: ['R'] })).toBe('Play for {3}');
        const elsewhere = [{ amount: -1, notFrom: 'hand' }];
        expect(label(elsewhere, {})).toBe('Play for {3}');
        expect(label(elsewhere, { typeLine: 'Legendary Creature' }, 'command')).toBe('Play for {2}');
        expect(label([{ amount: 1, filter: { notTypes: ['Creature'] } }], {})).toBe('Play for {4}');
        expect(label([{ amount: -1, colors: ['Red'] }, { amount: -1, filter: { power: 2 } }, { amount: -1, from: 'moon' }, { amount: 'x' }], {})).toBe('Play for {3}');
    });

    test('only a card cast pays: not a land, a move, another zone, a token; the command zone and an exiled card to play do', () => {
        const mana = { R: 3 };
        const cards = { Land: { typeLine: 'Land', manaCost: '' }, Bear: { typeLine: 'Creature', manaCost: '{1}{R}' }, Grave: { typeLine: 'Creature', manaCost: '{R}', at: 'graveyard' } };
        const state = game({ ...cards, Boss: { typeLine: 'Legendary Creature', manaCost: '{2}{R}', zone: 'command' }, Far: { manaCost: '{R}', at: 'exile' } }, mana);
        expect(cast(state, 'Land').mana).toEqual(mana);
        expect(cast(state, 'Land').log.at(-1)).toBe('Played Land.');
        expect(play(state, { type: 'move', id: idOf(state, 'Bear'), to: 'battlefield' }).mana).toEqual(mana);
        expect(play(state, { type: 'copyToken', id: idOf(state, 'Bear') }).mana).toEqual(mana);
        expect(cast(state, 'Grave').mana).toEqual(mana);
        expect(cast(state, 'Far').mana, 'exiled, not to play').toEqual(mana);
        const far = idOf(state, 'Far');
        const allowed = { ...state, cards: { ...state.cards, [far]: { ...state.cards[far], playableUntil: state.turn } } };
        expect(cast(allowed, 'Far').mana).toEqual({ R: 2 });
        expect(cast(state, 'Boss').mana).toEqual({});
    });
});

describe('a permanent that shows the top card of the library', () => {
    const lookout = { name: 'Lookout', quantity: 10, typeLine: 'Artifact', showsLibraryTop: true };
    const library = state => pixiSandboxGameScene(state).players[0].zones.find(zone => zone.id === 'library');

    test('the top card shows while it is in play, follows the library, and can be played', () => {
        let state = play(createPixiSandboxGame({ ...deck, cards: [...deck.cards, lookout] }, 5), { type: 'keep' });
        const all = [...state.zones.hand, ...state.zones.library].filter(id => state.cards[id].name === 'Lookout');
        expect(library(state).topShown).toBe(false);
        state = play(state, { type: 'move', id: all[0], to: 'battlefield' }, { type: 'move', id: all[1], to: 'battlefield' });
        expect(library(state).topShown).toBe(true);

        const top = state.zones.library[0];
        const menu = pixiSandboxGameCardMenu(state, state.cards[top], 'library').map(item => item.id);
        expect(menu[0]).toBe('play');
        expect(menu).not.toContain('tutor');
        expect(pixiSandboxGameCardMenu(state, state.cards[state.zones.library[1]], 'library').map(item => item.id)).toContain('tutor');
        const played = play(state, { type: 'play', id: top });
        expect(played.zones.library).not.toContain(top);
        expect(library(played).cards[0].id).toBe(played.zones.library[0]);

        const one = play(state, { type: 'move', id: all[0], to: 'graveyard' });
        expect(library(one).topShown, 'the other one still shows it').toBe(true);
        expect(library(play(one, { type: 'move', id: all[1], to: 'hand' })).topShown).toBe(false);
        const empty = { ...state, zones: { ...state.zones, library: [] } };
        expect(library(empty).topShown).toBe(false);
    });
});
