import { mount } from '@vue/test-utils';
import { expect, test } from 'vitest';
import PixiFloatingMenu from './PixiFloatingMenu.vue';

test('an entry with its own number sends the one set beside it; the others send none', async () => {
    const items = [{ id: 'tap', label: 'Tap' }, { id: 'make-token:0', label: 'Create Treasure (free)', counted: true, count: 2, maximum: 60 }];
    const menu = mount(PixiFloatingMenu, { props: { items, title: 'Maker' }, global: { stubs: { teleport: true } } });
    const buttons = () => menu.findAll('[role=menuitem]');
    expect(menu.findAll('input')).toHaveLength(1);
    expect(menu.get('input').element.value).toBe('2');
    await buttons()[0].trigger('click');
    await buttons()[1].trigger('click');
    await menu.get('[data-step=up]').trigger('click');
    await buttons()[1].trigger('click');
    await menu.get('input').setValue('5');
    await menu.get('input').trigger('keydown', { key: 'Enter' });
    expect(menu.emitted('choose').map(([entry]) => [entry.id, entry.count])).toEqual([['tap', undefined], ['make-token:0', 2], ['make-token:0', 3], ['make-token:0', 5]]);
});
