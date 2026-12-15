<template>
  <div v-if="plan" class="dd-bc bc-plan" data-test="plan-tracker">
    <div class="bc-plan__head">
      <span class="dd-bc-micro">{{ t.plan }}</span>
      <span v-if="Number.isFinite(plan.share)" class="bc-plan__share">{{ fill(t.planShare, { percent: formatPercent(plan.share, t.locale) }) }}</span>
      <span v-if="Number.isFinite(plan.typicalTurn)" class="bc-plan__turn">{{ fill(t.planTurn, { turn: plan.typicalTurn }) }}</span>
    </div>
    <div class="bc-plan__name">
      {{ plan.label }}
    </div>
    <PlanLine :pieces="pieces" :color="color" art names />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import { broadcastLabels, formatPercent, planPieces } from './broadcastModel.mjs';
import PlanLine from './PlanLine.vue';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';

const props = defineProps({
    /** Contract 2 plan: `{ id, label, typicalTurn, share, pieces }`. */
    plan: { type: Object, default: null },
    /** Cards with images (the deck's `main` and `top`) to draw the pieces. */
    cards: { type: Array, default: () => [] },
    /** Piece names in play now (lit). */
    found: { type: Array, default: () => [] },
    /** Piece names answered by the opponent (the line is sliced there). */
    cut: { type: Array, default: () => [] },
    /** Seat colour of the deck. */
    color: { type: String, default: '#ffe08a' },
    labels: { type: Object, default: null },
});

const t = computed(() => broadcastLabels(props.labels));
const fill = fillBroadcastLabel;
const pieces = computed(() => planPieces(props.plan, props.cards, props.found, props.cut, t.value));
</script>

<style scoped>
.bc-plan { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--bc-line); }
.bc-plan__head { display: flex; gap: 8px; align-items: baseline; color: var(--bc-muted); }
.bc-plan__share { color: var(--bc-key); font-size: var(--bc-fs-small); font-weight: 700; white-space: nowrap; }
.bc-plan__turn { margin-left: auto; font-size: var(--bc-fs-micro); white-space: nowrap; }
.bc-plan__name { font-size: var(--bc-fs-body); font-weight: 700; margin-bottom: 4px; }
</style>
