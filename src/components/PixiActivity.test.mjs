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

    test('the viewer’s own turn shows nothing', async () => {
        const wrapper = show({ ...thinking(9000), playerId: 'me' });
        await run(2000);
        expect(wrapper.find('.pixi-activity').exists()).toBe(false);
        expect(wrapper.find('[role=status]').text()).toBe('');
    });
});
