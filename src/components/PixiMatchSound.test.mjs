import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, test, vi } from 'vitest';
import PixiMatchSound from './PixiMatchSound.vue';
import { createFakeAudioContext } from '../helpers/audio/__fixtures__/fakeAudioContext.mjs';

const made = [];
function stubAudio() {
    vi.stubGlobal('AudioContext', vi.fn(function () { const context = createFakeAudioContext(); made.push(context); return context; }));
}
const flush = async () => { await new Promise(resolve => setTimeout(resolve, 0)); await nextTick(); };
const elves = [[{ typeLine: 'Creature — Elf Druid', manaCost: '{G}', quantity: 4 }, { typeLine: 'Creature — Elf', manaCost: '{G}{G}', quantity: 4 }]];

afterEach(() => { vi.unstubAllGlobals(); made.length = 0; });

describe('the table sound component', () => {
    test('plays the theme of the decks, reports its state, and releases the audio when removed', async () => {
        stubAudio();
        const wrapper = mount(PixiMatchSound, { props: { settings: { enabled: true, volume: 30, music: 40 }, decks: elves, layer: 'calm', gameKey: 'g1' } });
        await flush();
        const states = wrapper.emitted('sound-state').map(([state]) => state);
        expect(states.at(-1)).toMatchObject({ running: true, theme: 'sylvan' });
        expect(made).toHaveLength(1);
        expect(made[0].nodes.filter(node => node.kind === 'oscillator' && node.started).length).toBeGreaterThan(10);
        await wrapper.setProps({ settings: { enabled: true, volume: 30, music: 40, theme: 'goblin' } });
        await flush();
        expect(wrapper.emitted('sound-state').at(-1)[0].theme).toBe('goblin');
        wrapper.unmount();
        expect(made[0].close).toHaveBeenCalled();
    });

    test('without decks or a layer, it reads the scene; each new cue id plays once', async () => {
        stubAudio();
        const scene = { players: [{ life: 4, zones: [{ cards: [{ typeLine: 'Creature — Zombie', raw: { manaCost: '{B}' } }] }] }, { life: 12 }] };
        const wrapper = mount(PixiMatchSound, { props: { settings: { enabled: true }, scene } });
        await flush();
        expect(wrapper.emitted('sound-state').at(-1)[0].theme).toBe('crypt');
        const sources = () => made[0].nodes.filter(node => node.kind === 'oscillator' && node.started).length;
        const before = sources();
        await wrapper.setProps({ signal: { id: 1, cue: 'damage', amount: 3 } });
        const after = sources();
        expect(after).toBeGreaterThan(before);
        await wrapper.setProps({ signal: { id: 1, cue: 'damage', amount: 3 } });
        expect(sources()).toBe(after);
        wrapper.unmount();
    });
});
