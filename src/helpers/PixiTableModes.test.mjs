import { describe, expect, test } from 'vitest';
import {
    PIXI_TABLE_LAYERS,
    pixiStackShowcase,
    pixiAttackLean,
    pixiEvaluation,
    pixiHandZoneLifts,
    pixiHandZoneCastables,
    pixiScoreboard,
    PIXI_CINEMA_STACK_LIMIT,
    PIXI_SEAT_COLORS,
    pixiSeatBoards,
    pixiSeatColors,
    pixiSideboardInterlude,
    pixiSpectatorEvents,
    pixiEliminationTurns,
    pixiPlayerEliminated,
    pixiSpectatorHandRow,
    pixiSpectatorLayout,
    pixiSpectatorMultiLayout,
    pixiStackItemName,
    pixiStackKindLabel,
    pixiShortPlayerName,
    pixiTableLayers,
    pixiThreatPlayerId,
    pixiTurnRing,
    pixiViewMode,
    pixiPlayerStanding,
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
        expect(spectator).toMatchObject({ actions: false, plates: true, handFan: false, scoreboard: true, evaluation: true, cinematic: true, handsVisible: true, commentator: true });
    });

    test('a spectated multiplayer table keeps the seat plates instead of the duel scoreboard', () => {
        expect(pixiTableLayers('spectator', { playerCount: 4 })).toMatchObject({ scoreboard: false, evaluation: false, plates: true });
    });

    test('the portrait spectator table drops plates, hands, drawer and prompt whatever the host asks', () => {
        const portrait = pixiTableLayers('spectator', { overrides: { plates: true, story: true, handsVisible: true }, portrait: true });
        expect(portrait).toMatchObject({
            drawer: false, handsVisible: false, matchContext: false, plates: false, prompt: false, story: false,
            scoreboard: true, evaluation: true, stackCard: true, cinematic: true,
        });
        expect(pixiTableLayers('spectator', { playerCount: 4, portrait: true })).toMatchObject({ plates: false, scoreboard: false });
        // A player's own table never switches to the broadcast portrait.
        expect(pixiTableLayers('player', { portrait: true })).toMatchObject({ plates: true, handFan: true, drawer: true });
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
    test('seats each portrait beside its own board, where attacks aim', () => {
        const local = layout.local;
        const opponent = layout.opponents[0];
        expect(local.avatar.y).toBeGreaterThan(layout.middleY);
        expect(local.avatar.y).toBeGreaterThan(local.board.y1);
        expect(opponent.avatar.y).toBeLessThan(layout.middleY);
        expect(opponent.avatar.y).toBeLessThan(opponent.board.y0);
        // Left of the boards, clear of the cast rail on the right.
        for (const avatar of [local.avatar, opponent.avatar]) {
            expect(avatar.x + avatar.radius).toBeLessThan(local.board.x0);
        }
    });
    test('keeps the face-up hands beside the plates, off the boards', () => {
        const localTop = layout.local.hand.bottom - layout.local.hand.cardWidth * 88 / 63;
        expect(localTop).toBeGreaterThan(layout.local.board.y1);
        expect(layout.opponents[0].hand.bottom).toBeLessThan(layout.opponents[0].board.y0 + 10);
        expect(layout.local.hand.x).toBeGreaterThan(layout.local.avatar.x + layout.local.avatar.radius);
    });
    test('keeps face-up hand cards at least 80 px tall on a small embedded table (QA F-05)', () => {
        const small = pixiSpectatorLayout({ width: 1280, height: 620 });
        for (const hand of [small.local.hand, small.opponents[0].hand]) {
            expect(hand.cardWidth * 88 / 63).toBeGreaterThanOrEqual(80);
        }
        const localTop = small.local.hand.bottom - small.local.hand.cardWidth * 88 / 63;
        expect(localTop).toBeGreaterThan(small.local.board.y1);
    });
    test('keeps the reserved top band free above seat B\'s board, at 1080p and 720p', () => {
        for (const [width, height] of [[1920, 1080], [1280, 720]]) {
            const plain = pixiSpectatorLayout({ width, height });
            const reserve = 0.07 * height;
            const kept = pixiSpectatorLayout({ width, height, topReserve: reserve });
            const opponent = kept.opponents[0].board;
            expect(opponent.y0).toBeCloseTo(plain.opponents[0].board.y0 + reserve, 5);
            // Both boards shrink alike and keep the middle gap.
            expect(kept.local.board.creatureHeight).toBeCloseTo(opponent.creatureHeight, 5);
            expect(opponent.y1).toBeCloseTo(plain.opponents[0].board.y1, 5);
            expect(kept.local.board.y0).toBeCloseTo(plain.local.board.y0, 5);
        }
    });
    test('cinema mode moves the scoreboard and the portraits inside the letterbox', () => {
        const cinema = pixiSpectatorLayout({ width: 1600, height: 900, letterbox: true });
        expect(cinema.scoreboard.top).toBeCloseTo(layout.scoreboard.top + 49.5);
        expect(cinema.local.avatar.y).toBeCloseTo(layout.local.avatar.y - 49.5);
        expect(cinema.opponents[0].avatar.y).toBeCloseTo(layout.opponents[0].avatar.y + 49.5);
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
            { id: 'b', name: 'Bêta', life: 18, battlefield: [{ id: 'bear', name: 'Bear' }], zones: [{ id: 'exile', cards: [] }] },
        ],
        stack: [],
    });
    const swords = { id: 's1', name: 'Swords to Plowshares', type: 'spell', imageUrl: 'swords.jpg', raw: { controllerKey: 'b' }, targets: [{ cardId: 'construct' }] };

    test('the first scene has no events', () => {
        expect(pixiSpectatorEvents(null, base())).toMatchObject({ stackCast: null, snaps: [], caption: null, lifeDeltas: [] });
    });

    test('a cast is a centre beat: the card, its caster and its target', () => {
        const next = base();
        next.stack = [swords];
        const events = pixiSpectatorEvents(base(), next);
        expect(events.stackCast.cards).toEqual([expect.objectContaining({
            caster: { id: 'b', name: 'Bêta' }, id: 's1', imageUrl: 'swords.jpg', isNew: true, kind: 'spell', side: 'b',
            target: { cardId: 'construct', imageUrl: '', name: 'Construct' },
        })]);
        expect(events.snaps).toEqual([]);
        expect(events.caption).toEqual({ playerId: 'b', side: 'b', tag: 'SORT', text: 'Bêta lance Swords to Plowshares sur Construct' });
        expect(events.actingPlayerId).toBe('b');
    });

    test('a deeper stack shows every card together, each with its own caster', () => {
        const previous = base();
        previous.stack = [swords];
        const next = base();
        next.stack = [swords, { id: 's2', name: 'Force of Will', type: 'spell', controllerId: 'a' }];
        const cast = pixiSpectatorEvents(previous, next).stackCast;
        expect(cast.cards.map(card => [card.id, card.caster.name, card.isNew])).toEqual([['s1', 'Bêta', false], ['s2', 'Alpha', true]]);
        expect(cast.newIds).toEqual(['s2']);

        const deep = base();
        deep.stack = Array.from({ length: 7 }, (_, index) => ({ id: `x${index}`, name: `X${index}`, controllerId: 'a' }));
        const deepCast = pixiSpectatorEvents(base(), deep).stackCast;
        expect(deepCast.cards).toHaveLength(PIXI_CINEMA_STACK_LIMIT);
        expect(deepCast.cards.at(-1).id).toBe('x6');
        expect(deepCast.hidden).toBe(2);
    });

    test('a stack object already shown is not cast again', () => {
        const previous = base();
        previous.stack = [{ id: 's1', name: 'Bolt', type: 'spell' }];
        const next = base();
        next.stack = [{ id: 's1', name: 'Bolt', type: 'spell' }];
        expect(pixiSpectatorEvents(previous, next).stackCast).toBeNull();
    });

    test('attack declarations make no beat at all', () => {
        const next = base();
        next.combat = [{ kind: 'attack', sourceCardId: 'drc', targetPlayerId: 'b' }, { kind: 'attack', sourceCardId: 'construct', targetPlayerId: 'b' }];
        const events = pixiSpectatorEvents(base(), next);
        expect(events).toMatchObject({ actingPlayerId: null, caption: null, snaps: [], stackCast: null });
    });

    test('an unblocked attacker that connects snaps onto the hit player, whose life drops', () => {
        const previous = base();
        previous.combat = [{ kind: 'attack', sourceCardId: 'drc', targetPlayerId: 'b' }];
        const next = base();
        next.combat = previous.combat;
        next.players[1].life = 15;
        const events = pixiSpectatorEvents(previous, next);
        expect(events.snaps).toEqual([{ destroyedIds: [], kind: 'hit', sourceCardId: 'drc', targetPlayerId: 'b' }]);
        expect(events.lifeDeltas).toEqual([{ delta: -3, from: 18, playerId: 'b', side: 'b', to: 15 }]);
        expect(events.caption).toEqual({ playerId: 'b', side: 'b', tag: 'DÉGÂTS', text: 'Bêta perd 3' });
        expect(events.stackCast).toBeNull();
    });

    test('a blocked attacker clashes with its blocker; the dead one is destroyed', () => {
        const previous = base();
        previous.combat = [
            { kind: 'attack', sourceCardId: 'drc', targetPlayerId: 'b' },
            { kind: 'block', sourceCardId: 'bear', targetCardId: 'drc' },
        ];
        const next = base();
        next.players[0].battlefield = next.players[0].battlefield.filter(card => card.id !== 'drc');
        next.players[1].battlefield = [{ id: 'bear', name: 'Bear', raw: { state: { damageMarked: 1 } } }];
        const events = pixiSpectatorEvents(previous, next);
        expect(events.snaps).toEqual([{ destroyedIds: ['drc'], kind: 'clash', sourceCardId: 'drc', targetCardId: 'bear' }]);
        // Nothing fought yet: a block alone is not an outcome.
        const declared = base();
        declared.combat = previous.combat;
        expect(pixiSpectatorEvents(previous, declared).snaps).toEqual([]);
    });

    test('a resolved spell with an engine target snaps onto it', () => {
        const previous = base();
        previous.stack = [swords];
        const next = base();
        next.players[0].battlefield = next.players[0].battlefield.filter(card => card.id !== 'construct');
        next.players[0].zones[0].cards = [{ id: 'construct', name: 'Construct' }];
        const events = pixiSpectatorEvents(previous, next);
        expect(events.snaps).toEqual([{ destroyedIds: ['construct'], kind: 'spell', sourceImageUrl: 'swords.jpg', sourceName: 'Swords to Plowshares', targetCardId: 'construct' }]);
        expect(events.exiled).toEqual([{ cardId: 'construct', name: 'Construct' }]);
        expect(events.stackCast).toBeNull();
    });

    test('still reports P/T changes', () => {
        const next = base();
        next.players[0].battlefield[0] = { id: 'drc', name: 'DRC', raw: { currentPower: 3, currentToughness: 3 } };
        expect(pixiSpectatorEvents(base(), next).statDeltas).toEqual([{ cardId: 'drc', power: 2, toughness: 2 }]);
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

    test('decklists and the story rail are spectator layers; player mode never shows decklists', () => {
        expect(pixiTableLayers('spectator')).toEqual(expect.objectContaining({ matchContext: true, story: true }));
        expect(pixiTableLayers('player', { overrides: { matchContext: true } }).matchContext).toBe(false);
        expect(pixiTableLayers('player').story).toBe(false);
    });
});

describe('seat colours', () => {
    const board = (side, y0) => ({
        creatureHeight: 100, gap: 10, landHeight: 60, side, x0: 100, x1: 900, y0, y1: y0 + 170,
        projection: { hingeY: side === 'local' ? y0 : y0 + 170, originX: 500, perspective: 1500, tiltDeg: 10 },
    });

    test('a duel colours each board like its scoreboard side', () => {
        const players = [{ id: 'opp', name: 'Naya Energy Pilot' }, { id: 'me', local: true, name: 'Legacy pilot' }];
        const scoreboard = pixiScoreboard({ players });
        const colors = pixiSeatColors(players);
        expect(colors.get(scoreboard.a.id)).toEqual({ color: PIXI_SEAT_COLORS.a, glyph: '◆', key: 'a' });
        expect(colors.get(scoreboard.b.id)).toEqual({ color: PIXI_SEAT_COLORS.b, glyph: '●', key: 'b' });
        const seats = pixiSeatBoards([
            { board: board('local', 500), player: players[1] },
            { board: board('opponent', 200), player: players[0] },
        ], players);
        expect(seats.map(seat => [seat.player.id, seat.tag.key, seat.tag.color, seat.tag.glyph])).toEqual([
            ['me', 'a', '#f5a623', '◆'],
            ['opp', 'b', '#56b4e9', '●'],
        ]);
        // Tags sit at the outer edge: below the middle for the bottom board, above it for the other.
        expect(seats[0].tag.y).toBeGreaterThan(seats[1].tag.y);
        expect(seats[0].tag).toMatchObject({ name: 'Legacy pilot', side: 'local' });
    });

    test('four players get four distinct seat colours, the local seat first', () => {
        const players = ['p1', 'p2', 'p3', 'p4'].map((id, index) => ({ id, local: index === 2, name: id }));
        const colors = pixiSeatColors(players);
        expect([...colors.entries()].map(([id, seat]) => [id, seat.key])).toEqual([['p3', 'a'], ['p1', 'b'], ['p2', 'c'], ['p4', 'd']]);
        expect(new Set([...colors.values()].map(seat => seat.color)).size).toBe(4);
        expect(pixiSeatBoards([{ board: board('opponent', 100), player: { id: 'ghost' } }], players)[0].tag).toBeNull();
    });
});

describe('sideboard interlude', () => {
    const players = [
        { id: 'b', name: 'Bêta' },
        { id: 'a', name: 'Alpha', local: true },
    ];
    const heat = { count: 2, imageUrl: 'heat.jpg', name: 'Unholy Heat' };
    const push = { count: 2, imageUrl: 'push.jpg', name: 'Fatal Push' };
    const scene = sideboardChanges => ({ match: { gameNumber: 1, sideboardChanges, winsNeeded: 2 }, players });

    test('between games each reported player gets their swap, the spectated seat first', () => {
        const changes = [
            { fromGame: 1, in: [heat], out: [push], playerId: 'b', toGame: 2 },
            { fromGame: 1, in: [], out: [], playerId: 'a', toGame: 2 },
        ];
        const interlude = pixiSideboardInterlude(scene(undefined), scene(changes));
        expect(interlude).toMatchObject({ fromGame: 1, toGame: 2 });
        expect(interlude.players.map(entry => [entry.playerId, entry.side, entry.unchanged])).toEqual([['a', 'a', true], ['b', 'b', false]]);
        expect(interlude.players[1]).toMatchObject({ in: [heat], name: 'Bêta', out: [push] });
    });

    test('nothing without the field, on the first scene, or once a transition was shown', () => {
        const changes = [{ fromGame: 1, in: [heat], out: [push], playerId: 'b', toGame: 2 }];
        expect(pixiSideboardInterlude(scene(undefined), scene(undefined))).toBeNull();
        expect(pixiSideboardInterlude(null, scene(changes))).toBeNull();
        expect(pixiSideboardInterlude(scene(changes), scene(changes))).toBeNull();
        const later = [...changes, { fromGame: 2, in: [], out: [], playerId: 'b', toGame: 3 }];
        expect(pixiSideboardInterlude(scene(changes), scene(later))).toMatchObject({ fromGame: 2, toGame: 3 });
    });
});

describe('pixiAttackLean', () => {
    test('leans an attacker toward its target, wherever that is', () => {
        // The top player's creature attacking the bottom portrait goes down.
        const down = pixiAttackLean({ x: 800, y: 300 }, { x: 60, y: 840 }, 1, 20);
        expect(down.y).toBeGreaterThan(0);
        expect(down.x).toBeLessThan(0);
        expect(Math.hypot(down.x, down.y)).toBeCloseTo(20);
        // A bottom creature attacking the seat on the right goes right.
        const right = pixiAttackLean({ x: 800, y: 600 }, { x: 1500, y: 600 }, -1, 20);
        expect(right).toEqual({ x: 20, y: 0 });
    });
    test('falls back to the table middle without a target', () => {
        expect(pixiAttackLean({ x: 1, y: 1 }, null, -1, 12)).toEqual({ x: 0, y: -12 });
        expect(pixiAttackLean({ x: 1, y: 1 }, { x: 1, y: 1 }, 1, 12)).toEqual({ x: 0, y: 12 });
    });
});

describe('spectated table of three or four players', () => {
    const four = [{ id: 'b' }, { id: 'a', local: true }, { id: 'c' }, { id: 'd' }];
    const overlaps = (r, q) => r.x0 < q.x1 && q.x0 < r.x1 && r.y0 < q.y1 && q.y0 < r.y1;

    test('gives four players equal quadrants, clockwise in turn order', () => {
        const layout = pixiSpectatorMultiLayout({ width: 1920, height: 1080, players: four, drawerWidth: 340 });
        expect(layout.multi).toBe(true);
        expect(layout.seats.map(seat => [seat.playerId, seat.slot])).toEqual([['b', 'tl'], ['a', 'tr'], ['c', 'br'], ['d', 'bl']]);
        const sizes = layout.seats.map(({ rect }) => [Math.round(rect.x1 - rect.x0), Math.round(rect.y1 - rect.y0)]);
        expect(new Set(sizes.map(String)).size).toBe(1);
        for (const [index, seat] of layout.seats.entries()) {
            for (const other of layout.seats.slice(index + 1)) expect(overlaps(seat.rect, other.rect)).toBe(false);
            expect(seat.rect.x1).toBeLessThanOrEqual(1920 - 340);
        }
        // pixiTableLayout's shape: the local seat, then the others in order.
        expect(layout.local.playerId).toBe('a');
        expect(layout.opponents.map(seat => seat.playerId)).toEqual(['b', 'c', 'd']);
    });

    test('keeps creatures at least 96 px tall on small tables', () => {
        for (const [width, height] of [[1920, 1080], [1280, 720], [1100, 620]]) {
            const layout = pixiSpectatorMultiLayout({ width, height, players: four });
            for (const seat of layout.seats) expect(seat.board.creatureHeight).toBeGreaterThanOrEqual(96);
        }
    });

    test('keeps each board, hand and plate inside its quadrant, creatures toward the middle', () => {
        for (const [width, height] of [[1920, 1080], [1600, 900], [1280, 720]]) {
            const layout = pixiSpectatorMultiLayout({ width, height, players: four, drawerWidth: Math.min(width * 0.22, 340) });
            for (const seat of layout.seats) {
                const { board, hand, plate, rect } = seat;
                const upper = seat.slot.startsWith('t');
                expect(board.x0).toBeGreaterThanOrEqual(rect.x0);
                expect(board.x1).toBeLessThanOrEqual(rect.x1);
                expect(board.y0).toBeGreaterThanOrEqual(rect.y0);
                expect(board.y1).toBeLessThanOrEqual(rect.y1);
                expect(board.side).toBe(upper ? 'opponent' : 'local');
                const handTop = hand.bottom - hand.cardWidth * 88 / 63;
                expect(handTop).toBeGreaterThanOrEqual(rect.y0);
                expect(hand.bottom).toBeLessThanOrEqual(rect.y1);
                // The hand row sits on the outer edge, clear of the board.
                if (upper) expect(hand.bottom).toBeLessThan(board.y0);
                else expect(handTop).toBeGreaterThan(board.y1);
                // The plate column is beside the board, not over it.
                expect(plate.x + plate.width <= board.x0 + 0.01 || plate.x >= board.x1 - 0.01).toBe(true);
                // The board stops short of the centre ring.
                const near = upper ? board.y1 : board.y0;
                expect(Math.abs(near - layout.ring.y)).toBeGreaterThan(layout.ring.radius * 0.75);
            }
        }
    });

    test('creatures stay legible: at least 11 % of the height at 1080p and 900p', () => {
        for (const [width, height] of [[1920, 1080], [1600, 900]]) {
            const layout = pixiSpectatorMultiLayout({ width, height, players: four, drawerWidth: 340 });
            for (const seat of layout.seats) {
                expect(seat.board.creatureHeight).toBeGreaterThanOrEqual(height * 0.11);
                expect(seat.board.landHeight).toBeCloseTo(seat.board.creatureHeight * 0.62);
                expect(seat.hand.cardWidth * 88 / 63).toBeGreaterThanOrEqual(height * 0.09);
            }
        }
    });

    test('three players: two quadrants on top, one wide board below the ring', () => {
        const three = [{ id: 'a', local: true }, { id: 'b' }, { id: 'c' }];
        const layout = pixiSpectatorMultiLayout({ width: 1600, height: 900, players: three });
        expect(layout.seats.map(seat => seat.slot)).toEqual(['tl', 'tr', 'b']);
        const wide = layout.seats[2];
        expect(wide.rect.x1 - wide.rect.x0).toBeGreaterThan(1.9 * (layout.seats[0].rect.x1 - layout.seats[0].rect.x0));
        // The wide board's creatures are centred under the ring: a full radius clear.
        expect(wide.board.y0 - layout.ring.y).toBeGreaterThan(layout.ring.radius);
    });

    test('hand rows overlap more when crowded, inside their width', () => {
        const row = pixiSpectatorHandRow({ count: 8, x: 0, bottom: 300, cardWidth: 60, step: 45, maxWidth: 270 });
        expect(row.at(-1).x + 30).toBeLessThanOrEqual(270.001);
        const loose = pixiSpectatorHandRow({ count: 2, x: 0, bottom: 300, cardWidth: 60, step: 45, maxWidth: 270 });
        expect(loose[1].x - loose[0].x).toBe(45);
        // The name of another zone stays in view: the hand's own cards give way.
        const named = pixiSpectatorHandRow({ count: 8, x: 0, bottom: 300, cardWidth: 60, step: 45, maxWidth: 270, strips: [40, 0, 0, 0, 0, 0, 40, 40] });
        expect([named[1].x - named[0].x, named[7].x - named[6].x]).toEqual([40, 40]);
        expect(named.at(-1).x + 30).toBeLessThanOrEqual(270.001);
    });

    test('the turn ring lists seats in turn order with the active and eliminated ones', () => {
        const players = [
            { id: 'b', name: 'Bêta' },
            { active: true, id: 'a', local: true, name: 'Alpha' },
            { hasLost: true, id: 'c', name: 'Jules' },
            { id: 'd', name: 'Inès', raw: { hasLost: false } },
        ];
        const layout = pixiSpectatorMultiLayout({ width: 1920, height: 1080, players });
        const ring = pixiTurnRing(players, layout.seats, { turn: 7 });
        expect(ring.turn).toBe(7);
        expect(ring.active.id).toBe('a');
        expect(ring.seats.map(seat => seat.id)).toEqual(['b', 'a', 'c', 'd']);
        expect(ring.seats.find(seat => seat.id === 'c').eliminated).toBe(true);
        // Seat a is the scoreboard's seat a (local): amber diamond.
        expect(ring.seats.find(seat => seat.id === 'a')).toMatchObject({ color: PIXI_SEAT_COLORS.a, glyph: '◆' });
        // Each dot points toward its own quadrant.
        const tl = ring.seats.find(seat => seat.id === 'b').angle;
        expect(Math.cos(tl)).toBeLessThan(0);
        expect(Math.sin(tl)).toBeLessThan(0);
    });

    test('reads eliminations from the host and remembers the turn they were first seen', () => {
        expect(pixiPlayerEliminated({ hasLost: true })).toBe(true);
        expect(pixiPlayerEliminated({ raw: { hasLost: true } })).toBe(true);
        expect(pixiPlayerEliminated({ life: 0 })).toBe(false);
        const first = pixiEliminationTurns([{ id: 'a' }, { hasLost: true, id: 'b' }], 6, {});
        expect(first).toEqual({ b: 6 });
        expect(pixiEliminationTurns([{ hasLost: true, id: 'b' }], 9, first)).toEqual({ b: 6 });
        expect(pixiEliminationTurns([{ eliminatedTurn: 4, hasLost: true, id: 'b' }], 9, first)).toEqual({ b: 4 });
        // Back in the game (seeking a replay backwards): forgotten.
        expect(pixiEliminationTurns([{ id: 'b' }], 3, first)).toEqual({});
    });

    test('the threat is the clear momentum leader among those still in, else nobody', () => {
        const players = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { hasLost: true, id: 'd' }];
        expect(pixiThreatPlayerId(null, players)).toBeNull();
        expect(pixiThreatPlayerId({ a: 0.5, b: 0.25, c: 0.25 }, players)).toBe('a');
        expect(pixiThreatPlayerId({ a: 0.36, b: 0.32, c: 0.32 }, players)).toBeNull();
        expect(pixiThreatPlayerId({ a: 0.2, b: 0.2, c: 0.2, d: 0.9 }, players)).toBeNull();
        // A duel has no "threat n°1".
        expect(pixiThreatPlayerId({ a: 0.9, b: 0.1 }, players.slice(0, 2))).toBeNull();
    });
});

describe('stack object names and kinds', () => {
    test('drops the engine kind a host appended to the name', () => {
        expect(pixiStackItemName('Dragon’s Rage Channeler - triggeredAbility')).toBe('Dragon’s Rage Channeler');
        expect(pixiStackItemName('Lightning Bolt')).toBe('Lightning Bolt');
        expect(pixiStackItemName('Fire - Ice')).toBe('Fire - Ice');
    });
    test('names the kind in plain words through the labels', () => {
        const labels = { activatedAbility: 'Capacité activée', spell: 'Sort', triggeredAbility: 'Capacité déclenchée' };
        expect(pixiStackKindLabel({ type: 'TRIGGER' }, labels)).toBe('Capacité déclenchée');
        expect(pixiStackKindLabel({ type: 'triggeredAbility' }, labels)).toBe('Capacité déclenchée');
        expect(pixiStackKindLabel({ type: 'activatedAbility' }, labels)).toBe('Capacité activée');
        expect(pixiStackKindLabel({ type: 'spell' }, labels)).toBe('Sort');
        expect(pixiStackKindLabel({ type: 'Emblem' }, labels)).toBe('Emblem');
    });
});

describe('pixiShortPlayerName', () => {
    test('a ready match context gives the deck name', () => {
        const context = { players: { a: { deckName: 'Temur Saga' } }, status: 'ready' };
        expect(pixiShortPlayerName({ id: 'a', name: 'Agent · Playbook · r12' }, context)).toBe('Temur Saga');
        expect(pixiShortPlayerName({ id: 'a', name: 'Agent · Playbook' }, { ...context, status: 'pending' })).toBe('Agent');
    });

    test('without a deck name, the pilot suffix goes', () => {
        expect(pixiShortPlayerName({ id: 'x', name: 'Boros Humains · Playbook v2 · r3' })).toBe('Boros Humains');
        expect(pixiShortPlayerName({ id: 'x', name: 'Temur Saga (AI v12, frozen)' })).toBe('Temur Saga');
        expect(pixiShortPlayerName({ id: 'x', name: 'Bêta' })).toBe('Bêta');
        expect(pixiShortPlayerName({ id: 'x', name: '(frozen)' })).toBe('(frozen)');
        expect(pixiShortPlayerName(null)).toBe('');
    });
});

test('in a crowded hand, the cards of other zones rise until each name clears the cards over it', () => {
    const name = { height: 20, width: 36 };
    expect(pixiHandZoneLifts([name, null, null, name, name], 48)).toEqual([0, 0, 0, 0, 0]);
    expect(pixiHandZoneLifts([name, null, null, name, name], 8)).toEqual([20, 0, 0, 20, 0]);
    expect(pixiHandZoneLifts([name, name, null, null], 8)).toEqual([40, 20, 0, 0]);
});

describe('cards of other zones a player may use now', () => {
    const cast = { options: [{ kind: 'castSpell' }] };
    const pile = (id, cards) => ({ cards, count: cards.length, id });
    const names = picked => picked.map(({ card, player, zone }) => `${player.id}:${zone}:${card.id}`);

    test('the local player: what the engine offers, from its options or its playable cards', () => {
        const players = [{ id: 'me', local: true, zones: [
            pile('graveyard', [
                { actionable: true, id: 'flashback', raw: { actionState: cast } },
                { actionable: true, id: 'land', raw: { actionState: { options: [{ kind: 'playLand' }] } } },
                { actionable: true, id: 'told', raw: { actionState: { opens: true, options: [], plays: true } } },
                { actionable: true, id: 'ability', raw: { actionState: { opens: true, options: [] } } },
                { actionable: true, id: 'dredge', raw: { actionState: { options: [{ kind: 'chooseResolution' }] } } },
                { id: 'text', oracleText: 'Flashback {2}{R}', raw: { oracleText: 'Flashback {2}{R}' } },
            ]),
            pile('exile', [{ actionable: true, faceDown: true, id: 'down', raw: { actionState: cast } }]),
        ] }, { id: 'you', zones: [pile('exile', [{ actionable: true, id: 'theirs', raw: { actionState: cast } }])] }];
        expect(names(pixiHandZoneCastables(players))).toEqual([
            'me:graveyard:flashback', 'me:graveyard:land', 'me:graveyard:told', 'you:exile:theirs',
        ]);
        expect(pixiHandZoneCastables([{ id: 'x' }])).toEqual([]);
    });

    test('a watched table: only what the frame says that player plays, never a face-down card', () => {
        const playedBy = id => ({ actionState: { playedBy: id } });
        const players = [{ id: 'a', zones: [
            pile('graveyard', [{ id: 'one', raw: playedBy('a') }, { actionable: true, id: 'unsaid', raw: { actionState: cast } }]),
            pile('exile', [{ faceDown: true, id: 'down', raw: playedBy('a') }, { id: 'stolen', raw: playedBy('b') }]),
        ] }, { id: 'b', zones: [] }];
        expect(names(pixiHandZoneCastables(players, { watchedPlayerId: 'a' }))).toEqual(['a:graveyard:one']);
        expect(names(pixiHandZoneCastables(players, { watchedPlayerId: 'b' }))).toEqual(['a:exile:stolen']);
    });
});

test('a competitor shows rank and wins, losses, draws, even while the deck analysis is pending', () => {
    const labels = { rank: 'Rank {rank}', record: '{wins} wins, {losses} losses, {draws} draws', recordNoDraws: '{wins} wins, {losses} losses' };
    const context = { status: 'pending', players: { a: { rank: 3, record: { wins: 5, losses: 2, draws: 0 } }, b: { record: { wins: 1, losses: 4 } }, c: { record: null } } };
    expect(pixiPlayerStanding(context, 'a', labels)).toEqual({ rank: '#3', record: '5–2–0', title: 'Rank 3 · 5 wins, 2 losses, 0 draws' });
    expect(pixiPlayerStanding(context, 'b', labels)).toEqual({ rank: '', record: '1–4', title: '1 wins, 4 losses' });
    expect(pixiPlayerStanding(context, 'c', labels), 'not a competition match').toBeNull();
    expect(pixiPlayerStanding(null, 'a', labels)).toBeNull();
});
