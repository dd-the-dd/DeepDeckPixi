import { mount } from '@vue/test-utils';
import { describe, expect, test, vi } from 'vitest';
import PixiGamePrototype from './PixiGamePrototype.vue';
import prototypeSource from './PixiGamePrototype.vue?raw';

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
    test('exposes one extension host inside its existing bottom toolbar, and releases it on unmount', async () => {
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
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Pass priority');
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

    test('keeps the primary action in a fixed slot at the right of the toolbar.', () => {
        const wrapper = mount(PixiGamePrototype, {
            props: { scene: liveScene({ showPassPriority: false, showAdvance: false }) },
        });
        const controls = wrapper.get('.pixi-game-controls');
        expect(controls.element.lastElementChild.classList.contains('pixi-control-primary')).toBe(true);
        expect(wrapper.find('.pixi-control-placeholder').exists()).toBe(true);
        expect(prototypeSource).toMatch(/\.pixi-control-primary \{ width: 10\.5rem; \}/u);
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
        expect(wrapper.get('.pixi-attack-all').text()).toBe('Clear attackers');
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
            exitToMenu: 'Back to lab', liveHint: '', localBattlefield: 'Your battlefield',
            opponentBattlefield: 'Opponent battlefield', passPriority: 'Pass', priority: 'priority',
            phases: { main: 'First main phase' },
        } } });
        await wrapper.vm.$nextTick();
        expect(wrapper.get('.pixi-return-menu').text()).toBe('Back to lab');
        expect(wrapper.get('.pixi-player-identity').text()).toContain('priority');
        expect(wrapper.get('.pixi-zone-label-local').text()).toBe('Your battlefield');
        expect(wrapper.get('.pixi-zone-label-opponent').text()).toBe('Opponent battlefield');
        expect(wrapper.get('.pixi-pass-priority').text()).toBe('Pass');
        expect(wrapper.get('[data-phase-key="main"]').attributes('title')).toBe('First main phase');
        expect(wrapper.get('[data-phase-key="end"]').attributes('title')).toBe('Fin de tour et nettoyage');
        expect(wrapper.find('.pixi-game-hint span').exists()).toBe(false);
        expect(wrapper.text()).not.toMatch(/priorité|BATTLEFIELD|Retour au menu|session Rust/u);
        wrapper.unmount();
    });

    test('keeps the exit button in the last header column when diagnostics are hidden', () => {
        const rule = prototypeSource.match(/^\.pixi-game-menu-actions \{([^}]*)\}/mu)?.[1] ?? '';
        expect(rule).toMatch(/grid-column:\s*-2/u);
        expect(rule).toMatch(/justify-self:\s*end/u);
    });

    test('keeps its historical text by default and hides diagnostics on request', async () => {
        const defaults = mount(PixiGamePrototype, { props: { scene: priorityScene() } });
        expect(defaults.get('.pixi-return-menu').text()).toBe('Retour au menu');
        expect(defaults.get('.pixi-game-hint span').text()).toContain('session Rust');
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

    test('names the turn and the current phase in the top bar', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene(), labels: { turn: 'Turn' } } });
        const track = wrapper.get('.pixi-turn-track');
        expect(track.get('strong').text()).toBe('Turn 17 · Pilot');
        expect(track.get('[aria-current="step"]').text()).toBe('Principale 1');
        expect(track.findAll('li')).toHaveLength(6);
        wrapper.unmount();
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

    test('keeps the stack and the game log in one side column and offers a decision host', async () => {
        const scene = statusScene({ log: [{ id: '1', turn: 17, text: 'Pilot casts Brainstorm.' }] });
        const wrapper = mount(PixiGamePrototype, { props: { scene, labels: { priorityHolder: 'Priority' } } });
        await wrapper.vm.$nextTick();
        const panel = wrapper.get('.pixi-stack-panel.pixi-side-panel');
        expect(panel.text()).toContain('Priority : Rival');
        expect(panel.text()).not.toContain('Avatar Aang');
        expect(panel.get('.pixi-stack-empty').text()).toBe('La pile est vide.');
        expect(panel.get('.pixi-game-log li').text()).toBe('T17 Pilot casts Brainstorm.');
        const host = panel.get('.pixi-decision-host').element;
        expect(wrapper.emitted('decision-host-ready').at(-1)).toEqual([host]);
        wrapper.unmount();
        expect(wrapper.emitted('decision-host-ready').at(-1)).toEqual([null]);
    });

    test('without a log the stack panel only appears for a non-empty stack', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: statusScene() } });
        expect(wrapper.find('.pixi-stack-panel').exists()).toBe(false);
        expect(wrapper.find('.pixi-decision-host').exists()).toBe(false);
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
