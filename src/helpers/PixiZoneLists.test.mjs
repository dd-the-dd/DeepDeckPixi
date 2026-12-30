import { describe, expect, test } from 'vitest';
import { pixiLibraryTopCard, pixiZoneListed, pixiZoneListEntries, pixiZoneListSettings } from './PixiZoneLists.mjs';

describe('zone lists', () => {
    test('the settings come from the visual preferences', () => {
        expect(pixiZoneListSettings({})).toEqual({ zones: ['graveyard', 'exile', 'sideboard'], opponents: false, pinned: true });
        expect(pixiZoneListSettings({ zoneListExile: false, zoneListOpponents: true, zoneListPinned: false }))
            .toEqual({ zones: ['graveyard', 'sideboard'], opponents: true, pinned: false });
    });

    test('mine are listed unless turned off; a sideboard for its owner in a sandbox only; the library never; opponents when asked', () => {
        const settings = pixiZoneListSettings({});
        const me = { id: 'a', local: true };
        const them = { id: 'b', local: false };
        expect(pixiZoneListed(settings, me, 'graveyard')).toBe(true);
        expect(pixiZoneListed(settings, them, 'exile'), 'folded unless asked').toBe(false);
        expect(pixiZoneListed(pixiZoneListSettings({ zoneListOpponents: true }), them, 'exile')).toBe(true);
        expect(pixiZoneListed(settings, me, 'sideboard'), 'not in a match').toBe(false);
        expect(pixiZoneListed(settings, me, 'sideboard', { sandbox: true })).toBe(true);
        expect(pixiZoneListed(settings, them, 'sideboard', { sandbox: true })).toBe(false);
        expect(pixiZoneListed(settings, me, 'library')).toBe(false);
        expect(pixiZoneListed(pixiZoneListSettings({ zoneListPinned: false }), me, 'graveyard')).toBe(false);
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

    test('the top card of a library is shown only when the scene says the viewer sees it', () => {
        const top = zone => pixiLibraryTopCard({ zones: [{ id: 'library', ...zone }] })?.name ?? null;
        const known = { id: '1', name: 'Ponder', knownToViewer: true };
        expect(top({ cards: [known], count: 40 }), 'a match gives the known card alone').toBe('Ponder');
        expect(top({ cards: [{ ...known, knownToViewer: false }], count: 40 })).toBeNull();
        expect(top({ cards: [{ faceDown: true, id: 'x', name: 'Library' }], count: 40 })).toBeNull();
        expect(top({ cards: [], count: 0 })).toBeNull();
        const pile = { cards: [{ id: '1', name: 'First' }, { id: '2', name: 'Second' }], closed: true, order: 'top-first' };
        expect(top(pile), 'a sandbox pile lies face down').toBeNull();
        expect(top({ ...pile, topShown: true })).toBe('First');
        expect(pixiLibraryTopCard(null)).toBeNull();
    });

    test('a click on grouped copies acts on one that can be acted on', () => {
        const cards = [{ id: '1', name: 'Bloodghast', actionable: true }, { id: '2', name: 'Bloodghast' }];
        expect(pixiZoneListEntries({ cards }).entries).toEqual([{ id: '2', name: 'Bloodghast', count: 2, card: cards[0] }]);
    });
});
