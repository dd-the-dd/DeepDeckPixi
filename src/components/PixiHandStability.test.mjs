import { mount } from '@vue/test-utils';
import { describe, expect, test, vi } from 'vitest';

// Keep these renderer reconciliation tests independent of a GPU/canvas driver.
vi.mock('pixi.js', () => {
    const point = () => ({ x: 1, y: 1, set(x, y = x) { this.x = x; this.y = y; } });
    class Container {
        constructor() {
            this.children = [];
            this.position = point();
            this.scale = point();
            this.anchor = point();
            this.visible = true;
        }
        addChild(...children) {
            for (const child of children) {
                child.parent?.removeChild(child);
                child.parent = this;
                this.children.push(child);
            }
            return children[0];
        }
        removeChild(child) {
            this.children = this.children.filter(candidate => candidate !== child);
            child.parent = null;
        }
        on(name, act) { (this.acts ??= {})[name] = act; return this; }
        destroy(options = {}) {
            this.destroyed = true;
            if (options.children) for (const child of this.children) child.destroy(options);
        }
    }
    class Graphics extends Container {
        beginFill() { return this; }
        lineStyle() { return this; }
        drawRoundedRect() { return this; }
        drawRect() { return this; }
        drawCircle() { return this; }
        drawEllipse() { return this; }
        endFill() { return this; }
    }
    class Sprite extends Container {
        constructor(texture) { super(); this.texture = texture; }
    }
    class Text extends Container {
        constructor(text) { super(); this.text = text; this.width = String(text).length * 5; }
    }
    return { Application: class {}, Container, Graphics, Sprite, Text,
        MIPMAP_MODES: { ON: 2 }, TextStyle: class {}, Rectangle: class {}, Texture: { WHITE: {} } };
});

import PixiGamePrototype from './PixiGamePrototype.vue';

const art = () => ({ destroy: vi.fn() });
const card = (overrides = {}) => ({ id: 'same-instance', name: 'Known card',
    imageUrl: '/card.jpg', kind: 'hand', ...overrides });

describe('the preview of a card of the table', () => {
    const scene = (cards = []) => ({ players: [{ id: 'owner', local: true, battlefield: cards }], step: String(cards.length) });
    const hovered = (wrapper, sceneCard) => {
        const view = wrapper.vm.createCardView(card(), {
            interactive: true, sceneCard, scenePlayer: { id: 'owner' }, sceneZone: 'battlefield',
        });
        wrapper.vm.targetView = () => {};
        view.parent = {};
        view.acts.pointerover();
        return wrapper.vm.$nextTick();
    };

    test('goes once its card is no longer under the pointer, though the drawing that knew it is gone', async () => {
        const { elementFromPoint } = document;
        const wrapper = mount(PixiGamePrototype, { props: { scene: scene([card()]) }, attachTo: document.body });
        try {
            await wrapper.vm.$nextTick();
            document.elementFromPoint = () => document.body;
            window.dispatchEvent(new MouseEvent('pointermove', { clientX: 5, clientY: 5 }));
            await hovered(wrapper, card());
            expect(wrapper.find('.pixi-card-preview').exists()).toBe(true);
            // The table is drawn again: the old drawing never hears that the pointer left it.
            await wrapper.setProps({ scene: scene() });
            expect(wrapper.find('.pixi-card-preview').exists()).toBe(false);
        } finally {
            document.elementFromPoint = elementFromPoint;
            wrapper.unmount();
        }
    });
});

describe('live hand reconciliation', () => {
    test('keeps unchanged containers and warm sprites through interaction updates without placeholders', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: { players: [] } } });
        const vm = wrapper.vm;
        vm.imageTextureCache.ready.set('/card.jpg', art());
        const player = { id: 'owner', local: true };
        let view = vm.createLiveCardView(card(), player, 'hand', new Map());
        const sprite = view.cardSprite;
        for (let update = 0; update < 100; update += 1) {
            const previous = view;
            const indexed = new Map([[view.cardId, view]]);
            view = vm.createLiveCardView(card(), { ...player }, 'hand', indexed);
            expect(view).toBe(previous);
            expect(indexed.size).toBe(0);
        }
        const stale = new Map([[view.cardId, view]]);
        view = vm.createLiveCardView(card({ actionable: true }), player, 'hand', stale);
        vm.destroyStaleLiveViews(stale);
        expect(view.cardSprite).toBe(sprite);
        expect(sprite.destroyed).not.toBe(true);
        expect(sprite.visible).toBe(true);
        expect(sprite.imageLoadState).toBe('ready');
        expect(view.visual.children[0].visible).toBe(false);
        view.destroy({ children: true });
        wrapper.unmount();
    });

    test('never retains a visible face across redaction or changed identity, and destroys removed views', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: { players: [] } } });
        const vm = wrapper.vm;
        const back = vm.magicCardBackUrl;
        vm.imageTextureCache.ready.set('/card.jpg', art());
        vm.imageTextureCache.ready.set(back, art());
        const owner = { id: 'owner', local: true };
        const known = vm.createLiveCardView(card(), owner, 'hand', new Map());
        const stale = new Map([[known.cardId, known]]);
        const hidden = vm.createLiveCardView(card({ faceDown: true, imageUrl: '', name: 'Hidden card' }),
            { ...owner, local: false }, 'hand', stale);
        vm.destroyStaleLiveViews(stale);
        expect(known.destroyed).toBe(true);
        expect(known.cardSprite.destroyed).toBe(true);
        expect(hidden.cardSprite).not.toBe(known.cardSprite);
        expect(hidden.cardSprite.loadedImageUrl).toBe(back);
        expect(hidden.cardSprite.imageLoadState).toBe('ready');
        expect(hidden.visual.children).toHaveLength(1);
        vm.destroyStaleLiveViews(new Map([[hidden.cardId, hidden]]));
        expect(hidden.destroyed).toBe(true);
        // A seek back is a new view with synchronous cached art.
        const restored = vm.createLiveCardView(card(), owner, 'hand', new Map());
        expect(restored.cardSprite.imageLoadState).toBe('ready');
        expect(restored.visual.children[0].visible).toBe(false);
        restored.destroy({ children: true });
        wrapper.unmount();
    });

    test('a castable card shows its effective cost, rebuilt when the cost changes, never on a hidden face', () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: { players: [] } } });
        const vm = wrapper.vm;
        vm.imageTextureCache.ready.set('/card.jpg', art());
        vm.imageTextureCache.ready.set(vm.magicCardBackUrl, art());
        const owner = { id: 'owner', local: true };
        const badgeOf = view => view.visual.children.find(child => String(child.label).startsWith('card-cast-cost:'));
        const lower = { cost: '{1}{U}', direction: 'lower', printed: '{3}{U}', text: '1U' };
        const reduced = vm.createLiveCardView(card({ castCost: lower }), owner, 'hand', new Map());
        expect(badgeOf(reduced).label).toBe('card-cast-cost:lower');
        expect(badgeOf(reduced).badgeLabel.text).toBe('▼ 1U');
        const stale = new Map([[reduced.cardId, reduced]]);
        const taxed = vm.createLiveCardView(
            card({ castCost: { ...lower, cost: '{5}{U}', direction: 'higher', text: '5U' } }), owner, 'hand', stale);
        expect(taxed).not.toBe(reduced);
        expect(badgeOf(taxed).badgeLabel.text).toBe('▲ 5U');
        expect(badgeOf(vm.createLiveCardView(card(), owner, 'hand', new Map()))).toBeUndefined();
        const hidden = vm.createLiveCardView(card({ castCost: lower, faceDown: true }), owner, 'hand', new Map());
        expect(badgeOf(hidden)).toBeUndefined();
        wrapper.unmount();
    });
});
