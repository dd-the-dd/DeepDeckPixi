import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, test, vi } from 'vitest';
import PixiGamePrototype from './PixiGamePrototype.vue';
import prototypeSource from './PixiGamePrototype.vue?raw';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';
import { pixiSeatColors } from '../helpers/PixiTableModes.mjs';

function liveScene(controls = {}) {
    return {
        controls: {
            advanceLabel: 'Choose an action',
            autoPassActive: true,
            canAdvance: false,
            canPassPriority: true,
            canPassStack: false,
            passStackActive: false,
            showPassPriority: true,
            showPassStack: false,
            ...controls,
        },
        phase: 'upkeep',
        players: [],
        stack: [],
        status: 'Upkeep priority',
    };
}

describe('Pixi game controls', () => {
    test('shows the match\'s own commands in the dock, the primary one where the pass button sits', async () => {
        const actions = [{ id: 'keep:me:1', label: 'Keep 6', primary: true }, { id: 'mulligan:me:1', label: 'Mulligan' }];
        const wrapper = mount(PixiGamePrototype, { props: { scene: liveScene({ actions }), mode: 'play' } });
        expect(wrapper.get('.pixi-actions .pixi-control-primary').text()).toBe('Keep 6');
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(false);
        await wrapper.get('.pixi-actions .pixi-control-primary').trigger('click');
        await wrapper.get('.pixi-actions-secondary .pixi-control-slot').trigger('click');
        expect(wrapper.emitted('dock-action')).toEqual([[{ id: 'keep:me:1' }], [{ id: 'mulligan:me:1' }]]);
        await wrapper.setProps({ scene: liveScene() });
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(true);
        wrapper.unmount();
    });

    test('exposes one extension host in the bottom-right actions, and releases it on unmount', async () => {
        const wrapper = mount(PixiGamePrototype, {props:{scene:liveScene(),mode:'replay'}});
        await wrapper.vm.$nextTick();
        const host = wrapper.get('.pixi-game-controls .pixi-extension-controls').element;
        expect(wrapper.findAll('.pixi-extension-controls')).toHaveLength(1);
        expect(wrapper.emitted('controls-ready')[0]).toEqual([host]);
        expect(wrapper.emitted('visual-settled')).toBeUndefined();
        wrapper.unmount();
        expect(wrapper.emitted('controls-ready').at(-1)).toEqual([null]);
    });
    test('keeps typed counters in render models and exposes all types in a keyboard/touch inspector', async () => {
        const counters = { '+1/+1': 1, '-1/-1': 1, loyalty: 4, charge: 3,
            'a very long custom counter name': 2 };
        const scene = liveScene();
        scene.players = [{ id: 'p1', name: 'Pilot', local: true, life: 20,
            hand: [], zones: [], battlefield: [{ id: 'ee', name: 'Engineered Explosives',
                raw: { state: { counters } } }] }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        expect(wrapper.vm.sceneCardModel(scene.players[0].battlefield[0]).counters).toEqual(counters);
        const inspector = wrapper.get('.pixi-counter-inspector');
        expect(inspector.element.tagName).toBe('DETAILS');
        expect(inspector.text()).toContain('Engineered Explosives');
        expect(inspector.findAll('dt').map(entry => entry.text())).toEqual(expect.arrayContaining(Object.keys(counters)));
        expect(inspector.findAll('dd')).toHaveLength(5);
        // Fresh state removes stale markers instead of retaining the old badge.
        await wrapper.setProps({ scene: { ...scene, players: [{ ...scene.players[0], battlefield: [] }] } });
        expect(wrapper.find('.pixi-counter-inspector').exists()).toBe(false);
        wrapper.unmount();
    });
    test('shows what a permanent chose as it entered: on the card, in its preview, and never on a face-down one', async () => {
        const scene = liveScene();
        const needle = { chosenValues: [{ decisionId: 'chosenCardName', value: 'Wasteland' }], id: 'needle', imageUrl: '/needle.jpg', name: 'Pithing Needle' };
        const sun = { id: 'sun', name: 'Caged Sun', raw: { chosenValues: [{ decisionId: 'chosenColor', value: 'U' }] } };
        const relic = { chosenValues: [{ decisionId: 'chosenPlayer', value: 'p1' }], id: 'relic', name: 'Relic' };
        scene.players = [{ battlefield: [needle, sun, relic], hand: [], id: 'p1', life: 20, local: true, name: 'Pilot', zones: [] }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        const choice = card => wrapper.vm.sceneCardModel(card, 'battlefield').choice;
        expect([needle, sun, relic, { id: 'x', name: 'Island' }, { ...needle, faceDown: true }].map(choice))
            .toEqual(['Wasteland', 'bleu', 'Pilot', '', '']);
        wrapper.vm.showPreview(needle, 'battlefield');
        await nextTick();
        expect(wrapper.get('.pixi-card-preview-choice').text()).toBe('Choix : Wasteland');
        wrapper.vm.showPreview(needle, 'graveyard');
        await nextTick();
        expect(wrapper.find('.pixi-card-preview-choice').exists()).toBe(false);
        wrapper.unmount();
    });
    test('opens a graveyard or exile from its table pile and toggles it closed', async () => {
        const scene = liveScene();
        scene.players = [{
            battlefield: [],
            hand: [],
            id: 'player-1',
            life: 20,
            local: true,
            name: 'Etienne',
            zones: [
                {
                    cards: [
                        { id: 'grave-1', imageUrl: '/one.jpg', name: 'First card' },
                        { id: 'grave-2', imageUrl: '/two.jpg', name: 'Second card' },
                    ],
                    count: 2,
                    id: 'graveyard',
                },
                {
                    cards: [{
                        id: 'exile-1',
                        imageUrl: '/three.jpg',
                        linkedTo: 'source-enchantment',
                        name: 'Linked card',
                    }],
                    count: 1,
                    id: 'exile',
                },
            ],
        }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });

        expect(wrapper.find('.pixi-public-zone-dock').exists()).toBe(false);
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        expect(wrapper.get('.pixi-zone-inspector').attributes('role')).toBe('dialog');
        expect(wrapper.get('.pixi-zone-inspector').classes()).toContain('pixi-zone-inspector-local');
        expect(wrapper.findAll('.pixi-zone-inspector-grid > button')).toHaveLength(2);
        expect(wrapper.get('.pixi-zone-inspector').text()).toContain('First card');
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);

        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[1]);
        expect(wrapper.get('.pixi-zone-inspector').text()).toContain('Exil lié');
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('click');
        expect(wrapper.emitted('card-click')[0][0]).toEqual(expect.objectContaining({
            zone: 'exile',
        }));
        wrapper.unmount();
    });
    test('the linked-exile tag comes from the labels (French default, host override)', async () => {
        const scene = liveScene();
        scene.players = [{
            battlefield: [], hand: [], id: 'player-1', life: 20, local: true, name: 'Etienne',
            zones: [{ cards: [{ id: 'exile-1', imageUrl: '/x.jpg', linkedTo: 'source', name: 'Linked card' }], count: 1, id: 'exile' }],
        }];
        const wrapper = mount(PixiGamePrototype, { props: { labels: { linkedExile: 'Linked exile', linkedExileShort: 'LINKED' }, scene } });
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        expect(wrapper.get('.pixi-zone-inspector').text()).toContain('Linked exile');
        expect(wrapper.get('.pixi-zone-inspector').text()).not.toContain('Exil lié');
        wrapper.unmount();
    });

    test('shows two readable players and compact summaries on a four-player phone', async () => {
        const previousWidth = window.innerWidth;
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
        const players = Array.from({ length: 4 }, (_, index) => ({
            active: index === 1,
            battlefield: Array.from({ length: index + 1 }, (__, permanentIndex) => ({
                id: `p${index + 1}:permanent:${permanentIndex}`,
            })),
            hand: [],
            id: `player-${index + 1}`,
            life: 40 - index,
            local: index === 0,
            name: `Player ${index + 1}`,
            zones: [],
        }));
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: { ...liveScene(), players } },
        });
        await wrapper.vm.$nextTick();

        expect(wrapper.classes()).toContain('pixi-game-mobile-focus');
        expect(wrapper.findAll('.pixi-player-hud')).toHaveLength(2);
        expect(wrapper.findAll('.pixi-mobile-player-summaries button')).toHaveLength(2);
        expect(wrapper.text()).toContain('Player 2');
        expect(wrapper.text()).toContain('4 perm.');
        await wrapper.get('[aria-label="Joueur suivant"]').trigger('click');
        expect(wrapper.text()).toContain('Player 3');
        expect(wrapper.text()).toContain('2 perm.');

        wrapper.unmount();
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            value: previousWidth,
        });
    });

    test('uses neutral branding by default and accepts host branding.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene() },
        });

        expect(wrapper.get('.pixi-game-brand-name').text()).toBe('DeepDeck Pixi');
        expect(wrapper.vm.magicCardBackUrl).toBe('https://cards.scryfall.io/back.png');
        wrapper.unmount();

        const branded = mount(PixiGamePrototype, {
            props: {
                brandLogoUrl: '/host-logo.png',
                brandName: 'Host application',
                cardBackUrl: '/cached-card-back.png',
                scene: liveScene(),
            },
        });
        const logo = branded.get('.pixi-game-brand-logo');
        expect(logo.attributes('src')).toContain('/host-logo.png');
        expect(logo.attributes('alt')).toBe('Host application');
        expect(branded.vm.magicCardBackUrl).toBe('/cached-card-back.png');
        branded.unmount();
    });

    test('keeps a table card selection rank in its render model.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene() },
        });
        const model = wrapper.vm.sceneCardModel({
            id: 'ordered-card',
            name: 'Ordered card',
            selectionOrder: 3,
        }, 'hand');
        expect(model.selectionOrder).toBe(3);
        wrapper.unmount();
    });

    test('keeps the private-knowledge eye marker in the render model.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene() },
        });
        const model = wrapper.vm.sceneCardModel({
            id: 'known-card',
            knownToViewer: true,
            name: 'Known card',
        }, 'hand');
        expect(model.knownToViewer).toBe(true);
        wrapper.unmount();
    });

    test('shows separate auto-pass and pass-priority controls.', async () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene() },
        });

        expect(wrapper.get('.pixi-auto-pass').text()).toBe('Auto-pass: ON');
        expect(wrapper.get('.pixi-auto-pass').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Passer');
        expect(wrapper.find('.pixi-pass-priority').attributes('disabled')).toBeUndefined();

        await wrapper.get('.pixi-auto-pass').trigger('click');
        await wrapper.get('.pixi-pass-priority').trigger('click');

        expect(wrapper.emitted('toggle-priority')).toHaveLength(1);
        expect(wrapper.emitted('pass-priority')).toHaveLength(1);
        wrapper.unmount();
    });

    test('shows Pass turn only when the host offers it.', async () => {
        const hidden = mount(PixiGamePrototype, { props: { scene: liveScene() } });
        expect(hidden.find('.pixi-pass-turn').exists()).toBe(false);
        hidden.unmount();

        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene({ canPassTurn: true, passTurnActive: false, showPassTurn: true }) },
        });
        expect(wrapper.get('.pixi-pass-turn').text()).toBe('Passer le tour');
        await wrapper.get('.pixi-pass-turn').trigger('click');
        expect(wrapper.emitted('toggle-pass-turn')).toHaveLength(1);

        await wrapper.setProps({
            scene: liveScene({ canPassTurn: true, passTurnActive: true, showPassTurn: true }),
        });
        expect(wrapper.get('.pixi-pass-turn').text()).toBe('Arrêter de passer');
        expect(wrapper.get('.pixi-pass-turn').attributes('aria-pressed')).toBe('true');
        wrapper.unmount();
    });

    test('passes priority automatically once outside own main phases, Arena-like.', async () => {
        vi.useFakeTimers();
        try {
            const scene = liveScene({ autoPassActive: false });
            scene.players = [{ active: true, id: 'me', local: true, priority: true }];
            const wrapper = mount(PixiGamePrototype, { props: { scene } });
            await vi.advanceTimersByTimeAsync(300);
            expect(wrapper.emitted('pass-priority')).toEqual([[{ automatic: true }]]);

            await wrapper.setProps({ scene: { ...scene, phase: 'main' } });
            await vi.advanceTimersByTimeAsync(300);
            expect(wrapper.emitted('pass-priority')).toHaveLength(1);

            await wrapper.setProps({ scene: { ...scene, phase: 'end' } });
            await wrapper.get('.pixi-auto-pass').trigger('click');
            await vi.advanceTimersByTimeAsync(300);
            expect(wrapper.emitted('pass-priority')).toHaveLength(1);
            expect(wrapper.get('.pixi-auto-pass').text()).toBe('Auto-pass: OFF');
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
    });

    test('keeps the big contextual button last in the bottom-right actions.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene({ showPassPriority: false, showAdvance: false }) },
        });
        const controls = wrapper.get('.pixi-game-controls');
        expect(controls.element.lastElementChild.classList.contains('pixi-control-primary')).toBe(true);
        expect(wrapper.find('.pixi-control-placeholder').exists()).toBe(true);
        wrapper.unmount();
    });

    test('lowers the choice bar into the place of the big button, clear of the cards to click.', async () => {
        const scene = liveScene({ showPassPriority: false, showAdvance: false });
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await wrapper.setProps({ scene: { ...scene, tableChoice: { chosen: 0, maximum: 2, minimum: 2, prompt: 'Choose two', step: 'x' } } });
        expect(wrapper.find('.pixi-table-choice').exists()).toBe(true);
        expect(wrapper.find('.pixi-control-placeholder').exists()).toBe(false);
        await wrapper.setProps({ scene });
        expect(wrapper.find('.pixi-control-placeholder').exists()).toBe(true);
        wrapper.unmount();
    });

    test('names what the big button does from the phase, unless the host names it.', async () => {
        const scene = liveScene();
        scene.phase = 'main';
        scene.players = [{ active: true, id: 'me', local: true, priority: true }];
        const wrapper = mount(PixiGamePrototype, { props: { scene, autoPassStops: false } });
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Aller au combat');
        await wrapper.setProps({ scene: { ...scene, phase: 'secondMain' } });
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Fin du tour');
        await wrapper.setProps({ scene: { ...scene, stack: [{ id: 's', name: 'Bolt', type: 'spell' }] } });
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Résoudre');
        await wrapper.setProps({ scene: { ...scene, controls: { ...scene.controls, passPriorityLabel: 'Confirmer' } } });
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Confirmer');
        wrapper.unmount();
    });

    test('offers Attack all from the Engine attack options, then Clear attackers.', async () => {
        const attack = id => ({ attackerId: id, id: `attack:${id}:p2`, kind: 'declareAttacker',
            targets: { defender: { player: { playerId: 'p2' } } } });
        const creature = (id, options) => ({ id, kind: 'creature', name: id, actionState: { options } });
        const scene = liveScene();
        scene.phase = 'attack';
        scene.players = [
            { id: 'p1', local: true, life: 20, name: 'Me', hand: [], zones: [],
                battlefield: [creature('a', [attack('a')]), creature('b', [attack('b')]), creature('sick', [])] },
            { id: 'p2', life: 20, name: 'Opponent', hand: [], zones: [], battlefield: [] },
        ];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await wrapper.get('.pixi-attack-all').trigger('click');
        expect(wrapper.emitted('attack-all')[0]).toEqual([{ actionIds: ['attack:a:p2', 'attack:b:p2'] }]);

        const cancel = id => ({ attackerId: id, id: `cancelAttack:3:${id}`, kind: 'cancelAttacker' });
        const declared = [creature('a', [cancel('a')]), creature('b', [cancel('b')]), creature('sick', [])];
        await wrapper.setProps({ scene: { ...scene,
            players: [{ ...scene.players[0], battlefield: declared }, scene.players[1]] } });
        expect(wrapper.get('.pixi-attack-all').text()).toBe('Retirer les attaquants');
        await wrapper.get('.pixi-attack-all').trigger('click');
        expect(wrapper.emitted('clear-attackers')[0]).toEqual([{ actionIds: ['cancelAttack:3:a', 'cancelAttack:3:b'] }]);

        // The host disables the slot while it submits a sequence.
        await wrapper.setProps({ scene: { ...scene, controls: { ...scene.controls, canAttackAll: false },
            players: [{ ...scene.players[0], battlefield: declared }, scene.players[1]] } });
        expect(wrapper.get('.pixi-attack-all').attributes('disabled')).toBeDefined();
        await wrapper.get('.pixi-attack-all').trigger('click');
        expect(wrapper.emitted('clear-attackers')).toHaveLength(1);

        await wrapper.setProps({ scene: liveScene() });
        expect(wrapper.find('.pixi-attack-all').exists()).toBe(false);
        wrapper.unmount();
    });

    test('offers Attack all in the first main phase: passes to combat, then declares the offered attacks.', async () => {
        const attack = id => ({ attackerId: id, id: `attack:${id}:p2`, kind: 'declareAttacker',
            targets: { defender: { player: { playerId: 'p2' } } } });
        const creature = (id, options = []) => ({ id, kind: 'creature', name: id, actionState: { options } });
        const opponent = { id: 'p2', life: 20, name: 'Opponent', hand: [], zones: [], battlefield: [] };
        const me = battlefield => ({ id: 'p1', active: true, local: true, priority: true, life: 20, name: 'Me',
            hand: [], zones: [], battlefield });
        const scene = { ...liveScene({ autoPassActive: false }), phase: 'main', players: [me([creature('a'), creature('b')]), opponent] };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        // The bar also holds Pass turn when the host offers it.
        await wrapper.setProps({ scene: { ...scene, controls: { ...scene.controls, showPassTurn: true, canPassTurn: true } } });
        const button = wrapper.get('.pixi-actions-secondary .pixi-attack-all');
        expect(button.text()).toBe('Attaquer avec tout');
        expect(wrapper.find('.pixi-actions-secondary .pixi-pass-turn').exists()).toBe(true);

        await button.trigger('click');
        expect(wrapper.emitted('pass-priority')).toEqual([[]]);
        expect(wrapper.get('.pixi-attack-all').attributes('aria-pressed')).toBe('true');
        expect(wrapper.emitted('attack-all')).toBeUndefined();

        // The Engine's attackers decision arrives: the armed button declares its attacks once.
        const attackers = { ...scene, phase: 'attack', players: [me([creature('a', [attack('a')]), creature('b', [attack('b')])]), opponent] };
        // While the host is busy it disables the slot; the armed button waits for it.
        await wrapper.setProps({ scene: { ...attackers, controls: { ...attackers.controls, canAttackAll: false } } });
        expect(wrapper.emitted('attack-all')).toBeUndefined();
        await wrapper.setProps({ scene: attackers });
        expect(wrapper.emitted('attack-all')).toEqual([[{ actionIds: ['attack:a:p2', 'attack:b:p2'] }]]);
        await wrapper.setProps({ scene: { ...attackers } });
        expect(wrapper.emitted('attack-all')).toHaveLength(1);
        wrapper.unmount();
    });

    test('Attack all asks whom to attack when a planeswalker can be attacked too.', async () => {
        const attack = (id, defender) => ({ attackerId: id, id: `attack:${id}:${defender}`, kind: 'declareAttacker',
            targets: { defender: defender === 'p2' ? { player: { playerId: 'p2' } } : { permanent: { instanceId: defender } } } });
        const creature = (id, options = []) => ({ id, kind: 'creature', name: id, actionState: { options } });
        const both = id => creature(id, [attack(id, 'p2'), attack(id, 'pw')]);
        const opponent = { id: 'p2', life: 20, name: 'Opponent', hand: [], zones: [],
            battlefield: [{ id: 'pw', kind: 'other', name: 'Tamiyo, Seasoned Scholar' }] };
        const me = battlefield => ({ id: 'p1', active: true, local: true, priority: true, life: 20, name: 'Me',
            hand: [], zones: [], battlefield });
        const scene = { ...liveScene({ autoPassActive: false }), phase: 'main', players: [me([creature('a'), creature('b')]), opponent] };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });

        // Armed in the main phase, it never picks the player for you.
        await wrapper.get('.pixi-attack-all').trigger('click');
        const attackers = { ...scene, phase: 'attack', players: [me([both('a'), both('b')]), opponent] };
        await wrapper.setProps({ scene: attackers });
        expect(wrapper.emitted('attack-all')).toBeUndefined();
        expect(wrapper.findAll('.pixi-attack-defender').map(button => button.text())).toEqual(['Opponent', 'Tamiyo, Seasoned Scholar']);

        await wrapper.findAll('.pixi-attack-defender')[1].trigger('click');
        expect(wrapper.emitted('attack-all')).toEqual([[{ actionIds: ['attack:a:pw', 'attack:b:pw'] }]]);
        expect(wrapper.find('.pixi-attack-choice').exists()).toBe(false);

        // Asked again, the player's portrait answers too; the cross closes the question.
        await wrapper.get('.pixi-attack-all').trigger('click');
        await wrapper.get('.pixi-attack-choice-cancel').trigger('click');
        expect(wrapper.find('.pixi-attack-choice').exists()).toBe(false);
        await wrapper.get('.pixi-attack-all').trigger('click');
        await wrapper.get('[data-player-id="p2"] .pixi-avatar').trigger('click');
        expect(wrapper.emitted('attack-all')[1]).toEqual([{ actionIds: ['attack:a:p2', 'attack:b:p2'] }]);
        expect(wrapper.emitted('player-click')).toBeUndefined();
        wrapper.unmount();
    });

    test('keeps Attack all hidden outside your first main phase without Engine attack options.', () => {
        const creature = { id: 'a', kind: 'creature', name: 'a', actionState: { options: [] } };
        const me = (extra = {}) => ({ id: 'p1', active: true, local: true, priority: true, life: 20, name: 'Me',
            hand: [], zones: [], battlefield: [creature], ...extra });
        const hidden = [
            { ...liveScene(), phase: 'secondMain', players: [me()] },
            { ...liveScene(), phase: 'main', players: [me({ active: false })] },
            { ...liveScene(), phase: 'main', players: [me({ battlefield: [] })] },
            { ...liveScene(), phase: 'main', players: [me()], stack: [{ id: 's', name: 'Bolt', type: 'INSTANT' }] },
        ];
        for (const scene of hidden) {
            const wrapper = mount(PixiGamePrototype, { props: { scene } });
            expect(wrapper.find('.pixi-attack-all').exists()).toBe(false);
            wrapper.unmount();
        }
    });

    test('shows the top stack object as a large card on the table, the others smaller below.', async () => {
        const item = (id, extra = {}) => ({ detail: `${id} text`, id, imageUrl: `/${id}.jpg`, name: id, type: 'INSTANT', ...extra });
        // Scene stacks list the bottom object first.
        const scene = { ...liveScene(), stack: [item('Ponder'), item('Counterspell'), item('Lightning Bolt', { targetable: true })] };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        const showcase = wrapper.get('.pixi-stack-showcase');
        const top = showcase.get('.pixi-stack-showcase-top');
        expect(top.get('img').attributes('src')).toBe('/Lightning Bolt.jpg');
        expect(top.text()).toContain('Lightning Bolt');
        expect(top.classes()).toContain('targetable');
        expect(showcase.findAll('.pixi-stack-showcase-below [role=img]').map(art => art.attributes('aria-label')))
            .toEqual(['Counterspell', 'Ponder']);
        // Until the image loads, the card shows its designed fallback, never an empty outline.
        expect(top.get('[data-test=card-fallback]').text()).toContain('Lightning Bolt');
        // The large card is outside the stack/log drawer, and drawn larger than its entries.
        expect(wrapper.find('.pixi-drawer .pixi-stack-showcase').exists()).toBe(false);

        await top.trigger('click');
        expect(wrapper.emitted('stack-click')[0][0].id).toBe('Lightning Bolt');

        // Hovering a smaller entry shows it in the large slot.
        await showcase.findAll('.pixi-stack-showcase-below button')[0].trigger('mouseenter');
        expect(wrapper.get('.pixi-stack-showcase-top img').attributes('src')).toBe('/Counterspell.jpg');
        await showcase.findAll('.pixi-stack-showcase-below button')[0].trigger('mouseleave');
        expect(wrapper.get('.pixi-stack-showcase-top img').attributes('src')).toBe('/Lightning Bolt.jpg');

        await wrapper.setProps({ scene: { ...scene, stack: [] } });
        expect(wrapper.find('.pixi-stack-showcase').exists()).toBe(false);
        await wrapper.setProps({ scene: { ...scene, viewMode: 'spectator' } });
        expect(wrapper.find('.pixi-stack-showcase').exists()).toBe(false);
        wrapper.unmount();
    });

    test('marks each stack object with its controller: the seat colour, and its name beside it and on hover.', () => {
        const seat = (id, name, extra = {}) => ({ id, name, life: 20, hand: [], zones: [], battlefield: [], ...extra });
        const item = (id, controllerId, type = 'INSTANT') => ({ detail: `${id} text`, id, imageUrl: `/${id}.jpg`, name: id, type, controllerId });
        const scene = {
            ...liveScene(),
            players: [seat('p2', 'Rival', { avatarUrl: 'https://img/rival.jpg' }), seat('p1', 'Me', { local: true })],
            // A spell, then the opponent's trigger, then an object the host gave no controller.
            stack: [item('Ponder', 'p1'), { ...item('Bowmasters', null, 'TRIGGER'), raw: { controllerKey: 'p2' } }, { ...item('Mystery', null), controllerId: undefined }],
        };
        const wrapper = mount(PixiGamePrototype, { props: { scene, labels: { stackControlledBy: 'Controlled by {name}' } } });
        const entries = wrapper.findAll('.pixi-drawer .pixi-stack-item');
        expect(entries.map(entry => entry.attributes('data-controller') ?? null)).toEqual([null, 'p2', 'p1']);
        expect(entries[1].get('.pixi-stack-owner').text()).toBe('Rival');
        expect(entries[1].attributes('title')).toBe('Controlled by Rival');
        // The seat colour the story rail and the spectator seats already wear.
        const colors = pixiSeatColors(scene.players);
        expect(entries[1].attributes('style')).toContain(`--stack-controller: ${colors.get('p2').color}`);
        expect(entries[2].attributes('style')).toContain(`--stack-controller: ${colors.get('p1').color}`);
        expect(colors.get('p1').color).not.toBe(colors.get('p2').color);
        // The seat's portrait beside the name, when it has one.
        expect(entries[1].get('.pixi-stack-owner i').attributes('style')).toContain('rival.jpg');
        expect(entries[2].get('.pixi-stack-owner i').attributes('style') ?? '').not.toContain('url(');
        expect(entries[0].find('.pixi-stack-owner').exists(), 'never guessed').toBe(false);
        expect(entries[0].classes()).not.toContain('controlled');
        // On the table: the top card and the smaller ones carry it too.
        const top = wrapper.get('.pixi-stack-showcase-top');
        expect(top.attributes('data-controller')).toBeUndefined();
        const below = wrapper.findAll('.pixi-stack-showcase-below button');
        expect(below.map(button => button.attributes('data-controller'))).toEqual(['p2', 'p1']);
        expect(below[0].attributes('title')).toBe('Bowmasters · Controlled by Rival');
        wrapper.unmount();
    });

    test('shows the activated ability text on a Pixi stack item.', () => {
        const scene = liveScene();
        scene.stack = [{
            detail: '-3: Return target instant or sorcery card from your graveyard to your hand.',
            id: 'stack:tamiyo:1',
            imageUrl: '/tamiyo-back.jpg',
            name: 'Tamiyo, Seasoned Scholar',
            type: 'activatedAbility',
        }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });

        expect(wrapper.get('.pixi-stack-item small').text()).toBe(
            '-3: Return target instant or sorcery card from your graveyard to your hand.',
        );
        wrapper.unmount();
    });

    test('keeps pass priority visible but disabled when Rust omits the action.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: {
                scene: liveScene({ canPassPriority: false }),
            },
        });

        expect(wrapper.get('.pixi-pass-priority').attributes('disabled')).toBeDefined();
        wrapper.unmount();
    });

    test('renders an official replay as read-only instead of exposing live actions.', () => {
        const scene = { ...liveScene(), replay: true };
        scene.players = [{
            id: 'player-1',
            life: 20,
            local: true,
            name: 'Replay player',
            targetable: true,
        }];
        const wrapper = mount(PixiGamePrototype, {
            props: { mode: 'replay', scene },
        });

        expect(wrapper.attributes('data-mode')).toBe('replay');
        expect(wrapper.get('.pixi-replay-label').text()).toBe('Official replay');
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(false);
        expect(wrapper.find('.pixi-auto-pass').exists()).toBe(false);
        wrapper.get('.pixi-player-hud').trigger('click');
        expect(wrapper.emitted('player-click')).toBeUndefined();
        wrapper.unmount();
    });

    test('labels a running trace as a live spectator board.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { mode: 'replay', scene: { ...liveScene(), replay: true, spectator: true } },
        });

        expect(wrapper.get('.pixi-replay-label').text()).toBe('Live spectator');
        wrapper.unmount();
    });

    test('gives the winner a short shoutout when the terminal state arrives.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: {
                scene: {
                    ...liveScene(),
                    outcome: { draw: false, reason: 'commanderDamage', winnerName: 'Etienne' },
                },
            },
        });

        expect(wrapper.get('.pixi-game-outcome').text()).toContain('GG, Etienne!');
        expect(wrapper.get('.pixi-game-outcome').text()).toContain('21 commander damage');
        expect(wrapper.get('.pixi-game-outcome').attributes('role')).toBe('status');
        wrapper.unmount();
    });

    test('shows commander names and uses the owning player color for damage.', () => {
        const scene = liveScene();
        scene.players = [
            {
                accent: '#123456',
                commanderDamage: [],
                id: 'owner',
                life: 40,
                local: true,
                name: 'Owner',
            },
            {
                commanderDamage: [{
                    amount: 8,
                    commanderId: 'commander:1',
                    commanderName: 'Omnath, Locus of All',
                    ownerId: 'owner',
                }],
                id: 'defender',
                life: 32,
                local: false,
                name: 'Defender',
            },
        ];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });

        const damage = wrapper.get('.pixi-commander-damage');
        expect(damage.text()).toBe('Omnath, Locus of All : 8');
        expect(damage.attributes('style')).toContain('color: #123456');
        expect(wrapper.text()).not.toContain('8 commandant');
        wrapper.unmount();
    });
});

describe('Pixi host labels', () => {
    function priorityScene() {
        const scene = liveScene();
        scene.players = [{ id: 'p1', name: 'Pilot', local: true, life: 20, priority: true,
            hand: [], zones: [], battlefield: [] }];
        return scene;
    }

    test('lets the host show every visible table text in its own language', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: priorityScene(), labels: {
            exitToMenu: 'Back to lab', libraryShort: 'Library', passPriority: 'Pass', priority: 'PRIORITY',
            phaseNames: { main: 'First main phase' },
        } } });
        await wrapper.vm.$nextTick();
        expect(wrapper.get('.pixi-return-menu').text()).toBe('Back to lab');
        expect(wrapper.get('.pixi-player-identity').text()).toContain('PRIORITY');
        expect(wrapper.get('[data-zone="library"]').text()).toContain('Library');
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Pass');
        expect(wrapper.get('[data-phase-key="main"]').attributes('title')).toBe('First main phase');
        expect(wrapper.get('[data-phase-key="end"]').attributes('title')).toBe('Fin de tour');
        expect(wrapper.text()).not.toMatch(/PRIORITÉ|Biblio|Retour au menu/u);
        wrapper.unmount();
    });

    test('shows one pip per game to win beside each name, filled by games won', async () => {
        const scene = priorityScene();
        scene.match = { gameNumber: 2, winsNeeded: 2 };
        scene.players = [
            { ...scene.players[0], matchWins: 1 },
            { id: 'p2', name: 'Rival', local: false, life: 20, hand: [], zones: [], battlefield: [], matchWins: 0 },
        ];
        const wrapper = mount(PixiGamePrototype, { props: { scene, labels: { matchScore: 'Games won' } } });
        await wrapper.vm.$nextTick();
        const pips = wrapper.findAll('.pixi-match-pips');
        expect(pips).toHaveLength(2);
        expect(pips[0].findAll('i')).toHaveLength(2);
        expect(pips[0].findAll('i.won')).toHaveLength(1);
        expect(pips[1].findAll('i.won')).toHaveLength(0);
        expect(pips[0].attributes('aria-label')).toBe('Games won : 1/2');
        await wrapper.setProps({ scene: { ...scene, match: null } });
        expect(wrapper.find('.pixi-match-pips').exists()).toBe(false);
        wrapper.unmount();
    });

    test('keeps its historical text by default and hides diagnostics on request', async () => {
        const defaults = mount(PixiGamePrototype, { props: { scene: priorityScene() } });
        expect(defaults.get('.pixi-return-menu').text()).toBe('Retour au menu');
        expect(defaults.find('.pixi-game-frame-rate').exists()).toBe(true);
        expect(defaults.find('.pixi-game-mode').exists()).toBe(true);
        defaults.unmount();
        const quiet = mount(PixiGamePrototype, { props: { scene: priorityScene(), showDiagnostics: false } });
        expect(quiet.find('.pixi-game-frame-rate').exists()).toBe(false);
        expect(quiet.find('.pixi-game-mode').exists()).toBe(false);
        expect(quiet.find('.pixi-return-menu').exists()).toBe(true);
        quiet.unmount();
    });
});

describe('Pixi table status', () => {
    function statusScene(extra = {}) {
        const scene = liveScene({ showPassPriority: false, showAdvance: false });
        scene.phase = 'main';
        scene.status = '';
        scene.turn = { number: 17, playerName: 'Pilot' };
        scene.players = [
            { id: 'p1', name: 'Pilot', local: true, active: true, life: 20, hand: [], zones: [], battlefield: [] },
            { id: 'p2', name: 'Rival', local: false, priority: true, life: 20, hand: [], zones: [], battlefield: [] },
        ];
        return { ...scene, ...extra };
    }

    test('shows five Arena-like phase icons, the current one named', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene(), labels: { turn: 'Turn' } } });
        const track = wrapper.get('.pixi-turn-track');
        expect(track.get('strong').text()).toBe('T17');
        expect(track.get('strong').attributes('title')).toBe('Turn 17 · Pilot');
        expect(track.get('[aria-current="step"]').text()).toBe('Phase principale 1');
        expect(track.findAll('li').map(step => step.attributes('data-phase-key')))
            .toEqual(['upkeep', 'main', 'combat', 'main2', 'end']);
        expect(track.findAll('li.done')).toHaveLength(1);
        await wrapper.setProps({ scene: statusScene({ phase: 'blockers' }) });
        expect(wrapper.get('[aria-current="step"]').attributes('data-phase-key')).toBe('combat');
        wrapper.unmount();
    });

    test('shows the storm count once: on my seat in play, by the turn when watching a duel', () => {
        const withStorm = (extra = {}) => {
            const scene = statusScene(extra);
            scene.players[0].raw = { storm: { castThisTurn: 4, deck: true, seen: false } };
            scene.players[1].raw = { storm: { castThisTurn: 4, deck: false, seen: false } };
            return scene;
        };
        const playing = mount(PixiGamePrototype, { props: { labels: pixiLabelsEn, scene: withStorm() } });
        expect(playing.findAll('[data-counter="storm"]').map(chip => chip.text())).toEqual(['Storm 4']);
        expect(playing.get('.pixi-player-hud-local [data-counter="storm"]').attributes('title')).toBe('Spells cast this turn, by all players');
        playing.unmount();
        const watching = mount(PixiGamePrototype, { props: { labels: pixiLabelsEn, mode: 'replay', scene: withStorm({ viewMode: 'spectator' }) } });
        expect(watching.findAll('[data-counter="storm"]').map(chip => chip.text())).toEqual(['Storm 4']);
        expect(watching.find('.pixi-sb-mid [data-counter="storm"]').exists()).toBe(true);
        watching.unmount();
        const none = mount(PixiGamePrototype, { props: { scene: statusScene() } });
        expect(none.find('[data-counter="storm"]').exists()).toBe(false);
        none.unmount();
    });

    test('shows the host subtitle in the brand cell instead of over the turn', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene({ subtitle: 'Mill vs Reanimator' }) } });
        const subtitle = wrapper.get('.pixi-game-brand .pixi-game-subtitle');
        expect(subtitle.text()).toBe('Mill vs Reanimator');
        expect(subtitle.attributes('title')).toBe('Mill vs Reanimator');
        wrapper.unmount();
        const bare = mount(PixiGamePrototype, { props: { scene: statusScene() } });
        expect(bare.find('.pixi-game-subtitle').exists()).toBe(false);
        bare.unmount();
    });

    test('keeps the stack and the game log in one side column, and decisions in the action bar', async () => {
        const scene = statusScene({ log: [{ id: '1', turn: 17, text: 'Pilot casts Brainstorm.' }] });
        const wrapper = mount(PixiGamePrototype, { props: { scene, labels: { priorityHolder: 'Priority' } } });
        await wrapper.vm.$nextTick();
        const panel = wrapper.get('.pixi-stack-panel.pixi-side-panel');
        expect(panel.text(), 'French spacing by default').toContain('Priority : Rival');
        expect(panel.text()).not.toContain('Avatar Aang');
        expect(panel.get('.pixi-stack-empty').text()).toBe('La pile est vide.');
        expect(panel.get('.pixi-game-log li').text()).toBe('T17 Pilot casts Brainstorm.');
        expect(panel.find('.pixi-decision-host').exists()).toBe(false);
        await wrapper.setProps({ labels: { priorityHolder: 'Priority', labelValue: '{label}: {value}' } });
        expect(wrapper.get('.pixi-stack-panel.pixi-side-panel').text(), 'the host\'s separator').toContain('Priority: Rival');
        const host = wrapper.get('.pixi-actions .pixi-decision-host').element;
        expect(wrapper.emitted('decision-host-ready').at(-1)).toEqual([host]);
        // Host choices come before the action buttons, next to Pass turn.
        const bar = wrapper.get('.pixi-actions').element;
        expect([...bar.children].indexOf(host)).toBeLessThan(
            [...bar.children].indexOf(wrapper.get('.pixi-actions-secondary').element));
        wrapper.unmount();
        expect(wrapper.emitted('decision-host-ready').at(-1)).toEqual([null]);
    });

    test('without a log the drawer holds only the stack; decisions stay in the action bar', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene() } });
        expect(wrapper.get('.pixi-drawer .pixi-stack-empty').exists()).toBe(true);
        expect(wrapper.find('.pixi-game-log').exists()).toBe(false);
        expect(wrapper.find('.pixi-drawer .pixi-decision-host').exists()).toBe(false);
        expect(wrapper.find('.pixi-actions .pixi-decision-host').exists()).toBe(true);
        const tab = wrapper.get('.pixi-drawer-tab');
        const open = tab.attributes('aria-expanded') === 'true';
        await tab.trigger('click');
        expect(wrapper.get('.pixi-drawer').classes('closed')).toBe(open);
        wrapper.unmount();
    });

    test('hides a do-nothing advance button and an empty status hint', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene(), labels: { liveHint: '' } } });
        const buttons = wrapper.findAll('.pixi-game-controls button').map(button => button.text());
        expect(buttons.some(text => /Continuer|Choose an action/u.test(text))).toBe(false);
        expect(wrapper.find('.pixi-game-hint').exists()).toBe(false);
        wrapper.unmount();
    });
});

describe('direction B seats and zones', () => {
    function seatScene() {
        return {
            ...liveScene(),
            combat: [{ key: 'a', kind: 'attack', sourceCardId: 'c1', targetCardId: '', targetPlayerId: 'p2' }],
            phase: 'attack',
            players: [
                {
                    active: true, battlefield: [], hand: [], id: 'p1', life: 20, local: true, name: 'Toi',
                    mana: [{ amount: 2, symbol: 'R' }, { amount: 1, symbol: 'C' }],
                    zones: [
                        { cards: [], count: 38, id: 'library' },
                        {
                            cards: [
                                { id: 'g1', imageUrl: '/bolt.jpg', name: 'Lightning Bolt', typeLine: 'Instant' },
                                { actionable: true, id: 'g2', imageUrl: '/land.jpg', name: 'Wooded Foothills', typeLine: 'Land' },
                            ],
                            count: 2,
                            id: 'graveyard',
                        },
                        { cards: [], count: 0, id: 'exile' },
                    ],
                },
                {
                    battlefield: [], hand: [{ faceDown: true, id: 'h1' }], handCount: 1, id: 'p2', life: 18,
                    local: false, name: 'Mathilde', priority: true, zones: [],
                },
            ],
        };
    }

    test('plates show whose turn it is and who must act, with real mana symbols', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: seatScene() } });
        const [mine, theirs] = ['[data-player-id="p1"]', '[data-player-id="p2"]'].map(selector => wrapper.get(selector));
        expect(mine.get('.pixi-plate').classes()).toContain('turn');
        expect(mine.get('.pixi-tag-turn').text()).toBe('TON TOUR');
        expect(mine.find('.pixi-tag-priority').exists()).toBe(false);
        expect(theirs.get('.pixi-plate').classes()).toContain('prio');
        expect(theirs.get('.pixi-tag-priority').text()).toBe('PRIORITÉ');
        expect(mine.get('.pixi-avatar').classes()).toContain('turn');
        expect(theirs.get('.pixi-avatar').classes()).toContain('attacked');
        expect(mine.findAll('.pixi-mana-pool img').map(img => img.attributes('src'))).toEqual([
            'https://svgs.scryfall.io/card-symbols/R.svg',
            'https://svgs.scryfall.io/card-symbols/R.svg',
            'https://svgs.scryfall.io/card-symbols/C.svg',
        ]);
        expect(mine.get('[data-zone="library"]').text()).toBe('Biblio 38');
        expect(mine.get('.pixi-zone-chip[data-zone="graveyard"]').classes()).toContain('actionable');
        wrapper.unmount();
    });

    test('mana symbols come from the host base URL when it gives one', () => {
        const wrapper = mount(PixiGamePrototype, { props: { manaSymbolBaseUrl: '/api/mana-symbols/', scene: seatScene() } });
        expect(wrapper.get('[data-player-id="p1"] .pixi-mana-pool img').attributes('src')).toBe('/api/mana-symbols/R.svg');
        wrapper.unmount();
    });

    test('opens a graveyard from its chip, newest first, with four-state type boxes, and closes on Escape', async () => {
        const scene = seatScene();
        scene.players[0].zones[1].cards.push({ id: 'g3', name: 'Memnite', typeLine: 'Artifact Creature — Construct' });
        scene.players[0].zones[1].count = 3;
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        expect(wrapper.find('span[data-zone="library"]').exists()).toBe(true);
        await wrapper.get('button[data-zone="graveyard"]').trigger('click');
        await wrapper.vm.$nextTick();
        const viewer = wrapper.get('.pixi-zone-inspector');
        expect(viewer.get('h3').text()).toBe('Cimetière');
        expect(viewer.get('.pixi-zone-count').text()).toBe('3 cartes');
        const shown = () => viewer.findAll('.pixi-zone-inspector-grid > button > span').map(name => name.text());
        expect(shown()).toEqual(['Memnite', 'Wooded Foothills', 'Lightning Bolt']);
        expect(viewer.findAll('.pixi-zone-filters button').map(box => box.attributes('aria-label')))
            .toEqual(['Terrain : non choisi (1)', 'Créature : non choisi (1)', 'Éphémère : non choisi (1)', 'Artefact : non choisi (1)']);
        const box = type => viewer.get(`.pixi-zone-filters [data-box="type::${type}"]`);
        await box('instant').trigger('click');
        expect(shown()).toEqual(['Lightning Bolt']);
        await box('land').trigger('click');
        expect(shown(), 'either type').toEqual(['Wooded Foothills', 'Lightning Bolt']);
        expect(viewer.get('.pixi-filter-words span').text()).toBe('Terrain ou Éphémère'.split(' ou ').reverse().join(' ou '));
        // A second click asks for it, a third refuses it, a fourth takes it away.
        await box('instant').trigger('click');
        expect(box('instant').attributes('aria-label')).toBe('Éphémère : et (1)');
        expect(shown(), 'no card is both').toEqual([]);
        await box('instant').trigger('click');
        expect(box('instant').attributes('data-state')).toBe('not');
        expect(shown()).toEqual(['Wooded Foothills']);
        await box('instant').trigger('click');
        expect(box('instant').attributes('data-state')).toBe('none');
        await viewer.get('.pixi-filter-clear').trigger('click');
        expect(shown()).toHaveLength(3);
        expect(viewer.find('.pixi-filter-words').exists()).toBe(false);
        expect(viewer.find('input').exists(), 'a few cards need no search').toBe(false);
        await box('land').trigger('click');
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('mouseenter');
        expect(wrapper.get('.pixi-card-preview img').attributes('src')).toBe('/land.jpg');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-viewer').exists()).toBe(false);
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);
        wrapper.unmount();
    });

    test('closes the zone viewer on a click outside its panel', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: seatScene(), visualPreferences: { zoneListGraveyard: false, zoneListExile: false, zoneListSideboard: false } } });
        await wrapper.get('button[data-zone="graveyard"]').trigger('click');
        await wrapper.get('.pixi-zone-viewer').trigger('click');
        expect(wrapper.find('.pixi-zone-viewer').exists()).toBe(false);
        wrapper.unmount();
    });

    test('names an opponent zone and gives compact seats to three opponents', async () => {
        const scene = seatScene();
        scene.players.push(
            { ...scene.players[1], id: 'p3', name: 'Jules', priority: false },
            { ...scene.players[1], id: 'p4', name: 'Inès', priority: false, zones: [{ cards: [], count: 0, id: 'graveyard' }] },
        );
        const wrapper = mount(PixiGamePrototype, { props: { scene, visualPreferences: { zoneListGraveyard: false, zoneListExile: false, zoneListSideboard: false } } });
        expect(wrapper.classes()).toContain('pixi-table-multi');
        expect(wrapper.findAll('.pixi-seat-compact')).toHaveLength(3);
        const ines = wrapper.get('[data-player-id="p4"]');
        expect(ines.text()).toContain('Main 1');
        expect(ines.find('[data-zone="library"]').exists()).toBe(false);
        await ines.get('button[data-zone="graveyard"]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector h3').text()).toBe('Cimetière de Inès');
        expect(wrapper.get('.pixi-zone-empty').text()).toBe('Aucune carte');
        wrapper.unmount();
    });

    test('previews a hovered stack item through the host image cache, at the size the board loaded, and lets hosts turn the preview off', async () => {
        const scene = seatScene();
        scene.stack = [{ card: { id: 'x', imageUrl: 'https://cards.scryfall.io/normal/front/a/b/ab.jpg' }, id: 's', name: 'Bolt', type: 'spell' }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await wrapper.get('.pixi-stack-item').trigger('mouseenter');
        expect(wrapper.get('.pixi-card-preview img').attributes('src'))
            .toBe('/api/scryfall-images/normal/front/a/b/ab.jpg');
        // The stack card on the table uses the same cached file.
        expect(wrapper.findAll('img').map(img => img.attributes('src')).filter(src => /cards\.scryfall\.io/.test(src ?? ''))).toEqual([]);
        await wrapper.get('.pixi-stack-item').trigger('mouseleave');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);
        expect(wrapper.emitted('card-leave')).toHaveLength(1);
        wrapper.unmount();
        const quiet = mount(PixiGamePrototype, { props: { cardPreview: false, scene } });
        await quiet.get('.pixi-stack-item').trigger('mouseenter');
        expect(quiet.find('.pixi-card-preview').exists()).toBe(false);
        expect(quiet.emitted('card-hover')).toHaveLength(1);
        quiet.unmount();
    });

    test('keeps the exit and auto-pass toggles in the settings menu', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: seatScene() } });
        const menu = wrapper.get('.pixi-settings-menu');
        expect(menu.attributes('style')).toContain('display: none');
        await wrapper.get('.pixi-settings-toggle').trigger('click');
        expect(menu.attributes('style') ?? '').not.toContain('display: none');
        await menu.get('.pixi-return-menu').trigger('click');
        expect(wrapper.emitted('exit')).toHaveLength(1);
        wrapper.unmount();
    });

    test('shows a sample table when no host scene is given', () => {
        const wrapper = mount(PixiGamePrototype);
        expect(wrapper.findAll('.pixi-player-hud')).toHaveLength(2);
        expect(wrapper.get('.pixi-prompt').text()).toContain('Combat');
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(false);
        wrapper.unmount();
    });
});

describe('view modes', () => {
    function duelScene(overrides = {}) {
        return {
            ...liveScene(),
            match: { gameNumber: 2, winsNeeded: 2 },
            phase: 'main',
            players: [
                {
                    active: true, battlefield: [{ id: 'c1', kind: 'creature', name: 'Construct', imageUrl: '/construct.jpg' }],
                    hand: [], id: 'a', life: 20, local: true, matchWins: 1, name: 'Alpha', subtitle: 'Izzet · ELO 1840',
                    zones: [{ cards: [{ id: 'g1', name: 'Bolt' }], count: 1, id: 'graveyard' }, { cards: [], count: 0, id: 'exile' }],
                },
                { battlefield: [], hand: [], id: 'b', life: 18, name: 'Bêta', zones: [] },
            ],
            turn: { number: 5 },
            ...overrides,
        };
    }

    test('player mode is the default and never shows the spectator layers', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: duelScene({ evaluation: 0.6 }) } });
        expect(wrapper.get('.pixi-game-prototype').attributes('data-view-mode')).toBe('player');
        expect(wrapper.find('.pixi-player-hud').exists()).toBe(true);
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(true);
        expect(wrapper.find('.pixi-scoreboard').exists()).toBe(false);
        expect(wrapper.find('.pixi-evaluation').exists()).toBe(false);
        expect(wrapper.find('.pixi-spectator-toggle').exists()).toBe(false);
    });

    test('spectator mode keeps each player\'s portrait plate and shrinks the scoreboard to a chip', () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        const root = wrapper.get('.pixi-game-prototype');
        expect(root.attributes('data-view-mode')).toBe('spectator');
        expect(root.classes()).toContain('pixi-spectator-duel');
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(false);
        expect(wrapper.find('.pixi-settings-toggle').exists()).toBe(false);
        expect(wrapper.find('.pixi-prompt').exists()).toBe(false);
        // The shared base stays: phase track and the host's extension controls.
        expect(wrapper.find('.pixi-turn-track').exists()).toBe(true);
        expect(wrapper.find('.pixi-extension-controls').exists()).toBe(true);
        // Player-view plates: portrait, life orb and name, in seat colours.
        const huds = wrapper.findAll('.pixi-player-hud');
        expect(huds).toHaveLength(2);
        const alpha = wrapper.get('.pixi-player-hud[data-player-id="a"]');
        expect(alpha.get('.pixi-avatar').exists()).toBe(true);
        expect(alpha.get('.pixi-life-orb').text()).toBe('20');
        expect(alpha.get('.pixi-plate').text()).toContain('Alpha');
        expect(alpha.attributes('style')).toContain('--seat-color: #f5a623');
        expect(wrapper.get('.pixi-player-hud[data-player-id="b"]').attributes('style')).toContain('--seat-color: #56b4e9');
        // The scoreboard is a chip: turn, phase and match score, no sides.
        const board = wrapper.get('.pixi-scoreboard');
        expect(board.classes()).toContain('pixi-scoreboard-compact');
        expect(board.find('.pixi-sb-side').exists()).toBe(false);
        expect(wrapper.get('.pixi-sb-turn').text()).toBe('TOUR 5');
        expect(wrapper.get('.pixi-sb-phase').text()).toBe('Phase principale 1');
        expect(wrapper.get('.pixi-sb-score').text()).toBe('1 – 0');
    });

    test('9:16 spectator table: scorebug with both lives, no plates, drawer, hands or deck panels', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { format: '9:16', matchContext: null, mode: 'replay', scene: duelScene({ evaluation: 0.54, viewMode: 'spectator' }) },
        });
        const root = wrapper.get('.pixi-game-prototype');
        expect(root.classes()).toContain('pixi-portrait');
        expect(root.attributes('data-format')).toBe('9:16');
        expect(wrapper.find('.pixi-player-hud').exists()).toBe(false);
        expect(wrapper.find('.pixi-drawer').exists()).toBe(false);
        expect(wrapper.find('.pixi-deck-panel').exists()).toBe(false);
        expect(wrapper.find('.pixi-story').exists()).toBe(false);
        // The scorebug carries the lives once the plates are gone.
        const board = wrapper.get('.pixi-scoreboard');
        expect(board.classes()).not.toContain('pixi-scoreboard-compact');
        expect(board.findAll('.pixi-sb-side')).toHaveLength(2);
        expect(wrapper.find('.pixi-evaluation-bar').exists()).toBe(true);
    });

    test('9:16 scorebug: short names (deck name, else no pilot suffix), the full name in the title', () => {
        const scene = duelScene({ viewMode: 'spectator' });
        scene.players = scene.players.map(player => ({ ...player, name: `${player.name} · Playbook · r12` }));
        const wrapper = mount(PixiGamePrototype, { props: { format: '9:16', mode: 'replay', scene } });
        const name = wrapper.get('.pixi-sb-side[data-player-id="a"] .pixi-sb-name');
        expect(name.get('.pixi-sb-name-text').text()).toBe('Alpha');
        expect(name.attributes('title')).toBe('Alpha · Playbook · r12');
        const context = { players: { a: { deckName: 'Boros Humains' } }, status: 'ready' };
        const withDeck = mount(PixiGamePrototype, { props: { format: '9:16', matchContext: context, mode: 'replay', scene } });
        expect(withDeck.get('.pixi-sb-side[data-player-id="a"] .pixi-sb-name-text').text()).toBe('Boros Humains');
        // Landscape keeps the host's full name.
        const wide = mount(PixiGamePrototype, { props: { mode: 'replay', scene: { ...scene, layers: { plates: false } } } });
        expect(wide.get('.pixi-sb-side[data-player-id="a"] .pixi-sb-name-text').text()).toBe('Alpha · Playbook · r12');
    });

    test('the 9:16 format never changes a player\'s own table', () => {
        const wrapper = mount(PixiGamePrototype, { props: { format: '9:16', scene: duelScene() } });
        expect(wrapper.get('.pixi-game-prototype').classes()).not.toContain('pixi-portrait');
        expect(wrapper.find('.pixi-player-hud').exists()).toBe(true);
    });

    test('the win-probability bar shows the host value and hides without one', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        expect(wrapper.find('.pixi-evaluation').exists()).toBe(false);
        await wrapper.setProps({ scene: duelScene({ evaluation: 0.54, viewMode: 'spectator' }) });
        expect(wrapper.get('.pixi-evaluation-bar i').attributes('style')).toContain('width: 54%');
        expect(wrapper.get('.pixi-evaluation-labels').text()).toContain('46 %');
        // The host sets its own typography.
        await wrapper.setProps({ labels: { percent: '{value}%' } });
        expect(wrapper.get('.pixi-evaluation-labels').text()).toContain('46%');
        expect(wrapper.get('.pixi-evaluation-labels').text()).not.toContain('46 %');
    });

    test('a spectator plate opens the shared graveyard viewer', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        await wrapper.get('.pixi-player-hud[data-player-id="a"] .pixi-zone-chip[data-zone="graveyard"]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector h3').text()).toBe('Cimetière');
    });

    test('the watch dock starts folded, unfolds on demand and remembers the choice', async () => {
        window.localStorage.removeItem('deepdeck-pixi:watch-dock-collapsed');
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        const dock = () => wrapper.get('.pixi-actions');
        const handle = () => wrapper.get('.pixi-dock-handle');
        expect(dock().classes()).toContain('pixi-dock-collapsed');
        expect(handle().attributes('aria-expanded')).toBe('false');
        expect(handle().attributes('aria-label')).toBe('Afficher les commandes');
        expect(wrapper.find('.pixi-toggle-hands').exists()).toBe(false);
        // Host controls stay mounted while folded (sound keeps playing).
        expect(wrapper.find('.pixi-extension-controls').exists()).toBe(true);
        await handle().trigger('click');
        expect(dock().classes()).not.toContain('pixi-dock-collapsed');
        expect(handle().attributes('aria-expanded')).toBe('true');
        expect(wrapper.find('.pixi-toggle-hands').exists()).toBe(true);
        expect(window.localStorage.getItem('deepdeck-pixi:watch-dock-collapsed')).toBe('false');
        wrapper.unmount();

        const reopened = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        expect(reopened.get('.pixi-actions').classes()).not.toContain('pixi-dock-collapsed');
        await reopened.get('.pixi-dock-handle').trigger('click');
        expect(window.localStorage.getItem('deepdeck-pixi:watch-dock-collapsed')).toBe('true');
        // Clicking anywhere on the folded pill unfolds it.
        await reopened.get('.pixi-actions').trigger('click');
        expect(reopened.get('.pixi-actions').classes()).not.toContain('pixi-dock-collapsed');
        reopened.unmount();
    });

    test('the scoreboard colours come from the same seat palette as the boards', () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        const style = wrapper.get('.pixi-game-prototype').attributes('style');
        expect(style).toContain('--seat-a: #f5a623');
        expect(style).toContain('--seat-b: #56b4e9');
        wrapper.unmount();
    });

    test('player mode has no watch dock handle and never folds its actions', () => {
        window.localStorage.setItem('deepdeck-pixi:watch-dock-collapsed', 'true');
        const wrapper = mount(PixiGamePrototype, { props: { scene: duelScene() } });
        expect(wrapper.find('.pixi-dock-handle').exists()).toBe(false);
        expect(wrapper.get('.pixi-actions').classes()).not.toContain('pixi-dock-collapsed');
        wrapper.unmount();
    });

    test('spectator hides the hands on demand and never letterboxes the table', async () => {
        window.localStorage.setItem('deepdeck-pixi:watch-dock-collapsed', 'false');
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        const hands = wrapper.get('.pixi-toggle-hands');
        expect(hands.attributes('aria-pressed')).toBe('true');
        await hands.trigger('click');
        expect(hands.attributes('aria-pressed')).toBe('false');
        expect(wrapper.find('.pixi-toggle-cinema').exists()).toBe(false);
        expect(wrapper.find('.pixi-letterbox-bar').exists()).toBe(false);
    });

    test('a cast plays in the right rail with its caster portrait; a deeper stack shows each caster', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        expect(wrapper.find('.pixi-cast-stage').exists()).toBe(false);
        const swords = { controllerId: 'b', id: 's1', imageUrl: '/swords.jpg', name: 'Swords', targets: ['c1'], type: 'spell' };
        await wrapper.setProps({ scene: duelScene({ stack: [swords], viewMode: 'spectator' }) });
        await wrapper.vm.$nextTick();
        // Beside the boards, never over them.
        expect(wrapper.get('.pixi-cast-stage').classes()).toContain('pixi-cast-rail');
        const card = wrapper.get('.pixi-cast-card.newest');
        expect(card.get('.pixi-cast-art img').attributes('src')).toBe('/swords.jpg');
        expect(card.get('.pixi-cast-art [data-test=card-fallback]').text()).toContain('Swords');
        expect(card.get('.pixi-cast-caster').text()).toBe('BBêta');
        expect(wrapper.get('.pixi-cast-target img').attributes('src')).toBe('/construct.jpg');
        expect(wrapper.get('.pixi-lower-tag').text()).toBe('SORT');
        expect(wrapper.get('.pixi-lower-text').text()).toBe('Bêta lance Swords sur Construct');
        expect(wrapper.get('.pixi-game-canvas').classes()).toContain('pixi-camera-b');

        const force = { controllerId: 'a', id: 's2', imageUrl: '/force.jpg', name: 'Force', type: 'spell' };
        await wrapper.setProps({ scene: duelScene({ stack: [swords, force], viewMode: 'spectator' }) });
        await wrapper.vm.$nextTick();
        const cards = wrapper.findAll('.pixi-cast-card');
        expect(cards.map(entry => entry.get('.pixi-cast-art img').attributes('src'))).toEqual(['/swords.jpg', '/force.jpg']);
        expect(cards.map(entry => entry.get('.pixi-cast-caster b').text())).toEqual(['Bêta', 'Alpha']);
        expect(cards[1].classes()).toContain('newest');
        // The newest card is drawn larger than the older ones.
        expect(cards[1].attributes('style')).toContain('--cast-size: 31cqh');
        expect(cards[0].attributes('style')).toContain('--cast-size: 22cqh');
    });

    test('attack declarations play no cinema beat', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        await wrapper.setProps({ scene: duelScene({ combat: [{ kind: 'attack', sourceCardId: 'c1', targetPlayerId: 'b' }], viewMode: 'spectator' }) });
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-cast-stage').exists()).toBe(false);
        expect(wrapper.find('.pixi-lower-third').exists()).toBe(false);
        expect(wrapper.find('.pixi-life-drop').exists()).toBe(false);
        expect(wrapper.get('.pixi-game-canvas').classes()).not.toContain('pixi-camera-a');
    });

    test('combat damage drops the hit player life on their portrait, with no centre card', async () => {
        vi.useFakeTimers();
        try {
            const combat = [{ kind: 'attack', sourceCardId: 'c1', targetPlayerId: 'b' }];
            const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ combat, viewMode: 'spectator' }) } });
            const hit = duelScene({ combat, viewMode: 'spectator' });
            hit.players[1] = { ...hit.players[1], life: 15 };
            await wrapper.setProps({ scene: hit });
            await vi.advanceTimersByTimeAsync(500);
            expect(wrapper.find('.pixi-cast-stage').exists()).toBe(false);
            const drop = wrapper.get('.pixi-life-drop[data-player-id="b"]');
            expect(drop.get('em').text()).toBe('−3');
            // The hit lands on the player's own portrait orb too.
            const orb = wrapper.get('.pixi-player-hud[data-player-id="b"] .pixi-life-orb');
            expect(orb.classes()).toContain('hit');
            expect(orb.get('.pixi-orb-float').text()).toBe('−3');
            await vi.advanceTimersByTimeAsync(900);
            expect(wrapper.get('.pixi-life-drop b').text()).toBe('15');
            expect(wrapper.get('.pixi-lower-text').text()).toBe('Bêta perd 3');
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
    });

    test('between games the cinema shows each player\'s sideboard swaps, or no change', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        const sideboardChanges = [
            { fromGame: 2, in: [{ count: 2, imageUrl: '/heat.jpg', name: 'Unholy Heat' }], out: [{ count: 2, imageUrl: '/push.jpg', name: 'Fatal Push' }], playerId: 'b', toGame: 3 },
            { fromGame: 2, in: [], out: [], playerId: 'a', toGame: 3 },
        ];
        await wrapper.setProps({ scene: duelScene({ match: { gameNumber: 2, phase: 'sideboarding', sideboardChanges, winsNeeded: 2 }, viewMode: 'spectator' }) });
        await wrapper.vm.$nextTick();
        const interlude = wrapper.get('.pixi-sbi');
        expect(interlude.get('.pixi-sbi-head b').text()).toBe('Manche 2 → 3');
        expect(interlude.findAll('.pixi-sbi-player').map(player => player.attributes('data-player-id'))).toEqual(['a', 'b']);
        expect(interlude.get('[data-player-id="a"] .pixi-sbi-none').text()).toBe('Aucun changement');
        const beta = interlude.get('[data-player-id="b"]');
        expect(beta.get('.pixi-sbi-row.out figcaption').text()).toBe('−2 Fatal Push');
        expect(beta.get('.pixi-sbi-row.in figcaption').text()).toBe('+2 Unholy Heat');
        expect(beta.get('.pixi-sbi-row.in img').attributes('src')).toBe('/heat.jpg');
        wrapper.unmount();
    });

    test('no sideboard interlude without host data, nor in player mode', async () => {
        const spectator = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        await spectator.setProps({ scene: duelScene({ match: { gameNumber: 2, phase: 'sideboarding', winsNeeded: 2 }, viewMode: 'spectator' }) });
        await spectator.vm.$nextTick();
        expect(spectator.find('.pixi-sbi').exists()).toBe(false);
        const player = mount(PixiGamePrototype, { props: { scene: duelScene() } });
        await player.setProps({ scene: duelScene({ match: { gameNumber: 2, sideboardChanges: [{ fromGame: 2, in: [], out: [], playerId: 'a', toGame: 3 }], winsNeeded: 2 } }) });
        await player.vm.$nextTick();
        expect(player.find('.pixi-sbi').exists()).toBe(false);
    });

    test('player mode plays no cinematics', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: duelScene() } });
        await wrapper.setProps({ scene: duelScene({ stack: [{ id: 's1', name: 'Swords', type: 'spell' }] }) });
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-cast-stage').exists()).toBe(false);
        expect(wrapper.find('.pixi-lower-third').exists()).toBe(false);
    });

    test('a spectated multiplayer table keeps the seat plates, without a "your turn" tag', () => {
        const scene = duelScene({ viewMode: 'spectator' });
        scene.players.push({ battlefield: [], hand: [], id: 'c', life: 30, name: 'Jules', zones: [] });
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene } });
        expect(wrapper.find('.pixi-scoreboard').exists()).toBe(false);
        expect(wrapper.findAll('.pixi-player-hud')).toHaveLength(3);
        expect(wrapper.get('[data-player-id="a"] .pixi-tag-turn').text()).toBe('À JOUER');
    });

    test('the commentator slot renders only host content', () => {
        const empty = mount(PixiGamePrototype, { props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) } });
        expect(empty.find('.pixi-commentator-slot').exists()).toBe(false);
        const filled = mount(PixiGamePrototype, {
            props: { mode: 'replay', scene: duelScene({ viewMode: 'spectator' }) },
            slots: { commentator: '<p class="bubble">Bienvenue !</p>' },
        });
        expect(filled.get('.pixi-commentator-slot .bubble').text()).toBe('Bienvenue !');
    });
});

describe('spectator broadcast table', () => {
    function scene(overrides = {}) {
        return {
            ...liveScene(),
            phase: 'main',
            players: [
                {
                    active: true,
                    battlefield: [{
                        id: 'c1', kind: 'creature', name: 'Adeline, Resplendent Cathar', imageUrl: '/adeline.jpg',
                        raw: { currentPower: 3, currentToughness: 4, grantedKeywords: ['flying'], keywords: ['flying', 'vigilance'] },
                    }],
                    hand: [], id: 'a', life: 20, local: true, name: 'Alpha',
                    zones: [{ cards: [], count: 0, id: 'graveyard' }],
                },
                { battlefield: [], hand: [], id: 'b', life: 18, name: 'Bêta', zones: [] },
            ],
            turn: { number: 4 },
            viewMode: 'spectator',
            ...overrides,
        };
    }
    const context = {
        favourite: null,
        players: {
            a: {
                answers: [],
                archetype: 'Aggro',
                deckName: 'Boros Aggro',
                main: [{ count: 4, imageUrl: '/adeline.jpg', name: 'Adeline, Resplendent Cathar', rank: 1, tone: 'good' }],
                pilot: { kind: 'ai', label: 'AI v12' },
                plans: [{ id: 'wide', label: 'Attack with Adeline', pieces: ['Adeline, Resplendent Cathar', 'Ragavan, Nimble Pilferer'], share: 0.68 }],
                sideboard: [{ count: 2, imageUrl: '/rip.jpg', name: 'Rest in Peace' }],
                top: [{ imageUrl: '/adeline.jpg', name: 'Adeline, Resplendent Cathar', reason: 'carries the wins' }],
            },
            b: {
                answers: [{ card: 'Swords to Plowshares', cuts: ['wide'], text: 'Exiles Adeline' }],
                archetype: 'Control',
                deckName: 'Esper Control',
                main: [], plans: [], sideboard: [], top: [],
            },
        },
        status: 'ready',
    };

    test('battlefield card models carry the engine keywords and the granted ones', () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: scene() } });
        const card = scene().players[0].battlefield[0];
        expect(wrapper.vm.sceneCardModel(card)).toEqual(expect.objectContaining({
            grantedKeywords: ['flying'],
            keywords: ['flying', 'vigilance'],
        }));
        expect(wrapper.vm.sceneCardModel({ id: 'x', name: 'Old engine' }).keywords).toBeNull();
        // A keyword change rebuilds the card view.
        const without = { ...card, raw: { ...card.raw, keywords: ['vigilance'] } };
        expect(wrapper.vm.liveViewFingerprint(card, 'battlefield')).not.toBe(wrapper.vm.liveViewFingerprint(without, 'battlefield'));
        wrapper.unmount();
    });

    test('spectator plates show each deck, its top three and plan, and open the whole decklist', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { matchContext: context, mode: 'replay', scene: scene() } });
        const panel = wrapper.get('.pixi-deck-panel[data-player-id="a"]');
        expect(panel.attributes('data-broadcast-slot')).toBe('deck-plate');
        expect(panel.get('.pixi-deck-name').text()).toBe('Boros Aggro');
        expect(panel.get('.pixi-deck-sub').text()).toBe('Aggro · AI v12');
        expect(panel.findAll('[data-broadcast-slot="top-three"] .pixi-deck-thumb')).toHaveLength(1);
        const plan = panel.get('[data-broadcast-slot="plan-tracker"]');
        expect(plan.findAll('.pixi-deck-piece').map(piece => piece.attributes('data-status'))).toEqual(['inPlay', 'missing']);
        expect(plan.text()).toContain('68 %');
        expect(plan.text()).toContain('1/2');
        // Esper has no plan: no tracker.
        expect(wrapper.find('.pixi-deck-panel[data-player-id="b"] [data-broadcast-slot="plan-tracker"]').exists()).toBe(false);

        await panel.get('.pixi-deck-list-button').trigger('click');
        const list = wrapper.get('[data-broadcast-slot="decklist-drawer"]');
        expect(list.attributes('data-player-id')).toBe('a');
        expect(list.findAll('li').map(item => item.text())).toEqual([
            expect.stringContaining('Adeline, Resplendent Cathar'),
            expect.stringContaining('Rest in Peace'),
        ]);
        await wrapper.get('.pixi-game-prototype').trigger('keydown', { key: 'Escape' });
        expect(wrapper.find('[data-broadcast-slot="decklist-drawer"]').exists()).toBe(false);
        wrapper.unmount();
    });

    test('an answer the opponent played crosses the plan out', async () => {
        const cut = scene();
        cut.players[1] = { ...cut.players[1], zones: [{ cards: [{ id: 'g', name: 'Swords to Plowshares' }], count: 1, id: 'graveyard' }] };
        const wrapper = mount(PixiGamePrototype, { props: { matchContext: context, mode: 'replay', scene: cut } });
        const plan = wrapper.get('.pixi-deck-panel[data-player-id="a"] .pixi-deck-plan');
        expect(plan.classes()).toContain('plan-cut');
        expect(plan.get('.pixi-deck-cut').text()).toContain('Swords to Plowshares');
        wrapper.unmount();
    });

    test('decklists never show in player mode, nor without a ready context', () => {
        const player = mount(PixiGamePrototype, { props: { matchContext: context, scene: scene({ viewMode: 'player' }) } });
        expect(player.find('.pixi-deck-panel').exists()).toBe(false);
        player.unmount();
        const pending = mount(PixiGamePrototype, { props: { matchContext: { ...context, status: 'pending' }, mode: 'replay', scene: scene() } });
        expect(pending.find('.pixi-deck-panel').exists()).toBe(false);
        pending.unmount();
        const none = mount(PixiGamePrototype, { props: { mode: 'replay', scene: scene() } });
        expect(none.find('.pixi-deck-panel').exists()).toBe(false);
        none.unmount();
    });

    test('the story rail tells each cast by player name, with the beginner explanation and the matchup highlight', async () => {
        window.localStorage.removeItem('deepdeck-pixi:spectator-level');
        const wrapper = mount(PixiGamePrototype, { props: { matchContext: context, mode: 'replay', scene: scene() } });
        expect(wrapper.get('.pixi-story').text()).toContain('Le récit du match s’affiche ici');
        const swords = {
            card: { name: 'Swords to Plowshares', oracleText: 'Exile target creature.' },
            controllerId: 'b', id: 's1', imageUrl: '/swords.jpg', name: 'Swords to Plowshares', targets: ['c1'], type: 'spell',
        };
        await wrapper.setProps({ scene: scene({ stack: [swords] }) });
        await wrapper.vm.$nextTick();
        const entry = wrapper.get('.pixi-story-entry');
        expect(entry.attributes('data-player-id')).toBe('b');
        expect(entry.get('strong').text()).toBe('Bêta lance Swords to Plowshares sur Adeline, Resplendent Cathar');
        expect(entry.get('.pixi-story-detail').text()).toBe('Exile target creature.');
        expect(entry.get('.pixi-story-highlight').text()).toBe('Coupe la ligne · Attack with Adeline');
        expect(entry.get('img').attributes('src')).toBe('/swords.jpg');
        expect(wrapper.get('.pixi-story-turn').text()).toBe('Tour 4');
        expect(wrapper.vm.storyEntries[0]).toEqual(expect.objectContaining({
            cardName: 'Swords to Plowshares', id: expect.any(String), playerId: 'b',
        }));

        // Expert: the compact line only; the choice is remembered and emitted.
        await wrapper.findAll('.pixi-level-toggle button')[1].trigger('click');
        expect(wrapper.find('.pixi-story-detail').exists()).toBe(false);
        expect(wrapper.get('.pixi-story').classes()).toContain('pixi-story-expert');
        expect(window.localStorage.getItem('deepdeck-pixi:spectator-level')).toBe('expert');
        expect(wrapper.emitted('update:level')).toEqual([['expert']]);
        wrapper.unmount();
    });

    test('a host level wins over the remembered choice; player mode has no story rail', () => {
        window.localStorage.setItem('deepdeck-pixi:spectator-level', 'expert');
        const wrapper = mount(PixiGamePrototype, { props: { level: 'beginner', mode: 'replay', scene: scene() } });
        expect(wrapper.get('.pixi-level-toggle button.on').text()).toBe('Débutant');
        wrapper.unmount();
        const player = mount(PixiGamePrototype, { props: { scene: { ...scene({ viewMode: 'player' }), log: [] } } });
        expect(player.find('.pixi-story').exists()).toBe(false);
        expect(player.find('.pixi-game-log').exists()).toBe(true);
        player.unmount();
    });

    test('each spectator plate keeps the last life change; the win bar names its source', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: scene({ evaluation: 0.5 }) } });
        expect(wrapper.find('.pixi-life-last').exists()).toBe(false);
        expect(wrapper.get('.pixi-evaluation-labels').text()).toContain('(estimation)');
        const hit = scene({ evaluation: 0.5, evaluationSource: 'ai' });
        hit.players[1] = { ...hit.players[1], life: 14 };
        await wrapper.setProps({ scene: hit });
        await wrapper.vm.$nextTick();
        const last = wrapper.get('.pixi-player-hud[data-player-id="b"] .pixi-life-last');
        expect(last.text()).toBe('−4');
        expect(last.classes()).toContain('hit');
        expect(wrapper.get('.pixi-evaluation-labels').text()).toContain('évaluation de l’IA');
        // Seats carry a glyph besides their colour.
        expect(wrapper.get('.pixi-player-hud[data-player-id="a"] .pixi-seat-glyph').text()).toBe('◆');
        wrapper.unmount();
    });
});

describe('spectated table of three or four players', () => {
    const seat = (id, name, extra = {}) => ({ battlefield: [], hand: [], id, life: 20, name, zones: [{ cards: [], count: 40, id: 'library' }], ...extra });
    function fourScene(overrides = {}) {
        return {
            ...liveScene(),
            phase: 'main',
            players: [
                seat('b', 'Bêta', { hand: [{ id: 'h1', imageUrl: '/bolt.jpg', knownToViewer: true, name: 'Lightning Bolt' }] }),
                seat('a', 'Alpha', { active: true, local: true }),
                seat('c', 'Jules', { hasLost: true, life: 0 }),
                seat('d', 'Inès'),
            ],
            turn: { number: 7 },
            viewMode: 'spectator',
            ...overrides,
        };
    }
    const deck = name => ({ answers: [], archetype: null, deckName: name, main: [], plans: [], sideboard: [], top: [{ imageUrl: '/x.jpg', name: 'X', reason: '' }] });

    test('switches to the quadrant table, with every seat compact and its library shown', () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: fourScene() } });
        expect(wrapper.classes()).toContain('pixi-spectator-multi');
        expect(wrapper.findAll('.pixi-player-hud.pixi-seat-compact')).toHaveLength(4);
        expect(wrapper.get('[data-player-id="a"] [data-zone="library"]').text()).toContain('40');
        // Spectators read hands face up: no card backs hanging from the top edge.
        expect(wrapper.find('.pixi-hand-count').exists()).toBe(false);
    });

    test('a duel and player mode keep their own layouts', () => {
        const duel = fourScene();
        duel.players = duel.players.slice(0, 2);
        expect(mount(PixiGamePrototype, { props: { mode: 'replay', scene: duel } }).classes()).not.toContain('pixi-spectator-multi');
        const player = fourScene({ viewMode: 'player' });
        expect(mount(PixiGamePrototype, { props: { scene: player } }).classes()).not.toContain('pixi-spectator-multi');
    });

    test('greys an eliminated seat\'s plate and keeps the others', () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene: fourScene() } });
        expect(wrapper.get('.pixi-player-hud[data-player-id="c"]').classes()).toContain('pixi-seat-out');
        expect(wrapper.get('.pixi-player-hud[data-player-id="d"]').classes()).not.toContain('pixi-seat-out');
        // An even table: nobody leads the momentum estimate, no threat.
        expect(wrapper.find('.pixi-seat-threat').exists()).toBe(false);
    });

    test('rims the clear momentum leader as the threat', () => {
        const scene = fourScene();
        const big = n => ({ id: `d${n}`, kind: 'creature', name: 'Construct', raw: { currentPower: 6, currentToughness: 6 } });
        scene.players[3].battlefield = [big(1), big(2), big(3)];
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene } });
        expect(wrapper.get('.pixi-player-hud[data-player-id="d"]').classes()).toContain('pixi-seat-threat');
        expect(wrapper.findAll('.pixi-seat-threat')).toHaveLength(1);
    });

    test('puts each deck, with its list button and top three, inside the seat plate', async () => {
        const matchContext = { favourite: null, players: { a: deck('Temur Saga'), b: deck('Boros Humains') }, status: 'ready' };
        const wrapper = mount(PixiGamePrototype, { props: { matchContext, mode: 'replay', scene: fourScene() } });
        expect(wrapper.find('.pixi-deck-panel').exists()).toBe(false);
        const plate = wrapper.get('.pixi-player-hud[data-player-id="b"] .pixi-seat-deck');
        expect(plate.get('.pixi-deck-name').text()).toBe('Boros Humains');
        expect(plate.findAll('.pixi-deck-thumb')).toHaveLength(1);
        expect(wrapper.find('.pixi-player-hud[data-player-id="d"] .pixi-seat-deck').exists()).toBe(false);
        await plate.get('.pixi-deck-list-button').trigger('click');
        expect(wrapper.get('.pixi-decklist').attributes('data-player-id')).toBe('b');
    });

    test('names stack kinds in plain words and drops the engine kind from names', () => {
        const scene = fourScene({
            stack: [{ controllerId: 'a', id: 's1', imageUrl: '/drc.jpg', name: 'Dragon’s Rage Channeler - triggeredAbility', type: 'triggeredAbility' }],
        });
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'replay', scene } });
        const text = wrapper.get('.pixi-stack-card-fan').text();
        expect(text).toContain('Capacité déclenchée');
        expect(text).not.toContain('triggeredAbility');
    });
});

describe('directed broadcast table', () => {
    function spectatorScene() {
        return {
            ...liveScene(),
            phase: 'main',
            players: [
                {
                    active: true,
                    battlefield: [{ counters: { '+1/+1': 1 }, id: 'c1', kind: 'creature', name: 'Construct', raw: { currentPower: 1, currentToughness: 1 } }],
                    hand: [{ id: 'h1', name: 'Bolt' }], id: 'a', life: 20, local: true, name: 'Alpha', zones: [],
                },
                { battlefield: [], hand: [{ id: 'h2', name: 'Swords' }], id: 'b', life: 18, name: 'Bêta', zones: [] },
            ],
            turn: { number: 5 },
            viewMode: 'spectator',
        };
    }
    const HUD = ['.pixi-stack-panel', '.pixi-story', '.pixi-level-toggle', '.pixi-turn-track', '.pixi-counter-inspector', '.pixi-game-corner', '.pixi-dock-handle'];

    test('spectator keeps its HUD; directed hides it and keeps the scoreboard', () => {
        const spectator = mount(PixiGamePrototype, { props: { mode: 'replay', scene: spectatorScene() } });
        for (const selector of ['.pixi-stack-panel', '.pixi-turn-track', '.pixi-counter-inspector', '.pixi-game-corner', '.pixi-dock-handle']) {
            expect(spectator.find(selector).exists(), selector).toBe(true);
        }
        const directed = mount(PixiGamePrototype, { props: { directed: true, mode: 'replay', scene: spectatorScene() } });
        expect(directed.classes()).toContain('pixi-directed');
        for (const selector of HUD) expect(directed.find(selector).exists(), selector).toBe(false);
        expect(directed.find('.pixi-spectator-hand-label').exists()).toBe(false);
        expect(directed.find('.pixi-scoreboard').exists()).toBe(true);
    });

    test('zooms only the canvas host, from the camera origin, and only when directed', () => {
        const camera = { x: 960, y: 584, zoom: 1.8 };
        const directed = mount(PixiGamePrototype, { props: { camera, directed: true, mode: 'replay', scene: spectatorScene() } });
        const style = directed.get('.pixi-game-canvas').attributes('style');
        expect(style).toContain('scale(1.8)');
        expect(style).toContain('960px 584px');
        expect(directed.attributes('style') ?? '').not.toContain('scale(');
        const spectator = mount(PixiGamePrototype, { props: { camera, mode: 'replay', scene: spectatorScene() } });
        expect(spectator.get('.pixi-game-canvas').attributes('style') ?? '').not.toContain('scale(');
    });

    test('exposes card bounds for the camera (none before the canvas exists)', () => {
        const wrapper = mount(PixiGamePrototype, { props: { directed: true, mode: 'replay', scene: spectatorScene() } });
        expect(wrapper.vm.getCardBounds('c1')).toBeNull();
    });
});

describe('story rail on replay seeks', () => {
    const frame = (turn, life) => ({
        ...liveScene(),
        phase: 'main',
        players: [
            { battlefield: [], hand: [], id: 'a', life: 20, local: true, name: 'Alpha', zones: [] },
            { battlefield: [], hand: [], id: 'b', life, name: 'Bêta', zones: [] },
        ],
        turn: { number: turn },
        viewMode: 'spectator',
    });
    const frames = [frame(1, 20), frame(2, 17), frame(3, 14), frame(4, 10)];
    const entries = wrapper => wrapper.findAll('.pixi-story-entry');

    test('rebuilds from the history after a backward seek or a jump', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { history: frames.slice(0, 4), mode: 'replay', scene: frames[3] } });
        await nextTick();
        expect(entries(wrapper)).toHaveLength(3);
        await wrapper.setProps({ history: frames.slice(0, 2), scene: frames[1] });
        await nextTick();
        expect(entries(wrapper)).toHaveLength(1);
        expect(wrapper.get('.pixi-story').text()).not.toContain('10');
        await wrapper.setProps({ history: frames.slice(0, 1), scene: frames[0] });
        await nextTick();
        expect(entries(wrapper)).toHaveLength(0);
        await wrapper.setProps({ history: frames.slice(0, 4), scene: frames[3] });
        await nextTick();
        expect(entries(wrapper)).toHaveLength(3);
    });
});

describe('spectator beginner pass', () => {
    const seat = (id, name, extra = {}) => ({ battlefield: [], hand: [], id, life: 20, name, zones: [], ...extra });
    const frame = (turn, stack = [], lifeB = 20) => ({
        ...liveScene(),
        phase: 'main',
        players: [seat('a', 'Alpha', { active: true, local: true }), seat('b', 'Bêta', { life: lifeB })],
        stack,
        turn: { number: turn },
        viewMode: 'spectator',
    });
    const spell = id => ({ controllerId: 'a', id, imageUrl: `/${id}.jpg`, name: `Bolt ${id}`, type: 'spell' });
    const context = {
        favourite: null,
        players: {
            a: { answers: [], archetype: 'Aggro', deckName: 'Boros', main: [], plans: [], sideboard: [], top: [] },
            b: { answers: [], archetype: 'Control', deckName: 'Esper', main: [], plans: [], sideboard: [], top: [] },
        },
        status: 'ready',
    };

    test('the active tag reads "to play" for spectators, "your turn" for the player', () => {
        const spectator = mount(PixiGamePrototype, { props: { mode: 'replay', scene: frame(3) } });
        expect(spectator.get('[data-player-id="a"] .pixi-tag-turn').text()).toBe('À JOUER');
        const player = mount(PixiGamePrototype, { props: { scene: { ...frame(3), viewMode: 'player' } } });
        expect(player.get('[data-player-id="a"] .pixi-tag-turn').text()).toBe('TON TOUR');
    });

    test('with a ready context: the why line, and the win bar from the momentum estimate, 100/0 at game over', () => {
        const wrapper = mount(PixiGamePrototype, { props: { matchContext: context, mode: 'replay', scene: frame(3) } });
        expect(wrapper.get('.pixi-why-line').text().length).toBeGreaterThan(0);
        expect(wrapper.find('.pixi-evaluation').exists()).toBe(true);
        const over = frame(6, [], 0);
        over.players[1].hasLost = true;
        const end = mount(PixiGamePrototype, { props: { matchContext: context, mode: 'replay', scene: over } });
        expect(end.get('.pixi-evaluation').attributes('aria-valuenow')).toBe('100');
        // No context: no why line, no estimated bar.
        const bare = mount(PixiGamePrototype, { props: { mode: 'replay', scene: frame(3) } });
        expect(bare.find('.pixi-why-line').exists()).toBe(false);
        expect(bare.find('.pixi-evaluation').exists()).toBe(false);
        // Directed: the stage feeds its own bar and scorebug.
        const directed = mount(PixiGamePrototype, { props: { directed: true, matchContext: context, mode: 'replay', scene: frame(3) } });
        expect(directed.find('.pixi-spectator-why').exists()).toBe(false);
    });

    test('the outcome never prints "undefined": the winner seat name, else a neutral GG', () => {
        const byId = { ...frame(6), outcome: { winnerId: 'a' } };
        expect(mount(PixiGamePrototype, { props: { mode: 'replay', scene: byId } }).get('.pixi-game-outcome strong').text()).toBe('GG, Alpha!');
        const unknown = { ...frame(6), outcome: {} };
        expect(mount(PixiGamePrototype, { props: { mode: 'replay', scene: unknown } }).get('.pixi-game-outcome strong').text()).toBe('GG!');
    });

    test('Beginner explains each concept once per game in the rail; the coach line carries the newest one', async () => {
        const frames = [frame(1), frame(1, [spell('s1')]), frame(1), frame(2, [spell('s2')])];
        const wrapper = mount(PixiGamePrototype, { props: { history: frames, level: 'beginner', mode: 'replay', scene: frames[3] } });
        await nextTick();
        const casts = wrapper.findAll('.pixi-story-entry').filter(entry => entry.text().includes('Bolt'));
        expect(casts).toHaveLength(2);
        // Newest first: only the oldest cast keeps its explanation.
        expect(casts[0].find('.pixi-story-detail').exists()).toBe(false);
        expect(casts[1].find('.pixi-story-detail').exists()).toBe(true);
        const coach = wrapper.get('.pixi-coach-line').text();
        expect(coach.length).toBeGreaterThan(0);
        expect(coach.length).toBeLessThanOrEqual(90);
        const expert = mount(PixiGamePrototype, { props: { history: frames, level: 'expert', mode: 'replay', scene: frames[3] } });
        await nextTick();
        expect(expert.find('.pixi-coach-line').exists()).toBe(false);
    });

    test('the coach line follows the current stack: no stack sentence once it is empty', async () => {
        const frames = [frame(1), frame(1, [spell('s1')]), frame(1)];
        const wrapper = mount(PixiGamePrototype, { props: { history: frames.slice(0, 2), level: 'beginner', mode: 'replay', scene: frames[1] } });
        await nextTick();
        expect(wrapper.get('.pixi-coach-line').text()).toContain('pile');
        await wrapper.setProps({ history: frames, scene: frames[2] });
        await nextTick();
        // The rail still tells the cast; the coach line no longer claims a spell waits.
        expect(wrapper.findAll('.pixi-story-entry').some(entry => entry.text().includes('Bolt'))).toBe(true);
        expect(wrapper.find('.pixi-coach-line').exists()).toBe(false);
    });
});

describe('four-player coach line', () => {
    const seat = (id, name, extra = {}) => ({ battlefield: [], hand: [], id, life: 20, name, zones: [], ...extra });
    const frame = stack => ({
        ...liveScene(),
        phase: 'main',
        players: [seat('a', 'Alpha', { active: true, local: true }), seat('b', 'Bêta'), seat('c', 'Jules'), seat('d', 'Inès')],
        stack,
        turn: { number: 2 },
        viewMode: 'spectator',
    });

    test('leads the story rail instead of covering a hand on the table', async () => {
        const frames = [frame([]), frame([{ controllerId: 'a', id: 's1', name: 'Bolt', type: 'spell' }])];
        const wrapper = mount(PixiGamePrototype, { props: { history: frames, level: 'beginner', mode: 'replay', scene: frames[1] } });
        await nextTick();
        expect(wrapper.find('.pixi-spectator-why').exists()).toBe(false);
        expect(wrapper.get('.pixi-story .pixi-coach-rail').text().length).toBeGreaterThan(0);
    });
});
describe('sandbox table', () => {
    function sandboxScene() {
        const scene = liveScene({ canPassPriority: false, showPassPriority: false });
        scene.sandbox = {
            notice: 'Sandbox: no rules are enforced.',
            actions: [
                { id: 'draw', label: 'Draw', shortcut: 'D' },
                { id: 'next-turn', label: 'Next turn', primary: true },
            ],
        };
        scene.players = [{
            battlefield: [],
            hand: [],
            id: 'goldfish',
            life: 20,
            local: true,
            name: 'Goldfish',
            zones: [
                { id: 'graveyard', cards: [{ id: 'g1', name: 'Brainstorm', menu: [
                    { id: 'hand', label: 'Return to hand' },
                    { id: 'exile', label: 'Exile' },
                ] }], count: 1 },
                { id: 'sideboard', cards: [{ id: 's1', name: 'Pyroblast', knownToViewer: true }], count: 1 },
            ],
        }];
        return scene;
    }

    test('shows the notice and puts the game commands in the dock a match uses, bottom right', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: sandboxScene() } });
        expect(wrapper.classes()).toContain('pixi-sandbox');
        expect(wrapper.get('.pixi-sandbox-notice').text()).toBe('Sandbox: no rules are enforced.');
        expect(wrapper.find('.pixi-sandbox-actions').exists(), 'no options bar').toBe(false);
        const secondary = wrapper.findAll('.pixi-actions-secondary .pixi-control-slot');
        expect(secondary.map(button => button.text())).toEqual(['Draw']);
        expect(secondary[0].attributes('aria-keyshortcuts')).toBe('D');
        const primary = wrapper.get('.pixi-actions .pixi-control-primary');
        expect(primary.text()).toBe('Next turn');
        await primary.trigger('click');
        expect(wrapper.emitted('sandbox-action')).toEqual([[{ id: 'next-turn' }]]);
        // No phases, priority or "continue" on a table without rules.
        expect(wrapper.find('.pixi-turn-track').exists()).toBe(false);
        expect(wrapper.find('.pixi-pass-priority').exists()).toBe(false);
        wrapper.unmount();
    });

    test('a sandbox offers what a card just brought, and the pick a running ability waits for, above the commands', async () => {
        const scene = sandboxScene();
        scene.sandbox.offers = [{ id: 'offer:c1:0', label: 'Stitcher: Mill 3', suggested: true }, { id: 'dismiss', label: 'Dismiss' }];
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        const offers = wrapper.findAll('.pixi-actions .pixi-sandbox-prompt button');
        expect(offers.map(button => button.text())).toEqual(['Stitcher: Mill 3', 'Dismiss']);
        await offers[0].trigger('click');
        expect(wrapper.emitted('sandbox-action')).toEqual([[{ id: 'offer:c1:0' }]]);
        const picking = sandboxScene();
        picking.sandbox.pick = { zone: 'hand', title: 'Faithless Looting: discard 2', stop: 'Stop here', destinations: [], pickable: ['h1'] };
        await wrapper.setProps({ scene: picking });
        expect(wrapper.get('.pixi-sandbox-prompt p').text()).toBe('Faithless Looting: discard 2');
        await wrapper.get('.pixi-sandbox-stop').trigger('click');
        expect(wrapper.emitted('sandbox-action').at(-1)).toEqual([{ id: 'pick-stop' }]);
        wrapper.unmount();
    });

    test('a card with menu items opens a menu that emits the chosen action', async () => {
        const scene = sandboxScene();
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('click');
        expect(wrapper.emitted('card-click')).toHaveLength(1);
        await wrapper.vm.$nextTick();
        // A layer over the whole page, never clipped by the table.
        const menu = document.body.querySelector('.pixi-floating-menu');
        expect(menu.parentElement).toBe(document.body);
        expect(menu.getAttribute('role')).toBe('menu');
        expect([...menu.querySelectorAll('button')].map(button => button.textContent.trim())).toEqual(['Return to hand', 'Exile']);
        menu.querySelectorAll('button')[1].click();
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('sandbox-card-action')[0][0]).toEqual(expect.objectContaining({
            actionId: 'exile',
            cardId: 'g1',
            zone: 'graveyard',
        }));
        expect(document.body.querySelector('.pixi-floating-menu')).toBeNull();
        wrapper.unmount();
    });

    test('a command with items opens them as a menu that emits the chosen one', async () => {
        const scene = sandboxScene();
        scene.sandbox.actions.push({ id: 'tokens', label: 'Tokens', items: [
            { id: 'token:0', label: 'Orc Army' },
            { id: 'token:1', label: 'Treasure' },
        ] });
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        const button = wrapper.findAll('.pixi-actions-secondary .pixi-control-slot').at(-1);
        await button.trigger('click');
        expect(wrapper.emitted('sandbox-action')).toBeUndefined();
        const menu = document.body.querySelector('.pixi-floating-menu');
        expect(menu.querySelector('strong').textContent).toBe('Tokens');
        menu.querySelectorAll('button')[1].click();
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('sandbox-action')).toEqual([[{ id: 'token:1' }]]);
        expect(document.body.querySelector('.pixi-floating-menu')).toBeNull();
        wrapper.unmount();
    });

    test('a letter runs the bar action, or the open menu entry, with that shortcut', async () => {
        const scene = sandboxScene();
        scene.players[0].zones[0].cards[0].menu[1].shortcut = 'E';
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await nextTick(); // the table listens once mounted
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
        expect(wrapper.emitted('sandbox-action')).toEqual([[{ id: 'draw' }]]);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true }));
        expect(wrapper.emitted('sandbox-action')).toHaveLength(1);
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('click');
        await wrapper.vm.$nextTick();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
        expect(wrapper.emitted('sandbox-card-action')[0][0]).toEqual(expect.objectContaining({ actionId: 'exile', cardId: 'g1' }));
        wrapper.unmount();
    });

    test('a letter acts on the card under the pointer in a zone window, again without moving it, never while typing', async () => {
        const scene = sandboxScene();
        const menu = [{ id: 'exile', label: 'Exile', shortcut: 'E' }];
        const pile = ids => ids.map((id, index) => ({ id, name: `Card ${id}`, typeLine: index % 2 ? 'Land' : 'Instant', imageUrl: `https://img/${id}.jpg`, knownToViewer: true, menu }));
        const withPile = ids => {
            const next = structuredClone(scene);
            Object.assign(next.players[0].zones[0], { cards: pile(ids), count: ids.length });
            return next;
        };
        const ids = Array.from({ length: 9 }, (_, index) => `z${index}`);
        const wrapper = mount(PixiGamePrototype, { props: { scene: withPile(ids) }, attachTo: document.body });
        await nextTick();
        await wrapper.vm.openKnownZone(wrapper.props('scene').players[0], wrapper.props('scene').players[0].zones[0]);
        const press = (key, target = window) => target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
        const exiled = () => (wrapper.emitted('sandbox-card-action') ?? []).map(([event]) => [event.actionId, event.cardId, event.zone]);
        press('e');
        expect(exiled(), 'the pointer is nowhere').toEqual([]);
        // The first card of the window lies under the pointer, whichever it is.
        const { elementFromPoint } = document;
        document.elementFromPoint = () => wrapper.element.querySelector('.pixi-zone-inspector-grid > button img');
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY: 200 }));
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('mouseenter');
        expect(wrapper.get('.pixi-card-preview img').attributes('src')).toContain('z8');
        press('e');
        await wrapper.setProps({ scene: withPile(ids.slice(0, -1)) });
        expect(wrapper.find('.pixi-card-preview').exists(), 'the card that left shows no more').toBe(false);
        press('E');
        expect(exiled()).toEqual([['exile', 'z8', 'graveyard'], ['exile', 'z7', 'graveyard']]);
        // Typing is typing; a box is not a field.
        press('e', wrapper.get('.pixi-zone-filters input[type="search"]').element);
        expect(exiled()).toHaveLength(2);
        press('e', wrapper.get('.pixi-zone-filters [data-add="subtype"] input').element);
        press('e', wrapper.get('.pixi-zone-filters select, .pixi-zone-filters input').element);
        expect(exiled(), 'a creature type is typed too').toHaveLength(2);
        press('e', wrapper.get('.pixi-zone-close').element);
        expect(exiled()).toHaveLength(3);
        // The pointer left the page.
        document.dispatchEvent(new MouseEvent('pointerout', { relatedTarget: null }));
        press('e');
        expect(exiled()).toHaveLength(3);
        document.elementFromPoint = elementFromPoint;
        wrapper.unmount();
    });

    test('the pool has six counters with arrows in the sandbox, and only its symbols in a match', async () => {
        const scene = sandboxScene();
        const seat = scene.players[0];
        seat.mana = [{ symbol: 'R', amount: 12 }];
        seat.manaCounters = ['W', 'U', 'B', 'R', 'G', 'C'].map(symbol => ({
            symbol, amount: symbol === 'R' ? 12 : 0, addId: `add-mana:${symbol}`, removeId: `remove-mana:${symbol}`,
        }));
        const wrapper = mount(PixiGamePrototype, { props: { scene, labels: pixiLabelsEn } });
        const counters = wrapper.findAll('.pixi-mana-counter');
        expect(counters.map(counter => [counter.attributes('data-mana'), counter.get('b').text(), counter.classes().includes('none')]))
            .toEqual([['W', '0', true], ['U', '0', true], ['B', '0', true], ['R', '12', false], ['G', '0', true], ['C', '0', true]]);
        expect(wrapper.find('.pixi-mana-pool').exists()).toBe(false);
        const [up, down] = counters[3].findAll('button');
        expect([up.attributes('aria-label'), down.attributes('aria-label')]).toEqual(['Add one red mana', 'Remove one red mana']);
        expect(counters[0].findAll('button')[1].attributes('disabled'), 'nothing to remove').toBeDefined();
        await up.trigger('click');
        await down.trigger('click');
        expect(wrapper.emitted('sandbox-action')).toEqual([[{ id: 'add-mana:R' }], [{ id: 'remove-mana:R' }]]);
        wrapper.unmount();

        for (const viewMode of ['player', 'spectator']) {
            const match = { ...structuredClone(scene), sandbox: undefined, viewMode };
            const real = mount(PixiGamePrototype, { props: { scene: match, labels: pixiLabelsEn } });
            expect(real.find('.pixi-mana-counters').exists()).toBe(false);
            expect(real.findAll('.pixi-mana-pool img')).toHaveLength(8);
            real.unmount();
        }
    });

    test('a real game ignores the sandbox letters', async () => {
        const scene = sandboxScene();
        delete scene.sandbox;
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await nextTick();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
        expect(wrapper.emitted('sandbox-action')).toBeUndefined();
        wrapper.unmount();
    });

    test('a real game opens no card menu, even when a card carries one', async () => {
        const scene = sandboxScene();
        delete scene.sandbox;
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await wrapper.vm.openKnownZone(scene.players[0], scene.players[0].zones[0]);
        await wrapper.get('.pixi-zone-inspector-grid > button').trigger('click');
        expect(wrapper.find('.pixi-sandbox-menu').exists()).toBe(false);
        expect(wrapper.find('.pixi-sandbox-bar').exists()).toBe(false);
        wrapper.unmount();
    });

    test('the sideboard is a pile of the seat once it holds cards', () => {
        const scene = sandboxScene();
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        expect(wrapper.vm.zoneChips(scene.players[0]).map(chip => chip.id)).toContain('sideboard');
        scene.players[0].zones[1].cards = [];
        scene.players[0].zones[1].count = 0;
        expect(wrapper.vm.zoneChips(scene.players[0]).map(chip => chip.id)).not.toContain('sideboard');
        wrapper.unmount();
    });
});

describe('zone lists', () => {
    function matchScene() {
        const scene = liveScene();
        scene.players = [
            {
                battlefield: [],
                hand: [],
                id: 'me',
                life: 20,
                local: true,
                name: 'Me',
                zones: [
                    { id: 'library', cards: [], count: 40 },
                    { id: 'graveyard', count: 3, cards: [
                        { id: 'g1', name: 'Lightning Bolt', imageUrl: 'https://img/bolt.jpg' },
                        { id: 'g2', name: 'Brainstorm' },
                        { id: 'g3', name: 'Lightning Bolt', imageUrl: 'https://img/bolt.jpg' },
                    ] },
                    { id: 'sideboard', count: 1, cards: [{ id: 's1', name: 'Pyroblast', knownToViewer: true }] },
                ],
            },
            {
                battlefield: [],
                hand: [],
                id: 'them',
                life: 20,
                local: false,
                name: 'Them',
                zones: [
                    { id: 'graveyard', count: 0, cards: [] },
                    { id: 'exile', count: 2, cards: [
                        { id: 'e1', name: 'Force of Will', faceDown: true },
                        { id: 'e2', name: 'Swords to Plowshares' },
                    ] },
                    { id: 'sideboard', count: 15, cards: [] },
                ],
            },
        ];
        return scene;
    }
    const seat = (wrapper, id) => wrapper.get(`.pixi-player-hud[data-player-id="${id}"]`);

    test('my piles are unrolled without a click, the opponent\'s when asked, never a hidden card; a chip opens the viewer', async () => {
        localStorage.clear();
        const wrapper = mount(PixiGamePrototype, { props: { scene: matchScene(), mode: 'play', visualPreferences: { zoneListOpponents: true } } });
        // Mine are cards around the board, every copy, the newest last.
        const mine = wrapper.get('.pixi-zone-strip[data-zone="graveyard"]');
        expect(mine.findAll('button').map(card => card.attributes('aria-label'))).toEqual(['Lightning Bolt', 'Brainstorm', 'Lightning Bolt']);
        expect(mine.attributes('aria-label')).toBe('Cimetière');
        expect(wrapper.findAll('.pixi-zone-strip').map(strip => strip.attributes('data-zone')), 'a match keeps the sideboard in its viewer').toEqual(['graveyard']);

        const theirs = seat(wrapper, 'them').get('.pixi-zone-list[data-zone="exile"]');
        expect(theirs.text()).toContain('Swords to Plowshares');
        expect(theirs.text()).not.toContain('Force of Will');
        expect(theirs.get('.pixi-zone-list-hidden').text()).toBe('1 face cachée');
        expect(theirs.attributes('aria-label')).toBe('Exil de Them');
        expect(seat(wrapper, 'them').find('.pixi-zone-list[data-zone="graveyard"]').exists(), 'an empty pile takes no room').toBe(false);
        expect(seat(wrapper, 'them').find('.pixi-zone-list[data-zone="sideboard"]').exists()).toBe(false);

        // Hovering or tapping a card shows it.
        const bolt = mine.findAll('button').at(-1);
        await bolt.trigger('mouseenter');
        expect(wrapper.get('.pixi-card-preview img').attributes('src')).toContain('bolt.jpg');
        await bolt.trigger('mouseleave');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);
        await bolt.trigger('click');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(true);
        expect(wrapper.emitted('card-hover').at(-1)[0].card.id).toBe('g3');
        expect(wrapper.emitted('card-click'), 'nothing to do with it').toBeUndefined();

        // The chip, like an opponent's list, opens the full viewer; the cards stay.
        await seat(wrapper, 'me').get('.pixi-zone-chip[data-zone="graveyard"]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector').text()).toContain('Brainstorm');
        wrapper.vm.closeKnownZone();
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);
        expect(wrapper.find('.pixi-zone-strip[data-zone="graveyard"]').exists()).toBe(true);
        await theirs.get('.pixi-zone-list-open').trigger('click');
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(true);
        wrapper.unmount();
    });

    test('the opponent\'s piles stay folded by default, and a card I may act on is played from my pile', async () => {
        localStorage.clear();
        const scene = matchScene();
        scene.players[0].zones[1].cards[0].actionable = true;
        const wrapper = mount(PixiGamePrototype, { props: { scene, mode: 'play' } });
        expect(wrapper.findAll('.pixi-zone-list')).toHaveLength(0);
        const cards = wrapper.findAll('.pixi-zone-strip button');
        expect(cards.map(card => card.classes().includes('usable'))).toEqual([true, false, false]);
        const [bolt] = cards;
        await bolt.trigger('click');
        expect(wrapper.emitted('card-click')).toHaveLength(1);
        expect(wrapper.emitted('card-click')[0][0], 'the very card clicked, in its zone').toMatchObject({ card: { id: 'g1' }, zone: 'graveyard' });
        wrapper.unmount();
    });

    test('Visual preferences in the settings choose the unrolled piles, saved on the device', async () => {
        localStorage.clear();
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: matchScene(), mode: 'play', visualPreferences: { zoneListExile: false, zoneListOpponents: true } },
        });
        const unrolled = () => wrapper.findAll('.pixi-zone-strip, .pixi-zone-list').map(list => list.attributes('data-zone')).sort();
        expect(unrolled()).toEqual(['graveyard']);
        // Not listed: the exile chip opens the viewer, as every chip does.
        await seat(wrapper, 'them').get('.pixi-zone-chip[data-zone="exile"]').trigger('click');
        expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(true);
        await wrapper.vm.closeKnownZone();

        const section = wrapper.get('.pixi-settings-menu .pixi-visual-preferences');
        expect(section.get('legend').text()).toBe('Préférences visuelles');
        expect(section.findAll('.pixi-preference').map(control => control.text())).toEqual([
            'Dérouler le cimetière', 'Dérouler l’exil', 'Dérouler ma réserve (bac à sable)', 'Dérouler aussi les piles adverses', 'Garder les listes déroulées', 'Animer les déplacements de cartes',
        ]);
        expect(section.find('[data-preference="spectatorPresentation"]').exists(), 'spectators only').toBe(false);
        await section.get('[data-preference="zoneListExile"] input').setValue(true);
        expect(unrolled()).toEqual(['exile', 'graveyard']);
        await section.get('[data-preference="zoneListOpponents"] input').setValue(false);
        expect(seat(wrapper, 'them').find('.pixi-zone-list').exists(), 'my piles only').toBe(false);
        await section.get('[data-preference="zoneListPinned"] input').setValue(false);
        expect(unrolled()).toEqual([]);
        expect(JSON.parse(localStorage.getItem('deepdeck-pixi:visual-preferences'))).toEqual({
            zoneListExile: true, zoneListOpponents: false, zoneListPinned: false,
        });
        wrapper.unmount();

        const again = mount(PixiGamePrototype, { props: { scene: matchScene(), mode: 'play', visualPreferences: { zoneListPinned: true } } });
        expect(again.find('.pixi-zone-strip').exists(), 'the saved choice wins over the host default').toBe(false);
        again.unmount();
        localStorage.clear();
    });

    test('a spectator picks the Artistic or the Standard presentation from the dock settings', async () => {
        localStorage.clear();
        const scene = matchScene();
        scene.viewMode = 'spectator';
        const wrapper = mount(PixiGamePrototype, { props: { scene, mode: 'replay' } });
        expect(wrapper.find('.pixi-scoreboard').exists(), 'Artistic by default').toBe(true);
        // The watch dock starts folded; unfolded, it shows the settings.
        expect(wrapper.find('.pixi-settings-dock-toggle').exists()).toBe(false);
        await wrapper.get('.pixi-dock-handle').trigger('click');
        await wrapper.get('.pixi-settings-dock-toggle').trigger('click');
        const choice = wrapper.get('.pixi-settings-popover [data-preference="spectatorPresentation"]');
        expect(choice.findAll('label').map(label => label.text())).toEqual(['Artistique', 'Standard']);
        await choice.findAll('input')[1].setValue(true);
        expect(wrapper.find('.pixi-scoreboard').exists(), 'Standard: the player presentation').toBe(false);
        expect(wrapper.find('.pixi-story-rail').exists()).toBe(false);
        expect(wrapper.findAll('.pixi-player-hud')).toHaveLength(2);
        expect(wrapper.get('.pixi-settings-dock-toggle').exists(), 'the way back stays').toBe(true);
        expect(JSON.parse(localStorage.getItem('deepdeck-pixi:visual-preferences'))).toEqual({ spectatorPresentation: 'standard' });
        await wrapper.get('.pixi-settings-popover [data-preference="spectatorPresentation"] input').setValue(true);
        expect(wrapper.find('.pixi-scoreboard').exists()).toBe(true);
        wrapper.unmount();
        localStorage.clear();
    });

    test('the top card of a library the viewer sees lies face up by its seat, read large and played there', async () => {
        const scene = matchScene();
        const top = { id: 'top-1', imageUrl: 'top.jpg', knownToViewer: true, name: 'Ponder', typeLine: 'Sorcery' };
        scene.players[0].zones[0] = { cards: [{ faceDown: true, id: 'me:library', name: 'Library' }], count: 40, id: 'library' };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        expect(wrapper.find('.pixi-library-top').exists()).toBe(false);

        const show = card => wrapper.setProps({ scene: { ...scene, players: [
            { ...scene.players[0], zones: [{ cards: [card], count: 40, id: 'library' }, ...scene.players[0].zones.slice(1)] },
            ...scene.players.slice(1),
        ] } });
        await show(top);
        const pile = () => seat(wrapper, 'me').get('.pixi-library-top');
        expect(wrapper.findAll('.pixi-library-top')).toHaveLength(1);
        expect(pile().text()).toContain('40');
        // Nothing to do with it: a tap reads it large, a second one closes it.
        await pile().trigger('click');
        expect(wrapper.get('.pixi-card-preview').exists()).toBe(true);
        await pile().trigger('click');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);

        // A finger's tap also enters and leaves: that alone must not open or close anything.
        const pointer = (type, pointerType) => {
            const event = new Event(type);
            Object.assign(event, { pointerType });
            pile().element.dispatchEvent(event);
            return wrapper.vm.$nextTick();
        };
        await pointer('pointerenter', 'touch');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);
        // A mouse reads it by hovering, and a click keeps it open.
        await pointer('pointerenter', 'mouse');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(true);
        await pointer('click', 'mouse');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(true);
        await pointer('pointerleave', 'mouse');
        expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);

        await show({ ...top, actionable: true, id: 'top-2' });
        expect(pile().classes()).toContain('usable');
        await pile().trigger('click');
        expect(wrapper.emitted('card-click').at(-1)[0]).toMatchObject({ card: { id: 'top-2' }, zone: 'library' });
        wrapper.unmount();
    });

    test('a watched duel shows a revealed library top by its player', () => {
        const scene = matchScene();
        scene.viewMode = 'spectator';
        scene.players[1].zones = [{ cards: [{ id: 'top', knownToViewer: true, name: 'Ponder' }], count: 30, id: 'library' }];
        const wrapper = mount(PixiGamePrototype, { props: { scene, mode: 'replay' } });
        expect(seat(wrapper, scene.players[1].id).findAll('.pixi-library-top')).toHaveLength(1);
        wrapper.unmount();
    });

    test('a sandbox zone viewer offers the pile\'s operations, with a count', async () => {
        localStorage.clear();
        const scene = matchScene();
        scene.sandbox = { actions: [{ id: 'draw', label: 'Draw' }] };
        scene.players[0].zones[0] = {
            id: 'library',
            count: 3,
            order: 'top-first',
            cards: [{ id: 'l1', name: 'Top card', knownToViewer: true }, { id: 'l2', name: 'Second', knownToViewer: true }, { id: 'l3', name: 'Bottom', knownToViewer: true }],
            menu: [{ id: 'zone:library:graveyard', label: 'Mill {count}', counted: true }, { id: 'zone:library:shuffle', label: 'Shuffle' }],
        };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await seat(wrapper, 'me').get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        const viewer = wrapper.get('.pixi-zone-inspector');
        expect(viewer.findAll('.pixi-zone-inspector-grid > button span').map(name => name.text())).toEqual(['Top card', 'Second', 'Bottom']);
        await viewer.get('.pixi-zone-ops input').setValue(2);
        const buttons = viewer.findAll('.pixi-zone-ops > button');
        expect(buttons.map(button => button.text())).toEqual(['Mill 2', 'Shuffle']);
        await buttons[0].trigger('click');
        await viewer.get('.pixi-zone-ops input').setValue(99);
        await buttons[0].trigger('click');
        expect(wrapper.emitted('sandbox-zone-action')).toEqual([
            [{ actionId: 'zone:library:graveyard', count: 2, playerId: 'me', zoneId: 'library' }],
            [{ actionId: 'zone:library:graveyard', count: 3, playerId: 'me', zoneId: 'library' }],
        ]);
        // The stepper, for a thumb: one more, one less, never past the pile.
        await viewer.get('.pixi-zone-ops input').setValue(2);
        const [less, more] = viewer.findAll('.pixi-zone-ops-count button');
        await more.trigger('click');
        expect([buttons[0].text(), more.attributes('disabled')]).toEqual(['Mill 3', '']);
        await less.trigger('click');
        await less.trigger('click');
        expect([buttons[0].text(), less.attributes('disabled')]).toEqual(['Mill 1', '']);
        // The sandbox's settings sit in the bottom-right dock.
        await wrapper.get('.pixi-actions-secondary .pixi-settings-toggle').trigger('click');
        expect(wrapper.find('.pixi-actions .pixi-settings-menu .pixi-visual-preferences').exists()).toBe(true);
        expect(wrapper.find('.pixi-return-menu').exists(), 'no menu to return to in a sandbox').toBe(false);
        wrapper.unmount();
    });

    test('a pile face down names no card until Search, then reads from its top; an ability\'s picks come first', async () => {
        const scene = matchScene();
        scene.sandbox = { actions: [{ id: 'draw', label: 'Draw' }] };
        const names = ['Ponder', 'Island', 'Swamp', 'Dark Ritual', 'Doomsday', 'Force of Will', 'Lim-Dûl’s Vault', 'Thoughtseize'];
        scene.players[0].zones[0] = {
            id: 'library', count: 8, order: 'top-first', closed: true, knownTop: 0,
            menu: [{ id: 'zone:library:look', label: 'Look at the top {count}', counted: true, shows: 'top' }, { id: 'zone:library:search', label: 'Search', shows: 'all' }],
            cards: names.map((name, index) => ({ id: `l${index}`, name, typeLine: index === 1 || index === 2 ? 'Land' : 'Instant', knownToViewer: true })),
        };
        const wrapper = mount(PixiGamePrototype, { props: { scene } });
        await seat(wrapper, 'me').get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        const shown = () => wrapper.findAll('.pixi-zone-inspector-grid > button > span').map(name => name.text());
        const viewer = wrapper.get('.pixi-zone-inspector');
        for (const name of names) expect(viewer.html(), 'nor in an attribute').not.toContain(name);
        expect(viewer.find('.pixi-zone-filters').exists(), 'the types would tell something').toBe(false);
        const button = label => viewer.findAll('.pixi-zone-ops > button').find(entry => entry.text() === label);
        await button('Search').trigger('click');
        expect(wrapper.emitted('sandbox-zone-action'), 'the game does not change').toBeUndefined();
        expect(shown()).toEqual(names);
        expect(wrapper.findAll('.pixi-zone-top').slice(0, 2).map(badge => [badge.text(), badge.attributes('title')]))
            .toEqual([['1', 'N° 1 depuis le dessus'], ['2', 'N° 2 depuis le dessus']]);
        await wrapper.get('.pixi-zone-filters [data-box="type::land"]').trigger('click');
        expect(shown(), 'a filter keeps the order').toEqual(['Island', 'Swamp']);
        expect(wrapper.findAll('.pixi-zone-top').map(badge => badge.text())).toEqual(['2', '3']);
        await wrapper.get('.pixi-filter-clear').trigger('click');
        await wrapper.get('.pixi-zone-filters input[type="search"]').setValue('dul');
        expect(shown()).toEqual(['Lim-Dûl’s Vault']);
        wrapper.vm.closeKnownZone();
        await wrapper.vm.$nextTick();
        await seat(wrapper, 'me').get('.pixi-zone-chip[data-zone="library"]').trigger('click');
        expect(shown(), 'face down again').toEqual([]);
        wrapper.vm.closeKnownZone();

        const picking = { ...scene, sandbox: { ...scene.sandbox, pick: { zone: 'library', title: 'Search', destinations: [], pickable: ['l2'] } } };
        await wrapper.setProps({ scene: picking });
        await wrapper.vm.$nextTick();
        expect(shown(), 'the search starts unfiltered').toEqual(['Swamp', ...names.filter(name => name !== 'Swamp')]);
        wrapper.unmount();
    });
});

describe('card moves', () => {
    function moveScene({ library = 40, graveyard = [], hand = [] } = {}) {
        const scene = liveScene();
        scene.players = [{
            battlefield: [], hand, id: 'me', life: 20, local: true, name: 'Me',
            zones: [{ id: 'library', cards: [], count: library }, { id: 'graveyard', count: graveyard.length, cards: graveyard }],
        }];
        return scene;
    }
    const milled = [1, 2, 3].map(index => ({ id: `m${index}`, name: `Milled ${index}`, imageUrl: `https://img/m${index}.jpg` }));

    test('a mill flies the cards, faces up, from the library to the graveyard, in every mode; the preference turns it off', async () => {
        const bounds = vi.spyOn(Element.prototype, 'getBoundingClientRect')
            .mockReturnValue({ left: 0, top: 0, right: 40, bottom: 40, width: 40, height: 40, x: 0, y: 0 });
        try {
            localStorage.clear();
            const wrapper = mount(PixiGamePrototype, { props: { scene: moveScene(), mode: 'play' } });
            await wrapper.setProps({ scene: moveScene({ library: 37, graveyard: milled }) });
            const flights = wrapper.findAll('.pixi-move-flight');
            expect(flights).toHaveLength(3);
            expect(flights.map(flight => flight.attributes('src'))).toEqual(milled.map(card => card.imageUrl));
            expect(flights[2].attributes('style')).toContain('--move-delay: 180ms');

            const quiet = mount(PixiGamePrototype, {
                props: { scene: moveScene(), mode: 'play', visualPreferences: { animateCardMoves: false } },
            });
            await quiet.setProps({ scene: moveScene({ library: 37, graveyard: milled }) });
            expect(quiet.findAll('.pixi-move-flight')).toHaveLength(0);
        } finally {
            bounds.mockRestore();
        }
    });
});

describe('what the table\'s corners cover (stylesheet)', () => {
    const style = prototypeSource.slice(prototypeSource.lastIndexOf('<style')).replace(/\/\*[\s\S]*?\*\//gu, '');
    // Flat rules outside any @container or @media: selector list and declarations.
    const rules = [...style.matchAll(/(?:^|\n)(\.pixi-[^{}@]+)\{([^{}]*)\}/gu)].map(([, selectors, body]) => ({ selectors: selectors.trim().split(/,\s*/u), body }));
    const clickable = rules.filter(rule => /pointer-events: auto/u.test(rule.body)).flatMap(rule => rule.selectors).filter(selector => !selector.includes(':deep'));

    test.each([
        ['a sandbox', { controls: {}, players: [{ id: 'me', local: true, name: 'Me', life: 20, battlefield: [], hand: [], zones: [] }], stack: [], sandbox: {
            actions: [{ id: 'next-turn', label: 'Pass turn', primary: true }, { id: 'draw', label: 'Draw' }],
            offers: [{ id: 'offer:a:0', label: 'Bear: Draw 1' }, { id: 'dismiss', label: 'Dismiss' }],
        } }],
        ['a match', liveScene({ showPassTurn: true, canPassTurn: true, showPassStack: true })],
    ])('the dock of %s lets clicks through, but for its buttons', async (_, scene) => {
        const dock = rules.find(rule => rule.selectors.includes('.pixi-actions') && /position: absolute/u.test(rule.body));
        expect(dock.body).toMatch(/pointer-events: none/u);
        const wrapper = mount(PixiGamePrototype, { props: { scene, mode: 'play' } });
        await wrapper.vm.$nextTick();
        const buttons = wrapper.findAll('.pixi-actions button');
        expect(buttons.length).toBeGreaterThan(1);
        for (const button of buttons) {
            expect(clickable.some(selector => button.element.closest(selector)), button.text()).toBe(true);
        }
        // The rows that only lay buttons out stay open.
        const row = wrapper.get('.pixi-actions-secondary').element;
        expect(clickable.some(selector => row.closest(selector))).toBe(false);
        wrapper.unmount();
    });

    test('the sandbox seat is as tall as its content, so nothing placed around it covers its chips', () => {
        const short = style.slice(style.indexOf('@container (min-width: 701px) {'));
        expect(short.match(/\.pixi-sandbox \.pixi-player-hud-local \{([^}]*)\}/u)[1], 'over the top the layout gives inline').toContain('top: auto !important');
    });
});
