import { describe, expect, test } from 'vitest';
import { pixiCameraShot } from './camera.mjs';

const view = { height: 1080, width: 1920 };

describe('pixiCameraShot', () => {
    test('aims at the card centre with a zoom that fills 45 % of the height, from 1.2 to 1.8', () => {
        // 0.45 × 1080 / 300 = 1.62
        expect(pixiCameraShot({ height: 300, viewport: view, width: 215, x: 800, y: 300 })).toEqual({ x: 907.5, y: 450, zoom: 1.62 });
        expect(pixiCameraShot({ height: 100, viewport: view, width: 72, x: 800, y: 300 }).zoom).toBe(1.8);
        expect(pixiCameraShot({ height: 600, viewport: view, width: 430, x: 800, y: 200 }).zoom).toBe(1.2);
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
