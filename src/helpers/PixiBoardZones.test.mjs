import { describe, expect, test } from 'vitest';
import { pixiAsideCardWidth, pixiBoardZones, pixiTopRowReserve } from './PixiBoardZones.mjs';
import { pixiBoardQuad, pixiTableLayout } from './PixiTableLayout.mjs';

const box = place => ({ x0: place.x, x1: place.x + place.width, y0: place.y, y1: place.y + place.height });
const meets = (one, two) => one.x0 < two.x1 && one.x1 > two.x0 && one.y0 < two.y1 && one.y1 > two.y0;

// A playtest table with its seat, its dock and a hand of `half` × 2 pixels, as measured in the browser.
function table({ dock, half, height, seat, width }) {
    const layout = pixiTableLayout({ height, opponentCount: 0, topReserve: pixiTopRowReserve(height, 28), width });
    const quad = pixiBoardQuad(layout.local.board);
    const xs = quad.map(point => point.x);
    return {
        board: { x0: Math.min(...xs), x1: Math.max(...xs), y0: quad[0].y, y1: quad[2].y },
        boxes: [dock],
        hand: { x0: width / 2 - half, x1: width / 2 + half, y0: height - layout.local.hand.cardWidth * 1.35, y1: height },
        height,
        left: width * 0.016,
        right: width * 0.73,
        seat,
        top: 34,
        width,
    };
}
const TABLES = [
    ['a wide window', table({ width: 1870, height: 876, half: 330, seat: { x0: 28, x1: 355, y0: 730, y1: 860 }, dock: { x0: 1640, x1: 1840, y0: 790, y1: 840 } })],
    ['a laptop', table({ width: 1280, height: 720, half: 284, seat: { x0: 20, x1: 286, y0: 592, y1: 704 }, dock: { x0: 1062, x1: 1254, y0: 648, y1: 692 } })],
    ['a square window', table({ width: 900, height: 900, half: 240, seat: { x0: 14, x1: 126, y0: 538, y1: 885 }, dock: { x0: 690, x1: 882, y0: 812, y1: 864 } })],
    ['a phone on its side', table({ width: 844, height: 390, half: 220, seat: { x0: 14, x1: 119, y0: 151, y1: 382 }, dock: { x0: 683, x1: 827, y0: 342, y1: 382 } })],
];

describe('the unrolled zones around the board', () => {
    describe.each(TABLES)('on %s', (_, known) => {
        test.each([0, 1, 7, 30, 100])('%i cards in each zone stay clear of the hand, the seat, the dock and each other', count => {
            const places = pixiBoardZones({ ...known, counts: { graveyard: count, exile: count, sideboard: count } });
            const shown = Object.values(places).filter(Boolean);
            expect(shown).toHaveLength(3);
            for (const place of shown) {
                expect(place.cardWidth).toBeGreaterThanOrEqual(44);
                expect(place.step, 'a covered card still shows').toBeGreaterThan(5);
                const at = box(place);
                expect(at.x0 >= 0 && at.y0 >= 0 && at.x1 <= known.width && at.y1 <= known.height).toBe(true);
                for (const kept of [known.hand, known.seat, ...known.boxes]) expect(meets(at, kept)).toBe(false);
                if (count) for (const other of shown) if (other !== place) expect(meets(at, box(other))).toBe(false);
            }
            expect(places.graveyard.direction).toBe('column');
            expect(places.sideboard.direction).toBe('row');
            expect(places.sideboard.y).toBe(known.top);
        });
    });

    test('a column shows titles and its last card whole, tightens, then scrolls', () => {
        const at = count => pixiBoardZones({ ...TABLES[0][1], counts: { graveyard: count } }).graveyard;
        expect(at(7).height).toBe(at(7).cardHeight + 6 * at(7).step);
        expect(at(7).y + at(7).height, 'it stands on the seat').toBe(at(100).y + at(100).height);
        expect(at(30).step).toBeLessThan(at(7).step);
        expect(at(100).height).toBeLessThan(at(100).cardHeight + 99 * at(100).step);
    });

    test('the exile lies left of the hand, right of it when a full hand leaves no room there', () => {
        const [, known] = TABLES[1];
        const at = half => pixiBoardZones({ ...known, hand: { ...known.hand, x0: 640 - half, x1: 640 + half }, counts: { graveyard: 4, exile: 5 } });
        expect(at(200).exile.x).toBeGreaterThan(known.seat.x1);
        expect(at(200).exile.x).toBeLessThan(440);
        expect(at(284).exile.x).toBeGreaterThan(924);
        // A hand from the seat to the dock: it shares the left margin with the graveyard, above it.
        const { exile, graveyard } = at(410);
        expect(exile.direction).toBe('column');
        expect(exile.y + exile.height).toBeLessThan(graveyard.y);
    });

    test('a card set aside in the way is not covered, and a zone without room says so', () => {
        const [, known] = TABLES[0];
        const aside = { x0: 40, x1: 140, y0: 300, y1: 440 };
        const { graveyard } = pixiBoardZones({ ...known, boxes: [...known.boxes, aside], counts: { graveyard: 30 } });
        expect(meets(box(graveyard), aside)).toBe(false);
        const full = { x0: 0, x1: known.width, y0: 0, y1: known.height };
        expect(pixiBoardZones({ ...known, boxes: [full], counts: { graveyard: 3, exile: 3, sideboard: 3 } })).toEqual({ graveyard: null, exile: null, sideboard: null });
        expect(pixiBoardZones(known)).toEqual({});
    });

    test('only a player alone on a short table gives height to the top row', () => {
        const board = options => pixiTableLayout({ height: 390, opponentCount: 0, width: 844, ...options }).local.board;
        const reserve = pixiTopRowReserve(390, 28);
        expect(board({ topReserve: reserve }).y0).toBe(reserve);
        expect(board({ topReserve: reserve }).y1, 'it ends where it did, above the hand').toBeCloseTo(board().y1);
        expect(board({ opponentCount: 3, passive: true, topReserve: reserve }), 'passive opponents have no board').toEqual(board({ topReserve: reserve }));
        const match = { height: 876, opponentCount: 1, width: 1870 };
        expect(pixiTableLayout({ ...match, topReserve: reserve })).toEqual(pixiTableLayout(match));
        expect(pixiAsideCardWidth(844, 390), 'a narrow table').toBeLessThan(pixiAsideCardWidth(844));
    });
});
