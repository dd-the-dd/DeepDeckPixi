import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import PixiSeatMana from './PixiSeatMana.vue';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';

const frame = pool => ({
    events: [], phase: 'Main 1', players: [{ id: 'a', mana: pool, manaSources: { ready: 2, total: 5 } }], turn: { number: 1 },
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('sources, pool, then what was paid, kept three seconds', async () => {
    const wrapper = mount(PixiSeatMana, { props: { labels: pixiLabelsEn, playerId: 'a', scene: frame([{ amount: 3, symbol: 'B' }]) } });
    expect(wrapper.find('.sources').text()).toBe('Sources 2/5');
    expect(wrapper.find('.pool [data-mana=B] b').text()).toBe('3');
    await wrapper.setProps({ scene: frame([]) });
    expect(wrapper.find('.pool').exists()).toBe(false);
    expect(wrapper.find('.paid [data-mana=B] b').text()).toBe('3');
    await wrapper.setProps({ scene: frame([]) });
    await vi.advanceTimersByTimeAsync(2900);
    expect(wrapper.find('.paid').exists()).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    await nextTick();
    expect(wrapper.find('.paid').exists()).toBe(false);
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
});
