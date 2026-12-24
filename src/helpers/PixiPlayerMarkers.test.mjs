import { describe, expect, it } from 'vitest';
import { PIXI_DUNGEONS, pixiPlayerMarkers } from './PixiPlayerMarkers.mjs';

describe('player markers', () => {
    const modifiers = [
        { kind: 'dungeonPosition', playerId: 'a', dungeonId: 'builtin-dungeon:undercity', room: 'Arena' },
        { kind: 'initiative', playerId: 'b' },
        { kind: 'ringEmblem', playerId: 'a', level: 2, bearerId: 'c1' },
        { kind: 'noMaximumHandSize', playerId: 'a' },
    ];

    it('shows each player their own markers, with the room or the level', () => {
        const [dungeon, ring, ...others] = pixiPlayerMarkers(modifiers, 'a');
        expect(others).toEqual([]);
        expect(dungeon).toMatchObject({ id: 'marker:a:dungeonPosition', name: 'Undercity · Arena', marker: { note: 'Arena' } });
        expect(dungeon.marker.area).toBe(PIXI_DUNGEONS.undercity.rooms.Arena);
        expect(ring).toMatchObject({ name: 'The Ring · 2', marker: { area: null, note: '2' } });
        expect(pixiPlayerMarkers(modifiers, 'b').map(card => card.name)).toEqual(['The Initiative']);
    });

    it('still names the room of a dungeon it does not know, and reads nothing from no modifiers', () => {
        const [card] = pixiPlayerMarkers([{ kind: 'dungeonPosition', playerId: 'a', dungeonId: 'x', room: 'Cave' }], 'a');
        expect(card).toMatchObject({ name: 'Dungeon · Cave', imageUrl: '', marker: { area: null, note: 'Cave' } });
        expect(pixiPlayerMarkers(undefined, 'a')).toEqual([]);
    });

    it('outlines rooms inside the card', () => {
        for (const { rooms } of Object.values(PIXI_DUNGEONS)) {
            for (const [x0, y0, x1, y1] of Object.values(rooms)) {
                expect(x0 >= 0 && x0 < x1 && x1 <= 1 && y0 >= 0 && y0 < y1 && y1 <= 1).toBe(true);
            }
        }
    });
});
