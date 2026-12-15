import { describe, expect, test } from 'vitest';
import { pixiBroadcastSafeArea, pixiCameraClip, pixiCameraShot } from './camera.mjs';

const view = { height: 1080, width: 1920 };

describe('pixiCameraShot', () => {
    test('aims at the card centre with a zoom that fills 45 % of the height, from 1.2 to 1.35', () => {
        // 0.45 × 1080 / 380 = 1.278…
        expect(pixiCameraShot({ height: 380, viewport: view, width: 272, x: 800, y: 300 })).toEqual({ x: 936, y: 490, zoom: 1.27 });
        expect(pixiCameraShot({ height: 100, viewport: view, width: 72, x: 800, y: 300 }).zoom).toBe(1.35);
        expect(pixiCameraShot({ height: 600, viewport: view, width: 430, x: 800, y: 200 }).zoom).toBe(1.2);
    });

    test('never zooms past what the safe area holds, and not at all when the card cannot fit', () => {
        const insets = { bottom: 170, left: 360, right: 360, top: 150 };
        // Safe height 760: a 680 px card fits at most at 1.11, under the 1.2 floor.
        expect(pixiCameraShot({ height: 680, insets, viewport: view, width: 480, x: 800, y: 200 }).zoom).toBe(1.11);
        expect(pixiCameraShot({ height: 800, insets, viewport: view, width: 570, x: 800, y: 100 })).toBeNull();
    });

    test('clamps the pan so the zoomed card stays clear of the overlay band and the board covers the view', () => {
        const low = { height: 168, insets: { bottom: 200 }, viewport: view, width: 120, x: 900, y: 700 };
        const shot = pixiCameraShot(low);
        const bottom = shot.y + shot.zoom * (low.y + low.height - shot.y);
        expect(bottom).toBeLessThanOrEqual(880 + 1e-6);
        // A card at the very edge: the origin stays inside the view.
        const edge = pixiCameraShot({ height: 168, viewport: view, width: 120, x: 1850, y: 20 });
        expect(edge.x).toBeLessThanOrEqual(1920);
        expect(edge.y).toBeGreaterThanOrEqual(0);
    });

    test('no shot without a card', () => {
        expect(pixiCameraShot(null)).toBeNull();
        expect(pixiCameraShot({ height: 0, viewport: view, width: 0, x: 0, y: 0 })).toBeNull();
    });
});

describe('broadcast safe area', () => {
    test('150 px top, 360 px sides, 170 px bottom at 1080p, scaled', () => {
        expect(pixiBroadcastSafeArea(1080)).toEqual({ bottom: 170, left: 360, right: 360, top: 150 });
        expect(pixiBroadcastSafeArea(720)).toEqual({ bottom: 170 * 2 / 3, left: 240, right: 240, top: 100 });
    });

    test('the clip shows exactly the safe area once zoomed, and the card stays inside it', () => {
        const viewport = { height: 1080, width: 1920 };
        const safe = pixiBroadcastSafeArea(1080);
        const card = { height: 168, insets: safe, viewport, width: 120, x: 400, y: 120 };
        const shot = pixiCameraShot(card);
        const screen = (local, origin) => origin + (local - origin) * shot.zoom;
        expect(screen(card.y, shot.y)).toBeGreaterThanOrEqual(150 - 1e-6);
        expect(screen(card.x, shot.x)).toBeGreaterThanOrEqual(360 - 1e-6);
        const clip = pixiCameraClip(shot, viewport, safe);
        expect(screen(clip.top, shot.y)).toBeCloseTo(150, 6);
        expect(screen(viewport.width - clip.right, shot.x)).toBeCloseTo(1560, 6);
    });
});
