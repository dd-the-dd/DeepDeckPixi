import { describe, expect, test } from 'vitest';
import {
    PIXI_PHASE_TRACK,
    pixiAttackArrow,
    pixiBoardProjection,
    pixiBoardQuad,
    pixiBoardRows,
    pixiCardTypeCategory,
    pixiCardTypes,
    pixiDashedQuadratic,
    pixiHandFanB,
    pixiHandHoverLift,
    pixiManaIcons,
    pixiManaSymbolUrl,
    pixiOpponentHandFan,
    pixiPassLabel,
    pixiPermanentGroups,
    pixiPhaseTrackStates,
    pixiPhaseTrackStep,
    pixiPileOffset,
    pixiPlayerAvatarUrl,
    pixiScryfallImageVariant,
    pixiTableLayout,
    pixiZoneCardShown,
    pixiZoneFilters,
    pixiBoardEdgePoint,
    pixiQuadrantAttackPath,
} from './PixiTableLayout.mjs';

const land = (id, overrides = {}) => ({ id, imageUrl: '/mountain.jpg', kind: 'land', name: 'Mountain', ...overrides });

describe('phase track', () => {
    test('shows only five Arena-like steps', () => {
        expect(PIXI_PHASE_TRACK.map(step => step.id)).toEqual(['upkeep', 'main', 'combat', 'main2', 'end']);
    });

    test.each([
        ['untap', 'upkeep'],
        ['upkeep', 'upkeep'],
        ['draw', 'upkeep'],
        ['main', 'main'],
        ['attack', 'combat'],
        ['blockers', 'combat'],
        ['damageOrder', 'combat'],
        ['firstStrikeDamage', 'combat'],
        ['combat', 'combat'],
        ['secondMain', 'main2'],
        ['main2', 'main2'],
        ['end', 'end'],
        ['discard', 'end'],
        ['mulligan', ''],
        ['', ''],
    ])('maps the projected phase %s to %s', (phase, step) => {
        expect(pixiPhaseTrackStep(phase)).toBe(step);
    });

    test('marks earlier steps done and the current one now', () => {
        expect(pixiPhaseTrackStates('blockers').map(step => step.state))
            .toEqual(['done', 'done', 'now', 'next', 'next']);
        expect(pixiPhaseTrackStates('mulligan').every(step => step.state === 'next')).toBe(true);
    });

    test('names what passing priority does from the visible phase', () => {
        expect(pixiPassLabel({ localActive: true, phase: 'main' })).toBe('Aller au combat');
        expect(pixiPassLabel({ localActive: true, phase: 'secondMain' })).toBe('Fin du tour');
        expect(pixiPassLabel({ localActive: false, phase: 'main' })).toBe('Passer');
        expect(pixiPassLabel({ localActive: true, phase: 'main', stackCount: 1 })).toBe('Résoudre');
        expect(pixiPassLabel({ labels: { passPriority: 'Pass' }, phase: 'end' })).toBe('Pass');
    });
});

describe('identical permanents', () => {
    test('stack identical lands and tokens with a count', () => {
        const groups = pixiPermanentGroups([
            land('a'), land('b'), land('c', { tapped: true }), land('d'),
            land('e', { imageUrl: '/forest.jpg', name: 'Forest' }),
            { id: 't1', kind: 'creature', name: 'Human', raw: { isToken: true } },
            { id: 't2', kind: 'creature', name: 'Human', raw: { isToken: true } },
        ]);
        expect(groups.map(group => [group.cards.map(card => card.id), group.count])).toEqual([
            [['a', 'b', 'd'], 3],
            [['c'], 1],
            [['e'], 1],
            [['t1', 't2'], 2],
        ]);
    });

    test('never stack nontoken creatures or cards that matter individually', () => {
        const groups = pixiPermanentGroups([
            { id: 'c1', kind: 'creature', name: 'Goyf' },
            { id: 'c2', kind: 'creature', name: 'Goyf' },
            land('a'),
            land('b', { counters: { charge: 1 } }),
            land('c', { selectionOrder: 1 }),
            land('d', { attachedTo: 'x' }),
            land('e'),
            land('f', { targetable: true }),
            { attachedTo: 'g', id: 'aura', kind: 'other', name: 'Aura' },
            land('g'),
            land('h'),
        ], { excludeIds: new Set(['h']) });
        expect(groups.map(group => group.count)).toEqual([1, 1, 2, 1, 1, 1, 1, 1, 1, 1]);
        expect(groups[2].cards.map(card => card.id)).toEqual(['a', 'e']);
    });

    test('offsets two cards under the top of a pile and hides the rest', () => {
        expect(pixiPileOffset(0)).toEqual({ visible: true, x: -0, y: 0 });
        expect(pixiPileOffset(2, 5)).toEqual({ visible: true, x: -10, y: 10 });
        expect(pixiPileOffset(3).visible).toBe(false);
    });
});

describe('tilted boards', () => {
    const projection = { hingeY: 400, originX: 500, perspective: 1400, tiltDeg: 16 };

    test('keeps the hinge line and shrinks and converges the far side', () => {
        const project = pixiBoardProjection(projection);
        expect(project(200, 400)).toEqual({ scale: 1, x: 200, y: 400 });
        const far = project(200, 0);
        expect(far.scale).toBeLessThan(1);
        expect(far.x).toBeGreaterThan(200);
        expect(far.y).toBeGreaterThan(0);
        // Matches CSS perspective(1400px) rotateX(16deg) with the origin on the hinge.
        const depth = -400 * Math.sin(16 * Math.PI / 180);
        expect(far.scale).toBeCloseTo(1400 / (1400 - depth), 10);
    });

    test('brings the near side of a board hinged on top toward the viewer', () => {
        const project = pixiBoardProjection({ ...projection, tiltDeg: 8 });
        expect(project(500, 600).scale).toBeGreaterThan(1);
    });

    test('draws a trapezoid mat narrower at the back', () => {
        const [topLeft, topRight, bottomRight, bottomLeft] = pixiBoardQuad({
            projection, x0: 100, x1: 900, y0: 0, y1: 400,
        });
        expect(topRight.x - topLeft.x).toBeLessThan(bottomRight.x - bottomLeft.x);
        expect(bottomLeft).toEqual({ x: 100, y: 400 });
    });

    test('puts lands behind creatures on both sides', () => {
        const base = { creatureHeight: 100, gap: 10, landHeight: 60, x0: 0, x1: 800, y0: 0, y1: 400 };
        const opponent = pixiBoardRows({ ...base, side: 'opponent' });
        expect(opponent.creatures.y1).toBe(400);
        expect(opponent.lands.y1).toBeLessThan(opponent.creatures.y0);
        const local = pixiBoardRows({ ...base, side: 'local' });
        expect(local.creatures.y0).toBe(0);
        expect(local.lands.y0).toBeGreaterThan(local.creatures.y1);
        expect(local.lands.cardHeight).toBe(60);
    });
});

describe('table layout', () => {
    test('two players: smaller, more tilted opponent board above yours', () => {
        const layout = pixiTableLayout({ height: 1000, width: 1600 });
        const [opponent] = layout.opponents;
        expect(layout.opponents).toHaveLength(1);
        expect(opponent.compact).toBe(false);
        expect(opponent.board.projection.tiltDeg).toBe(16);
        expect(layout.local.board.projection.tiltDeg).toBe(8);
        expect(opponent.board.creatureHeight).toBeLessThan(layout.local.board.creatureHeight);
        expect(opponent.board.y1).toBeLessThan(layout.local.board.y0);
        expect(layout.prompt.y).toBeGreaterThan(opponent.board.y1);
        expect(layout.prompt.y).toBeLessThan(layout.local.board.y0);
        // Rows sized like the mockup: cards 14.5% of the height wide, lands behind.
        expect(layout.local.board.creatureHeight).toBeCloseTo(145 * 88 / 63);
        expect(layout.local.board.y1).toBeLessThan(1000);
        expect(layout.dividers).toEqual([]);
    });

    test('four players: three compact seats in three columns, yours unchanged in place', () => {
        // A player alone on a phone on its side: the board starts at the top, the cards grow, nothing overlaps the hand.
        const phone = { height: 340, width: 844 };
        const solo = pixiTableLayout({ ...phone, opponentCount: 0 }).local;
        const duel = pixiTableLayout(phone).local;
        expect(solo.board.y0).toBeLessThan(phone.height * 0.2);
        expect(solo.board.y1).toBeLessThan(phone.height * 0.78);
        expect(solo.board.creatureHeight).toBeGreaterThan(duel.board.creatureHeight * 1.4);
        expect(solo.hand.cardWidth).toBeGreaterThan(duel.hand.cardWidth * 1.4);
        expect(pixiTableLayout({ height: 1000, opponentCount: 0, width: 1600 }).local).toEqual(pixiTableLayout({ height: 1000, width: 1600 }).local);
        const two = pixiTableLayout({ height: 1000, width: 1600 });
        const four = pixiTableLayout({ height: 1000, opponentCount: 3, width: 1600 });
        expect(four.opponents).toHaveLength(3);
        expect(four.opponents.every(opponent => opponent.compact)).toBe(true);
        expect(four.local.board.y0).toBe(two.local.board.y0);
        expect(four.local.avatar).toEqual(two.local.avatar);
        const columns = four.opponents.map(opponent => opponent.column);
        for (let index = 1; index < columns.length; index += 1) {
            expect(columns[index].x0).toBeGreaterThan(columns[index - 1].x1);
        }
        for (const opponent of four.opponents) {
            expect(opponent.avatar.x).toBeGreaterThan(opponent.column.x0);
            expect(opponent.hand.centerX).toBeGreaterThan(opponent.avatar.x);
            expect(opponent.hand.centerX).toBeLessThan(opponent.column.x1);
            expect(opponent.board.creatureHeight).toBeLessThan(two.opponents[0].board.creatureHeight);
        }
        expect(four.dividers).toHaveLength(2);
    });

    test('boards stop before an open drawer', () => {
        const layout = pixiTableLayout({ drawerWidth: 400, height: 1000, width: 1600 });
        expect(layout.local.board.x1).toBeLessThanOrEqual(1600 - 400);
        expect(layout.opponents[0].board.x1).toBeLessThanOrEqual(1600 - 400);
        const four = pixiTableLayout({ drawerWidth: 400, height: 1000, opponentCount: 3, width: 1600 });
        expect(four.opponents.at(-1).column.x1).toBeLessThanOrEqual(1600 - 400);
    });
});

describe('hands', () => {
    test('fans your hand symmetrically along the bottom edge, partly off-screen', () => {
        const fan = pixiHandFanB({ bottom: 1000, cardWidth: 130, centerX: 800, count: 5, spacing: 86 });
        expect(fan).toHaveLength(5);
        expect(fan[2].x).toBeCloseTo(800);
        expect(fan[2].rotation).toBeCloseTo(0);
        expect(fan[0].rotation).toBeLessThan(0);
        expect(fan[0].x + fan[4].x).toBeCloseTo(1600);
        // The middle card's bottom edge hangs below the screen.
        expect(fan[2].y + fan[2].cardHeight / 2).toBeGreaterThan(1000);
        expect(fan[0].y).toBeGreaterThan(fan[2].y);
    });

    test('tightens a crowded hand to the available width', () => {
        const fan = pixiHandFanB({ bottom: 1000, cardWidth: 130, centerX: 800, count: 15, maxWidth: 900, spacing: 86 });
        const span = fan.at(-1).x - fan[0].x;
        expect(span).toBeLessThanOrEqual(900);
        expect(Math.abs(fan[0].rotation)).toBeLessThan(7 * 6 * Math.PI / 180);
    });

    test('a phone on its side: every card of a full hand keeps an area to tap clear of the dock\'s buttons', () => {
        const [width, height] = [844, 390];
        const { hand } = pixiTableLayout({ height, opponentCount: 0, width }).local;
        const fan = pixiHandFanB({ ...hand, count: 7, maxWidth: width * 0.5 });
        // The dock there (.pixi-sandbox .pixi-actions): 8px from the bottom, the primary button (40px high),
        // 6px, then the row of commands (34px). Between them the clicks go through to the hand.
        const right = width - 0.02 * width;
        const buttons = [
            { x0: right - 0.42 * width, x1: right, y0: height - 8 - 40 - 6 - 34, y1: height - 8 - 40 - 6 },
            { x0: right - 170, x1: right, y0: height - 8 - 40, y1: height - 8 },
        ];
        const covers = (slot, x, y) => {
            const [dx, dy] = [x - slot.x, y - slot.y];
            const along = dx * Math.cos(slot.rotation) + dy * Math.sin(slot.rotation);
            const across = dy * Math.cos(slot.rotation) - dx * Math.sin(slot.rotation);
            return Math.abs(along) <= hand.cardWidth / 2 && Math.abs(across) <= slot.cardHeight / 2;
        };
        const free = fan.map(() => 0);
        for (let x = 0; x < width; x += 2) {
            for (let y = 0; y < height; y += 2) {
                const top = fan.findLastIndex(slot => covers(slot, x, y));
                if (top >= 0 && !buttons.some(box => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1)) free[top] += 4;
            }
        }
        // A finger needs some 24 by 40 pixels.
        for (const area of free) expect(area).toBeGreaterThan(24 * 40);
    });

    test('lifts a hovered card by most of its width and zooms it', () => {
        expect(pixiHandHoverLift(130)).toEqual({ lift: 90, scale: 1.3 });
    });

    test('mirrors the opponent hand: card backs hanging from the top edge', () => {
        const fan = pixiOpponentHandFan({ backWidth: 90, centerX: 800, count: 4 });
        expect(fan).toHaveLength(4);
        expect(fan[0].x + fan[3].x).toBeCloseTo(1600);
        expect(fan[0].rotation).toBeGreaterThan(0);
        expect(fan[3].rotation).toBeLessThan(0);
        for (const back of fan) {
            expect(back.y).toBeGreaterThan(-90);
            expect(back.y).toBeLessThan(90);
        }
        expect(pixiOpponentHandFan({ backWidth: 90, centerX: 0, count: 0 })).toEqual([]);
    });
});

describe('attack arrows', () => {
    test('stop outside the attacked portrait so the life total stays visible', () => {
        const arrow = pixiAttackArrow({ from: { x: 500, y: 600 }, targetRadius: 50, to: { x: 100, y: 100 } });
        const distance = Math.hypot(arrow.end.x - 100, arrow.end.y - 100);
        expect(distance).toBeCloseTo(82);
        expect(arrow.start).toEqual({ x: 500, y: 600 });
    });

    test('dash the curve', () => {
        const dashes = pixiDashedQuadratic({ control: { x: 50, y: 0 }, end: { x: 100, y: 0 }, start: { x: 0, y: 0 } }, 10, 6);
        expect(dashes.length).toBe(7);
        const first = dashes[0];
        expect(first.at(-1).x - first[0].x).toBeCloseTo(10);
        expect(dashes[1][0].x - first.at(-1).x).toBeCloseTo(6);
        expect(dashes.at(-1).at(-1).x).toBeCloseTo(100);
    });
});

describe('seat details', () => {
    test('uses the real Scryfall mana symbols', () => {
        expect(pixiManaSymbolUrl('r')).toBe('https://svgs.scryfall.io/card-symbols/R.svg');
        expect(pixiManaSymbolUrl('')).toBe('');
        const { hidden, icons } = pixiManaIcons([{ amount: 2, symbol: 'R' }, { amount: 1, symbol: 'C' }], 2);
        expect(icons.map(icon => icon.symbol)).toEqual(['R', 'R']);
        expect(hidden).toBe(1);
    });

    test('groups zone cards by type for the viewer filters', () => {
        expect(pixiCardTypeCategory('Legendary Creature — Human')).toBe('creature');
        expect(pixiCardTypeCategory('Artifact Creature — Construct')).toBe('creature');
        expect(pixiCardTypeCategory('Land — Urza’s Saga')).toBe('land');
        expect(pixiCardTypeCategory('Instant')).toBe('instant');
        expect(pixiCardTypeCategory('')).toBe('other');
        expect(pixiZoneFilters([{ typeLine: 'Instant' }, { typeLine: 'Land' }, { raw: { typeLine: 'Instant' } }]))
            .toEqual([{ count: 1, type: 'land' }, { count: 2, type: 'instant' }]);
        expect(pixiZoneFilters([{ typeLine: 'Instant' }])).toEqual([]);
    });

    test('a card counts under each of its types, and shows under any checked one and the searched name', () => {
        expect(pixiCardTypes('Artifact Creature — Construct')).toEqual(['creature', 'artifact']);
        expect(pixiCardTypes('Legendary Creature — Human Islander'), 'a subtype is no type').toEqual(['creature']);
        expect(pixiCardTypes('')).toEqual(['other']);
        const thopter = { name: 'Ornithopter', typeLine: 'Artifact Creature — Thopter' };
        expect(pixiZoneFilters([thopter, { typeLine: 'Land' }])).toEqual([
            { count: 1, type: 'land' }, { count: 1, type: 'creature' }, { count: 1, type: 'artifact' },
        ]);
        expect(pixiZoneCardShown(thopter)).toBe(true);
        expect(pixiZoneCardShown(thopter, { types: ['land', 'artifact'] })).toBe(true);
        expect(pixiZoneCardShown(thopter, { types: ['land', 'instant'] })).toBe(false);
        expect(pixiZoneCardShown({ name: 'Lim-Dûl’s Vault', typeLine: 'Instant' }, { search: ' dul' }), 'accents and case do not matter').toBe(true);
        expect(pixiZoneCardShown(thopter, { search: 'vault' })).toBe(false);
    });

    test('takes a portrait from the host or the commander art', () => {
        expect(pixiPlayerAvatarUrl({ avatarUrl: '/me.png' })).toBe('/me.png');
        expect(pixiPlayerAvatarUrl({
            zones: [{ cards: [{ imageUrl: 'https://cards.scryfall.io/normal/front/a/b/ab.jpg' }], id: 'commandZone' }],
        })).toBe('https://cards.scryfall.io/art_crop/front/a/b/ab.jpg');
        expect(pixiPlayerAvatarUrl({})).toBe('');
        expect(pixiScryfallImageVariant('/other.jpg', 'large')).toBe('/other.jpg');
    });
});

describe('quadrant attack arrows', () => {
    const rect = { x0: 100, x1: 500, y0: 100, y1: 400 };
    test('the nearest point of a board edge, pulled onto the rim', () => {
        expect(pixiBoardEdgePoint(rect, { x: 700, y: 250 }, 6)).toEqual({ x: 494, y: 250 });
        expect(pixiBoardEdgePoint(rect, { x: 300, y: 600 }, 6)).toEqual({ x: 300, y: 394 });
        expect(pixiBoardEdgePoint(rect, { x: 300, y: 120 }, 0)).toEqual({ x: 300, y: 100 });
    });
    test('same row: from the attacker\'s middle-facing edge, dipping under both rows', () => {
        const path = pixiQuadrantAttackPath({ from: { x: 800, y: 330 }, halfHeight: 60, middleY: 500, rect });
        expect(path.start).toEqual({ x: 800, y: 390 });
        // Lands on the defender's middle-facing edge, on the attacker's side.
        expect(path.end.y).toBe(394);
        expect(path.end.x).toBeCloseTo(440);
        expect(path.control.y).toBeGreaterThan(Math.max(path.start.y, path.end.y));
        expect(path.control.y).toBeLessThan(500);
    });
    test('other row: straight to the nearest edge of the board below', () => {
        const below = { x0: 600, x1: 1000, y0: 560, y1: 900 };
        const path = pixiQuadrantAttackPath({ from: { x: 800, y: 330 }, halfHeight: 60, middleY: 500, rect: below });
        expect(path.start.y).toBe(390);
        expect(path.end).toEqual({ x: 800, y: 566 });
    });
});
