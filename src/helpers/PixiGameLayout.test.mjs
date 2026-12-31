import { expect, test } from 'vitest';

import {
    PIXI_CARD_OUTLINE_COLORS,
    pixiCardOutlineColor,
    pixiCounterEntries,
    pixiCombatLinks,
    pixiHandScale,
    pixiHandCards,
    pixiHandFan,
    pixiHandHoverPose,
    pixiPermanentScale,
    pixiPrivateZonePosition,
    pixiToggledZoneKey,
    pixiLinkedExileFan,
    pixiRowSlots,
} from './PixiGameLayout.mjs';

test('local hand fans fully inside desktop and mobile canvas, above the life orb', () => {
    for (const [width, height] of [[1440, 780], [390, 490]]) {
        for (const cardCount of [1, 7, 14, 24]) {
            const fan = pixiHandFan({cardCount, width, height});
            for (const card of fan) {
                const halfX = (118 * Math.cos(card.rotation) + 166 * Math.abs(Math.sin(card.rotation))) * card.scale / 2;
                const halfY = (166 * Math.cos(card.rotation) + 118 * Math.abs(Math.sin(card.rotation))) * card.scale / 2;
                expect(card.x - halfX).toBeGreaterThanOrEqual(0);
                expect(card.x + halfX).toBeLessThanOrEqual(width);
                expect(card.y - halfY).toBeGreaterThanOrEqual(0);
                expect(card.y + halfY).toBeLessThanOrEqual(height - 60);
            }
            if (cardCount > 1) expect(fan[Math.floor(cardCount / 2)].y).toBeLessThan(fan[0].y);
        }
    }
});

test('counter entries retain arbitrary names and never merge opposing counter types', () => {
    expect(pixiCounterEntries({ '+1/+1': 1, '-1/-1': 1, loyalty: 5, charge: 3,
        'a counter not known by the UI': 2, depleted: 0 })).toEqual(expect.arrayContaining([
        { name: '+1/+1', count: 1 }, { name: '-1/-1', count: 1 },
        { name: 'loyalty', count: 5 }, { name: 'charge', count: 3 },
        { name: 'a counter not known by the UI', count: 2 },
    ]));
    expect(pixiCounterEntries({ empty: 0, bad: NaN, absent: null, minus: -1 })).toEqual([]);
    expect(pixiCounterEntries(2)).toEqual([{ name: 'Marqueurs', count: 2 }]);
});

test('Pixi card outlines reflect cast permissions and their source zone', () => {
    expect(
        pixiCardOutlineColor({ actionable: true, sceneZone: 'graveyard' }),
    ).toBe(PIXI_CARD_OUTLINE_COLORS.graveyard);
    expect(
        pixiCardOutlineColor({ actionable: true, sceneZone: 'exile' }),
    ).toBe(PIXI_CARD_OUTLINE_COLORS.exile);
    expect(
        pixiCardOutlineColor({ actionable: true, commander: true, sceneZone: 'commandZone' }),
    ).toBe(PIXI_CARD_OUTLINE_COLORS.actionable);
});

test('Pixi only gives an idle commander a yellow outline in the command zone', () => {
    expect(
        pixiCardOutlineColor({ commander: true, sceneZone: 'commandZone' }),
    ).toBe(PIXI_CARD_OUTLINE_COLORS.commandZone);
    expect(
        pixiCardOutlineColor({ commander: true, sceneZone: 'battlefield' }),
    ).toBeNull();
});

test('a card shown with the hand is framed by the zone it lies in, castable or not', () => {
    for (const zone of ['commandZone', 'graveyard', 'exile']) {
        for (const actionable of [true, false]) {
            expect(pixiCardOutlineColor({ actionable, handZone: zone, sceneZone: zone })).toBe(PIXI_CARD_OUTLINE_COLORS[zone]);
        }
    }
    expect(pixiCardOutlineColor({ handZone: 'exile', targetable: true })).toBe(PIXI_CARD_OUTLINE_COLORS.targetable);
});

test('target selection takes precedence over every zone outline', () => {
    expect(
        pixiCardOutlineColor({
            actionable: true,
            commander: true,
            sceneZone: 'commandZone',
            targetable: true,
        }),
    ).toBe(PIXI_CARD_OUTLINE_COLORS.targetable);
});

test('private zones stay close to their owner and move toward the outside edge', () => {
    const leftOpponent = pixiPrivateZonePosition({
        anchorX: 360,
        anchorY: 160,
        local: false,
        regionWidth: 390,
        width: 1440,
    });
    const rightOpponent = pixiPrivateZonePosition({
        anchorX: 1080,
        anchorY: 160,
        local: false,
        regionWidth: 390,
        width: 1440,
    });
    const local = pixiPrivateZonePosition({
        anchorX: 720,
        anchorY: 650,
        local: true,
        regionWidth: 390,
        width: 1440,
    });

    expect(leftOpponent.x).toBeLessThan(360);
    expect(rightOpponent.x).toBeGreaterThan(1080);
    expect(leftOpponent.y).toBeLessThan(160);
    expect(rightOpponent.y).toBeLessThan(160);
    expect(local.y).toBeGreaterThan(650);
});

test('clicking the same public-zone pile toggles its inspector closed', () => {
    const graveyard = pixiToggledZoneKey(null, 'player-1', 'graveyard');
    expect(graveyard).toEqual({ playerId: 'player-1', zoneId: 'graveyard' });
    expect(pixiToggledZoneKey(graveyard, 'player-1', 'graveyard')).toBeNull();
    expect(pixiToggledZoneKey(graveyard, 'player-1', 'exile')).toEqual({
        playerId: 'player-1',
        zoneId: 'exile',
    });
});

test('card scales use empty space and only shrink when a zone gets crowded', () => {
    expect(pixiHandScale({ cardCount: 7, local: true, width: 1440 })).toBeGreaterThan(1.1);
    expect(pixiHandScale({ cardCount: 16, local: true, width: 1440 })).toBeLessThan(
        pixiHandScale({ cardCount: 7, local: true, width: 1440 }),
    );
    expect(pixiPermanentScale({ largestGroup: 3, playerCount: 2, width: 1440 }))
        .toBeGreaterThan(1);
    expect(pixiPermanentScale({ largestGroup: 10, playerCount: 2, width: 1440 }))
        .toBeLessThan(pixiPermanentScale({ largestGroup: 3, playerCount: 2, width: 1440 }));
    expect(pixiPermanentScale({ largestGroup: 3, playerCount: 4, width: 1440 }))
        .toBeGreaterThan(0.85);
});

test('Pixi reads the projected hand array without mixing in other playable zones', () => {
    const hand = [{ id: 'hand-card' }];
    const playableHand = [
        ...hand,
        { id: 'graveyard-card', sourceZone: 'graveyard' },
        { id: 'exile-card', sourceZone: 'exile' },
    ];

    expect(pixiHandCards({ hand, playableHand })).toEqual(hand);
    expect(pixiHandCards({ playableHand })).toEqual(hand);
    expect(pixiHandCards({ hand: { cards: hand }, playableHand })).toEqual(hand);
});

test('Pixi normalizes current and compatible combat payloads into visible links', () => {
    expect(pixiCombatLinks({
        attackers: [{
            attackerId: 'attacker',
            defender: { player: { playerId: 'defender' } },
            defendingPlayerId: 'defender',
        }],
        blockers: [{ attackerId: 'attacker', blockerId: 'blocker' }],
    })).toEqual([
        {
            key: 'attack:attacker:defender',
            kind: 'attack',
            sourceCardId: 'attacker',
            targetCardId: '',
            targetPlayerId: 'defender',
        },
        {
            key: 'block:blocker:attacker',
            kind: 'block',
            sourceCardId: 'blocker',
            targetCardId: 'attacker',
            targetPlayerId: '',
        },
    ]);
    expect(pixiCombatLinks({
        attackers: [{
            attacker_id: 'attacker',
            defender: { permanent_id: 'planeswalker' },
            defending_player_id: 'defender',
        }],
    })[0]).toEqual(expect.objectContaining({
        sourceCardId: 'attacker',
        targetCardId: 'planeswalker',
        targetPlayerId: '',
    }));
});

test('hovered hand card grows upward, stays upright-sized inside the viewport', () => {
    const band = { x0: 0, x1: 1280, y0: 560, y1: 760 };
    const fan = pixiHandFan({ band, cardCount: 7, height: 800, width: 1280 });
    fan.forEach(rest => {
        const pose = pixiHandHoverPose({ band, height: 800, rest, width: 1280 });
        const restBottom = rest.y + 166 * rest.scale / 2;
        expect(pose.scale).toBeGreaterThan(rest.scale);
        expect(pose.y).toBeLessThanOrEqual(rest.y);
        expect(pose.y + 166 * pose.scale / 2).toBeLessThanOrEqual(restBottom);
        expect(pose.y - 166 * pose.scale / 2).toBeGreaterThanOrEqual(0);
        expect(pose.x - 118 * pose.scale / 2).toBeGreaterThanOrEqual(0);
        expect(pose.x + 118 * pose.scale / 2).toBeLessThanOrEqual(1280);
    });
});

test('hovered hand card is clamped on small viewports', () => {
    const pose = pixiHandHoverPose({ height: 220, rest: { scale: 1, x: 10, y: 150 }, width: 300 });
    expect(pose.y - 166 * pose.scale / 2).toBeGreaterThanOrEqual(8 - 1e-9);
    expect(pose.y + 166 * pose.scale / 2).toBeLessThanOrEqual(212 + 1e-9);
    expect(pose.x - 118 * pose.scale / 2).toBeGreaterThanOrEqual(8 - 1e-9);
});

test('cards exiled with a permanent show beside it, inside the room the row gives them', () => {
    expect(pixiLinkedExileFan({ count: 0 })).toEqual({ beside: 0, offsets: [], scale: 0.92 });
    for (const tapped of [false, true]) {
        for (const count of [1, 2, 6]) {
            const { beside, offsets, scale } = pixiLinkedExileFan({ count, tapped });
            const edge = (tapped ? 166 : 118) / 2;
            const ends = offsets.map(offset => offset + (166 * scale) / 2 - edge);
            expect(ends[0], 'its art shows, not only an edge').toBeGreaterThan(50);
            expect(ends.at(-1)).toBeCloseTo(beside);
            expect(beside, 'many cards stay narrower than one more tapped card').toBeLessThan(166);
        }
    }
    const [alone] = pixiRowSlots({ band: { x0: 0, x1: 1000, y0: 0, y1: 200 }, cards: [{}] });
    const [mox, next] = pixiRowSlots({ band: { x0: 0, x1: 1000, y0: 0, y1: 200 }, cards: [{ beside: 64 }, {}] });
    expect(next.x - mox.x).toBeCloseTo(((118 + 64) / 2 + 118 / 2) * alone.scale + 8);
});
