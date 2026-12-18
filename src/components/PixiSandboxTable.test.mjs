import { mount } from '@vue/test-utils';
import { describe, expect, test } from 'vitest';
import PixiSandboxTable from './PixiSandboxTable.vue';

const deck = {
    name: 'Burn',
    cards: [
        { name: 'Mountain', quantity: 20, typeLine: 'Basic Land — Mountain' },
        { name: 'Goblin Guide', quantity: 20, typeLine: 'Creature — Goblin Scout' },
        { name: 'Lightning Bolt', quantity: 20, typeLine: 'Instant' },
    ],
    tokens: [{ name: 'Goblin', typeLine: 'Token Creature — Goblin', power: '1', toughness: '1' }],
};

describe('PixiSandboxTable', () => {
    test('deals the deck on the table and plays from the bar, the menus and double-clicks', async () => {
        const wrapper = mount(PixiSandboxTable, { props: { deck, seed: 11, sandboxLabels: { keep: 'Garder {count}' } } });
        const buttons = () => wrapper.findAll('.pixi-sandbox-actions button');
        expect(buttons().map(button => button.text())).toEqual(['Garder 7', 'Mulligan', 'Shuffle', 'Tokens', 'Life −1', 'Life +1', 'Restart']);
        expect(wrapper.get('.pixi-sandbox-notice').text()).toBe('Sandbox: no rules are enforced.');

        await buttons()[1].trigger('click');
        expect(wrapper.vm.state.toBottom).toBe(1);
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const first = wrapper.vm.state.zones.hand[0];
        game.vm.$emit('card-double-click', { card: { id: first }, zone: 'hand' });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.toBottom).toBe(0);
        await buttons()[0].trigger('click');
        expect(wrapper.vm.state.kept).toBe(true);

        const card = wrapper.vm.state.zones.hand[0];
        game.vm.$emit('sandbox-card-action', { actionId: 'move:exile', cardId: card });
        expect(wrapper.vm.state.zones.exile).toEqual([card]);
        game.vm.$emit('sandbox-card-action', { actionId: 'tap', cardId: card });
        expect(wrapper.vm.state.cards[card].tapped, 'no tap in exile').toBe(false);

        game.vm.$emit('sandbox-action', { id: 'token:0' });
        expect(wrapper.vm.state.zones.battlefield).toHaveLength(1);
        expect(wrapper.emitted('change').length).toBeGreaterThan(3);
        game.vm.$emit('sandbox-action', { id: 'restart' });
        expect(wrapper.vm.state.zones.battlefield).toEqual([]);
        expect(wrapper.vm.state.zones.hand).toHaveLength(7);
        wrapper.unmount();
    });

    test('takes an extra turn from the bar and mills from the library viewer', async () => {
        const wrapper = mount(PixiSandboxTable, { props: { deck, seed: 5 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        game.vm.$emit('sandbox-action', { id: 'keep' });
        game.vm.$emit('sandbox-action', { id: 'extra-turn' });
        expect(wrapper.vm.state.turn).toBe(2);
        const top = wrapper.vm.state.zones.library.slice(0, 3);
        game.vm.$emit('sandbox-zone-action', { actionId: 'zone:library:graveyard', count: 3, zoneId: 'library' });
        expect(wrapper.vm.state.zones.graveyard).toEqual(top);
        game.vm.$emit('sandbox-zone-action', { actionId: 'zone:graveyard:libraryShuffle', count: 1, zoneId: 'graveyard' });
        expect(wrapper.vm.state.zones.graveyard, 'a pile moves whole').toEqual([]);
        wrapper.unmount();
    });

    test('a new deck deals a new game', async () => {
        const wrapper = mount(PixiSandboxTable, { props: { deck, seed: 1 } });
        await wrapper.setProps({ deck: { cards: [{ name: 'Island', quantity: 10, typeLine: 'Basic Land — Island' }] } });
        expect(wrapper.vm.state.zones.library).toHaveLength(3);
        expect(wrapper.vm.state.name).toBe('Playtest');
        wrapper.unmount();
    });
});
