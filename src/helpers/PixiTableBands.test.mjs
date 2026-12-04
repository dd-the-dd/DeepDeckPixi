import { describe, expect, test } from 'vitest';
import { pixiHandFan, pixiRowSlots, pixiSlotBox, pixiTableBands } from './PixiGameLayout.mjs';

const cards = (count, sideways = () => false) => Array.from({ length: count }, (_, index) => ({
    sideways: sideways(index),
}));

function overlaps(a, b) {
    return a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;
}

function fanBox(slot) {
    const halfWidth = 118 * slot.scale / 2;
    const halfHeight = 166 * slot.scale / 2;
    const cornerX = halfWidth + halfHeight * Math.sin(Math.abs(slot.rotation));
    const cornerY = halfHeight + halfWidth * Math.sin(Math.abs(slot.rotation));
    return { x0: slot.x - cornerX, x1: slot.x + cornerX, y0: slot.y - cornerY, y1: slot.y + cornerY };
}

// Every zone of every player, laid out as the table does, as named boxes.
function placeTable({ width, height, opponentCount, nonlands, lands, hand, rightReserve = 0, hudExtent }) {
    const bands = pixiTableBands({ width, height, opponentCount, rightReserve, hudExtent });
    const groups = [];
    const row = (name, band, list, options = {}) => {
        const slots = pixiRowSlots({ cards: list, band, ...options });
        groups.push({
            name,
            band,
            boxes: slots.map((slot, index) => pixiSlotBox(slot, { sideways: list[index].sideways })),
        });
    };
    const zones = [{ sideways: false }, { sideways: false }, { sideways: true }];
    bands.opponents.forEach((opponent, index) => {
        row(`opponent ${index} lands`, opponent.lands, cards(lands, i => i % 3 === 0));
        row(`opponent ${index} nonlands`, opponent.nonlands, cards(nonlands, i => i % 2 === 0));
        row(`opponent ${index} zones`, opponent.zones, zones, { maxScale: 0.66 });
        row(`opponent ${index} hand`, opponent.hand, cards(hand), { maxScale: 0.62, minScale: 0.2, gap: 4 });
    });
    row('local lands', bands.local.lands, cards(lands, i => i % 3 === 0));
    row('local nonlands', bands.local.nonlands, cards(nonlands, i => i % 2 === 0));
    row('local zones', bands.local.zones, zones, { maxScale: 0.66 });
    groups.push({
        name: 'local hand',
        band: bands.local.hand,
        boxes: pixiHandFan({ cardCount: hand, width, height, band: bands.local.hand }).map(fanBox),
    });
    return { bands, groups };
}

const screens = [[1440, 823], [1280, 650], [1024, 690], [375, 640]];
const boards = [
    { nonlands: 3, lands: 4, hand: 7 },
    { nonlands: 9, lands: 8, hand: 7 },
    { nonlands: 16, lands: 17, hand: 15 },
];

describe('table bands', () => {
    for (const [width, height] of screens) {
        for (const opponentCount of [1, 2, 3]) {
            for (const board of boards) {
                const label = `${width}x${height}, ${opponentCount} opponent(s), ` +
                    `${board.nonlands}+${board.lands} permanents, ${board.hand} cards in hand`;
                test(`no zone covers another: ${label}`, () => {
                    // The live badge: its name hangs far to the left of the life orb.
                    const hudExtent = { left: 196, right: 68 };
                    const { groups } = placeTable({ width, height, opponentCount, hudExtent, ...board });
                    for (const group of groups) {
                        for (const box of group.boxes) {
                            expect(box.x0, group.name).toBeGreaterThanOrEqual(group.band.x0 - 0.5);
                            expect(box.x1, group.name).toBeLessThanOrEqual(group.band.x1 + 0.5);
                            expect(box.y0, group.name).toBeGreaterThanOrEqual(group.band.y0 - 0.5);
                            expect(box.y1, group.name).toBeLessThanOrEqual(group.band.y1 + 0.5);
                        }
                    }
                    for (const [index, group] of groups.entries()) {
                        for (const other of groups.slice(index + 1)) {
                            const hit = group.boxes.some(box => other.boxes.some(box2 => overlaps(box, box2)));
                            expect(hit, `${group.name} overlaps ${other.name}`).toBe(false);
                        }
                    }
                });
            }
        }
    }

    test('bands stay between the top bar and the life orb, and keep the stack panel clear', () => {
        const bands = pixiTableBands({ width: 1440, height: 823, top: 56, bottomReserve: 62, rightReserve: 230 });
        const all = [...bands.opponents.flatMap(o => [o.hand, o.zones, o.lands, o.nonlands]),
            bands.local.hand, bands.local.zones, bands.local.lands, bands.local.nonlands];
        for (const band of all) {
            expect(band.y0).toBeGreaterThanOrEqual(56);
            expect(band.y1).toBeLessThanOrEqual(823 - 62);
            expect(band.x1).toBeLessThanOrEqual(1440 - 230);
        }
        expect(bands.opponents[0].field.y1).toBeLessThan(bands.middleY);
        expect(bands.local.field.y0).toBeGreaterThan(bands.middleY);
    });

    test('roomy rows keep cards apart and readable; only crowded rows overlap', () => {
        const band = { x0: 0, x1: 1400, y0: 0, y1: 140 };
        const roomy = pixiRowSlots({ cards: cards(5), band });
        expect(roomy[1].x - roomy[0].x).toBeGreaterThan(118 * roomy[0].scale);
        expect(roomy[0].scale).toBeCloseTo((140 * 0.88) / 166);
        const crowded = pixiRowSlots({ cards: cards(40), band });
        expect(crowded[0].scale).toBe(0.3);
        expect(crowded[1].x - crowded[0].x).toBeLessThan(118 * 0.3);
    });

    test('opponent strips leave the player badge free, on both of its sides', () => {
        const hudExtent = { left: 196, right: 68 };
        const [opponent] = pixiTableBands({ width: 1440, height: 823, opponentCount: 1, hudExtent }).opponents;
        expect(opponent.hand.x0).toBeGreaterThanOrEqual(720 + 68);
        expect(opponent.zones.x1).toBeLessThanOrEqual(720 - 196);
        expect(opponent.zones.y1).toBeLessThanOrEqual(opponent.field.y0);
    });

    test('the badge, name included, stays inside its column on a phone', () => {
        const hudExtent = { left: 196, right: 68 };
        const [opponent] = pixiTableBands({ width: 375, height: 640, opponentCount: 1, hudExtent }).opponents;
        expect(opponent.centerX - hudExtent.left).toBeGreaterThanOrEqual(opponent.field.x0);
        expect(opponent.centerX + hudExtent.right).toBeLessThanOrEqual(opponent.field.x1);
        expect(opponent.hand.x0).toBeGreaterThanOrEqual(opponent.centerX + hudExtent.right);
    });

    test('a narrow column moves the private zones into the land row instead of under the badge', () => {
        const hudExtent = { left: 196, right: 68 };
        const [first] = pixiTableBands({ width: 1440, height: 823, opponentCount: 3, hudExtent }).opponents;
        expect(first.zones.y0).toBe(first.lands.y0);
        expect(first.lands.x0).toBeGreaterThan(first.zones.x1);
        expect(first.zones.y0).toBeGreaterThanOrEqual(first.field.y0);
    });
});
