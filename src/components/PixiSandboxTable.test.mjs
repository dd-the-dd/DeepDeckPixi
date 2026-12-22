import { mount } from '@vue/test-utils';
import { describe, expect, test } from 'vitest';
import PixiSandboxTable from './PixiSandboxTable.vue';
import PixiFloatingMenu from './PixiFloatingMenu.vue';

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
    test('deals the deck on the table and plays from the dock, the menus and double-clicks', async () => {
        const wrapper = mount(PixiSandboxTable, { props: { deck, seed: 11, sandboxLabels: { keep: 'Garder {count}' } } });
        // The game commands sit where a match's do: the dock, bottom right. No options bar.
        const primary = () => wrapper.get('.pixi-actions .pixi-control-primary');
        const buttons = () => wrapper.findAll('.pixi-actions-secondary .pixi-control-slot');
        expect(primary().text()).toBe('Garder 7');
        expect(buttons().map(button => button.text())).toEqual(['Mulligan', 'Restart']);
        expect(wrapper.find('.pixi-sandbox-actions').exists()).toBe(false);
        expect(wrapper.get('.pixi-sandbox-notice').text()).toBe('Sandbox: no rules are enforced.');

        await buttons()[0].trigger('click');
        expect(wrapper.vm.state.toBottom).toBe(1);
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const first = wrapper.vm.state.zones.hand[0];
        game.vm.$emit('card-double-click', { card: { id: first }, zone: 'hand' });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.toBottom).toBe(0);
        await primary().trigger('click');
        expect(wrapper.vm.state.kept).toBe(true);
        expect(primary().text()).toBe('Pass turn');

        const card = wrapper.vm.state.zones.hand[0];
        game.vm.$emit('sandbox-card-action', { actionId: 'move:exile', cardId: card });
        expect(wrapper.vm.state.zones.exile).toEqual([card]);
        game.vm.$emit('sandbox-card-action', { actionId: 'tap', cardId: card });
        expect(wrapper.vm.state.cards[card].tapped, 'no tap in exile').toBe(false);

        // The seat's own menu: life and the deck's tokens, in the floating menu.
        await wrapper.get('.pixi-avatar').trigger('click', { clientX: 40, clientY: 700 });
        // The menu is a layer over the whole page (teleported to the body), so no parent box clips it.
        const items = () => [...document.body.querySelectorAll('.pixi-floating-menu button')];
        expect(wrapper.findComponent(PixiFloatingMenu).exists()).toBe(true);
        expect(items().map(button => button.textContent.trim())).toEqual(['Life −1', 'Life +1', 'Create Goblin 1/1']);
        items()[2].click();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.zones.battlefield).toHaveLength(1);
        expect(wrapper.findComponent(PixiFloatingMenu).exists(), 'closed once chosen').toBe(false);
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

    test('a reveal opens the revealed cards to pick from; a manual step waits in the dock with Done and its hints', async () => {
        const rumble = { when: 'resolve', steps: [
            { op: 'reveal', count: 4 }, { op: 'choose', count: 1, filter: 'creature', may: true, to: 'hand' }, { op: 'rest', to: 'graveyard' },
            { op: 'manual', text: 'Gain 2 life.', hints: [{ op: 'life', amount: 2 }] },
        ] };
        const revealDeck = { name: 'Reveal', cards: [{ name: 'Rumble', quantity: 4, typeLine: 'Sorcery', abilities: [rumble], oracleText: 'Reveal the top four cards.' }, ...deck.cards] };
        const wrapper = mount(PixiSandboxTable, { props: { deck: revealDeck, seed: 5 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        game.vm.$emit('sandbox-action', { id: 'keep' });
        const state = () => wrapper.vm.state;
        const named = name => Object.keys(state().cards).filter(id => state().cards[id].name === name);
        const spell = named('Rumble')[0];
        const guide = named('Goblin Guide').find(id => state().zones.library.includes(id));
        game.vm.$emit('sandbox-card-action', { actionId: 'move:hand', cardId: spell });
        game.vm.$emit('sandbox-card-action', { actionId: 'move:libraryTop', cardId: guide });
        game.vm.$emit('sandbox-card-action', { actionId: 'ability:0', cardId: spell });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(state().zones.revealed).toHaveLength(4);
        expect(wrapper.get('.pixi-zone-inspector .pixi-zone-pick p').text()).toBe('Rumble: choose 1 for Hand');
        const pickable = wrapper.get('.pixi-zone-inspector-grid').findAll('button.pickable');
        expect(pickable.length).toBeGreaterThan(0);
        expect(pickable.every(button => button.text().includes('Goblin Guide'))).toBe(true);
        const guides = () => state().zones.hand.filter(id => state().cards[id].name === 'Goblin Guide').length;
        const before = guides();
        await pickable[0].trigger('click');
        await wrapper.vm.$nextTick();
        expect(guides()).toBe(before + 1);
        expect(state().zones.revealed).toEqual([]);
        expect(wrapper.find('.pixi-zone-inspector').exists(), 'the viewer closes with the pick').toBe(false);

        // The manual step: the spell stays on the stack, the dock shows the clause, the rules text, a hint and Done.
        expect(state().zones.stack).toEqual([spell]);
        const prompt = wrapper.get('.pixi-actions .pixi-sandbox-prompt');
        expect(prompt.get('.pixi-sandbox-text').text()).toBe('Gain 2 life.');
        expect(prompt.get('.pixi-sandbox-detail').text()).toBe('Reveal the top four cards.');
        await prompt.get('button.suggested').trigger('click');
        expect(state().life).toBe(22);
        await wrapper.vm.$nextTick();
        await wrapper.get('.pixi-actions .pixi-sandbox-prompt .pixi-sandbox-stop').trigger('click');
        expect(state().pending).toBeNull();
        expect(state().zones.stack).toEqual([]);
        expect(state().zones.graveyard).toContain(spell);
        wrapper.unmount();
    });

    test('a fetchland runs its steps, opens the library to pick a fitting land, then shuffles', async () => {
        const fetch = { when: 'activated', steps: [
            { op: 'tap' }, { op: 'loseLife', count: 1 }, { op: 'sacrifice' },
            { op: 'search', filter: { subtypes: ['Mountain'] }, to: 'battlefield', shuffle: true },
        ] };
        const fetchDeck = { name: 'Fetch', cards: [{ name: 'Bloodstained Mire', quantity: 4, typeLine: 'Land', abilities: [fetch] }, ...deck.cards] };
        const wrapper = mount(PixiSandboxTable, { props: { deck: fetchDeck, seed: 3 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        game.vm.$emit('sandbox-action', { id: 'keep' });
        const mire = Object.values(wrapper.vm.state.cards).find(card => card.name === 'Bloodstained Mire').id;
        game.vm.$emit('sandbox-card-action', { actionId: 'move:battlefield', cardId: mire });
        game.vm.$emit('sandbox-card-action', { actionId: 'ability:0', cardId: mire });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        // The pick sits in the open viewer, above its veil, not under it in the dock.
        expect(wrapper.get('.pixi-zone-inspector .pixi-zone-pick p').text()).toBe('Bloodstained Mire: search the library');
        expect(wrapper.find('.pixi-zone-inspector .pixi-sandbox-stop').exists()).toBe(true);
        expect(wrapper.find('.pixi-actions .pixi-sandbox-prompt').exists()).toBe(false);
        const grid = wrapper.get('.pixi-zone-inspector-grid');
        const pickable = grid.findAll('button.pickable');
        expect(pickable.length).toBeGreaterThan(0);
        expect(pickable.every(button => button.text().includes('Mountain'))).toBe(true);
        await grid.find('button.out').trigger('click');
        expect(wrapper.vm.state.pending, 'a card that does not fit is not picked').not.toBeNull();
        await pickable[0].trigger('click');
        expect(wrapper.vm.state.pending).toBeNull();
        expect(wrapper.vm.state.life).toBe(19);
        expect(wrapper.vm.state.zones.battlefield.map(id => wrapper.vm.state.cards[id].name)).toEqual(['Mountain']);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-inspector').exists(), 'the viewer closes with the pick').toBe(false);
        wrapper.unmount();
    });

    test('Stop in the viewer ends a search by hand, and the viewer closes', async () => {
        const fetch = { when: 'activated', steps: [{ op: 'sacrifice' }, { op: 'search', filter: null, to: 'hand' }] };
        const wrapper = mount(PixiSandboxTable, { props: { deck: { cards: [{ name: 'Tutor', quantity: 4, typeLine: 'Artifact', abilities: [fetch] }, ...deck.cards] }, seed: 2 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        game.vm.$emit('sandbox-action', { id: 'keep' });
        const tutor = Object.values(wrapper.vm.state.cards).find(card => card.name === 'Tutor').id;
        game.vm.$emit('sandbox-card-action', { actionId: 'move:battlefield', cardId: tutor });
        game.vm.$emit('sandbox-card-action', { actionId: 'ability:0', cardId: tutor });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        await wrapper.get('.pixi-zone-inspector .pixi-sandbox-stop').trigger('click');
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.pending).toBeNull();
        expect(wrapper.vm.state.log.at(-1)).toBe('Tutor: the rest is done by hand.');
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);
        wrapper.unmount();
    });

    test('progresses like a match: Pass turn, Draw from the library, Resolve, storm and the mana pool', async () => {
        const storm = {
            name: 'Ruby Storm',
            cards: [
                { name: 'Mountain', quantity: 20, typeLine: 'Basic Land — Mountain' },
                { name: 'Grapeshot', quantity: 20, typeLine: 'Sorcery', storm: true },
                { name: 'Spirebluff Canal', quantity: 20, typeLine: 'Land', mana: ['{U}', '{R}'] },
            ],
        };
        const wrapper = mount(PixiSandboxTable, { props: { deck: storm, seed: 2, labels: { showCards: 'Show cards' } }, attachTo: document.body });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const primary = () => wrapper.get('.pixi-actions .pixi-control-primary');
        const items = () => [...document.body.querySelectorAll('.pixi-floating-menu button')];
        const stormChip = () => wrapper.get('.pixi-seat-counter[data-counter="storm"]').text();
        await primary().trigger('click');
        expect(stormChip()).toBe('Storm 0');

        // Pass turn, where a match's pass button sits: a card drawn, the turn number up.
        const hand = wrapper.vm.state.zones.hand.length;
        expect(primary().text()).toBe('Pass turn');
        await primary().trigger('click');
        expect([wrapper.vm.state.turn, wrapper.vm.state.zones.hand.length]).toEqual([2, hand + 1]);

        // The library: Draw first, then its viewer.
        await wrapper.get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        // Draw shows its letter, D.
        expect(items().map(button => button.textContent.trim())).toEqual(['DrawD', 'Show cards']);
        items()[0].click();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.zones.hand).toHaveLength(hand + 2);
        await wrapper.get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        items()[1].click();
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(true);
        await wrapper.get('.pixi-zone-inspector .pixi-zone-close').trigger('click');

        // A spell cast: storm counts it, and the pass button resolves it.
        const take = name => game.vm.$emit('sandbox-card-action', {
            actionId: 'tutor', cardId: wrapper.vm.state.zones.library.find(id => wrapper.vm.state.cards[id].name === name),
        });
        const inHand = name => wrapper.vm.state.zones.hand.find(id => wrapper.vm.state.cards[id].name === name);
        take('Grapeshot');
        game.vm.$emit('sandbox-card-action', { actionId: 'play', cardId: inHand('Grapeshot') });
        await wrapper.vm.$nextTick();
        expect(stormChip()).toBe('Storm 1');
        expect(primary().text()).toBe('Resolve');
        await primary().trigger('click');
        expect(wrapper.vm.state.zones.stack).toEqual([]);
        expect(primary().text()).toBe('Pass turn');

        // Tapping lands fills the pool shown on the seat.
        take('Mountain');
        take('Spirebluff Canal');
        const mountain = inHand('Mountain');
        const canal = inHand('Spirebluff Canal');
        game.vm.$emit('sandbox-card-action', { actionId: 'play', cardId: mountain });
        game.vm.$emit('sandbox-card-action', { actionId: 'play', cardId: canal });
        game.vm.$emit('card-double-click', { card: { id: mountain }, zone: 'battlefield' });
        game.vm.$emit('sandbox-card-action', { actionId: 'mana:0', cardId: canal });
        await wrapper.vm.$nextTick();
        expect(wrapper.findAll('.pixi-mana-pool img').map(icon => icon.attributes('alt'))).toEqual(['U', 'R']);

        // A new turn empties the pool and starts storm over.
        await primary().trigger('click');
        expect(wrapper.find('.pixi-mana-pool').exists()).toBe(false);
        expect(stormChip()).toBe('Storm 0');
        wrapper.unmount();
    });
});
