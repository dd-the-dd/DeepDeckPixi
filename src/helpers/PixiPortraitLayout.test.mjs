import { describe, expect, test } from 'vitest';
import {
    PIXI_PORTRAIT_BANDS,
    pixiBoardQuad,
    pixiBoardRows,
    pixiPortraitLayout,
    pixiPortraitTable,
} from './PixiTableLayout.mjs';

const duelPlayers = [{ id: 'a', local: true }, { id: 'b' }];
const fourPlayers = [{ id: 'a' }, { id: 'b' }, { id: 'c', local: true }, { id: 'd' }];

function inside(inner, outer) {
    return inner.y0 >= outer.y0 - 1e-6 && inner.y1 <= outer.y1 + 1e-6;
}

function boardBox(board) {
    const quad = pixiBoardQuad(board);
    return {
        x0: Math.min(...quad.map(point => point.x)),
        x1: Math.max(...quad.map(point => point.x)),
        y0: Math.min(...quad.map(point => point.y)),
        y1: Math.max(...quad.map(point => point.y)),
    };
}

describe('pixiPortraitTable', () => {
    test('the 9:16 format always asks for the portrait table', () => {
        expect(pixiPortraitTable({ format: '9:16', height: 900, width: 1600 })).toBe(true);
    });

    test('a host taller than 1.3 times its width is portrait', () => {
        expect(pixiPortraitTable({ height: 1920, width: 1080 })).toBe(true);
        expect(pixiPortraitTable({ height: 1300, width: 1000 })).toBe(false);
        expect(pixiPortraitTable({ height: 900, width: 1600, format: '16:9' })).toBe(false);
        expect(pixiPortraitTable({})).toBe(false);
    });
});

describe('pixiPortraitLayout, duel at 1080x1920', () => {
    const layout = pixiPortraitLayout({ height: 1920, players: duelPlayers, width: 1080 });

    test('the bands match the Short frame', () => {
        expect(layout.portrait).toBe(true);
        expect(layout.bands.scorebug).toEqual({ y0: 0, y1: 150 });
        expect(layout.bands.opponent).toEqual({ y0: 150, y1: 710 });
        expect(layout.bands.focus).toEqual({ y0: 710, y1: 1010 });
        expect(layout.bands.local).toEqual({ y0: 1010, y1: 1480 });
        expect(layout.bands.lowerThird).toEqual({ y0: 1480, y1: 1650 });
        expect(layout.bands.shortsUi).toEqual({ y0: 1650, y1: 1920 });
        // Contiguous, top to bottom.
        const order = ['scorebug', 'opponent', 'focus', 'local', 'lowerThird', 'shortsUi'];
        order.slice(1).forEach((key, index) => expect(PIXI_PORTRAIT_BANDS[key].y0).toBe(PIXI_PORTRAIT_BANDS[order[index]].y1));
        expect(PIXI_PORTRAIT_BANDS.shortsUi.y1).toBe(1920);
    });

    test('the scorebug and the 12 px win bar stay in the top band, inside the margins', () => {
        const { scoreboard, evaluation } = layout;
        expect(scoreboard.top).toBeGreaterThanOrEqual(0);
        expect(scoreboard.top + scoreboard.height).toBeLessThanOrEqual(150);
        expect(scoreboard.x + scoreboard.midWidth / 2 + scoreboard.sideWidth).toBeLessThanOrEqual(1040 + 1e-6);
        expect(scoreboard.x - scoreboard.midWidth / 2 - scoreboard.sideWidth).toBeGreaterThanOrEqual(0);
        expect(evaluation.height).toBe(12);
        expect(evaluation.top + evaluation.height).toBeLessThanOrEqual(scoreboard.top + scoreboard.height);
        // Between the two life totals.
        expect(evaluation.width).toBeLessThanOrEqual(scoreboard.midWidth);
    });

    test('the opponent board fills its band with creatures at least 200 px tall', () => {
        const board = layout.opponents[0].board;
        expect(board.side).toBe('opponent');
        expect(board.tiltDeg).toBe(0);
        expect(inside(boardBox(board), layout.bands.opponent)).toBe(true);
        const rows = pixiBoardRows(board);
        expect(rows.creatures.cardHeight).toBeGreaterThanOrEqual(200);
        expect(rows.creatures.minHeight).toBeGreaterThanOrEqual(200);
        // Creatures face the focus band; lands sit behind them, never shrinking.
        expect(rows.lands.y1).toBeLessThan(rows.creatures.y0);
        expect(rows.lands.minHeight).toBe(rows.lands.cardHeight);
    });

    test('our board fits between the focus band and the Shorts zone', () => {
        const board = layout.local.board;
        expect(board.side).toBe('local');
        expect(inside(boardBox(board), layout.bands.local)).toBe(true);
        const rows = pixiBoardRows(board);
        expect(rows.creatures.cardHeight).toBeGreaterThanOrEqual(200);
        expect(rows.creatures.y1).toBeLessThan(rows.lands.y0);
        // The lower-third band under our board stays free.
        expect(boardBox(board).y1).toBeLessThanOrEqual(1480);
    });

    test('nothing of the table is laid out in the lower-third band, the Shorts zone or the side margins', () => {
        for (const board of [layout.local.board, layout.opponents[0].board]) {
            const box = boardBox(board);
            expect(box.y1).toBeLessThanOrEqual(1480);
            expect(box.x0).toBeGreaterThanOrEqual(0);
            expect(box.x1).toBeLessThanOrEqual(1040 + 1e-6);
        }
        expect(layout.textRight).toBe(1040);
    });

    test('the focus card fits the focus band; the lower third ends 280 px above the bottom, under our board', () => {
        const { card } = layout.focus;
        expect(card.height).toBe(290);
        expect(card.y).toBeGreaterThanOrEqual(710);
        expect(card.y + card.height).toBeLessThanOrEqual(1010);
        expect(layout.lowerThird.bottom).toBe(1640);
        expect(layout.lowerThird.y0).toBeGreaterThanOrEqual(boardBox(layout.local.board).y1);
        expect(layout.lowerThird.bottom).toBeLessThanOrEqual(1650);
        expect(layout.lowerThird.x0).toBe(40);
        expect(layout.lowerThird.x1).toBe(1040);
    });

    test('the table is centred in the frame and uses most of its height', () => {
        const boards = [layout.opponents[0].board, layout.local.board].map(boardBox);
        for (const box of boards) expect((box.x0 + box.x1) / 2).toBeCloseTo(540);
        expect(layout.scoreboard.x).toBeCloseTo(540);
        expect(boards[1].y1).toBeGreaterThan(1920 * 0.75);
        // The opponent's name tag (66 px above the board) clears the lead line (152-206).
        expect(boards[0].y0 - 66).toBeGreaterThan(206);
    });

    test('life anchors: the opponent on the left, ours on the right', () => {
        expect(layout.opponents[0].avatar.x).toBeLessThan(layout.local.avatar.x);
        expect(layout.local.avatar.y).toBeLessThan(150);
    });
});

describe('pixiPortraitLayout scales with the frame', () => {
    test('a 540x960 frame halves every band', () => {
        const layout = pixiPortraitLayout({ height: 960, players: duelPlayers, width: 540 });
        expect(layout.bands.focus).toEqual({ y0: 355, y1: 505 });
        expect(layout.textRight).toBe(520);
        expect(pixiBoardRows(layout.opponents[0].board).creatures.cardHeight).toBeGreaterThanOrEqual(100);
    });
});

describe('pixiPortraitLayout, three or four players', () => {
    test('four players fall back to a 2x2 grid with smaller cards', () => {
        const duel = pixiPortraitLayout({ height: 1920, players: duelPlayers, width: 1080 });
        const layout = pixiPortraitLayout({ height: 1920, players: fourPlayers, width: 1080 });
        expect(layout.grid).toBe(true);
        expect(layout.seats.map(seat => seat.slot)).toEqual(['tl', 'tr', 'br', 'bl']);
        expect(layout.local.playerId).toBe('c');
        expect(layout.opponents.map(seat => seat.playerId)).toEqual(['a', 'b', 'd']);
        for (const seat of layout.seats) {
            const box = boardBox(seat.board);
            expect(box.y0).toBeGreaterThanOrEqual(150);
            expect(box.y1).toBeLessThanOrEqual(1480);
            expect(box.x1).toBeLessThanOrEqual(1040 + 1e-6);
            expect(seat.board.creatureHeight).toBeLessThan(duel.opponents[0].board.creatureHeight);
        }
        // The two columns do not overlap.
        expect(layout.seats[0].board.x1).toBeLessThan(layout.seats[1].board.x0);
        // Boards hug the outer edges: the focus card's band stays clear.
        const { card } = layout.focus;
        for (const seat of layout.seats) {
            const box = boardBox(seat.board);
            expect(box.y1 <= card.y || box.y0 >= card.y + card.height).toBe(true);
        }
    });

    test('three players share one wide bottom seat', () => {
        const layout = pixiPortraitLayout({ height: 1920, players: fourPlayers.slice(0, 3), width: 1080 });
        expect(layout.seats.map(seat => seat.slot)).toEqual(['tl', 'tr', 'b']);
        expect(layout.seats[2].board.x1 - layout.seats[2].board.x0).toBeCloseTo(1000);
    });
});
