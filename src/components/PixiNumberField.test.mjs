import { describe, expect, test } from 'vitest';
import { mount } from '@vue/test-utils';
import PixiNumberField from './PixiNumberField.vue';
import { defaultPixiLabels } from '../helpers/PixiLabels.mjs';
import { pixiLabelsEn } from '../helpers/PixiLabelsEn.mjs';

function field(props) {
    const wrapper = mount(PixiNumberField, { props: {
        labels: pixiLabelsEn,
        modelValue: 0,
        'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value }),
        ...props,
    } });
    return wrapper;
}

describe('PixiNumberField', () => {
    test('needs no end: one step up and down, or typed, then sent', async () => {
        const wrapper = field({ action: 'Cast with X = {count}', label: 'X' });
        await wrapper.get('[data-step="up"]').trigger('click');
        await wrapper.get('[data-step="up"]').trigger('click');
        await wrapper.get('[data-step="down"]').trigger('click');
        expect(wrapper.get('[data-confirm]').text()).toBe('Cast with X = 1');
        await wrapper.get('input').setValue('12');
        await wrapper.get('input').trigger('keydown', { key: 'Enter' });
        await wrapper.get('[data-confirm]').trigger('click');
        expect(wrapper.emitted('confirm')).toEqual([[12], [12]]);
        expect(wrapper.find('[data-shortcut]').exists()).toBe(false);
    });

    test('a shortcut for each end that is known, and no more', async () => {
        const wrapper = field({ minimum: 1, modelValue: 4, shortcuts: true });
        expect(wrapper.findAll('[data-shortcut]').map(button => button.text())).toEqual(['Min']);
        await wrapper.get('[data-shortcut="minimum"]').trigger('click');
        expect(wrapper.props('modelValue')).toBe(1);
        expect(wrapper.get('[data-step="down"]').attributes('disabled')).toBeDefined();
        await wrapper.setProps({ maximum: 9 });
        await wrapper.get('[data-shortcut="maximum"]').trigger('click');
        expect(wrapper.props('modelValue')).toBe(9);
    });

    test('a refused number stays typed, with its reason', async () => {
        const wrapper = field({ action: 'Send {count}', maximum: 5, modelValue: 3 });
        await wrapper.setProps({ error: 'X = 3 cannot be paid.' });
        expect(wrapper.get('input').element.value).toBe('3');
        expect(wrapper.get('[role="alert"]').text()).toBe('X = 3 cannot be paid.');
        await wrapper.get('input').setValue('7');
        expect(wrapper.get('[role="alert"]').text()).toBe('The highest is 5.');
        await wrapper.get('input').trigger('keydown', { key: 'Enter' });
        expect(wrapper.emitted('confirm')).toBeUndefined();
    });

    test('both languages name everything it says', () => {
        for (const labels of [defaultPixiLabels, pixiLabelsEn]) {
            for (const key of ['numberMinimum', 'numberMaximum', 'numberWhole', 'numberTooLow', 'numberTooHigh']) {
                expect(labels[key]).toBeTruthy();
            }
            expect(labels.announced.action).toContain('{count}');
            expect(labels.announced.refused).toContain('{count}');
        }
    });
});
