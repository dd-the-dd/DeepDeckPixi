import { describe, expect, test } from 'vitest';
import { mount } from '@vue/test-utils';
import PixiCardFilter from './PixiCardFilter.vue';
import PixiSandboxTable from './PixiSandboxTable.vue';
import { resolvePixiLabels } from '../helpers/PixiLabels.mjs';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';

const labels = resolvePixiLabels(pixiLabelsEn);

function filterBox(props = {}) {
    const wrapper = mount(PixiCardFilter, { props: {
        labels, types: [{ type: 'instant', count: 4 }, { type: 'sorcery' }], colors: true, numbers: ['manaValue', 'power'], creatureTypes: ['Elf', 'Goblin'],
        'onUpdate:modelValue': modelValue => wrapper.setProps({ modelValue }), ...props,
    } });
    return wrapper;
}
const words = wrapper => wrapper.find('.pixi-filter-words span').text();

describe('PixiCardFilter', () => {
    test('a box says its state with a sign, a word and its name, and the filter in plain words', async () => {
        const wrapper = filterBox();
        const box = key => wrapper.get(`[data-box="${key}"]`);
        expect(box('type::instant').attributes('aria-label')).toBe('Instant: not set (4)');
        await box('type::instant').trigger('click');
        await box('type::sorcery').trigger('click');
        const signs = [];
        for (let click = 0; click < 3; click += 1) {
            await box('color::R').trigger('click');
            signs.push(`${box('color::R').get('i').text()} ${box('color::R').get('em').text()} · ${box('color::R').attributes('aria-label')}`);
        }
        expect(signs).toEqual(['+ or · Red: or', '& and · Red: and', '⊘ not · Red: not']);
        await wrapper.get('[data-add="number"] input').setValue(3);
        await wrapper.get('[data-add="number"]').trigger('submit');
        await box('manaValue:<=:3').trigger('click');
        expect(words(wrapper)).toBe('(Instant or Sorcery) and mana value at most 3 and not Red');
        await wrapper.get('.pixi-filter-clear').trigger('click');
        expect(wrapper.props('modelValue')).toEqual([]);
    });

    test('a creature type is typed, joins as "or", once, and its fourth state takes it away', async () => {
        const wrapper = filterBox();
        const add = async word => {
            await wrapper.get('[data-add="subtype"] input').setValue(word);
            await wrapper.get('[data-add="subtype"]').trigger('submit');
        };
        expect(wrapper.findAll('datalist option').map(option => option.attributes('value'))).toEqual(['Elf', 'Goblin']);
        await add('Goblin');
        await add('gobliN');
        await add('Squirrel');
        expect(words(wrapper)).toBe('Goblin or Squirrel');
        expect(wrapper.get('[data-add="subtype"] input').element.value).toBe('');
        for (let click = 0; click < 3; click += 1) await wrapper.get('[data-box="subtype::squirrel"]').trigger('click');
        expect(wrapper.find('[data-box="subtype::squirrel"]').exists()).toBe(false);
        expect(words(wrapper)).toBe('Goblin');
    });
});

describe('the random pick on the table', () => {
    const deck = { cards: [{ name: 'Forest', quantity: 30, typeLine: 'Basic Land — Forest' }, { name: 'Elf', quantity: 30, typeLine: 'Creature — Elf', manaValue: 1, power: '1', toughness: '1' }] };

    test('from the dock: a zone, a filter, a number, then where the cards go', async () => {
        const wrapper = mount(PixiSandboxTable, { props: { deck, labels: pixiLabelsEn, seed: 3 } });
        const act = async id => {
            wrapper.findComponent({ name: 'PixiGamePrototype' }).vm.$emit('sandbox-action', { id });
            await wrapper.vm.$nextTick();
        };
        await act('random:hand');
        expect(wrapper.find('.pixi-random').exists(), 'not before the opening hand is kept').toBe(false);
        await act('keep');
        await act('random:library');
        const panel = () => wrapper.get('.pixi-random-panel');
        expect(panel().get('[data-zone="library"]').attributes('aria-pressed')).toBe('true');
        expect(panel().findAll('.pixi-filter-box').map(box => box.text()).slice(0, 2), 'no count of what is left').toEqual(['Land', 'Creature']);
        await panel().get('[data-box="type::creature"]').trigger('click');
        expect(panel().get('.pixi-random-count').text()).toBe('The library does not say how many cards fit.');
        await panel().get('.pixi-random-go input').setValue(2);
        const typing = new KeyboardEvent('keydown', { bubbles: true, key: 'n' });
        panel().get('[data-add="subtype"] input').element.dispatchEvent(typing);
        expect(wrapper.vm.state.turn, 'typing is typing').toBe(1);
        await panel().get('.pixi-random-go .primary').trigger('click');
        const cards = () => panel().findAll('.pixi-random-cards button');
        expect(cards().map(card => card.text())).toEqual(['Elf', 'Elf']);
        await cards()[1].trigger('click');
        const [first, second] = wrapper.vm.state.random.ids;
        await panel().get('[data-to="hand"]').trigger('click');
        expect(wrapper.vm.state.zones.hand).toContain(first);
        expect(wrapper.vm.state.zones.library).toContain(second);
        await panel().get('[data-leave]').trigger('click');
        expect(wrapper.find('.pixi-random').exists()).toBe(false);

        await act('random:hand');
        await panel().get('[data-box="type::creature"]').trigger('click');
        const elves = wrapper.vm.state.zones.hand.filter(id => wrapper.vm.state.cards[id].name === 'Elf').length;
        expect(panel().get('.pixi-random-count').text()).toBe(`${elves} cards fit`);
        await panel().get('[data-discard]').trigger('click');
        expect(wrapper.vm.state.zones.graveyard.map(id => wrapper.vm.state.cards[id].name)).toEqual(['Elf']);
        wrapper.unmount();
    });
});
