/**
 * Broadcast settings and presets (contract 3). Every broadcast element is a
 * boolean; `format` and `level` pick the clip shape and the commentary depth.
 * The tuning values are the director's pacing knobs, kept with the settings
 * so a preset can change the rhythm (shorts cut harder than full matches).
 */

export const BROADCAST_SETTING_KEYS = Object.freeze([
    'coldOpen', 'intro', 'topThree', 'decklists', 'plan', 'momentum', 'coach', 'casters', 'lowerThirds',
    'stingers', 'timelapse', 'outro', 'music',
]);

const TUNING = Object.freeze({
    // Playback rate of frames that are neither quiet nor near a highlight.
    activeRate: 1,
    // Live delay: 8 s of frames at the default frame duration.
    bufferMs: 8000,
    // Playback time of one frame at rate 1.
    frameMs: 900,
    // Frames of normal speed kept before a highlight.
    leadInFrames: 3,
    // Score from which a highlight gets a lower third, a focus and a sound.
    lowerThirdThreshold: 0.35,
    // Quiet frames in a row before the time-lapse starts.
    minDeadFrames: 3,
    // Score from which a highlight earns a stinger, and the least playback time between two.
    stingerSpacingMs: 20000,
    stingerThreshold: 0.7,
    // Time-lapse rate (2 to 4).
    timelapseRate: 3,
    // Score from which a highlight can be the cold open (critique 2).
    coldOpenThreshold: 0.6,
});

const OFF = Object.fromEntries(BROADCAST_SETTING_KEYS.map(key => [key, false]));

export const BROADCAST_PRESETS = Object.freeze({
    // Watching: the matchup panels and the coach, no direction.
    spectator: Object.freeze({
        ...OFF,
        coach: true,
        decklists: true,
        format: '16:9',
        level: 'beginner',
        momentum: true,
        plan: true,
        topThree: true,
        ...TUNING,
    }),
    // A full match for an audience: everything on.
    broadcast: Object.freeze({
        ...Object.fromEntries(BROADCAST_SETTING_KEYS.map(key => [key, true])),
        format: '16:9',
        level: 'beginner',
        ...TUNING,
    }),
    // A vertical clip: hook first, stingers, no intro, hard time-lapse.
    short: Object.freeze({
        ...OFF,
        casters: true,
        coldOpen: true,
        format: '9:16',
        level: 'beginner',
        lowerThirds: true,
        momentum: true,
        music: true,
        outro: true,
        stingers: true,
        timelapse: true,
        ...TUNING,
        activeRate: 2,
        leadInFrames: 2,
        minDeadFrames: 2,
        stingerSpacingMs: 8000,
        stingerThreshold: 0.65,
        timelapseRate: 4,
    }),
});

/**
 * Settings from a preset name, a settings object, or `{ preset, ...overrides }`.
 * Unknown presets fall back to `spectator`; the time-lapse rate is kept in [2, 4].
 */
export function resolveBroadcastSettings(input = 'spectator') {
    const value = typeof input === 'string' ? { preset: input } : { ...(input ?? {}) };
    const base = BROADCAST_PRESETS[value.preset] ?? BROADCAST_PRESETS.spectator;
    const settings = { ...base };
    for (const [key, entry] of Object.entries(value)) {
        if (key === 'preset' || entry === undefined) continue;
        if (BROADCAST_SETTING_KEYS.includes(key)) settings[key] = Boolean(entry);
        else if (key === 'format') settings.format = entry === '9:16' ? '9:16' : '16:9';
        else if (key === 'level') settings.level = entry === 'expert' ? 'expert' : 'beginner';
        else if (key in TUNING && Number.isFinite(Number(entry))) settings[key] = Number(entry);
    }
    settings.timelapseRate = Math.min(4, Math.max(2, settings.timelapseRate));
    settings.activeRate = Math.min(settings.timelapseRate, Math.max(1, settings.activeRate));
    settings.preset = BROADCAST_PRESETS[value.preset] ? value.preset : 'spectator';
    return settings;
}
