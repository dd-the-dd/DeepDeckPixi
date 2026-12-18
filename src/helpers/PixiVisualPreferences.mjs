/**
 * Visual preferences: how the table looks to this viewer, never what the game
 * is. They are declared once here (key, label, default, kind) and the settings
 * menu's "Visual preferences" section draws one control per entry: a new
 * preference is one more entry, with no code of its own in the menu. The
 * choices are saved on the device and are the same in a sandbox, a match and
 * a spectated game.
 *
 * `label` names a key of the `preferences` label group (see PixiLabels.mjs).
 * `modes` limits an entry to some view modes (the scene's own mode).
 */
export const PIXI_VISUAL_PREFERENCES = Object.freeze([
    Object.freeze({ key: 'zoneListGraveyard', label: 'zoneListGraveyard', kind: 'toggle', default: true }),
    Object.freeze({ key: 'zoneListExile', label: 'zoneListExile', kind: 'toggle', default: true }),
    Object.freeze({ key: 'zoneListSideboard', label: 'zoneListSideboard', kind: 'toggle', default: true }),
    Object.freeze({ key: 'zoneListOpponents', label: 'zoneListOpponents', kind: 'toggle', default: true }),
    Object.freeze({ key: 'zoneListPinned', label: 'zoneListPinned', kind: 'toggle', default: false }),
    Object.freeze({ key: 'animateCardMoves', label: 'animateCardMoves', kind: 'toggle', default: true }),
    Object.freeze({
        key: 'spectatorPresentation',
        label: 'spectatorPresentation',
        kind: 'choice',
        options: Object.freeze(['artistic', 'standard']),
        default: 'artistic',
        modes: Object.freeze(['spectator']),
    }),
]);

const STORAGE_KEY = 'deepdeck-pixi:visual-preferences';

function valid(preference, value) {
    if (preference.kind === 'toggle') return typeof value === 'boolean';
    return preference.options.includes(value);
}

/**
 * Every preference's value: the viewer's saved choice, else the host's default
 * (`hostDefaults`), else the declared default. Unknown keys and values of the
 * wrong kind are ignored.
 */
export function resolvePixiVisualPreferences(saved, hostDefaults, declared = PIXI_VISUAL_PREFERENCES) {
    return Object.fromEntries(declared.map(preference => {
        const own = saved?.[preference.key];
        const host = hostDefaults?.[preference.key];
        const value = valid(preference, own) ? own : valid(preference, host) ? host : preference.default;
        return [preference.key, value];
    }));
}

/** The entries the menu shows in a view mode, with their labels and current values. */
export function pixiVisualPreferenceControls(values, labels, viewMode, declared = PIXI_VISUAL_PREFERENCES) {
    return declared
        .filter(preference => !preference.modes || preference.modes.includes(viewMode))
        .map(preference => ({
            key: preference.key,
            kind: preference.kind,
            label: labels?.[preference.label] ?? preference.key,
            value: values?.[preference.key] ?? preference.default,
            options: (preference.options ?? []).map(option => ({ value: option, label: labels?.[option] ?? option })),
        }));
}

/** The viewer's saved choices only (a partial object), or an empty one. */
export function loadPixiVisualPreferences(storage = globalThis.localStorage) {
    try {
        const saved = JSON.parse(storage?.getItem?.(STORAGE_KEY) ?? 'null');
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch {
        return {};
    }
}

/** Saves one choice beside the others already saved. */
export function savePixiVisualPreference(key, value, storage = globalThis.localStorage) {
    const preference = PIXI_VISUAL_PREFERENCES.find(entry => entry.key === key);
    if (!preference || !valid(preference, value)) return loadPixiVisualPreferences(storage);
    const saved = { ...loadPixiVisualPreferences(storage), [key]: value };
    try {
        storage?.setItem?.(STORAGE_KEY, JSON.stringify(saved));
    } catch {
        // Private browsing or a full storage: the choice lasts for this visit only.
    }
    return saved;
}
