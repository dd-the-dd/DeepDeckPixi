import { describe, expect, test, vi } from 'vitest';
import {
    PIXI_SANDBOX_MAX_ACTIONS,
    pixiSandboxBar,
    pixiSandboxCardAt,
    pixiSandboxCardMenu,
    pixiSandboxCardShortcut,
    PIXI_SANDBOX_DOUBLE_TAP_MS,
    pixiFloatingMenuPlacement,
    pixiSandboxTapper,
} from './PixiSandbox.mjs';

describe('sandbox table', () => {
    test('a card entry with its own number keeps it, one without stays bare', () => {
        const menu = [{ id: 'make-token:0', label: 'Create Treasure (free)', counted: true, count: 2, maximum: 100 }, { id: 'tap', label: 'Tap', count: 4 }];
        expect(pixiSandboxCardMenu({ sandbox: { actions: [] } }, { menu }).map(({ counted, count, maximum }) => [counted, count, maximum]))
            .toEqual([[true, 2, 100], [undefined, undefined, undefined]]);
    });

    test('the card at a point: read again each time, on the canvas or in the page, hidden by what covers it', () => {
        const canvas = document.createElement('div');
        const drawn = canvas.appendChild(document.createElement('canvas'));
        const row = document.createElement('button');
        row.dataset.cardId = 'g1';
        const name = row.appendChild(document.createElement('span'));
        const at = { x: 5, y: 5 };
        // The hand closes up under a still pointer: the next card is there.
        const views = [{ sceneCard: { id: 'a' } }, { sceneCard: { id: 'b' } }];
        const table = element => ({ canvas, elementAt: () => element, hitTest: () => ({ parent: { parent: views[0] } }) });
        expect(pixiSandboxCardAt(at, table(drawn)).view.sceneCard.id).toBe('a');
        views.shift();
        expect(pixiSandboxCardAt(at, table(drawn)).view.sceneCard.id).toBe('b');
        expect(pixiSandboxCardAt(at, table(name))).toEqual({ id: 'g1' });
        expect(pixiSandboxCardAt(at, table(document.createElement('div'))), 'a window over the canvas').toBeNull();
        expect(pixiSandboxCardAt(null, table(drawn))).toBeNull();
    });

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
        // An ability of several steps is said in full.
        const label = `End step: ${'Draw 1, '.repeat(12)}…`;
        expect(pixiSandboxCardMenu(scene, { menu: [{ id: 'ability:0', label }, { id: 'ability:1', label }] }).map(entry => entry.label)).toEqual([label, label]);
    });

    test('a floating menu opens at the pointer, flips above or left when the page lacks room, and stays inside', () => {
        const page = { width: 1000, height: 600 };
        expect(pixiFloatingMenuPlacement({ x: 100, y: 120 }, { width: 200, height: 240 }, page)).toEqual({ left: 100, top: 120 });
        expect(pixiFloatingMenuPlacement({ x: 990, y: 590 }, { width: 200, height: 240 }, page), 'above and to the left').toEqual({ left: 790, top: 350 });
        expect(pixiFloatingMenuPlacement({ x: 500, y: 100 }, { width: 200, height: 900 }, page), 'taller than the page: from the top').toEqual({ left: 500, top: 8 });
        expect(pixiFloatingMenuPlacement(null, { width: 200, height: 240 }, page)).toEqual({ left: 500, top: 300 });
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
