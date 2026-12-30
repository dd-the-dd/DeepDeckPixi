<template>
  <!-- A layer above the whole page, so no parent box clips it. -->
  <Teleport to="body">
    <div
      ref="element"
      class="pixi-floating-menu pixi-sandbox-menu"
      role="menu"
      :aria-label="title"
      :style="style"
      tabindex="-1"
      @keydown.esc.stop="emit('close')"
    >
      <strong v-if="title">{{ title }}</strong>
      <div v-for="entry in items" :key="entry.id" class="pixi-floating-entry" :class="{ counted: entry.counted }">
        <button
          type="button"
          role="menuitem"
          :class="{ primary: entry.primary }"
          :disabled="entry.disabled"
          :aria-keyshortcuts="entry.shortcut || undefined"
          @click="choose(entry)"
        >
          {{ entry.label }}<small v-if="entry.shortcut">{{ entry.shortcut }}</small>
        </button>
        <!-- How many: typed or stepped beside the entry, sent with it. -->
        <PixiNumberField
          v-if="entry.counted"
          :model-value="counts[entry.id] ?? entry.count ?? 1"
          clamp
          :labels="labels"
          :minimum="1"
          :maximum="entry.maximum ?? null"
          :aria-label="`${entry.label}: ${labels.zoneCount}`"
          @update:model-value="counts[entry.id] = $event"
          @confirm="choose(entry, $event)"
        />
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { pixiFloatingMenuPlacement } from '../helpers/PixiSandbox.mjs';
import { defaultPixiLabels } from '../helpers/PixiLabels.mjs';
import PixiNumberField from './PixiNumberField.vue';

/**
 * The table's one menu: a card's, a seat's. It opens at `anchor` (page
 * coordinates), measures itself, flips above or to the left when the page
 * lacks room, and never grows taller than the page: past that, it scrolls.
 */
const props = defineProps({
    anchor: { default: () => ({ x: 0, y: 0 }), type: Object },
    items: { default: () => [], type: Array },
    /** The table's text, for an entry that takes a number (`counted`, with its `count` and `maximum`). */
    labels: { default: () => defaultPixiLabels, type: Object },
    title: { default: '', type: String },
});
const emit = defineEmits(['choose', 'close']);

const counts = ref({});
function choose(entry, count = Number(counts.value[entry.id]) || entry.count || 1) {
    emit('choose', entry.counted ? { ...entry, count } : entry);
}

const element = ref(null);
const style = ref({ left: '0px', top: '0px', visibility: 'hidden' });

async function place() {
    await nextTick();
    const menu = element.value;
    if (!menu || typeof window === 'undefined') return;
    const viewport = { height: window.innerHeight, width: window.innerWidth };
    // Measured at its natural height, capped to the page.
    menu.style.maxHeight = `${Math.max(120, viewport.height - 16)}px`;
    const box = menu.getBoundingClientRect();
    const { left, top } = pixiFloatingMenuPlacement(props.anchor, { height: box.height, width: box.width }, viewport);
    style.value = { left: `${left}px`, top: `${top}px`, maxHeight: `${Math.max(120, viewport.height - 16)}px` };
    menu.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}

const close = () => emit('close');
// A press anywhere else closes it, without swallowing that press.
const outside = event => {
    if (!element.value?.contains(event.target)) close();
};
onMounted(() => {
    place();
    window.addEventListener('resize', close);
    window.addEventListener('pointerdown', outside, true);
});
onBeforeUnmount(() => {
    window.removeEventListener('resize', close);
    window.removeEventListener('pointerdown', outside, true);
});
watch(() => [props.anchor, props.items], place);

defineExpose({ element });
</script>

<style scoped>
.pixi-floating-menu {
    position: fixed;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 180px;
    max-width: min(320px, calc(100vw - 16px));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 8px;
    border: 1px solid rgb(255 255 255 / 14%);
    border-radius: 8px;
    background: rgb(16 19 24 / 96%);
    box-shadow: 0 12px 32px rgb(0 0 0 / 55%);
    color: #ece6d6;
    font: 14px/1.3 system-ui, "Segoe UI", sans-serif;
}

/* A phone on its side: two columns, so the menu fits without scrolling. */
@media (max-height: 480px) {
    .pixi-floating-menu {
        display: grid;
        grid-template-columns: repeat(2, minmax(130px, 1fr));
        max-width: min(420px, calc(100vw - 16px));
        font-size: 13px;
    }

    .pixi-floating-menu strong { grid-column: 1 / -1; }
}

.pixi-floating-menu strong {
    padding: 2px 4px 4px;
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-floating-entry { display: flex; flex: none; align-items: center; gap: 4px; }
.pixi-floating-entry :deep(.pixi-number-field) { flex-wrap: nowrap; gap: 4px; }
.pixi-floating-entry :deep(input) {
    width: 3em;
    min-height: 32px;
    padding: 0 6px;
    border: 1px solid rgb(255 255 255 / 9%);
    border-radius: 6px;
    background: #12161b;
    color: inherit;
    font: inherit;
}
.pixi-floating-menu .pixi-floating-entry :deep(.pixi-number-steps button) {
    min-width: 28px;
    padding: 0 6px;
    border: 1px solid rgb(255 255 255 / 9%);
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
}
.pixi-floating-menu .pixi-floating-entry :deep(.pixi-number-steps button:disabled) { opacity: .45; cursor: default; }

.pixi-floating-menu button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid rgb(255 255 255 / 9%);
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
}

.pixi-floating-menu .pixi-floating-entry > button { flex: 1; min-width: 0; }

.pixi-floating-menu button small { color: #9c968a; font-size: 11px; }

.pixi-floating-menu button.primary {
    border-color: #f4f1ea;
    background: #f4f1ea;
    color: #12161b;
    font-weight: 700;
}

.pixi-floating-menu button.primary small { color: #3b3f45; }
.pixi-floating-menu button:disabled { opacity: .45; cursor: default; }

.pixi-floating-menu button:focus-visible {
    outline: 2px solid #facc15;
    outline-offset: 2px;
}
</style>
