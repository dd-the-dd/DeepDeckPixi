import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import PixiSandboxTable from './PixiSandboxTable.vue';
import PixiFloatingMenu from './PixiFloatingMenu.vue';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';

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
        expect(primary().text()).toBe('Garder 6');
        await primary().trigger('click');
        expect(wrapper.vm.state.toBottom).toBe(1);
        expect(primary().text()).toBe('Put 1 on the bottom');
        expect(primary().attributes('disabled')).toBeDefined();
        expect(wrapper.find('.pixi-sandbox-prompt').exists(), 'the dock says it all').toBe(false);
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const first = wrapper.vm.state.zones.hand[0];
        game.vm.$emit('sandbox-pick', { cardId: first });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.toBottom).toBe(0);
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

    test('a click on the library shows no card: How many, the operations, and Search opens it in its real order', async () => {
        const names = ['Mountain', 'Goblin Guide', 'Lightning Bolt'];
        const small = { ...deck, cards: [{ name: 'Forest', quantity: 8, typeLine: 'Basic Land — Forest' }, ...deck.cards.map(card => ({ ...card, quantity: 2 }))] };
        const wrapper = mount(PixiSandboxTable, { props: { deck: small, seed: 6 } });
        const state = () => wrapper.vm.state;
        const chip = () => wrapper.get('.pixi-zone-chip[data-zone="library"]');
        await chip().trigger('click');
        expect(wrapper.find('.pixi-zone-inspector').exists(), 'not before the hand is kept').toBe(false);
        expect(chip().element.tagName).toBe('SPAN');
        wrapper.findComponent({ name: 'PixiGamePrototype' }).vm.$emit('sandbox-action', { id: 'keep' });
        await wrapper.vm.$nextTick();
        const open = async () => {
            await chip().trigger('click');
            await wrapper.vm.$nextTick();
        };
        await open();
        const viewer = () => wrapper.get('.pixi-zone-inspector');
        const hidden = () => [...names, 'Forest'].every(name => !viewer().html().includes(name)) && !viewer().find('img').exists();
        const shown = () => viewer().findAll('.pixi-zone-inspector-grid > button').map(button => button.get('span').text());
        const named = ids => ids.map(id => state().cards[id].name);
        const press = async label => {
            await viewer().findAll('.pixi-zone-ops > button').find(button => button.text() === label).trigger('click');
            await wrapper.vm.$nextTick();
        };
        const count = () => viewer().get('.pixi-zone-ops input');
        expect(hidden()).toBe(true);
        expect(count().element.value).toBe('1');
        expect(viewer().findAll('.pixi-zone-ops > button').map(button => button.text()))
            .toEqual(['Draw 1', 'Mill 1', 'Exile the top 1', 'Look at the top 1', 'Put the top 1 on the bottom', 'Shuffle', 'Search', 'Random…']);

        // N applies to each operation, and never passes the size of the library.
        const size = state().zones.library.length;
        await count().setValue(99);
        expect(viewer().text()).toContain(`Draw ${size}`);
        expect(count().element.value).toBe(String(size));
        await count().setValue(2);
        const [a, b, c, d] = state().zones.library;
        await press('Put the top 2 on the bottom');
        expect(state().zones.library.slice(-2), 'their order kept').toEqual([a, b]);
        expect(hidden()).toBe(true);

        // Look: the top two only, with their menus; one put away leaves the other.
        await press('Look at the top 2');
        expect(shown()).toEqual(named([c, d]));
        expect(viewer().find('.pixi-zone-filters').exists()).toBe(false);
        wrapper.findComponent({ name: 'PixiGamePrototype' }).vm.$emit('sandbox-card-action', { actionId: 'move:libraryBottom', cardId: c });
        await wrapper.vm.$nextTick();
        expect(shown()).toEqual(named([d]));
        await press('Shuffle');
        expect(hidden(), 'a shuffle turns them down').toBe(true);

        // Search: every card, from the top; closing it changes nothing.
        const order = [...state().zones.library];
        await press('Search');
        expect(shown()).toEqual(named(order));
        await viewer().get('.pixi-zone-filters [data-box="type::land"]').trigger('click');
        expect(shown()).toEqual(named(order).filter(name => ['Forest', 'Mountain'].includes(name)));
        await viewer().get('.pixi-zone-close').trigger('click');
        expect(state().zones.library).toEqual(order);
        await open();
        expect(hidden(), 'face down each time').toBe(true);

        await press('Mill 1');
        await press('Exile the top 1');
        await press('Draw 1');
        expect(state().zones.graveyard).toEqual([order[0]]);
        expect(state().zones.exile).toEqual([order[1]]);
        expect(state().zones.hand.at(-1)).toBe(order[2]);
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

    test('Ponder, a surveil and Brainstorm run on the table alone: tap the order, yes or no, a button per card, the hand', async () => {
        const sorcery = (name, steps) => ({ name, quantity: 1, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps }] });
        const wrapper = mount(PixiSandboxTable, { props: { seed: 5, deck: { cards: [
            sorcery('Ponder', [{ op: 'reveal', count: 3 }, { op: 'rest', to: 'libraryTop', order: 'player' }, { op: 'shuffle', may: true }, { op: 'draw', count: 1 }]),
            sorcery('Surveil', [{ op: 'sort', count: 2, to: 'graveyard' }]),
            sorcery('Brainstorm', [{ op: 'draw', count: 3 }, { op: 'pick', from: 'hand', count: 2, to: 'libraryTop' }]),
            ...deck.cards,
        ] } } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const state = () => wrapper.vm.state;
        const settle = async () => { await wrapper.vm.$nextTick(); await wrapper.vm.$nextTick(); };
        const run = async name => {
            const id = Object.keys(state().cards).find(card => state().cards[card].name === name);
            game.vm.$emit('sandbox-card-action', { actionId: 'move:hand', cardId: id });
            game.vm.$emit('sandbox-card-action', { actionId: 'ability:0', cardId: id });
            await settle();
            return id;
        };
        game.vm.$emit('sandbox-action', { id: 'keep' });

        const ponder = await run('Ponder');
        const three = [...state().zones.revealed];
        const cards = () => wrapper.findAll('.pixi-zone-inspector-grid > button');
        expect(cards(), 'the top card first').toHaveLength(3);
        expect(wrapper.get('.pixi-zone-pick .pixi-sandbox-text').text()).toBe('The first one you pick is the highest in the library.');
        await cards()[2].trigger('click');
        await settle();
        await cards()[0].trigger('click');
        await settle();
        expect(state().zones.library.slice(0, 3)).toEqual([three[2], three[0], three[1]]);
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);
        const prompt = () => wrapper.get('.pixi-actions .pixi-sandbox-prompt');
        expect(prompt().get('.suggested').text()).toBe('Yes: Shuffle');
        await prompt().get('.pixi-sandbox-stop').trigger('click');
        expect(state().zones.hand).toContain(three[2]);
        expect(state().zones.graveyard).toEqual([ponder]);

        await run('Surveil');
        const [first, second] = state().zones.revealed;
        const figures = () => wrapper.findAll('.pixi-zone-sort figure');
        expect(figures()).toHaveLength(2);
        expect(wrapper.find('.pixi-zone-inspector-grid').exists(), 'the buttons replace the grid').toBe(false);
        await figures()[0].get('button[data-to="graveyard"]').trigger('click');
        await settle();
        await figures()[0].get('button[data-to="libraryTop"]').trigger('click');
        await settle();
        expect(state().zones.graveyard).toContain(first);
        expect(state().zones.library[0]).toBe(second);
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);

        // The hand is on the canvas: the dock says what to pick and what lies on top so far.
        await run('Brainstorm');
        expect(prompt().get('p').text()).toBe('Brainstorm: choose 2 from Hand for Library top');
        const [one, two] = state().zones.hand;
        game.vm.$emit('sandbox-pick', { cardId: one });
        await settle();
        expect(prompt().get('.pixi-sandbox-text').text()).toContain('1. ');
        game.vm.$emit('sandbox-pick', { cardId: two });
        await settle();
        expect(state().zones.library.slice(0, 2)).toEqual([one, two]);
        expect(state().pending).toBeNull();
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

    test('my graveyard is unrolled without a click, and a click on a card opens its menu', async () => {
        localStorage.clear();
        const cards = [...deck.cards, { name: 'Pyroblast', quantity: 2, zone: 'sideboard', typeLine: 'Instant' }];
        const wrapper = mount(PixiSandboxTable, { props: { deck: { ...deck, cards }, seed: 5 }, attachTo: document.body });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        game.vm.$emit('sandbox-action', { id: 'keep' });
        await wrapper.vm.$nextTick();
        const lists = () => wrapper.findAll('.pixi-zone-strip').map(list => list.attributes('data-zone'));
        expect(lists(), 'an empty pile takes no room').toEqual(['sideboard']);
        const bolts = wrapper.vm.state.zones.library.filter(id => wrapper.vm.state.cards[id].name === 'Lightning Bolt').slice(0, 2);
        for (const cardId of bolts) game.vm.$emit('sandbox-card-action', { actionId: 'move:graveyard', cardId });
        await wrapper.vm.$nextTick();
        expect(lists()).toEqual(['graveyard', 'sideboard']);

        // Each copy is a card: the menu acts on the one clicked, the newest here.
        const copies = wrapper.findAll('.pixi-zone-strip[data-zone="graveyard"] button');
        expect(copies.map(card => card.attributes('data-card-id'))).toEqual(bolts);
        await copies[1].trigger('click');
        const items = () => [...document.body.querySelectorAll('.pixi-floating-menu button')];
        expect(items().map(button => button.textContent.trim()))
            .toEqual(expect.arrayContaining(['PlayP', 'BattlefieldB', 'HandH', 'ExileE', 'Library top', 'Library bottom']));
        expect(wrapper.find('.pixi-zone-inspector').exists(), 'no viewer in between').toBe(false);
        items().find(button => button.textContent.includes('Hand')).click();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.state.zones.graveyard).toEqual([bolts[0]]);
        expect(wrapper.vm.state.zones.hand).toContain(bolts[1]);

        // The chip opens the viewer and leaves the cards alone.
        await wrapper.get('.pixi-zone-chip[data-zone="graveyard"]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector').text()).toContain('Lightning Bolt');
        expect(lists()).toEqual(['graveyard', 'sideboard']);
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
        const wrapper = mount(PixiSandboxTable, { props: { deck: storm, seed: 2 }, attachTo: document.body });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const primary = () => wrapper.get('.pixi-actions .pixi-control-primary');
        const stormChip = () => wrapper.get('.pixi-seat-counter[data-counter="storm"]').text();
        await primary().trigger('click');
        expect(stormChip()).toBe('Storm 0');

        // Pass turn, where a match's pass button sits: a card drawn, the turn number up.
        const hand = wrapper.vm.state.zones.hand.length;
        expect(primary().text()).toBe('Pass turn');
        await primary().trigger('click');
        expect([wrapper.vm.state.turn, wrapper.vm.state.zones.hand.length]).toEqual([2, hand + 1]);

        // A click on the library opens its one panel: how many, and what to do with them.
        await wrapper.get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        expect(document.body.querySelector('.pixi-floating-menu'), 'no menu in between').toBeNull();
        const operations = () => wrapper.findAll('.pixi-zone-inspector .pixi-zone-ops > button');
        expect(operations()[0].text()).toBe('Draw 1');
        await wrapper.findAll('.pixi-zone-ops-count button')[1].trigger('click');
        expect(operations().map(button => button.text()))
            .toEqual(['Draw 2', 'Mill 2', 'Exile the top 2', 'Look at the top 2', 'Put the top 2 on the bottom', 'Shuffle', 'Search', 'Random…']);
        await operations()[0].trigger('click');
        expect(wrapper.vm.state.zones.hand).toHaveLength(hand + 3);
        expect(wrapper.find('.pixi-zone-inspector').exists(), 'the panel stays for the next one').toBe(true);

        // Search shows every card; looking at the top then shows those alone, numbered, whatever was checked.
        expect(wrapper.findAll('.pixi-zone-top')).toHaveLength(0);
        await operations()[6].trigger('click');
        await wrapper.get('.pixi-zone-filters [data-box="type::land"]').trigger('click');
        const shown = () => wrapper.findAll('.pixi-zone-inspector-grid > button > span').map(name => name.text());
        expect(new Set(shown())).toEqual(new Set(['Mountain', 'Spirebluff Canal']));
        await operations()[3].trigger('click');
        await wrapper.vm.$nextTick();
        expect(wrapper.findAll('.pixi-zone-top').map(badge => badge.text())).toEqual(['1', '2']);
        expect(shown()).toEqual(wrapper.vm.state.zones.library.slice(0, 2).map(id => wrapper.vm.state.cards[id].name));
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
        const pool = () => wrapper.findAll('.pixi-mana-counter').map(counter => Number(counter.get('b').text()));
        expect(pool(), 'W U B R G C').toEqual([0, 1, 0, 1, 0, 0]);

        // A new turn empties the pool and starts storm over.
        await primary().trigger('click');
        expect(pool()).toEqual([0, 0, 0, 0, 0, 0]);
        expect(stormChip()).toBe('Storm 0');
        wrapper.unmount();
    });

    test('exiled cards to play are marked in their pile and offered; mana is chosen in one tap', async () => {
        const spells = [
            { name: 'Impulse', quantity: 4, typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps: [{ op: 'exileTop', count: 1, play: 'turn' }] }] },
            { name: 'Manamorphose', quantity: 4, typeLine: 'Instant', abilities: [{ when: 'resolve', steps: [{ op: 'addMana', count: 1 }] }] },
        ];
        const wrapper = mount(PixiSandboxTable, { props: { deck: { name: 'Mana', cards: [...spells, ...deck.cards] }, seed: 5 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        await wrapper.get('.pixi-actions .pixi-control-primary').trigger('click');
        const run = async name => {
            const { cards, zones } = wrapper.vm.state;
            const cardId = [...zones.hand, ...zones.library].find(id => cards[id].name === name);
            if (zones.library.includes(cardId)) game.vm.$emit('sandbox-card-action', { actionId: 'tutor', cardId });
            game.vm.$emit('sandbox-card-action', { actionId: 'ability:0', cardId });
            await wrapper.vm.$nextTick();
        };
        const prompt = () => wrapper.findAll('.pixi-sandbox-prompt button');

        await run('Impulse');
        const [exiled] = wrapper.vm.state.zones.exile;
        expect(wrapper.get('.pixi-zone-strip[data-zone="exile"] button').classes()).toContain('usable');
        expect(prompt()[0].text()).toBe(`Play ${wrapper.vm.state.cards[exiled].name} from exile`);
        await prompt()[0].trigger('click');
        expect(wrapper.vm.state.zones.exile).toEqual([]);

        await run('Manamorphose');
        expect(prompt().map(button => button.text())).toEqual(['{W}', '{U}', '{B}', '{R}', '{G}']);
        await prompt()[3].trigger('click');
        expect(wrapper.vm.state.mana).toEqual({ R: 1 });
        expect(wrapper.vm.state.pending).toBeNull();
        wrapper.unmount();
    });

    test('a draw that dredge can replace is asked in the dock; an open viewer closes for it', async () => {
        const cards = [
            { name: 'Swamp', quantity: 40, typeLine: 'Basic Land — Swamp' },
            { name: 'Troll', quantity: 1, typeLine: 'Creature — Troll', oracleText: 'Dredge 6' },
        ];
        const wrapper = mount(PixiSandboxTable, { props: { deck: { name: 'Dredge', cards }, seed: 5 } });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const state = () => wrapper.vm.state;
        await wrapper.get('.pixi-actions .pixi-control-primary').trigger('click');
        const troll = Object.keys(state().cards).find(id => state().cards[id].name === 'Troll');
        wrapper.vm.choose({ kind: 'card-action', actionId: 'move:graveyard', cardId: troll });
        await wrapper.vm.$nextTick();
        const prompt = () => wrapper.findAll('.pixi-sandbox-prompt button');
        const size = state().zones.hand.length;

        await wrapper.get('.pixi-actions .pixi-control-primary').trigger('click');
        expect(state().turn).toBe(2);
        expect(prompt().map(button => button.text())).toEqual(['Dredge 6: Troll', 'Draw a card']);
        expect(wrapper.get('.pixi-actions .pixi-control-primary').attributes('disabled')).toBeDefined();
        await prompt()[0].trigger('click');
        expect(state().zones.hand).toHaveLength(size + 1);
        expect(state().zones.hand).toContain(troll);
        expect(state().zones.graveyard).toHaveLength(6);
        expect(prompt()).toHaveLength(0);

        wrapper.vm.choose({ kind: 'card-action', actionId: 'move:graveyard', cardId: troll });
        await wrapper.vm.$nextTick();
        await wrapper.get('.pixi-zone-chip[data-zone="graveyard"]').trigger('click');
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(true);
        game.vm.$emit('sandbox-zone-action', { actionId: 'zone:library:hand', count: 2 });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);
        expect(prompt()).toHaveLength(2);
        wrapper.unmount();
    });

    test('a card dragged off the board is set aside there, and a drop on the seat\'s piles goes to the pile', async () => {
        localStorage.clear();
        const wrapper = mount(PixiSandboxTable, { props: { deck, seed: 5 }, attachTo: document.body });
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const state = () => wrapper.vm.state;
        game.vm.$emit('sandbox-action', { id: 'keep' });
        const [one] = state().zones.library;
        game.vm.$emit('sandbox-card-action', { actionId: 'move:graveyard', cardId: one });
        await wrapper.vm.$nextTick();
        const bounds = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
            const pile = this.dataset?.drop === 'exile';
            const [left, top, width, height] = this.classList.contains('pixi-game-prototype') ? [0, 0, 1000, 800] : pile ? [10, 700, 90, 80] : [0, 0, 0, 0];
            return { bottom: top + height, height, left, right: left + width, top, width, x: left, y: top };
        });
        try {
            const pointer = (type, clientX, clientY) => new PointerEvent(type, { bubbles: true, button: 0, clientX, clientY, pointerId: 1, pointerType: 'mouse' });
            const drag = async (x, y) => {
                wrapper.get(`.pixi-zone-strip [data-card-id="${one}"]`).element.dispatchEvent(pointer('pointerdown', 40, 500));
                window.dispatchEvent(pointer('pointermove', 200, 300));
                await wrapper.vm.$nextTick();
                window.dispatchEvent(pointer('pointermove', x, y));
                await wrapper.vm.$nextTick();
                const label = wrapper.get('.pixi-sandbox-ghost').attributes('data-label');
                window.dispatchEvent(pointer('pointerup', x, y));
                await wrapper.vm.$nextTick();
                return label;
            };
            expect(await drag(50, 740)).toBe('');
            expect(state().zones.exile).toEqual([one]);
            expect(await drag(600, 200)).toBe('Set aside');
            expect(state().zones.free).toEqual([one]);
            expect(state().cards[one].place.x).toBe(0.6);
            expect(state().cards[one].place.y, 'the centre of the held card, a little above the pointer').toBeCloseTo(0.234, 2);
        } finally {
            bounds.mockRestore();
            wrapper.unmount();
        }
    });
});

describe('PixiSandboxTable with passive opponents', () => {
    const facing = (opponents, rest = {}) => mount(PixiSandboxTable, { props: { deck: { ...deck, opponents, ...rest }, labels: pixiLabelsEn, seed: 11 } });
    const command = (wrapper, text) => wrapper.findAll('.pixi-actions-secondary button').find(button => button.text() === text);
    const keep = wrapper => wrapper.get('.pixi-actions .pixi-control-primary').trigger('click');
    const seat = (wrapper, id) => wrapper.get(`[data-player-id="${id}"]`);
    beforeEach(() => globalThis.localStorage.clear());

    test('each has the table\'s own seat, with its counts and arrows; its window does the rest', async () => {
        const wrapper = facing({ count: 1, library: 60, format: 'legacy' });
        await keep(wrapper);
        const foe = seat(wrapper, 'foe-1');
        expect(foe.get('.pixi-seat-steppers').text()).toContain('Library 53');
        await foe.get('[data-stepper="life"] .down').trigger('click');
        expect(wrapper.vm.state.opponents[0].life).toBe(19);
        await foe.get('.pixi-avatar').trigger('click');
        const panel = wrapper.get('.pixi-foes-panel');
        await panel.get('input').setValue('13');
        await panel.get('[data-act="mill"]').trigger('click');
        expect(wrapper.vm.state.opponents[0]).toEqual(expect.objectContaining({ library: 40, graveyard: 13 }));
        await panel.get('[data-count="poison"] [data-step="up"]').trigger('click');
        expect(wrapper.vm.state.opponents[0].poison).toBe(1);
        await panel.get('[data-close]').trigger('click');
        expect(wrapper.find('.pixi-foes-panel').exists()).toBe(false);
        wrapper.unmount();
    });

    test('attack: one window, each creature to its opponent', async () => {
        const wrapper = facing({ count: 2, library: 60 });
        await keep(wrapper);
        const attack = () => command(wrapper, 'Attack');
        expect(attack().attributes('disabled'), 'nothing to attack with').toBeDefined();
        const game = wrapper.findComponent({ name: 'PixiGamePrototype' });
        const token = wrapper.vm.scene.sandbox.playerMenu.find(item => item.label.startsWith('Create Goblin'));
        for (let made = 0; made < 2; made += 1) game.vm.$emit('sandbox-action', { id: token.id });
        await wrapper.vm.$nextTick();
        await attack().trigger('click');
        const rows = wrapper.findAll('[data-attacker]');
        expect(rows).toHaveLength(2);
        await rows[0].get('[data-foe="foe-1"]').trigger('click');
        await rows[1].get('input').setValue('4');
        await rows[1].get('[data-foe="foe-2"]').trigger('click');
        await wrapper.get('[data-attack]').trigger('click');
        expect(wrapper.vm.state.opponents.map(foe => foe.life)).toEqual([19, 16]);
        wrapper.unmount();
    });

    test('a dead one says so, with its turn; the number and the life are remembered for the format', async () => {
        const wrapper = facing({ count: 3, library: 99, commanderDamage: 21, format: 'commander' }, { startingLife: 40 });
        await keep(wrapper);
        wrapper.findComponent({ name: 'PixiGamePrototype' }).vm.$emit('sandbox-opponents', { verb: 'act', id: 'foe-2', act: 'damage', count: 40 });
        await wrapper.vm.$nextTick();
        expect(seat(wrapper, 'foe-2').get('.pixi-seat-note').text()).toBe('Dead on turn 1: life');
        await command(wrapper, 'Opponents').trigger('click');
        expect(wrapper.get('[data-total="damage"]').text()).toBe('40');
        await wrapper.get('[data-number="1"]').trigger('click');
        expect(wrapper.findAll('[data-player-id^="foe-"]')).toHaveLength(1);
        wrapper.unmount();
        const again = facing({ count: 3, library: 99, format: 'commander' }, { startingLife: 40 });
        expect(again.vm.state.opponents).toHaveLength(1);
        again.unmount();
        const other = facing({ count: 1, library: 60, format: 'legacy' });
        expect(other.vm.state.opponents[0].life).toBe(20);
        other.unmount();
    });
});
