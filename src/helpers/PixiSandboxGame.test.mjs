import { describe, expect, test } from 'vitest';
import {
    PIXI_SANDBOX_OPENING_HAND,
    createPixiSandboxGame,
    pixiSandboxGameAction,
    pixiSandboxGameCardMenu,
    pixiSandboxGameReduce,
    pixiSandboxGameScene,
    pixiSandboxGameZoneMenu,
    pixiSandboxEffectLabel,
    pixiSandboxGameActions,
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
        ]);
        expect(pixiSandboxGameZoneMenu(state, 'graveyard'), 'an empty pile has no menu').toEqual([]);
        expect(pixiSandboxGameZoneMenu(state, 'sideboard').map(item => item.label)).toEqual([
            'All to Hand', 'All to Graveyard', 'All to Exile', 'All to Library bottom', 'Shuffle all into the library',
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
        expect(library.order).toBe('top-first');
        expect(library.menu.map(item => item.id)).toContain('zone:library:graveyard');
        expect(player.zones.find(zone => zone.id === 'graveyard').menu).toEqual([]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'zone-action', actionId: 'zone:library:graveyard', count: 2 }));
        expect(state.zones.graveyard).toHaveLength(2);
    });

    test('a card\'s projected effects are one-click actions, through one table', () => {
        const effects = {
            name: 'Mill',
            cards: [
                { name: 'Island', quantity: 30, typeLine: 'Basic Land — Island' },
                { name: 'Tome Scour', quantity: 10, typeLine: 'Sorcery', effects: [{ op: 'mill', count: 5, who: 'target', when: 'resolve' }] },
                { name: 'Hedron Crab', quantity: 10, typeLine: 'Creature — Crab', effects: [
                    { op: 'mill', count: 3, who: 'target', when: 'activated' },
                    { op: 'draw', count: 99, who: 'self', when: 'enters' },
                    { op: 'mill', count: 2, who: 'opponent', when: 'enters' },
                    { op: 'shuffle', count: 1, who: 'self', when: 'resolve' },
                    { op: 'mill', count: 'X', who: 'self', when: 'resolve' },
                ] },
                { name: 'Bowmasters', quantity: 10, typeLine: 'Creature — Orc', effects: [{ op: 'token', count: 2, token: 'Orc Army', who: 'self', when: 'enters' }] },
            ],
            tokens: [{ name: 'Orc Army', typeLine: 'Token Creature — Orc Army', imageUrl: 'https://img/orc.jpg', power: '0', toughness: '0' }],
        };
        let state = play(createPixiSandboxGame(effects, 2), { type: 'keep' });
        const crab = Object.values(state.cards).find(entry => entry.name === 'Hedron Crab');
        expect(crab.effects, 'no opponent in a sandbox; unknown ops and counts dropped; 60 at most')
            .toEqual([{ op: 'mill', count: 3, when: 'activated' }, { op: 'draw', count: 60, when: 'enters' }]);
        expect(pixiSandboxEffectLabel({ op: 'token', count: 2, token: 'Orc Army' })).toBe('Create 2 Orc Army');

        // A spell: cast, its effect suggested on the bar, one click mills.
        const scour = Object.values(state.cards).find(entry => entry.name === 'Tome Scour').id;
        state = play(state, { type: 'move', id: scour, to: 'hand' }, { type: 'play', id: scour });
        expect(state.zones.stack).toEqual([scour]);
        const bar = pixiSandboxGameActions(state);
        expect(bar.slice(0, 2).map(action => [action.id, action.label])).toEqual([
            [`suggest:${scour}:0`, 'Tome Scour: Mill 5'], ['dismiss', 'Dismiss'],
        ]);
        expect(pixiSandboxGameCardMenu(state, state.cards[scour], 'stack')[0]).toEqual({ id: 'effect:0', label: 'Mill 5', primary: true });
        const top = state.zones.library.slice(0, 5);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: `suggest:${scour}:0` }));
        expect(state.zones.graveyard).toEqual(top);
        expect(state.suggestions, 'used').toEqual([]);
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: `suggest:${scour}:0` }), 'gone').toBeNull();

        // A permanent: its "enters" effect is suggested, never run by itself; the activated one is in its menu.
        const bowmasters = Object.values(state.cards).find(entry => entry.name === 'Bowmasters').id;
        state = play(state, { type: 'move', id: bowmasters, to: 'battlefield' });
        expect(state.zones.battlefield).toEqual([bowmasters]);
        expect(state.suggestions).toEqual([{ cardId: bowmasters, index: 0 }]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'card-action', actionId: 'effect:0', cardId: bowmasters }));
        const armies = state.zones.battlefield.filter(id => state.cards[id].name === 'Orc Army');
        expect(armies).toHaveLength(2);
        expect(state.cards[armies[0]].imageUrl, 'the deck\'s printing').toBe('https://img/orc.jpg');
        expect(state.log.at(-1)).toBe('Created a token: 2 × Orc Army.');
        const crabId = crab.id;
        state = play(state, { type: 'move', id: crabId, to: 'battlefield' });
        expect(pixiSandboxGameCardMenu(state, state.cards[crabId], 'battlefield').slice(0, 2).map(item => item.label)).toEqual(['Mill 3', 'Draw 60']);
        expect(state.suggestions.map(entry => entry.cardId)).toEqual([crabId]);
        state = play(state, pixiSandboxGameAction(state, { kind: 'action', actionId: 'dismiss' }));
        expect(state.suggestions).toEqual([]);
        state = play(state, { type: 'move', id: crabId, to: 'hand' }, { type: 'move', id: crabId, to: 'battlefield' }, { type: 'nextTurn' });
        expect(state.suggestions, 'a new turn clears them').toEqual([]);
    });
});
