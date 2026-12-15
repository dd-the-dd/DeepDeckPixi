<template>
  <form class="dd-bc dd-bc-panel bc-settings" data-test="broadcast-settings" @submit.prevent>
    <header class="bc-settings__title dd-bc-micro">
      {{ t.settingsTitle }}
    </header>
    <label class="bc-settings__row is-select">
      <span>{{ t.preset }}</span>
      <select :value="presetId ?? ''" data-test="settings-preset" @change="applyPreset($event.target.value)">
        <option v-if="!presetId" value="">{{ t.presetCustom }}</option>
        <option v-for="id in presetIds" :key="id" :value="id">{{ presetLabel(id) }}</option>
      </select>
    </label>
    <div class="bc-settings__segments">
      <div class="bc-settings__segment" role="radiogroup" :aria-label="t.format">
        <span>{{ t.format }}</span>
        <button
          v-for="option in formats"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="current.format === option.value"
          :class="{ 'is-on': current.format === option.value }"
          :data-test="`settings-format-${option.value}`"
          @click="update({ format: option.value })"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="bc-settings__segment" role="radiogroup" :aria-label="t.level">
        <span>{{ t.level }}</span>
        <button
          v-for="option in levels"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="current.level === option.value"
          :class="{ 'is-on': current.level === option.value }"
          :data-test="`settings-level-${option.value}`"
          @click="update({ level: option.value })"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <ul class="bc-settings__toggles">
      <li v-for="key in BROADCAST_SETTING_KEYS" :key="key">
        <label class="bc-settings__row">
          <span>{{ t[toggleLabel(key)] }}</span>
          <input
            type="checkbox"
            role="switch"
            :checked="current[key]"
            :data-test="`settings-${key}`"
            @change="update({ [key]: $event.target.checked })"
          >
          <i class="bc-settings__switch" aria-hidden="true" />
        </label>
      </li>
    </ul>
  </form>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import {
    BROADCAST_PRESETS, BROADCAST_SETTING_KEYS, broadcastLabels, matchingBroadcastPreset, normalizeBroadcastSettings,
} from './broadcastModel.mjs';

const props = defineProps({
    /** Contract 3 settings. Missing keys read as the broadcast preset. */
    settings: { type: Object, default: null },
    /** Presets by id; defaults to spectator / broadcast / short. */
    presets: { type: Object, default: () => BROADCAST_PRESETS },
    labels: { type: Object, default: null },
});
const emit = defineEmits(['update:settings']);

const t = computed(() => broadcastLabels(props.labels));
const current = computed(() => normalizeBroadcastSettings(props.settings));
const presetIds = computed(() => Object.keys(props.presets));
const presetId = computed(() => matchingBroadcastPreset(current.value, props.presets));
const formats = computed(() => [
    { label: t.value.formatLandscape, value: '16:9' },
    { label: t.value.formatPortrait, value: '9:16' },
]);
const levels = computed(() => [
    { label: t.value.levelBeginner, value: 'beginner' },
    { label: t.value.levelExpert, value: 'expert' },
]);

function presetLabel(id) {
    const key = `preset${id.charAt(0).toUpperCase()}${id.slice(1)}`;
    return t.value[key] ?? id;
}

function toggleLabel(key) {
    return `setting${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

function update(change) {
    emit('update:settings', { ...current.value, ...change });
}

function applyPreset(id) {
    const preset = props.presets[id];
    if (preset) emit('update:settings', normalizeBroadcastSettings(preset));
}
</script>

<style scoped>
.bc-settings { display: flex; flex-direction: column; gap: 12px; width: 300px; padding: 16px; font-size: var(--bc-fs-small); }
.bc-settings__title { color: var(--bc-key); }
.bc-settings__row { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 4px 0; color: var(--bc-ink-2); cursor: pointer; }
.bc-settings__row.is-select { cursor: default; }
.bc-settings select {
    min-width: 140px;
    padding: 4px 8px;
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-md);
    background: var(--bc-surface-2);
    color: var(--bc-ink);
    font: inherit;
}
.bc-settings__segments { display: flex; flex-direction: column; gap: 8px; }
.bc-settings__segment { display: flex; align-items: center; gap: 4px; }
.bc-settings__segment > span { flex: 1; color: var(--bc-ink-2); }
.bc-settings__segment button {
    padding: 4px 10px;
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-md);
    background: transparent;
    color: var(--bc-muted);
    font: inherit;
    font-size: var(--bc-fs-micro);
    cursor: pointer;
}
.bc-settings__segment button.is-on { border-color: var(--bc-key); background: rgba(255, 224, 138, 0.14); color: var(--bc-ink); }
.bc-settings__toggles { display: grid; margin: 0; padding: 8px 0 0; border-top: 1px solid var(--bc-line); list-style: none; }
.bc-settings__row input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.bc-settings__switch { position: relative; flex: none; width: 36px; height: 20px; border-radius: var(--bc-r-lg); background: var(--bc-surface-2); box-shadow: inset 0 0 0 1px var(--bc-line); transition: background var(--bc-dur-fast); }
.bc-settings__switch::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--bc-ink-2);
    transition: transform var(--bc-dur-fast) var(--bc-ease-out), background var(--bc-dur-fast);
}
.bc-settings__row input:checked + .bc-settings__switch { background: var(--bc-key); }
.bc-settings__row input:checked + .bc-settings__switch::after { background: var(--bc-on-fill); transform: translateX(16px); }
.bc-settings__row input:focus-visible + .bc-settings__switch { outline: 2px solid var(--bc-key); outline-offset: 2px; }
</style>
