import { nextTick, onMounted, onUpdated, shallowRef } from 'vue';
import { pixiBoardZones } from '../helpers/PixiBoardZones.mjs';

// What the unrolled zones keep clear of, read from the page: its size is the text's and the host's.
const SEAT_PARTS = ['.pixi-avatar', '.pixi-plate', '.pixi-commander-damages', '.pixi-mana-counters', '.pixi-mana-pool', '.pixi-zone-chips', '.pixi-zone-lists'];
const DOCK_PARTS = ['.pixi-extension-controls > *', '.pixi-decision-host > *', '.pixi-sandbox-prompt', '.pixi-actions-secondary', '.pixi-settings-menu', '.pixi-control-primary'];
const OTHER_PARTS = ['.pixi-prompt', '.pixi-game-corner'];
const GAP = 8;

/**
 * Measures the table after each layout and each update of the page, and places
 * the unrolled zones: `places` (zone id to box, see `pixiBoardZones`) and `seat`,
 * the local player's panel. `geometry()` gives what the canvas knows (board,
 * hand, counts, size), or null when there is nothing to place.
 */
export function usePixiBoardZones({ busy, geometry, tableRoot }) {
    const places = shallowRef({});
    const seat = shallowRef(null);
    let last = '';

    function measure() {
        const root = tableRoot.value;
        const known = root && !busy() ? geometry() : null;
        if (!known) return;
        const table = root.getBoundingClientRect();
        const box = element => {
            const { bottom, height, left, right, top, width } = element.getBoundingClientRect();
            return width && height ? { x0: left - table.left, x1: right - table.left, y0: top - table.top, y1: bottom - table.top } : null;
        };
        const boxes = selectors => [...root.querySelectorAll(selectors.join(','))].map(box).filter(Boolean);
        const of = (scope, parts) => parts.map(part => `${scope} ${part}`);
        const mine = boxes(of('.pixi-player-hud-local', SEAT_PARTS));
        const panel = mine.length ? {
            x0: Math.min(...mine.map(part => part.x0)),
            x1: Math.max(...mine.map(part => part.x1)),
            y0: Math.min(...mine.map(part => part.y0)),
            y1: Math.max(...mine.map(part => part.y1)),
        } : null;
        const [track] = boxes(['.pixi-turn-track']);
        const [notice] = boxes(['.pixi-sandbox-notice']);
        const next = pixiBoardZones({
            ...known,
            boxes: [...known.boxes ?? [], ...boxes([...DOCK_PARTS, ...OTHER_PARTS, ...of('.pixi-player-hud-opponent', SEAT_PARTS)])],
            left: Math.max(GAP, known.width * 0.016, track ? track.x1 + GAP : 0),
            seat: panel,
            // My piles stay in my half of a match.
            top: known.top ?? (notice ? notice.y1 + GAP : GAP),
        });
        const key = JSON.stringify([next, panel]);
        if (key === last) return;
        last = key;
        places.value = next;
        seat.value = panel;
    }

    onMounted(() => nextTick(measure));
    onUpdated(measure);
    return { measure, places, seat };
}
