<!-- eslint-disable vue/multi-word-component-names -- the brief names this component Stinger. -->
<template>
  <div
    class="dd-bc dd-bc-scale bc-stinger"
    :class="[`is-${safeTone}`, { 'is-portrait': format === '9:16', 'has-card': !!card?.imageUrl }]"
    :style="color ? { '--seat': color } : null"
    role="status"
    data-test="stinger"
  >
    <div v-if="card?.imageUrl" class="bc-stinger__card dd-bc-card" :style="imageStyle(card.imageUrl)" role="img" :aria-label="card.name" />
    <div class="bc-stinger__body">
      <span class="bc-stinger__stamp dd-bc-display">
        <svg class="bc-stinger__icon" viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="safeTone === 'cut'">
            <circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" />
            <path d="M8.2 7.8 20 19M8.2 16.2 20 5" />
          </template>
          <path v-else-if="safeTone === 'key'" d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" />
          <template v-else>
            <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.4" />
            <path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5" />
          </template>
        </svg>
        <span class="bc-stinger__text">{{ text }}</span>
      </span>
      <PlanLine v-if="safeTone === 'cut'" class="bc-stinger__line" :pieces="linePieces" :color="color || '#ffe08a'" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import PlanLine from './PlanLine.vue';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

const props = defineProps({
    text: { type: String, default: '' },
    /** 'cut' (a line is answered), 'key' (a key card lands) or 'lethal'. */
    tone: { type: String, default: 'key' },
    /** The card the stinger is about, shown beside the stamp (never under it). */
    card: { type: Object, default: null },
    /** Seat colour of the deck whose line is shown (cut tone). */
    color: { type: String, default: null },
    /** Plan pieces for the sliced line (cut tone); a generic three-node line when empty. */
    pieces: { type: Array, default: () => [] },
    format: { type: String, default: '16:9' },
});

const safeTone = computed(() => (['cut', 'key', 'lethal'].includes(props.tone) ? props.tone : 'key'));
const linePieces = computed(() => (props.pieces.length ? props.pieces : [
    { name: '1', state: 'have' }, { name: '2', state: 'cut' }, { name: '3', state: 'missing' },
]));

function imageStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-stinger {
    --tone: var(--bc-key);
    --tone-ink: var(--bc-on-fill);
    display: flex;
    align-items: center;
    gap: calc(20 * var(--bc-px));
    filter: drop-shadow(0 calc(16 * var(--bc-px)) calc(32 * var(--bc-px)) rgba(0, 0, 0, 0.6));
}
.bc-stinger.is-cut, .bc-stinger.is-lethal { --tone: var(--bc-danger-strong); --tone-ink: #fff; }
.bc-stinger__card {
    flex: none;
    width: calc(150 * var(--bc-px));
    transform: rotate(-3deg);
    box-shadow: 0 0 0 2px var(--tone), var(--bc-shadow-3);
    animation: bc-card-in var(--bc-dur-base) var(--bc-ease-out) both;
}
.bc-stinger.is-key .bc-stinger__card { box-shadow: 0 0 0 2px var(--bc-key), 0 0 24px rgba(255, 224, 138, 0.5), var(--bc-shadow-3); }
.bc-stinger__body { display: flex; flex-direction: column; align-items: flex-start; gap: calc(14 * var(--bc-px)); }
.bc-stinger__stamp {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    padding: 0.12em 0.5em 0.12em calc(var(--bc-slant) + 0.3em);
    background: var(--tone);
    color: var(--tone-ink);
    font-size: var(--bc-fs-display);
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
    clip-path: polygon(var(--bc-slant) 0, 100% 0, 100% 100%, 0 100%);
    transform: rotate(-3deg);
    animation: bc-stamp 180ms var(--bc-ease-snap) both;
}
.bc-stinger__icon { flex: none; width: 0.7em; height: 0.7em; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.bc-stinger.is-key .bc-stinger__icon { fill: currentColor; stroke-width: 1.2; }
.bc-stinger__line { width: calc(260 * var(--bc-px)); margin-left: calc(24 * var(--bc-px)); animation: dd-bc-fade var(--bc-dur-fast) 120ms both; }
.is-portrait .bc-stinger__stamp { font-size: var(--bc-fs-headline); }
.is-portrait .bc-stinger__card { width: calc(100 * var(--bc-px)); }

@keyframes bc-stamp {
    from { opacity: 0; transform: rotate(-3deg) scale(1.8); }
    to { opacity: 1; transform: rotate(-3deg) scale(1); }
}
@keyframes bc-card-in { from { opacity: 0; transform: rotate(-3deg) translateX(calc(-24 * var(--bc-px))); } }
</style>
