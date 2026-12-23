import { describe, expect, test } from 'vitest';
import {
    PIXI_VISUAL_PREFERENCES,
    loadPixiVisualPreferences,
    pixiVisualPreferenceControls,
    resolvePixiVisualPreferences,
    savePixiVisualPreference,
} from './PixiVisualPreferences.mjs';
import { defaultPixiLabels } from './PixiLabels.mjs';
import { pixiTableLayers } from './PixiTableModes.mjs';

function memoryStorage() {
    const store = new Map();
    return { store, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
}

describe('visual preferences', () => {
    test('are declared once, each with a key, a label, a kind and a default, and a French label', () => {
        for (const preference of PIXI_VISUAL_PREFERENCES) {
            expect(preference).toEqual(expect.objectContaining({ key: expect.any(String), label: expect.any(String) }));
            expect(['toggle', 'choice']).toContain(preference.kind);
            expect(defaultPixiLabels.preferences[preference.label], preference.key).toEqual(expect.any(String));
            for (const option of preference.options ?? []) expect(defaultPixiLabels.preferences[option]).toEqual(expect.any(String));
        }
        expect(defaultPixiLabels.preferences.title).toBe('Préférences visuelles');
    });

    test('resolve the saved choice, else the host default, else the declared default', () => {
        const values = resolvePixiVisualPreferences(
            { zoneListPinned: true, spectatorPresentation: 'cinema', unknown: 1 },
            { zoneListPinned: false, zoneListExile: false, spectatorPresentation: 'standard' },
        );
        expect(values).toEqual({
            zoneListGraveyard: true,
            zoneListExile: false,
            zoneListSideboard: true,
            zoneListOpponents: false,
            zoneListPinned: true,
            animateCardMoves: true,
            spectatorPresentation: 'standard',
        });
    });

    test('the menu draws one control per declared entry of the view mode, generically', () => {
        const declared = [
            { key: 'a', label: 'a', kind: 'toggle', default: false },
            { key: 'b', label: 'b', kind: 'choice', options: ['x', 'y'], default: 'x', modes: ['spectator'] },
        ];
        const labels = { a: 'Show A', b: 'Pick B', x: 'Ex', y: 'Why' };
        expect(pixiVisualPreferenceControls({ a: true }, labels, 'player', declared)).toEqual([
            { key: 'a', kind: 'toggle', label: 'Show A', value: true, options: [] },
        ]);
        expect(pixiVisualPreferenceControls({}, labels, 'spectator', declared)[1]).toEqual({
            key: 'b', kind: 'choice', label: 'Pick B', value: 'x', options: [{ value: 'x', label: 'Ex' }, { value: 'y', label: 'Why' }],
        });
    });

    test('saves each choice beside the others, and ignores what is not declared', () => {
        const storage = memoryStorage();
        expect(loadPixiVisualPreferences(storage)).toEqual({});
        savePixiVisualPreference('zoneListPinned', true, storage);
        savePixiVisualPreference('spectatorPresentation', 'standard', storage);
        savePixiVisualPreference('spectatorPresentation', 'cinema', storage);
        savePixiVisualPreference('nope', true, storage);
        expect(loadPixiVisualPreferences(storage)).toEqual({ zoneListPinned: true, spectatorPresentation: 'standard' });
        storage.store.set('deepdeck-pixi:visual-preferences', '[1]');
        expect(loadPixiVisualPreferences(storage)).toEqual({});
        expect(() => savePixiVisualPreference('zoneListPinned', true, { getItem: () => null, setItem() { throw new Error('full'); } })).not.toThrow();
    });

    test('a spectator\'s Standard presentation is the player\'s table without its actions', () => {
        const artistic = pixiTableLayers('spectator');
        const standard = pixiTableLayers('spectator', { presentation: 'standard' });
        const player = pixiTableLayers('player');
        expect(artistic.scoreboard && artistic.story && artistic.cinematic).toBe(true);
        expect(standard).toEqual({ ...player, actions: false, handCastables: false, prompt: false, spectatorControls: true });
        expect(pixiTableLayers('player', { presentation: 'standard' }), 'players are unaffected').toEqual(player);
        expect(pixiTableLayers('spectator', { presentation: 'standard', portrait: true }).scoreboard, 'a Short keeps its scorebug').toBe(true);
    });
});
