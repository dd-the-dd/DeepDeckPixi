import { defaultPixiLabels, resolvePixiLabels } from './PixiLabels.mjs';
import { pixiLabelsEn } from './PixiLabelsEn.mjs';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, test } from 'vitest';
import PixiGamePrototype from '../components/PixiGamePrototype.vue';
import { gameSessionActionPresentations } from './GameSessionClient.mjs';
import { pixiCardSelectionStatus, pixiCardSelectionTotals, pixiManaDistributionText, pixiManaTextParts, pixiSetChoice, pixiTableChoiceBar, pixiTableChoiceCount, pixiTableChoiceOnOwnSide, pixiTableChoiceOnlyInPiles, pixiTableChoicePiles } from './PixiTableChoice.mjs';

const elves = [['a', 'b', 'c'], ['a', 'b', 'd'], ['a', 'c', 'd'], ['b', 'c', 'd']];

describe('a set chosen on the table', () => {
    test('any order is allowed, and only a whole option is complete', () => {
        expect(pixiSetChoice(elves, ['d'])).toEqual({ complete: [], legal: ['a', 'b', 'c'], maximum: 3, minimum: 3 });
        expect(pixiSetChoice(elves, ['d', 'c', 'a'])).toMatchObject({ complete: [2], legal: [] });
    });
    test('up to two may be none, and what no option holds is not legal', () => {
        const upTo = [[], ['a'], ['b'], ['a', 'b']];
        expect(pixiSetChoice(upTo)).toEqual({ complete: [0], legal: ['a', 'b'], maximum: 2, minimum: 0 });
        expect(pixiSetChoice([['a', 'b'], ['c']], ['a'])).toMatchObject({ complete: [], legal: ['b'], minimum: 1 });
    });
});

const card = (id, more = {}) => ({ id, name: id, ...more });
function scene(tableChoice, { graveyard = [], opposing = [], battlefield = [] } = {}) {
    const zones = cards => [{ id: 'graveyard', count: cards.length, cards }];
    return { controls: {}, phase: 'main', stack: [], tableChoice, players: [
        { id: 'you', name: 'You', local: true, life: 20, hand: [], battlefield, zones: zones(graveyard) },
        { id: 'opp', name: 'Opponent', life: 20, hand: [], battlefield: [], zones: zones(opposing) },
    ] };
}
const labels = { exactly: '{chosen} of {maximum}', between: '{chosen} chosen ({minimum} to {maximum})' };

describe('the table-choice bar', () => {
    const asked = { step: 's:0', prompt: 'To pay the cost: tap 3 Elves you control', chosen: 1, minimum: 3, maximum: 3 };
    test('counts, and one object among others needs no confirmation', () => {
        expect(pixiTableChoiceCount(pixiTableChoiceBar({ tableChoice: asked }), labels)).toBe('1 of 3');
        expect(pixiTableChoiceCount(pixiTableChoiceBar({ tableChoice: { ...asked, minimum: 0, maximum: 2 } }), labels)).toBe('1 chosen (0 to 2)');
        expect(pixiTableChoiceBar({ tableChoice: { ...asked, minimum: 1, maximum: 1 } }).confirm).toBe(false);
        expect(pixiTableChoiceBar({})).toBeNull();
    });
    test('undoes, confirms only a complete set, and cancels', async () => {
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: scene({ ...asked, cancel: true }, { battlefield: [card('elf', { targetable: true })] }) } });
        const bar = wrapper.get('.pixi-actions .pixi-table-choice');
        expect(bar.text()).toContain('tap 3 Elves');
        expect(bar.get('[data-choice="confirm"]').attributes('disabled')).toBeDefined();
        await bar.get('[data-choice="undo"]').trigger('click');
        await bar.get('[data-choice="cancel"]').trigger('click');
        await wrapper.setProps({ scene: scene({ ...asked, chosen: 3, complete: true }) });
        await wrapper.get('[data-choice="confirm"]').trigger('click');
        expect(wrapper.emitted('table-choice')).toEqual([[{ id: 'undo' }], [{ id: 'cancel' }], [{ id: 'confirm' }]]);
        wrapper.unmount();
    });
    test('a choice in the graveyards opens mine, offers the other one, and closes at the end', async () => {
        const piles = { graveyard: [card('bolt', { targetable: true })], opposing: [card('daze', { targetable: true })] };
        const question = scene({ ...asked, minimum: 1, maximum: 1 }, piles);
        expect(pixiTableChoiceOnlyInPiles(question)).toBe(true);
        expect(pixiTableChoicePiles(question).map(pile => pile.playerId)).toEqual(['you', 'opp']);
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: question } });
        await nextTick();
        expect(wrapper.get('.pixi-zone-inspector-grid').text()).toContain('bolt');
        expect(wrapper.findAll('.pixi-table-choice')).toHaveLength(1);
        await wrapper.get('[data-card-id="bolt"]').trigger('click');
        expect(wrapper.emitted('card-click').at(-1)[0]).toMatchObject({ zone: 'graveyard', card: { id: 'bolt' } });
        await wrapper.get('[data-pile]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector-grid').text()).toContain('daze');
        await wrapper.setProps({ scene: scene(null, piles) });
        await nextTick();
        expect(wrapper.find('.pixi-zone-viewer').exists()).toBe(false);
        wrapper.unmount();
    });
    test('with a choice left on the board no pile opens by itself', async () => {
        const mixed = scene({ ...asked, minimum: 1, maximum: 1 }, { graveyard: [card('bolt', { targetable: true })], battlefield: [card('elf', { targetable: true })] });
        const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: mixed } });
        await nextTick();
        expect(wrapper.find('.pixi-zone-viewer').exists()).toBe(false);
        await wrapper.get('[data-pile]').trigger('click');
        expect(wrapper.get('.pixi-zone-inspector-grid').text()).toContain('bolt');
        wrapper.unmount();
    });
});

test('a payment has its own way out, an undo and no confirmation, and its cost is drawn', async () => {
    const paying = { step: 'pay', prompt: 'Pay {1}{B/G}: click what pays', chosen: 1, cancel: true, confirm: false, actions: [{ id: 'automatic', label: 'Pay automatically' }] };
    const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: scene(paying, { battlefield: [card('forest', { targetable: true })] }) } });
    const bar = wrapper.get('.pixi-table-choice');
    expect(bar.find('[data-choice="confirm"]').exists()).toBe(false);
    expect(bar.findAll('img').map(image => image.attributes('alt'))).toEqual(['{1}', '{B/G}']);
    expect(pixiManaTextParts('Pay {B/G}')[1].url).toMatch(/BG\.svg$/u);
    await bar.get('[data-choice="undo"]').trigger('click');
    await bar.findAll('button').find(button => button.text() === 'Pay automatically').trigger('click');
    expect(wrapper.emitted('table-choice').map(([payload]) => payload.id)).toEqual(['undo', 'automatic']);
    wrapper.unmount();
});

test('the shown top card of a library is chosen and put back beside the seat, without opening the pile', async () => {
    const asked = { step: 't', prompt: 'Choose a card', chosen: 0, minimum: 1, maximum: 2 };
    const withTop = (tableChoice, more) => {
        const shown = scene(tableChoice);
        shown.players[0].zones.push({ id: 'library', count: 30, cards: [card('top', { knownToViewer: true, ...more })] });
        return shown;
    };
    const first = withTop(asked, { targetable: true });
    expect(pixiTableChoicePiles(first)).toEqual([]);
    expect(pixiTableChoiceOnOwnSide(first)).toBe(true);
    const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: first } });
    expect(wrapper.find('.pixi-zone-inspector').exists()).toBe(false);
    const top = () => wrapper.get('.pixi-library-top');
    expect(top().classes()).toContain('usable');
    await top().trigger('click');
    await wrapper.setProps({ scene: withTop({ ...asked, chosen: 1 }, { selectionOrder: 1 }) });
    expect(top().classes()).toContain('chosen');
    await top().trigger('click');
    expect(wrapper.emitted('card-click').map(([payload]) => [payload.card.id, payload.zone])).toEqual([['top', 'library'], ['top', 'library']]);
    wrapper.unmount();
});

test('the bar knows when every object to click is on the local side', () => {
    const board = (local, targetable) => ({ local, battlefield: [card('elf', { targetable })] });
    expect(pixiTableChoiceOnOwnSide({ players: [board(true, true), board(false, false)] })).toBe(true);
    expect(pixiTableChoiceOnOwnSide({ players: [board(true, true), board(false, true)] })).toBe(false);
    expect(pixiTableChoiceOnOwnSide({ players: [board(true, false), board(false, false)] })).toBe(false);
});

test('what the host marks as settings waits behind the settings button of a live seat', async () => {
    const wrapper = mount(PixiGamePrototype, { props: { mode: 'play', scene: scene(null) } });
    const controls = () => wrapper.get('.pixi-extension-controls').classes();
    expect(controls()).toContain('settings-closed');
    await wrapper.get('.pixi-settings-toggle').trigger('click');
    expect(controls()).not.toContain('settings-closed');
    wrapper.unmount();
});

test('several objects paid for one cost are one declaration, whatever the objects', () => {
    const tap = (id, ids) => ({
        id, kind: 'activateAbility', cardInstanceId: 'druid', label: 'Activate Heritage Druid',
        decisions: { abilityRuleIndex: 0, cost: ids.map(instanceId => ({ permanent: { instanceId } })) },
        targets: Object.fromEntries(ids.map((instanceId, index) => [`cost:${index}`, { permanent: { instanceId } }])),
    });
    const grouped = gameSessionActionPresentations([tap('1', ['a', 'b']), tap('2', ['a', 'c'])]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].engineTargetActions).toHaveLength(2);
});

test('a host puts every group of labels in its language', () => {
    const labels = resolvePixiLabels(pixiLabelsEn);
    for (const [group, texts] of Object.entries(defaultPixiLabels)) {
        if (typeof texts === 'object') expect(labels[group]).toEqual(pixiLabelsEn[group]);
    }
});

describe('a set the engine asks for and checks', () => {
    const power = { kind: 'totalAtLeast', property: 'power', value: 12, values: { a: 5, b: 5, c: 3 } };
    const choice = { maximum: 3, minimum: 0, setConstraints: [power] };

    test('a total not reached keeps the choice open, and says how far it is', () => {
        const short = pixiCardSelectionStatus(choice, ['a', 'b']);
        expect(short.complete).toBe(false);
        expect(pixiCardSelectionTotals(short, pixiLabelsEn.tableChoice)).toBe('Total power: 10 of at least 12');
        expect(pixiCardSelectionStatus(choice, ['a', 'b', 'c']).complete).toBe(true);
    });

    test('the number of cards and every constraint count', () => {
        const met = (setConstraints, chosen, more = {}) =>
            pixiCardSelectionStatus({ maximum: 9, minimum: 0, setConstraints, ...more }, chosen).complete;
        const colors = { a: ['W', 'U'], b: ['W'], c: ['B'] };
        expect(met([], ['a'], { minimum: 2 })).toBe(false);
        expect(met([], ['a', 'b'], { maximum: 1 })).toBe(false);
        expect(met([{ kind: 'totalAtMost', value: 4, values: { a: 3, b: 2 } }], ['a', 'b'])).toBe(false);
        expect(met([{ kind: 'distinctValues', values: { a: 'x', b: 'x' } }], ['a', 'b'])).toBe(false);
        expect(met([{ kind: 'equalValues', values: { a: 'x', b: 'x' } }], ['a', 'b'])).toBe(true);
        expect(met([{ kind: 'sharedValue', values: colors }], ['a', 'b'])).toBe(true);
        expect(met([{ kind: 'sharedValue', values: colors }], ['a', 'c'])).toBe(false);
        expect(met([{ kind: 'oneValueEach', values: colors }], ['b', 'a', 'c'])).toBe(true);
        expect(met([{ kind: 'oneValueEach', values: { a: ['W'], b: ['W'] } }], ['a', 'b'])).toBe(false);
        expect(met([{ kind: 'distinctValueCountAtLeast', value: 3, values: colors }], ['a', 'c'])).toBe(true);
        // One this table does not know is left to the engine.
        expect(met([{ kind: 'somethingNew' }], ['a'])).toBe(true);
        expect(pixiCardSelectionStatus(null, []).complete).toBe(false);
    });

    test('mana shared between colors says what is left and what is chosen', () => {
        expect(pixiManaDistributionText({ amount: 5, chosen: ['W', 'W'], symbol: 'U', types: ['U', 'B'] }, pixiLabelsEn.tableChoice))
            .toBe('5 mana left to share \u00b7 chosen so far: {W}{W}');
        expect(pixiManaDistributionText({ amount: 7, chosen: [], symbol: 'W', types: ['W', 'U'] }, pixiLabelsEn.tableChoice))
            .toBe('7 mana left to share');
        expect(pixiManaDistributionText(null, pixiLabelsEn.tableChoice)).toBe('');
    });
});
