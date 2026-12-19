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
        on() { return this; }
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

const art = () => ({ destroy: vi.fn(), baseTexture: {} });
const owner = { id: 'owner', local: true };
// A card the player is asked to choose (a revealed or offered card): lit as a target.
const offered = { id: 'offered-card', name: 'Delver of Secrets', imageUrl: '/delver.jpg',
    kind: 'creature', targetable: true };
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('card art that arrives after its card is drawn', () => {
    test('an offered card shows its placeholder, then its texture once the image loads', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { scene: { players: [] } } });
        const vm = wrapper.vm;
        let finish;
        vm.imageTextureCache.load = vi.fn(() => new Promise(resolve => { finish = resolve; }));
        const view = vm.createLiveCardView(offered, owner, 'battlefield', new Map());
        const sprite = view.cardSprite;
        const placeholder = view.visual.children[0];
        expect(sprite.imageLoadState).toBe('loading');
        expect(sprite.visible).toBe(false);
        expect(placeholder.visible).toBe(true);
        await settle();
        const texture = art();
        finish(texture);
        await settle();
        expect(vm.imageTextureCache.load).toHaveBeenCalledExactlyOnceWith('/delver.jpg');
        expect(sprite.texture).toBe(texture);
        expect(sprite.imageLoadState).toBe('ready');
        expect(sprite.visible).toBe(true);
        expect(placeholder.visible).toBe(false);
        view.destroy({ children: true });
        wrapper.unmount();
    });

    test('a failed image is retried once on its own, without waiting for a new scene', async () => {
        vi.useFakeTimers();
        try {
            const wrapper = mount(PixiGamePrototype, { props: { scene: { players: [] } } });
            const vm = wrapper.vm;
            const texture = art();
            vm.imageTextureCache.load = vi.fn()
                .mockRejectedValueOnce(new Error('cold cache timed out'))
                .mockResolvedValueOnce(texture);
            const view = vm.createLiveCardView(offered, owner, 'battlefield', new Map());
            const sprite = view.cardSprite;
            await vi.advanceTimersByTimeAsync(0);
            expect(sprite.imageLoadState).toBe('failed');
            expect(view.visual.children[0].visible).toBe(true);
            await vi.advanceTimersByTimeAsync(vm.imageTextureCache.retryDelayMs);
            expect(vm.imageTextureCache.load).toHaveBeenCalledTimes(2);
            expect(sprite.texture).toBe(texture);
            expect(sprite.imageLoadState).toBe('ready');
            expect(view.visual.children[0].visible).toBe(false);
            view.destroy({ children: true });
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
    });
});
