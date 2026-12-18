import { describe, expect, test, vi } from 'vitest';
import {
    PIXI_SANDBOX_MAX_ACTIONS,
    pixiSandboxBar,
    pixiSandboxCardMenu,
    pixiSandboxCardShortcut,
    PIXI_SANDBOX_DOUBLE_TAP_MS,
    pixiSandboxMenuPosition,
    pixiSandboxTapper,
} from './PixiSandbox.mjs';

describe('sandbox table', () => {
    test('the hovered card takes its own menu letters; a real game and a disabled entry take none', () => {
        const sandbox = { sandbox: { actions: [{ id: 'draw', label: 'Draw', shortcut: 'D' }] }, players: [] };
        const card = { id: 'c1', menu: [
            { id: 'tap', label: 'Tap', shortcut: 'T' },
            { id: 'exile', label: 'Exile', shortcut: 'E', disabled: true },
        ] };
        expect(pixiSandboxCardShortcut(sandbox, card, 't')).toEqual(expect.objectContaining({ id: 'tap' }));
        expect(pixiSandboxCardShortcut(sandbox, { raw: card }, 'T')).toEqual(expect.objectContaining({ id: 'tap' }));
        expect(pixiSandboxCardShortcut(sandbox, card, 'e')).toBeNull();
        expect(pixiSandboxCardShortcut(sandbox, card, 'd')).toBeNull();
        expect(pixiSandboxCardShortcut(sandbox, null, 't')).toBeNull();
        expect(pixiSandboxCardShortcut({ players: [] }, card, 't')).toBeNull();
    });

    test('a real game has no sandbox bar and no card menu', () => {
        const card = { id: 'c1', menu: [{ id: 'play', label: 'Play' }] };
        expect(pixiSandboxBar({ players: [] })).toBeNull();
        expect(pixiSandboxBar(null)).toBeNull();
        expect(pixiSandboxCardMenu({ players: [] }, card)).toEqual([]);
    });

    test('keeps valid actions only, in order and within the limit', () => {
        const actions = [
            { id: 'draw', label: 'Draw', shortcut: 'D', primary: true },
            { id: '', label: 'No id' },
            { id: 'shuffle' },
            { id: 'next', label: 'Next turn', disabled: true },
            ...Array.from({ length: 30 }, (_, index) => ({ id: `a${index}`, label: `A${index}` })),
        ];
        const bar = pixiSandboxBar({ sandbox: { notice: '  Sandbox: no rules are enforced.  ', actions } });
        expect(bar.notice).toBe('Sandbox: no rules are enforced.');
        expect(bar.actions).toHaveLength(PIXI_SANDBOX_MAX_ACTIONS);
        expect(bar.actions[0]).toEqual({ id: 'draw', label: 'Draw', shortcut: 'D', primary: true, disabled: false });
        expect(bar.actions[1]).toEqual(expect.objectContaining({ id: 'next', disabled: true }));
    });

    test('reads a card menu from the card or its raw data', () => {
        const scene = { sandbox: { actions: [] } };
        expect(pixiSandboxCardMenu(scene, { menu: [{ id: 'tap', label: 'Tap' }] }).map(entry => entry.id)).toEqual(['tap']);
        expect(pixiSandboxCardMenu(scene, { raw: { menu: [{ id: 'exile', label: 'Exile' }] } }).map(entry => entry.id)).toEqual(['exile']);
        expect(pixiSandboxCardMenu(scene, { menu: 'nope' })).toEqual([]);
    });

    test('opens the menu at the pointer but inside the table', () => {
        const table = { width: 1000, height: 600 };
        expect(pixiSandboxMenuPosition({ x: 100, y: 120 }, table, { width: 200, height: 240 })).toEqual({ left: 100, top: 120 });
        expect(pixiSandboxMenuPosition({ x: 990, y: 590 }, table, { width: 200, height: 240 })).toEqual({ left: 792, top: 352 });
        expect(pixiSandboxMenuPosition(null, table, { width: 200, height: 240 })).toEqual({ left: 500, top: 300 });
    });

    test('a single tap waits out the double-tap window, so its menu never covers the second tap', () => {
        vi.useFakeTimers();
        try {
            const taps = pixiSandboxTapper();
            const single = vi.fn();
            const double = vi.fn();
            taps.tap(single, double);
            vi.advanceTimersByTime(PIXI_SANDBOX_DOUBLE_TAP_MS - 1);
            expect(single).not.toHaveBeenCalled();
            taps.tap(single, double);
            expect(double).toHaveBeenCalledTimes(1);
            vi.advanceTimersByTime(PIXI_SANDBOX_DOUBLE_TAP_MS * 2);
            expect(single).not.toHaveBeenCalled();

            taps.tap(single, double);
            vi.advanceTimersByTime(PIXI_SANDBOX_DOUBLE_TAP_MS);
            expect(single).toHaveBeenCalledTimes(1);
            taps.tap(single, double);
            taps.cancel();
            vi.advanceTimersByTime(PIXI_SANDBOX_DOUBLE_TAP_MS);
            expect(single).toHaveBeenCalledTimes(1);
            expect(double).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });
});
