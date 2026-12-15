<template>
  <div v-if="shown.length" class="dd-bc bc-top3" data-test="top-three">
    <span class="bc-top3__label dd-bc-micro">{{ t.topThree }}</span>
    <button
      v-for="(card, index) in shown"
      :key="card.name"
      type="button"
      class="bc-top3__card dd-bc-art"
      :class="{ 'is-first': index === 0 }"
      :style="artStyle(card.imageUrl)"
      :aria-label="`${fill(t.rank, { rank: index + 1 })} : ${card.name}. ${card.reason}`"
      :aria-describedby="active === index ? `${uid}-tip` : undefined"
      data-test="top-three-card"
      @pointerenter="show(index, $event.currentTarget)"
      @pointerleave="hide"
      @focus="show(index, $event.currentTarget)"
      @blur="hide"
    >
      <b>{{ index + 1 }}</b>
    </button>
    <button v-if="listButton" type="button" class="bc-top3__list" data-test="top-three-list" @click="emit('open-list')">
      {{ t.listButton }}
    </button>
    <Teleport to="body" :disabled="!teleport">
      <div
        v-if="active !== null && shown[active]"
        :id="`${uid}-tip`"
        class="dd-bc bc-top3__tip"
        :style="tipStyle"
        role="tooltip"
        data-test="top-three-tip"
      >
        <small class="dd-bc-micro">{{ fill(t.rank, { rank: active + 1 }) }}</small>
        <strong>{{ shown[active].name }}</strong>
        <span v-if="shown[active].reason">{{ shown[active].reason }}</span>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import './broadcast.css';
import { broadcastLabels } from './broadcastModel.mjs';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

const props = defineProps({
    /** Contract 2 `top`: `{ name, imageUrl, reason }`, best first. */
    cards: { type: Array, default: () => [] },
    /** Show the "List" button that opens the decklist. */
    listButton: { type: Boolean, default: false },
    /** Render the tooltip in `body` so no panel clips it (off in tests). */
    teleport: { type: Boolean, default: true },
    labels: { type: Object, default: null },
});
const emit = defineEmits(['open-list']);

const TIP_WIDTH = 280;
const MARGIN = 8;
const uid = `bc-top3-${useId()}`;
const t = computed(() => broadcastLabels(props.labels));
const fill = fillBroadcastLabel;
const shown = computed(() => props.cards.filter(card => card?.name).slice(0, 3));
const active = ref(null);
const tipStyle = ref({});

/** Places the tooltip above the card (below when there is no room), clamped to the viewport. */
function show(index, element) {
    active.value = index;
    const rect = element?.getBoundingClientRect?.();
    const width = globalThis.innerWidth || 1920;
    if (!rect) return;
    const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - TIP_WIDTH / 2), width - TIP_WIDTH - MARGIN);
    const above = rect.top > 140;
    tipStyle.value = above
        ? { bottom: `${(globalThis.innerHeight || 1080) - rect.top + MARGIN}px`, left: `${left}px`, width: `${TIP_WIDTH}px` }
        : { left: `${left}px`, top: `${rect.bottom + MARGIN}px`, width: `${TIP_WIDTH}px` };
}

function hide() {
    active.value = null;
}

function artStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-top3 { display: flex; gap: 4px; align-items: center; }
.bc-top3__label { margin-right: 4px; color: var(--bc-muted); white-space: nowrap; }
.bc-top3__card {
    position: relative;
    flex: 1;
    min-width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: var(--bc-r-sm);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
    cursor: help;
    font: inherit;
    color: inherit;
}
.bc-top3__card.is-first { box-shadow: 0 0 0 2px var(--bc-key); }
.bc-top3__card:focus-visible { outline: 2px solid var(--bc-key); outline-offset: 2px; }
.bc-top3__card > b {
    position: absolute;
    top: 2px;
    left: 2px;
    padding: 0 5px;
    border-radius: var(--bc-r-sm);
    background: rgba(14, 17, 22, 0.85);
    color: var(--bc-key);
    font-family: var(--bc-font-display);
    font-size: var(--bc-fs-micro);
    font-weight: 800;
}
.bc-top3__tip {
    position: fixed;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-md);
    background: var(--bc-surface);
    box-shadow: var(--bc-shadow-3);
    color: var(--bc-ink-2);
    font-size: var(--bc-fs-small);
    pointer-events: none;
    animation: dd-bc-fade var(--bc-dur-fast) both;
}
.bc-top3__tip small { color: var(--bc-key); }
.bc-top3__tip strong { color: var(--bc-ink); font-size: var(--bc-fs-body); }
.bc-top3__list {
    padding: 6px 10px;
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-md);
    background: var(--bc-surface-2);
    color: var(--bc-ink);
    font: inherit;
    font-size: var(--bc-fs-small);
    cursor: pointer;
}
.bc-top3__list:hover, .bc-top3__list:focus-visible { border-color: rgba(255, 255, 255, 0.3); }
</style>
