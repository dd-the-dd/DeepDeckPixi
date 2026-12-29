import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import PixiActivity from './PixiActivity.vue';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';

const scene = { players: [{ id: 'me', local: true, name: 'Ann' }, { id: 'ai', local: false, name: 'Robo' }] };
const thinking = (elapsedMs, startedAtUnixMs = 1) => ({ elapsedMs, phase: 'awaitingDecision', playerId: 'ai', startedAtUnixMs });
const show = activity => mount(PixiActivity, {
    global: { stubs: { Transition: false } },
    props: { activity, labels: pixiLabelsEn, scene, viewMode: 'player' },
});
async function run(ms) {
    await vi.advanceTimersByTimeAsync(ms);
    await nextTick();
}
const seconds = wrapper => wrapper.find('.pixi-activity-seconds').text();

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the table says who it waits for', () => {
    test('a short step shows nothing; a longer one its seconds', async () => {
        const wrapper = show(thinking(0));
        await run(900);
        expect(wrapper.find('.pixi-activity').exists()).toBe(false);
        await run(200);
        expect(wrapper.find('.pixi-activity-text').text()).toBe('Robo is thinking');
        expect(seconds(wrapper)).toBe('1 s');
        await run(2000);
        expect(seconds(wrapper)).toBe('3 s');
        wrapper.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    test('reading the same wait again keeps its clock; a new one restarts it', async () => {
        const wrapper = show(thinking(4000));
        await nextTick();
        expect(seconds(wrapper)).toBe('4 s');
        await run(1100);
        await wrapper.setProps({ activity: thinking(4700) });
        expect(seconds(wrapper)).toBe('5 s');
        await wrapper.setProps({ activity: { elapsedMs: 0, phase: 'computing', startedAtUnixMs: 2 } });
        expect(wrapper.find('.pixi-activity-live').text()).toBe('');
        await run(1100);
        expect(wrapper.find('[data-activity=computing]').text()).toContain('Engine is computing');
    });

    test('the live region reads the wait once, without its seconds', async () => {
        const wrapper = show(thinking(2000));
        await nextTick();
        const live = wrapper.find('[role=status]');
        expect(live.attributes('aria-live')).toBe('polite');
        expect(live.text()).toBe('Robo is thinking');
        await run(3000);
        expect(live.text()).toBe('Robo is thinking');
        expect(wrapper.find('.pixi-activity').attributes('aria-hidden')).toBe('true');
    });

    test('a controlled player: who decides, and for whom', async () => {
        const wrapper = show({ ...thinking(2000), forPlayerId: 'me' });
        await nextTick();
        expect(wrapper.find('.pixi-activity-text').text()).toBe('Robo decides for Ann');
    });

    test('the viewer’s own turn shows nothing', async () => {
        const wrapper = show({ ...thinking(9000), playerId: 'me' });
        await run(2000);
        expect(wrapper.find('.pixi-activity').exists()).toBe(false);
        expect(wrapper.find('[role=status]').text()).toBe('');
    });
});

describe('a watched game always keeps the notice', () => {
    const wait = (playerId, startedAtUnixMs, elapsedMs = 0) => ({ elapsedMs, phase: 'awaitingDecision', playerId, startedAtUnixMs });
    const watchGame = activity => mount(PixiActivity, {
        global: { stubs: { Transition: false } },
        props: { activity, labels: pixiLabelsEn, scene, viewMode: 'spectator' },
    });
    const said = wrapper => wrapper.find('.pixi-activity-text').text();

    test('it names a wait early, and keeps it through quicker steps', async () => {
        const wrapper = watchGame(wait('ai', 1));
        expect(wrapper.find('.pixi-activity').exists()).toBe(false);
        await run(310);
        expect(said(wrapper)).toBe('Robo is thinking');
        expect(wrapper.emitted('thinking').at(-1)).toEqual(['ai']);
        // A step of 100 ms by the other player: the same words, without a clock that would be wrong.
        await wrapper.setProps({ activity: wait('me', 2) });
        expect(said(wrapper)).toBe('Robo is thinking');
        expect(wrapper.find('.pixi-activity-seconds').exists()).toBe(false);
        await run(100);
        await wrapper.setProps({ activity: wait('me', 3) });
        await run(310);
        expect(said(wrapper)).toBe('Ann is thinking');
        expect(wrapper.emitted('thinking').at(-1)).toEqual(['me']);
        expect(wrapper.find('.pixi-activity-seconds').exists()).toBe(false);
        await run(800);
        expect(seconds(wrapper)).toBe('1 s');
        wrapper.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    test('a watched player goes by name, without the nickname, so the verb has room', async () => {
        const players = [{ id: 'ai', name: 'Rosalba Colombo « Fantasma Timido »' }, { id: 'me', name: '« Solo »' }];
        const wrapper = watchGame(wait('ai', 1, 900));
        await wrapper.setProps({ scene: { players } });
        await wrapper.setProps({ activity: wait('ai', 3, 900) });
        expect(said(wrapper)).toBe('Rosalba Colombo is thinking');
        await wrapper.setProps({ activity: wait('me', 2, 900) });
        expect(said(wrapper)).toBe('« Solo » is thinking');
    });

    test('nothing but quick steps names nobody, and the Engine is named like a player', async () => {
        const wrapper = watchGame(wait('ai', 1, 500));
        await nextTick();
        for (let step = 2; step < 20; step += 1) {
            await wrapper.setProps({ activity: wait(step % 2 ? 'ai' : 'me', step) });
            await run(100);
        }
        expect(said(wrapper)).toBe('The game goes on');
        expect(wrapper.emitted('thinking').at(-1)).toEqual([null]);
        await wrapper.setProps({ activity: { elapsedMs: 400, phase: 'computing', startedAtUnixMs: 99 } });
        expect(said(wrapper)).toBe('Engine is computing');
    });

    test('it says how many actions are still to show, and nothing once nobody is waited for', async () => {
        const wrapper = watchGame({ ...wait('ai', 1, 900), behind: 3 });
        await nextTick();
        expect(wrapper.find('.pixi-activity-behind').text()).toBe('+3 to show');
        expect(wrapper.find('[role=status]').text()).toBe('');
        await wrapper.setProps({ activity: { ...wait('ai', 1, 950), behind: 2 } });
        expect(wrapper.find('.pixi-activity-behind').exists()).toBe(false);
        await wrapper.setProps({ activity: null });
        await run(500);
        expect(wrapper.emitted('thinking').at(-1)).toEqual([null]);
    });
});
