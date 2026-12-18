<template>
  <fieldset class="pixi-visual-preferences">
    <legend>{{ labels.title }}</legend>
    <template v-for="control in controls" :key="control.key">
      <label v-if="control.kind === 'toggle'" class="pixi-preference" :data-preference="control.key">
        <input
          type="checkbox"
          :checked="control.value"
          @change="emit('change', { key: control.key, value: $event.target.checked })"
        >
        {{ control.label }}
      </label>
      <fieldset v-else class="pixi-preference pixi-preference-choice" :data-preference="control.key">
        <legend>{{ control.label }}</legend>
        <label v-for="option in control.options" :key="option.value">
          <input
            type="radio"
            :name="`pixi-preference-${control.key}`"
            :value="option.value"
            :checked="control.value === option.value"
            @change="emit('change', { key: control.key, value: option.value })"
          >
          {{ option.label }}
        </label>
      </fieldset>
    </template>
  </fieldset>
</template>

<script setup>
// The settings menu's "Visual preferences" section: one control per declared
// preference (PIXI_VISUAL_PREFERENCES), a checkbox or a choice. Nothing here
// knows what a preference does.
import { computed } from 'vue';
import { pixiVisualPreferenceControls } from '../helpers/PixiVisualPreferences.mjs';

const props = defineProps({
    values: { required: true, type: Object },
    // The `preferences` label group.
    labels: { required: true, type: Object },
    viewMode: { default: 'player', type: String },
});
const emit = defineEmits(['change']);

const controls = computed(() => pixiVisualPreferenceControls(props.values, props.labels, props.viewMode));
</script>

<style scoped>
.pixi-visual-preferences {
    display: flex;
    flex-direction: column;
    gap: .5cqh;
    margin: 0;
    padding: .6cqh .9cqh .8cqh;
    border: 1px solid var(--line);
    border-radius: .8cqh;
    color: var(--ink, #f4f1ea);
    font-size: max(12px, 1.3cqh);
    white-space: nowrap;
    pointer-events: auto;
}

.pixi-visual-preferences > legend,
.pixi-preference-choice > legend { padding: 0 .4cqh; color: var(--gold-soft, #d8b866); font-weight: 700; }

.pixi-preference,
.pixi-preference-choice label {
    display: flex;
    align-items: center;
    gap: .6cqh;
    cursor: pointer;
}

.pixi-preference-choice {
    display: flex;
    flex-wrap: wrap;
    gap: .4cqh 1.2cqh;
    margin: .3cqh 0 0;
    padding: .3cqh .6cqh .5cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
}
</style>
