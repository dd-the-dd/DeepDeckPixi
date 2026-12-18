import { describe, expect, test } from 'vitest';
import {
    defaultPixiZoneLists,
    loadPixiZoneLists,
    pixiZoneListed,
    pixiZoneListEntries,
    resolvePixiZoneLists,
    savePixiZoneLists,
} from './PixiZoneLists.mjs';

describe('zone lists', () => {
    test('settings keep the known piles once each, and a boolean pin', () => {
        expect(resolvePixiZoneLists()).toEqual({ zones: ['graveyard', 'exile', 'sideboard'], pinned: false });
        expect(resolvePixiZoneLists({ zones: ['exile', 'library', 'exile', 'hand'], pinned: 1 })).toEqual({ zones: ['exile'], pinned: true });
        expect(resolvePixiZoneLists({ zones: [] }).zones).toEqual([]);
        expect(defaultPixiZoneLists.pinned).toBe(false);
    });

    test('a sideboard is listed for its owner only; the library never', () => {
        const settings = resolvePixiZoneLists();
        const me = { id: 'a', local: true };
        const them = { id: 'b', local: false };
        expect(pixiZoneListed(settings, me, 'graveyard')).toBe(true);
        expect(pixiZoneListed(settings, them, 'exile')).toBe(true);
        expect(pixiZoneListed(settings, me, 'sideboard')).toBe(true);
        expect(pixiZoneListed(settings, them, 'sideboard')).toBe(false);
        expect(pixiZoneListed(settings, me, 'library')).toBe(false);
        expect(pixiZoneListed({ zones: ['exile'] }, me, 'graveyard')).toBe(false);
    });

    test('lists names newest first, groups copies, and never names a face-down card', () => {
        const list = pixiZoneListEntries({
            id: 'exile',
            count: 7,
            cards: [
                { id: '1', name: 'Lightning Bolt' },
                { id: '2', name: 'Brainstorm' },
                { id: '3', name: 'Lightning Bolt' },
                { id: '4', name: 'Force of Will', faceDown: true },
                { id: '5', name: 'Ancestral Recall', faceDown: true, knownToViewer: true },
                { id: '6', name: '' },
            ],
        });
        expect(list.entries.map(entry => [entry.name, entry.count])).toEqual([
            ['Ancestral Recall', 1], ['Lightning Bolt', 2], ['Brainstorm', 1],
        ]);
        expect(list.entries[1].card.id).toBe('3');
        expect(list.total).toBe(7);
        expect(list.hidden, 'face down, nameless, and the one the engine only counts').toBe(3);
        expect(pixiZoneListEntries(null)).toEqual({ entries: [], total: 0, hidden: 0 });
    });

    test('the player\'s choice is saved on the device', () => {
        const store = new Map();
        const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
        expect(loadPixiZoneLists(storage)).toBeNull();
        savePixiZoneLists({ zones: ['graveyard'], pinned: true }, storage);
        expect(loadPixiZoneLists(storage)).toEqual({ zones: ['graveyard'], pinned: true });
        store.set('deepdeck-pixi:zone-lists', '{not json');
        expect(loadPixiZoneLists(storage)).toBeNull();
        expect(() => savePixiZoneLists({}, { setItem() { throw new Error('full'); } })).not.toThrow();
    });
});
