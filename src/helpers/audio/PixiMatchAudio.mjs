// The table's sound, without a framework: effects for each cue, director
// stingers over them, and under them the adaptive music of the chosen theme.
// PixiMatchSound.vue drives it from props; any host may drive it directly.
import { AmbientMixer, applyVolumes, createSoundGraph, disposeSoundGraph, duckMusic, playCue, playStinger, STINGER_CUES, STINGER_SECONDS } from './audioEngine.mjs';
import { CUE_IMPORTANCE } from './matchCues.mjs';
import { resolveMusicTheme } from './musicThemeChoice.mjs';
import { isMusicThemeId, MUSIC_THEMES } from './musicThemes.mjs';

/** Sound preferences: master, music and effects volumes 0–100, chimes, and the music theme choice. */
export const DEFAULT_SOUND_SETTINGS = Object.freeze({ enabled: true, volume: 25, chimes: false, music: 20, effects: 100, voice: 100, theme: 'auto' });

/** A game-ending stinger and the engine's finish cue within this window play only once. */
export const ENDING_WINDOW_SECONDS = 4;
const ENDINGS = new Set(['victory', 'elimination']);

const percent = (value, fallback) => {
    const number = Number(value);
    return value !== undefined && value !== null && Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : fallback;
};

/** Settings with every field present and in range. */
export function normalizeSoundSettings(settings = {}) {
    const raw = settings ?? {};
    const theme = raw.theme === 'auto' || raw.theme === 'shuffle' || isMusicThemeId(raw.theme) ? raw.theme : DEFAULT_SOUND_SETTINGS.theme;
    return {
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_SOUND_SETTINGS.enabled,
        volume: percent(raw.volume, DEFAULT_SOUND_SETTINGS.volume),
        chimes: typeof raw.chimes === 'boolean' ? raw.chimes : DEFAULT_SOUND_SETTINGS.chimes,
        music: percent(raw.music, DEFAULT_SOUND_SETTINGS.music),
        effects: percent(raw.effects, DEFAULT_SOUND_SETTINGS.effects),
        voice: percent(raw.voice, DEFAULT_SOUND_SETTINGS.voice),
        theme,
    };
}

/**
 * One table's audio. `update()` takes what the table shows (settings, music
 * layer, director tension, the decks' theme, the game key, whether the page
 * is hidden); `cue()` and `stinger()` play effects. `onState` hears
 * `{ running, needsGesture, error, theme }` whenever one of them changes.
 * Browsers start audio only after a gesture: the first pointer or key press
 * anywhere on the page resumes it.
 */
export class PixiMatchAudio {
    constructor({ createContext = () => new AudioContext(), document: page = globalThis.document, onState = () => {}, createMixer = graph => new AmbientMixer(graph) } = {}) {
        this.createContext = createContext;
        this.page = page;
        this.onState = onState;
        this.createMixer = createMixer;
        this.context = null;
        this.graph = null;
        this.mixer = null;
        this.voices = new Set();
        this.stingerVoices = new Set();
        this.lastEnding = -Infinity;
        this.lastSound = { time: -Infinity, priority: 0 };
        this.input = { settings: normalizeSoundSettings(), layer: 'silent', tension: null, autoTheme: 'arena', gameKey: '', hidden: false };
        this.state = { running: false, needsGesture: false, error: '', theme: 'arena' };
        this.resume = () => { if (this.input.settings.enabled && this.context?.state !== 'running') void this.unlock(); };
        this.listening = false;
        this.disposed = false;
    }

    setState(change) {
        const next = { ...this.state, ...change };
        if (Object.keys(next).some(key => next[key] !== this.state[key])) { this.state = next; this.onState({ ...next }); }
    }

    /** The theme the current game plays. */
    get theme() {
        const { settings, autoTheme, gameKey } = this.input;
        return resolveMusicTheme(settings.theme, isMusicThemeId(autoTheme) ? autoTheme : 'arena', gameKey);
    }

    initialize() {
        if (!this.context || this.context.state === 'closed') {
            this.context = this.createContext();
            this.graph = createSoundGraph(this.context);
            this.mixer = this.createMixer(this.graph);
            applyVolumes(this.graph, this.input.settings);
        }
        return this.context;
    }

    /** Creates or resumes the audio context; keeps trying on the next gesture while the browser refuses. */
    async unlock() {
        if (this.disposed) return;
        try {
            const audio = this.initialize();
            this.setState({ needsGesture: audio.state !== 'running' });
            await audio.resume();
            this.setState({ needsGesture: audio.state !== 'running', running: audio.state === 'running', error: '' });
            this.applyMusic();
        } catch {
            this.setState({ error: 'Audio is unavailable in this browser.' });
        }
    }

    listen(on) {
        if (!this.page || on === this.listening) return;
        this.listening = on;
        const method = on ? 'addEventListener' : 'removeEventListener';
        this.page[method]('pointerdown', this.resume, true);
        this.page[method]('keydown', this.resume, true);
    }

    /** What the table shows now; any field may be left out to keep its value. */
    update(input = {}) {
        if (this.disposed) return;
        const before = this.input;
        const settings = 'settings' in input ? normalizeSoundSettings(input.settings) : before.settings;
        this.input = { ...before, ...input, settings };
        if (settings.enabled && (!before.settings.enabled || !this.context)) { this.listen(true); void this.unlock(); }
        if (!settings.enabled && before.settings.enabled) { this.stopCues(); this.mixer?.stop(); this.listen(false); }
        if (this.graph) applyVolumes(this.graph, settings);
        if (!settings.volume || !settings.effects) this.stopCues();
        this.applyMusic();
    }

    applyMusic() {
        const { settings, layer, tension, hidden } = this.input;
        const theme = this.theme;
        this.setState({ theme });
        if (!this.mixer) return;
        if (!settings.enabled || !this.state.running || !settings.volume || !settings.music || hidden) { this.mixer.stop(); return; }
        this.mixer.setTheme(MUSIC_THEMES[theme]);
        this.mixer.setIntensity(tension ?? 0.5);
        this.mixer.request(layer ?? 'silent');
    }

    playable() {
        const { settings } = this.input;
        const audio = this.context;
        return settings.enabled && audio && this.graph && settings.volume && settings.effects && audio.state === 'running' ? audio : null;
    }

    track(set, played) {
        for (const node of played) {
            set.add(node);
            const ended = node.onended;
            node.onended = event => { set.delete(node); if (typeof ended === 'function') ended.call(node, event); };
        }
    }

    /** One effect cue; `amount` sizes it (life lost, life gained, mana value). */
    cue(cue, amount = 0) {
        const audio = this.playable();
        if (!cue || !audio || !(cue in CUE_IMPORTANCE)) return;
        // Phase and turn chimes repeat many times per turn: only when chosen in the settings.
        if (!this.input.settings.chimes && (cue === 'phase' || cue === 'turn')) return;
        // At most one short gesture at a time, prioritizing important events.
        if (audio.currentTime - this.lastSound.time < 0.1 && CUE_IMPORTANCE[cue] <= this.lastSound.priority) return;
        if (this.voices.size && CUE_IMPORTANCE[cue] < this.lastSound.priority) return;
        if (cue === 'finish') {
            // The director's victory fanfare already ended the game.
            if (audio.currentTime - this.lastEnding < ENDING_WINDOW_SECONDS) return;
            this.lastEnding = audio.currentTime;
        }
        // A new cue cuts the previous cue, never a director stinger.
        for (const node of this.voices) { try { node.stop(); } catch { /* Already ended. */ } }
        this.voices.clear();
        this.lastSound = { time: audio.currentTime, priority: CUE_IMPORTANCE[cue] };
        if (STINGER_CUES.has(cue)) duckMusic(this.graph, cue === 'finish' ? 2.2 : undefined);
        this.track(this.voices, playCue(this.graph, cue, amount));
    }

    /** A director stinger, over the cues, with the music ducked. */
    stinger(sound) {
        const audio = this.playable();
        if (!audio || !(sound in STINGER_SECONDS)) return;
        if (ENDINGS.has(sound)) {
            if (audio.currentTime - this.lastEnding < ENDING_WINDOW_SECONDS) return;
            this.lastEnding = audio.currentTime;
        }
        duckMusic(this.graph, STINGER_SECONDS[sound]);
        this.track(this.stingerVoices, playStinger(this.graph, sound));
    }

    /** Stops the effects and stingers still sounding. */
    stopCues() {
        for (const set of [this.voices, this.stingerVoices]) {
            for (const node of set) { try { node.stop(); } catch { /* Already ended. */ } }
            set.clear();
        }
    }

    dispose() {
        this.disposed = true;
        this.listen(false);
        this.stopCues();
        this.mixer?.stop();
        if (this.graph) disposeSoundGraph(this.graph);
        void this.context?.close?.();
        this.context = null;
        this.graph = null;
        this.mixer = null;
    }
}
