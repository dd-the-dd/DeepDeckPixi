<template>
  <div class="pixi-table-choice" role="group" :aria-label="bar.prompt">
    <p><PixiManaText :text="bar.prompt" :mana-symbol-base-url="manaSymbolBaseUrl" /></p>
    <p v-if="bar.detail" class="detail">
      <PixiManaText :text="bar.detail" :mana-symbol-base-url="manaSymbolBaseUrl" />
    </p>
    <output v-if="count" aria-live="polite">{{ count }}</output>
    <button v-for="pile in piles" :key="`${pile.playerId}:${pile.zone}`" type="button" data-pile @click="emit('pile', pile)">
      {{ pile.label }}
    </button>
    <button v-for="action in bar.actions" :key="action.id" type="button" :disabled="action.disabled" @click="emit('choice', action.id)">
      <PixiManaText :text="action.label" :mana-symbol-base-url="manaSymbolBaseUrl" />
    </button>
    <button v-if="bar.cancel" type="button" data-choice="cancel" @click="emit('choice', 'cancel')">
      {{ labels.cancel }}
    </button>
    <button v-if="bar.confirm || bar.undo" type="button" data-choice="undo" :disabled="!bar.undo" @click="emit('choice', 'undo')">
      {{ labels.undo }}
    </button>
    <button v-if="bar.confirm" type="button" data-choice="confirm" class="suggested" :disabled="!bar.complete" @click="emit('choice', 'confirm')">
      {{ labels.confirm }}
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { pixiTableChoiceCount } from '../helpers/PixiTableChoice.mjs';
import PixiManaText from './PixiManaText.vue';

/** What the table asks to be clicked, how many are chosen, and the ways out of it (see `scene.tableChoice`). */
const props = defineProps({
    bar: { required: true, type: Object },
    labels: { required: true, type: Object },
    manaSymbolBaseUrl: { default: '', type: String },
    // Piles still closed that hold cards to choose.
    piles: { default: () => [], type: Array },
});
const emit = defineEmits(['choice', 'pile']);
const count = computed(() => pixiTableChoiceCount(props.bar, props.labels));
</script>

<style scoped>
.pixi-table-choice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    max-width: min(520px, 92cqw);
    margin-bottom: 8px;
    padding: 8px;
    border: 1px solid var(--gold-soft);
    border-radius: 8px;
    background: var(--panel);
    pointer-events: auto;
}
.pixi-table-choice.pixi-zone-pick { justify-content: flex-start; max-width: none; margin: 0 0 1cqh; }
/* A small screen: between the two boards, clear of the cards to click and of the phases along the left edge. */
.pixi-table-choice.across { position: fixed; right: 8px; bottom: 49.2cqh; z-index: 5; box-sizing: border-box; max-width: calc(100cqw - 72px); margin: 0; }
p { flex-basis: 100%; margin: 0; font-weight: 700; }
p.detail { font-weight: 400; }
output { margin-right: auto; font-variant-numeric: tabular-nums; }
button {
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
}
button:disabled { opacity: 0.5; cursor: default; }
button.suggested { border-color: #e0b85c; box-shadow: inset 0 0 0 1px rgb(224 184 92 / 45%); color: #f6dfa6; }
/* A finger needs more room than a pointer. */
@media (pointer: coarse) { button { min-height: 44px; } }
</style>
