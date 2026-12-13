import { describe, expect, test } from 'vitest';
import {
    PIXI_TABLE_LAYERS,
    pixiStackShowcase,
    pixiEvaluation,
    pixiHandZoneCastables,
    pixiScoreboard,
    pixiSpectatorEvents,
    pixiSpectatorHandRow,
    pixiSpectatorLayout,
    pixiTableLayers,
    pixiViewMode,
} from './PixiTableModes.mjs';
import { pixiBoardProjection } from './PixiTableLayout.mjs';

describe('view modes and layers', () => {
    test('player is the default view mode', () => {
        expect(pixiViewMode(null)).toBe('player');
        expect(pixiViewMode({})).toBe('player');
        expect(pixiViewMode({ viewMode: 'nonsense' })).toBe('player');
        expect(pixiViewMode({ viewMode: 'spectator' })).toBe('spectator');
    });

    test('both modes describe the same set of overlay layers', () => {
        expect(Object.keys(pixiTableLayers('player')).sort()).toEqual([...PIXI_TABLE_LAYERS].sort());
        expect(Object.keys(pixiTableLayers('spectator')).sort()).toEqual([...PIXI_TABLE_LAYERS].sort());
    });

    test('player mode has the actions, plates and hand fan; spectator the broadcast layers', () => {
        const player = pixiTableLayers('player');
        expect(player).toMatchObject({ actions: true, plates: true, handFan: true, prompt: true, scoreboard: false, cinematic: false });
        const spectator = pixiTableLayers('spectator');
        expect(spectator).toMatchObject({ actions: false, plates: false, handFan: false, scoreboard: true, evaluation: true, cinematic: true, handsVisible: true, commentator: true });
    });

    test('a spectated multiplayer table keeps the seat plates instead of the duel scoreboard', () => {
        expect(pixiTableLayers('spectator', { playerCount: 4 })).toMatchObject({ scoreboard: false, evaluation: false, plates: true });
    });

    test('host overrides switch known layers only, and never show the evaluation to a player', () => {
        const spectator = pixiTableLayers('spectator', { overrides: { handsVisible: false, letterbox: true, bogus: true, cinematic: 'yes' } });
        expect(spectator.handsVisible).toBe(false);
        expect(spectator.letterbox).toBe(true);
        expect(spectator.cinematic).toBe(true);
        expect(spectator).not.toHaveProperty('bogus');
        expect(pixiTableLayers('player', { overrides: { evaluation: true } }).evaluation).toBe(false);
    });
});

describe('evaluation bar', () => {
    const layers = pixiTableLayers('spectator');
    test('shows the host value for seat A', () => {
        const value = pixiEvaluation({ evaluation: 0.54 }, layers);
        expect(value).toMatchObject({ a: 0.54, aPercent: 54, bPercent: 46 });
        expect(value.b).toBeCloseTo(0.46);
    });
    test('is hidden without a value, outside the layer, or in player mode', () => {
        expect(pixiEvaluation({}, layers)).toBeNull();
        expect(pixiEvaluation({ evaluation: null }, layers)).toBeNull();
        expect(pixiEvaluation({ evaluation: 'x' }, layers)).toBeNull();
        expect(pixiEvaluation({ evaluation: 0.5 }, pixiTableLayers('player'))).toBeNull();
    });
    test('clamps out-of-range host values', () => {
        expect(pixiEvaluation({ evaluation: 1.4 }, layers).aPercent).toBe(100);
    });
});

describe('scoreboard', () => {
    const scene = {
        players: [
            { id: 'b', name: 'Bêta', life: 18, matchWins: 0, deckName: 'Boros Humains', rating: 1795 },
            { id: 'a', name: 'Alpha', life: 25, local: true, active: true, matchWins: 1, subtitle: 'Izzet Prowess · ELO 1840' },
        ],
        turn: { number: 5 },
    };
    test('seat A is the local seat, with name, deck line, life bar and pips', () => {
        const board = pixiScoreboard(scene, { winsNeeded: 2, avatarUrl: player => `art:${player.id}` });
        expect(board.turn).toBe(5);
        expect(board.a).toMatchObject({ id: 'a', name: 'Alpha', life: 25, lifeRatio: 1, active: true, pips: [true, false], subtitle: 'Izzet Prowess · ELO 1840', avatarUrl: 'art:a' });
        expect(board.b).toMatchObject({ id: 'b', life: 18, lifeRatio: 0.9, active: false, pips: [false, false], subtitle: 'Boros Humains · ELO 1795' });
    });
    test('uses the host starting life for the bar', () => {
        const board = pixiScoreboard({ players: [{ id: 'a', life: 30, startingLife: 40, local: true }] });
        expect(board.a.lifeRatio).toBe(0.75);
        expect(board.b).toBeNull();
    });
});

describe('spectator layout', () => {
    const layout = pixiSpectatorLayout({ width: 1600, height: 900 });
    test('gives both boards the same card sizes and keeps them apart', () => {
        const a = layout.local.board;
        const b = layout.opponents[0].board;
        expect(a.creatureHeight).toBe(b.creatureHeight);
        expect(a.landHeight).toBe(b.landHeight);
        expect(b.y1).toBeLessThan(a.y0);
        expect(b.y0).toBeGreaterThan(layout.evaluation.top);
    });
    test('both boards lean away from the viewer', () => {
        for (const board of [layout.local.board, layout.opponents[0].board]) {
            const project = pixiBoardProjection(board.projection);
            expect(project(800, board.y0).scale).toBeLessThan(project(800, board.y1).scale);
        }
    });
    test('anchors attack arrows on the scoreboard portraits', () => {
        expect(layout.local.avatar.x).toBeLessThan(800);
        expect(layout.opponents[0].avatar.x).toBeGreaterThan(800);
        expect(layout.local.avatar.y).toBe(layout.opponents[0].avatar.y);
    });
    test('cinema mode moves the scoreboard and its anchors below the letterbox', () => {
        const cinema = pixiSpectatorLayout({ width: 1600, height: 900, letterbox: true });
        expect(cinema.scoreboard.top).toBeCloseTo(layout.scoreboard.top + 46.8);
        expect(cinema.local.avatar.y).toBeCloseTo(layout.local.avatar.y + 46.8);
        expect(cinema.local.board.y0).toBe(layout.local.board.y0);
    });
    test('clamps the boards left of an open drawer', () => {
        const narrow = pixiSpectatorLayout({ width: 1600, height: 900, drawerWidth: 340 });
        expect(narrow.local.board.x1).toBeLessThanOrEqual(1600 - 340 - 16);
    });
    test('lays a face-up hand as an overlapping row', () => {
        const row = pixiSpectatorHandRow({ count: 3, x: 10, bottom: 500, cardWidth: 60, step: 40 });
        expect(row.map(slot => slot.x)).toEqual([40, 80, 120]);
        expect(row[0].y).toBeCloseTo(500 - (60 * 88 / 63) / 2);
    });
});

describe('cards castable from a graveyard or exile', () => {
    const cast = (id, kind = 'castSpell', extra = {}) => ({
        actionable: true,
        id,
        name: id,
        raw: { actionState: { actionable: true, options: [{ kind, label: `Cast ${id}` }] } },
        ...extra,
    });
    const players = [
        {
            id: 'me',
            local: true,
            zones: [
                { id: 'graveyard', cards: [cast('flashback'), cast('unearth', 'activateAbility'), { id: 'dead', name: 'dead' }] },
                { id: 'exile', cards: [cast('foretold', 'castSpell', { faceDown: true }), cast('adventure')] },
                { id: 'library', cards: [cast('top')] },
            ],
        },
        { id: 'opp', zones: [{ id: 'exile', cards: [cast('ragavan-loot', 'playLand')] }] },
    ];
    test('picks only cards the engine offers a cast or play action for, graveyard first', () => {
        expect(pixiHandZoneCastables(players).map(entry => [entry.card.id, entry.zone, entry.player.id])).toEqual([
            ['flashback', 'graveyard', 'me'],
            ['adventure', 'exile', 'me'],
            ['ragavan-loot', 'exile', 'opp'],
        ]);
    });
    test('ignores cards the engine does not mark actionable', () => {
        const inert = [{ id: 'me', zones: [{ id: 'graveyard', cards: [cast('x', 'castSpell', { actionable: false })] }] }];
        expect(pixiHandZoneCastables(inert)).toEqual([]);
    });
});

describe('spectator events', () => {
    const base = () => ({
        combat: [],
        players: [
            { id: 'a', name: 'Alpha', life: 20, local: true, battlefield: [{ id: 'drc', name: 'DRC', raw: { currentPower: 1, currentToughness: 1 } }, { id: 'construct', name: 'Construct' }], zones: [{ id: 'exile', cards: [] }] },
            { id: 'b', name: 'Bêta', life: 18, battlefield: [], zones: [{ id: 'exile', cards: [] }] },
        ],
        stack: [],
    });

    test('the first scene has no events', () => {
        expect(pixiSpectatorEvents(null, base())).toMatchObject({ spotlight: null, caption: null, lifeDeltas: [] });
    });

    test('spotlights the spell that just went on the stack, with its target', () => {
        const next = base();
        next.stack = [{ id: 's1', name: 'Swords to Plowshares', type: 'spell', imageUrl: 'swords.jpg', raw: { controllerKey: 'b' }, targets: [{ cardId: 'construct' }] }];
        const events = pixiSpectatorEvents(base(), next);
        expect(events.spotlight).toMatchObject({ id: 's1', kind: 'spell', side: 'b', imageUrl: 'swords.jpg', target: { cardId: 'construct', name: 'Construct' } });
        expect(events.caption).toEqual({ side: 'b', tag: 'SORT', text: 'Bêta lance Swords to Plowshares sur Construct' });
        expect(events.actingPlayerId).toBe('b');
    });

    test('does not spotlight a stack object already shown', () => {
        const previous = base();
        previous.stack = [{ id: 's1', name: 'Bolt', type: 'spell' }];
        const next = base();
        next.stack = [{ id: 's1', name: 'Bolt', type: 'spell' }];
        expect(pixiSpectatorEvents(previous, next).spotlight).toBeNull();
    });

    test('captions new attackers', () => {
        const next = base();
        next.combat = [{ kind: 'attack', sourceCardId: 'drc', targetPlayerId: 'b' }, { kind: 'attack', sourceCardId: 'construct', targetPlayerId: 'b' }];
        const events = pixiSpectatorEvents(base(), next);
        expect(events.attack).toEqual({ attackerCount: 2, playerId: 'a', side: 'a', targetPlayerIds: ['b'] });
        expect(events.caption.text).toBe('Alpha attaque avec 2 créatures');
    });

    test('reports life and P/T changes and exiled permanents', () => {
        const next = base();
        next.players[1].life = 15;
        next.players[0].battlefield[0] = { id: 'drc', name: 'DRC', raw: { currentPower: 3, currentToughness: 3 } };
        next.players[0].battlefield.splice(1, 1);
        next.players[0].zones[0].cards = [{ id: 'construct', name: 'Construct' }];
        const events = pixiSpectatorEvents(base(), next);
        expect(events.lifeDeltas).toEqual([{ delta: -3, playerId: 'b', side: 'b' }]);
        expect(events.statDeltas).toEqual([{ cardId: 'drc', power: 2, toughness: 2 }]);
        expect(events.exiled).toEqual([{ cardId: 'construct', name: 'Construct' }]);
        expect(events.caption).toEqual({ side: 'b', tag: 'DÉGÂTS', text: 'Bêta perd 3' });
    });
});

describe('stack showcase', () => {
    test('shows the top object large and the next ones small, counting the rest', () => {
        const items = ['e', 'd', 'c', 'b', 'a', 'z'].map(id => ({ id }));
        const showcase = pixiStackShowcase(items, { maxBelow: 3 });
        expect(showcase.top).toEqual({ id: 'e' });
        expect(showcase.below.map(item => item.id)).toEqual(['d', 'c', 'b']);
        expect(showcase.hidden).toBe(2);
        expect(pixiStackShowcase([])).toEqual({ below: [], hidden: 0, top: null });
        expect(pixiStackShowcase([{ id: 'x' }])).toEqual({ below: [], hidden: 0, top: { id: 'x' } });
    });

    test('is a player-mode layer; the spectator spotlight replaces it', () => {
        expect(pixiTableLayers('player').stackCard).toBe(true);
        expect(pixiTableLayers('spectator').stackCard).toBe(false);
    });
});
