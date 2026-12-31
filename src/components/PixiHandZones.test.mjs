import { mount } from '@vue/test-utils';
import { describe, expect, test, vi } from 'vitest';

// The renderer's own containers, without a GPU: every drawing call is accepted.
vi.mock('pixi.js', () => {
    const point = () => ({ x: 1, y: 1, set(x, y = x) { this.x = x; this.y = y; } });
    class Container {
        constructor() {
            Object.assign(this, { anchor: point(), children: [], height: 20, position: point(), rotation: 0, scale: point(), visible: true, width: 40, x: 0, y: 0 });
        }
        addChild(...children) {
            for (const child of children) {
                child.parent?.removeChild(child);
                child.parent = this;
                this.children.push(child);
            }
            return children[0];
        }
        removeChild(child) { this.children = this.children.filter(candidate => candidate !== child); child.parent = null; }
        on(name, act) { (this.acts ??= {})[name] = act; return this; }
        destroy() { this.destroyed = true; }
    }
    class Graphics extends Container {}
    for (const call of ['arc', 'beginFill', 'clear', 'closePath', 'drawCircle', 'drawEllipse', 'drawPolygon', 'drawRect', 'drawRoundedRect', 'endFill', 'lineStyle', 'lineTo', 'moveTo', 'quadraticCurveTo']) {
        Graphics.prototype[call] = function draw() { return this; };
    }
    class Sprite extends Container {}
    class Text extends Container { constructor(text) { super(); this.text = text; } }
    class ColorMatrixFilter { desaturate() {} }
    return { Application: class {}, ColorMatrixFilter, Container, Graphics, Sprite, Text,
        MIPMAP_MODES: { ON: 2 }, TextStyle: class {}, Rectangle: class {}, Texture: { WHITE: {} } };
});

import PixiGamePrototype from './PixiGamePrototype.vue';

const cast = { options: [{ kind: 'castSpell' }] };
const commander = id => ({ commander: true, id: `${id}-commander`, name: 'Commander', sourceZone: 'commandZone' });
const zone = (id, cards) => ({ cards, count: cards.length, id });
const seat = (id, { battlefield = [], command = [commander(id)], exile = [], graveyard = [], local = false } = {}) => ({
    battlefield, hand: [{ id: `${id}-hand`, name: 'Card', faceDown: !local }], handCount: 1, id, life: 40, local, name: id,
    zones: [zone('commandZone', command), zone('graveyard', graveyard), zone('exile', exile)],
});
const four = seats => ['a', 'b', 'c', 'd'].map(id => seat(id, { local: id === 'a', ...seats?.[id] }));

/** What each seat's hand and board show, and the badge of every card that comes from another zone. */
async function table(players, extra = {}, props = {}) {
    const wrapper = mount(PixiGamePrototype, { props: { mode: extra.viewMode ? 'replay' : 'play', scene: { players, stack: [], ...extra }, ...props } });
    const vm = wrapper.vm;
    vm.app = { renderer: { off() {} }, screen: { height: 768, width: 1366 }, stage: new vm.Container(), ticker: { remove() {} }, destroy() {} };
    vm.buildScene();
    await wrapper.vm.$nextTick();
    const shown = Object.fromEntries(vm.livePlayerViews.map(({ handViews, permanentViews, player }) => [player.id, {
        badges: handViews.filter(view => view.handZoneBadge).map(view => view.handZoneBadge.badgeLabel.text),
        board: permanentViews.map(view => view.cardId),
        hand: handViews.map(view => view.cardId),
    }]));
    return { shown, vm, wrapper };
}

const modes = [['playing', {}], ['watching', { viewMode: 'spectator' }]];

describe('cards of other zones shown with the hand', () => {
    test.each(modes)('%s, four players: every commander opens its player\'s hand while in the command zone, and only then', async (_, extra) => {
        const { shown, wrapper } = await table(four({ c: { battlefield: [commander('c')], command: [] } }), extra);
        for (const id of ['a', 'b', 'd']) {
            expect(shown[id]).toEqual({ badges: ['Cmdt'], board: [], hand: [`${id}-commander`, `${id}-hand`] });
        }
        expect(shown.c).toEqual({ badges: [], board: ['c-commander'], hand: ['c-hand'] });
        // The count of a hand is the host's: the commander is not in it.
        if (!extra.viewMode) expect(wrapper.findAll('.pixi-hand-count').map(count => count.text())).toEqual(['1 en main', '1 en main', '1 en main']);
        wrapper.unmount();
    });

    test.each(modes)('%s, a duel: the commander is in the hand of each player', async (_, extra) => {
        const { shown, wrapper } = await table([seat('a', { local: true }), seat('b')], extra);
        expect([shown.a.hand, shown.b.hand]).toEqual([['a-commander', 'a-hand'], ['b-commander', 'b-hand']]);
        wrapper.unmount();
    });

    test('playing: a graveyard and an exile card the engine offers close the hand, and act as in their pile', async () => {
        const flashback = { actionable: true, id: 'flashback', name: 'Flashback', raw: { actionState: cast, id: 'flashback' } };
        const adventure = { actionable: true, id: 'adventure', name: 'Adventure', raw: { actionState: cast, id: 'adventure' } };
        const players = [
            seat('a', { command: [], exile: [{ id: 'lost', name: 'Lost' }, adventure], graveyard: [flashback, { id: 'dead', name: 'Dead' }], local: true }),
            seat('b', { command: [] }),
        ];
        const { shown, vm, wrapper } = await table(players);
        expect(shown.a).toEqual({ badges: ['Cim.', 'Exil'], board: [], hand: ['a-hand', 'flashback:hand-graveyard', 'adventure:hand-exile'] });
        expect(shown.b.hand).toEqual(['b-hand']);
        const copy = vm.livePlayerViews[0].handViews[1];
        copy.acts.pointertap({});
        vm.handleKnownZoneCardClick(flashback, { player: players[0], zone: players[0].zones[1] });
        const [inHand, inPile] = wrapper.emitted('card-click').map(([payload]) => payload);
        expect(inHand).toEqual(inPile);
        expect(inHand).toMatchObject({ card: { id: 'flashback' }, zone: 'graveyard' });
        wrapper.unmount();
    });

    test('watching: the card a frame says is being used joins the hand of its player, never a face-down one', async () => {
        const usedBy = (id, player, more = {}) => ({ id, name: id, raw: { actionState: { playedBy: player }, id }, ...more });
        const { shown, wrapper } = await table(four({
            b: { command: [], exile: [usedBy('down', 'b', { faceDown: true })], graveyard: [usedBy('escape', 'b')] },
        }), { viewMode: 'spectator' });
        expect(shown.b).toEqual({ badges: ['Cim.'], board: [], hand: ['b-hand', 'escape:hand-graveyard'] });
        wrapper.unmount();
    });
});
