import { describe, expect, test } from 'vitest';
import { pixiZoneListed, pixiZoneListEntries, pixiZoneListSettings } from './PixiZoneLists.mjs';

describe('zone lists', () => {
    test('the settings come from the visual preferences', () => {
        expect(pixiZoneListSettings({})).toEqual({ zones: ['graveyard', 'exile', 'sideboard'], opponents: true, pinned: false });
        expect(pixiZoneListSettings({ zoneListExile: false, zoneListOpponents: false, zoneListPinned: true }))
            .toEqual({ zones: ['graveyard', 'sideboard'], opponents: false, pinned: true });
    });

    test('a sideboard is listed for its owner only; the library never; opponents when asked', () => {
        const settings = pixiZoneListSettings({});
        const me = { id: 'a', local: true };
        const them = { id: 'b', local: false };
        expect(pixiZoneListed(settings, me, 'graveyard')).toBe(true);
        expect(pixiZoneListed(settings, them, 'exile')).toBe(true);
        expect(pixiZoneListed(settings, me, 'sideboard')).toBe(true);
        expect(pixiZoneListed(settings, them, 'sideboard')).toBe(false);
        expect(pixiZoneListed(settings, me, 'library')).toBe(false);
        expect(pixiZoneListed(pixiZoneListSettings({ zoneListOpponents: false }), them, 'graveyard')).toBe(false);
        expect(pixiZoneListed(pixiZoneListSettings({ zoneListGraveyard: false }), me, 'graveyard')).toBe(false);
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
});
