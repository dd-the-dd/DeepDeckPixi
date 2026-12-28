<template>
  <div class="pixi-card-filter" role="group" :aria-label="label || labels.zoneTypes">
    <div class="pixi-filter-row">
      <slot />
      <button
        v-for="box in boxes"
        :key="box.key"
        type="button"
        class="pixi-filter-box"
        :data-box="box.key"
        :data-state="box.state ?? 'none'"
        :aria-label="boxName(box)"
        :aria-pressed="box.state ? 'true' : 'false'"
        :title="words.hint"
        @click="update(pixiCycleFilter(modelValue, box.entry))"
      >
        <i aria-hidden="true">{{ SIGNS[box.state] ?? '' }}</i>
        <em v-if="box.state">{{ words[box.state] }}</em>
        <span>{{ box.name }}</span>
        <b v-if="box.count != null">{{ box.count }}</b>
      </button>
      <form v-if="numbers.length" class="pixi-filter-add" data-add="number" @submit.prevent="addNumber">
        <select v-model="numberKind" :aria-label="words.number">
          <option v-for="kind in numbers" :key="kind" :value="kind">
            {{ words[kind] }}
          </option>
        </select>
        <select v-model="numberOp" :aria-label="words.comparison">
          <option value="<=">
            {{ words.opAtMost }}
          </option>
          <option value="=">
            {{ words.opExactly }}
          </option>
          <option value=">=">
            {{ words.opAtLeast }}
          </option>
        </select>
        <input v-model.number="numberValue" type="number" inputmode="numeric" :max="PIXI_FILTER_MAX_NUMBER" :aria-label="words.value">
        <button type="submit" :disabled="numberValue === ''">
          {{ words.add }}
        </button>
      </form>
      <form v-if="creatureTypes" class="pixi-filter-add" data-add="subtype" @submit.prevent="addType">
        <input
          v-model="typed"
          type="text"
          maxlength="30"
          autocomplete="off"
          autocapitalize="words"
          :list="listId"
          :placeholder="words.creatureType"
          :aria-label="words.creatureType"
        >
        <datalist :id="listId">
          <option v-for="type in creatureTypes" :key="type" :value="type" />
        </datalist>
        <button type="submit" :disabled="!typed.trim()">
          {{ words.add }}
        </button>
      </form>
    </div>
    <p v-if="modelValue.length" class="pixi-filter-words">
      <span aria-live="polite">{{ pixiFilterWords(modelValue, words) }}</span>
      <button type="button" class="pixi-filter-clear" @click="update([])">
        {{ words.clear }}
      </button>
    </p>
  </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import {
    PIXI_FILTER_COLORS,
    PIXI_FILTER_MAX_NUMBER,
    pixiAddFilter,
    pixiCycleFilter,
    pixiFilterEntryWords,
    pixiFilterKey,
    pixiFilterState,
    pixiFilterWords,
} from '../helpers/PixiSandboxFilter.mjs';

/**
 * A filter on cards, built from boxes: a click on one goes from "or" to "and"
 * to "not", then takes it away; each state has its sign, its word and its
 * colour. Numbers and creature types are added as boxes of their own, and the
 * whole filter is said in plain words under them. `modelValue` is the filter
 * (see PixiSandboxFilter); the component only edits it.
 */
const props = defineProps({
    modelValue: { default: () => [], type: Array },
    // The card types to offer: `[{ type, count }]`, no count when it must not be told.
    types: { default: () => [], type: Array },
    colors: { default: false, type: Boolean },
    // Which numbers may be compared: `manaValue`, `power`, `toughness`.
    numbers: { default: () => [], type: Array },
    // The creature types to suggest; null: no text box.
    creatureTypes: { default: null, type: Array },
    // The table's labels (see PixiLabels).
    labels: { required: true, type: Object },
    label: { default: '', type: String },
});
const emit = defineEmits(['update:modelValue']);

const SIGNS = { or: '+', and: '&', not: '⊘' };
const listId = useId();
const numberKind = ref('manaValue');
const numberOp = ref('<=');
const numberValue = ref('');
const typed = ref('');

const words = computed(() => ({ ...props.labels.filter, types: props.labels.cardTypes, colors: props.labels.manaColors }));
const update = filter => emit('update:modelValue', filter);

const boxes = computed(() => {
    const fixed = [
        ...props.types.map(({ count, type }) => ({ count, entry: { kind: 'type', value: type } })),
        ...(props.colors ? PIXI_FILTER_COLORS : []).map(value => ({ entry: { kind: 'color', value } })),
    ];
    const keys = new Set(fixed.map(({ entry }) => pixiFilterKey(entry)));
    // What was typed, and anything set that has no box any more.
    const added = props.modelValue.filter(entry => !keys.has(pixiFilterKey(entry))).map(entry => ({ entry }));
    return [...fixed, ...added].map(box => ({
        ...box,
        key: pixiFilterKey(box.entry),
        name: pixiFilterEntryWords(box.entry, words.value),
        state: pixiFilterState(props.modelValue, box.entry),
    }));
});

function boxName({ count, name, state }) {
    const said = String(words.value.state).replace('{name}', () => name).replace('{state}', () => words.value[state ?? 'none']);
    return count == null ? said : `${said} (${count})`;
}

function addNumber() {
    if (numberValue.value === '') return;
    update(pixiAddFilter(props.modelValue, { kind: numberKind.value, op: numberOp.value, value: numberValue.value }));
    numberValue.value = '';
}

function addType() {
    if (!typed.value.trim()) return;
    update(pixiAddFilter(props.modelValue, { kind: 'subtype', value: typed.value }));
    typed.value = '';
}
</script>

<style scoped>
.pixi-card-filter { display: grid; flex: none; gap: 6px; min-width: 0; }
.pixi-filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pixi-filter-add { display: inline-flex; gap: 2px; }

.pixi-card-filter button,
.pixi-card-filter select,
.pixi-card-filter input {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    box-sizing: border-box;
    min-height: 28px;
    padding: 2px 9px;
    border: 1px solid var(--line, rgb(255 255 255 / 16%));
    border-radius: 8px;
    background: #14181d;
    color: #cfc9bc;
    font: inherit;
    font-size: 12px;
}

.pixi-card-filter button { cursor: pointer; white-space: nowrap; }
.pixi-card-filter button:disabled { opacity: .45; cursor: default; }
.pixi-card-filter button:focus-visible,
.pixi-card-filter select:focus-visible,
.pixi-card-filter input:focus-visible { outline: 2px solid #facc15; outline-offset: 1px; }
.pixi-card-filter input[type="number"] { width: 4.2em; }
.pixi-card-filter input[type="text"] { width: 10em; }

/* The three states: a sign and a word first, the colour only repeats them. */
.pixi-filter-box i { min-width: .8em; font-style: normal; font-weight: 800; text-align: center; }
.pixi-filter-box i:empty { min-width: 0; margin-left: -5px; }
.pixi-filter-box em { font-size: 10px; font-style: normal; font-weight: 800; text-transform: uppercase; }
.pixi-filter-box b { opacity: .7; }
.pixi-filter-box[data-state="or"] { border-color: #5fb4ff; background: #10283c; color: #cfe8ff; }
.pixi-filter-box[data-state="and"] { border-color: #6fd08c; background: #12301d; color: #d3f5dd; }
.pixi-filter-box[data-state="not"] { border-color: #ff8a7a; background: #3a1714; color: #ffd9d3; }
.pixi-filter-box[data-state="not"] span { text-decoration: line-through; }

.pixi-filter-words { display: flex; align-items: center; gap: 10px; margin: 0; color: #f6dfa6; font-size: 13px; }

@media (pointer: coarse) {
    .pixi-card-filter button,
    .pixi-card-filter select,
    .pixi-card-filter input { min-height: 36px; }
}

/* A phone on its side: the boxes keep to one line that scrolls. */
@container (max-height: 520px) {
    .pixi-filter-row { flex-wrap: nowrap; overflow-x: auto; }
    .pixi-filter-row > * { flex: none; }
    .pixi-filter-words { font-size: 12px; }
}
</style>
