import { describe, expect, test, vi } from 'vitest';
import { DUCK_LEVEL, STINGER_SECONDS } from './audioEngine.mjs';
import { createFakeAudioContext } from './__fixtures__/fakeAudioContext.mjs';
import { DEFAULT_SOUND_SETTINGS, normalizeSoundSettings, PixiMatchAudio } from './PixiMatchAudio.mjs';

function setup(settings = {}) {
    const made = [];
    const page = new EventTarget();
    const states = [];
    const requests = [];
    const audio = new PixiMatchAudio({
        createContext: () => { const context = createFakeAudioContext(); made.push(context); return context; },
        document: page,
        onState: state => states.push(state),
        createMixer: () => ({
            setTheme: theme => requests.push(['theme', theme.id]),
            setIntensity: value => requests.push(['intensity', value]),
            request: layer => requests.push(['layer', layer]),
            stop: () => requests.push(['stop']),
        }),
    });
    audio.update({ settings: { ...DEFAULT_SOUND_SETTINGS, ...settings }, layer: 'calm' });
    return { audio, made, page, states, requests };
}
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const startedOscillators = context => context.nodes.filter(node => node.kind === 'oscillator' && node.started).length;

describe('the table audio controller', () => {
    test('settings are completed and clamped; unknown themes fall back to Auto', () => {
        expect(normalizeSoundSettings({ volume: 140, music: -3, theme: 'nope' })).toEqual({ ...DEFAULT_SOUND_SETTINGS, volume: 100, music: 0 });
        expect(normalizeSoundSettings({ theme: 'goblin', chimes: true }).theme).toBe('goblin');
    });

    test('starts the music of the chosen theme once audio runs, and follows layer and tension', async () => {
        const { audio, requests, states } = setup({ theme: 'crypt' });
        await flush();
        expect(states.at(-1)).toMatchObject({ running: true, needsGesture: false, theme: 'crypt' });
        expect(requests).toContainEqual(['theme', 'crypt']);
        expect(requests.at(-1)).toEqual(['layer', 'calm']);
        audio.update({ layer: 'climax', tension: 0.9 });
        expect(requests.slice(-2)).toEqual([['intensity', 0.9], ['layer', 'climax']]);
        audio.update({ hidden: true });
        expect(requests.at(-1)).toEqual(['stop']);
        audio.update({ hidden: false, settings: { ...DEFAULT_SOUND_SETTINGS, theme: 'auto' }, autoTheme: 'sylvan' });
        expect(states.at(-1).theme).toBe('sylvan');
        expect(requests).toContainEqual(['theme', 'sylvan']);
        audio.dispose();
    });

    test('Shuffle keeps one theme per game key', async () => {
        const { audio, states } = setup({ theme: 'shuffle' });
        audio.update({ gameKey: 'game-a' });
        const first = states.at(-1).theme;
        audio.update({ layer: 'tension' });
        expect(states.at(-1).theme).toBe(first);
        audio.dispose();
    });

    test('a suspended context waits for a gesture anywhere on the page', async () => {
        const page = new EventTarget();
        let context;
        const states = [];
        const audio = new PixiMatchAudio({
            createContext: () => { context = createFakeAudioContext({ state: 'suspended' }); return context; },
            document: page,
            onState: state => states.push(state),
        });
        audio.update({ settings: DEFAULT_SOUND_SETTINGS });
        await flush();
        expect(states.at(-1).needsGesture).toBe(true);
        context.resume = vi.fn(async () => { context.state = 'running'; });
        page.dispatchEvent(new Event('pointerdown'));
        await flush();
        expect(states.at(-1)).toMatchObject({ running: true, needsGesture: false });
        audio.dispose();
        expect(context.close).toHaveBeenCalled();
    });

    test('cues: chimes only when chosen, one at a time by importance, ducking the music for big ones', async () => {
        const { audio, made } = setup({ chimes: false });
        await flush();
        const [context] = made;
        const before = startedOscillators(context);
        audio.cue('phase');
        expect(startedOscillators(context)).toBe(before);
        audio.cue('damage', 3);
        const afterDamage = startedOscillators(context);
        expect(afterDamage).toBeGreaterThan(before);
        // A less important cue right after does not cut it.
        audio.cue('draw');
        expect(startedOscillators(context)).toBe(afterDamage);
        const duck = context.nodes.find(node => node.kind === 'gain' && node.gain.calls.some(([, value]) => value === DUCK_LEVEL));
        expect(duck).toBeTruthy();
        audio.dispose();
    });

    test('stingers duck the music; the game-ending stinger and the finish cue play once', async () => {
        const { audio, made } = setup();
        await flush();
        const [context] = made;
        audio.stinger('victory');
        const afterVictory = startedOscillators(context);
        expect(afterVictory).toBeGreaterThan(0);
        expect(STINGER_SECONDS.victory).toBeGreaterThan(0);
        context.currentTime += 1;
        audio.cue('finish');
        expect(startedOscillators(context)).toBe(afterVictory);
        audio.dispose();
    });

    test('muting stops the music and the cues, and sound off plays nothing', async () => {
        const { audio, made, requests } = setup();
        await flush();
        audio.update({ settings: { ...DEFAULT_SOUND_SETTINGS, enabled: false } });
        expect(requests.at(-1)).toEqual(['stop']);
        const before = startedOscillators(made[0]);
        audio.cue('damage', 2);
        expect(startedOscillators(made[0])).toBe(before);
        audio.dispose();
    });
});
