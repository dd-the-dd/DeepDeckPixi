<template>
  <section class="dd-bc dd-bc-scale dd-bc-shot bc-cold" :class="{ 'is-portrait': portrait }" data-test="cold-open">
    <div v-if="reason || eyebrow" class="bc-cold__chips">
      <span v-if="reason" class="dd-bc-tag bc-cold__reason" data-test="shot-reason">{{ reason }}</span>
      <span v-if="eyebrow" class="dd-bc-kicker">{{ eyebrow }}</span>
    </div>
    <div v-if="shownCards.length" class="bc-cold__stage">
      <div class="bc-cold__cards" :class="{ 'is-duel': shownCards.length > 1 }">
        <template v-for="(card, index) in shownCards" :key="card.name">
          <div v-if="index > 0" class="bc-cold__arrow" aria-hidden="true">
            <svg viewBox="0 0 64 32"><path pathLength="1" d="M2 16h48M38 4l14 12-14 12" /></svg>
          </div>
          <figure class="bc-cold__card" :class="[`is-${card.role || 'plain'}`, { 'is-target': index > 0 }]" :style="{ '--i': index }">
            <div class="dd-bc-card" :style="imageStyle(card.imageUrl)" role="img" :aria-label="card.name">
              <span v-if="index > 0" class="bc-cold__flash" aria-hidden="true" />
            </div>
            <figcaption v-if="card.role === 'key'" class="dd-bc-tag bc-cold__ribbon">
              ★ {{ t.keyCard }}
            </figcaption>
          </figure>
        </template>
      </div>
    </div>
    <h2 class="dd-bc-headline bc-cold__headline">
      {{ text }}
    </h2>
    <div class="bc-cold__kicker" data-test="cold-open-kicker">
      {{ kicker || t.coldOpenKicker }}
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import { broadcastLabels } from './broadcastModel.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

/**
 * Cold open (2.5 s): the decisive cards push in over the blurred board, the
 * target takes the hit at 1.2 s (flash + 4 px shake, skipped with reduced
 * motion), then a hard cut to "How did we get here?".
 */
const props = defineProps({
    /** The question or headline of the decisive moment (50 characters at most reads best). */
    text: { type: String, default: '' },
    /** Line after the hook; defaults to the "How did we get here?" label. */
    kicker: { type: String, default: '' },
    /** Small line beside the reason chip, e.g. "Legacy Challenge · Final". */
    eyebrow: { type: String, default: '' },
    /** Why this shot: "Plan cut", "Key card"... shown as a slanted tag. */
    reason: { type: String, default: '' },
    /** Highlight cards: `{ name, imageUrl, role: 'answer' | 'key' | null }`, two at most, the answer first. */
    cards: { type: Array, default: () => [] },
    format: { type: String, default: '16:9' },
    labels: { type: Object, default: null },
});

const t = computed(() => broadcastLabels(props.labels));
const portrait = computed(() => props.format === '9:16');
const shownCards = computed(() => props.cards.filter(card => card?.name).slice(0, 2));

function imageStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
/* The real board stays visible behind, blurred: no black veil. */
.bc-cold.dd-bc-shot {
    background: radial-gradient(ellipse 70% 60% at 50% 45%, rgba(14, 17, 22, 0.45), rgba(14, 17, 22, 0.88));
    backdrop-filter: blur(6px) saturate(0.8);
    justify-content: center;
}
.bc-cold__chips {
    position: absolute;
    top: var(--bc-safe-y);
    left: var(--bc-safe-x);
    display: flex;
    align-items: center;
    gap: calc(16 * var(--bc-px));
    animation: dd-bc-fade var(--bc-dur-fast) both;
}
.bc-cold__reason { font-size: var(--bc-fs-small); background: var(--bc-danger-strong); color: #fff; }
.bc-cold__stage { margin: calc(40 * var(--bc-px)) 0; animation: bc-push 2.5s var(--bc-ease-out) both, bc-shake 160ms 1.2s linear both; }
.bc-cold__cards { display: flex; align-items: center; gap: calc(36 * var(--bc-px)); }
.bc-cold__card {
    position: relative;
    width: calc(260 * var(--bc-px));
    margin: 0;
    animation: bc-card-in 420ms var(--bc-ease-out) both;
    animation-delay: calc(var(--i) * 180ms);
}
.bc-cold__cards.is-duel .bc-cold__card.is-target { width: calc(220 * var(--bc-px)); }
.bc-cold__card.is-answer .dd-bc-card { box-shadow: 0 0 0 3px var(--bc-danger), 0 0 32px rgba(255, 77, 94, 0.5), var(--bc-shadow-3); }
.bc-cold__card.is-key .dd-bc-card { box-shadow: 0 0 0 3px var(--bc-key), 0 0 32px rgba(255, 224, 138, 0.45), var(--bc-shadow-3); }
.bc-cold__card.is-target .dd-bc-card { animation: bc-hit 600ms 1.2s ease-out forwards; }
.bc-cold__flash { position: absolute; inset: 0; background: #fff; opacity: 0; animation: bc-flash 80ms 1.2s linear both; }
.bc-cold__ribbon {
    position: absolute;
    top: calc(-18 * var(--bc-px));
    left: 50%;
    font-size: var(--bc-fs-micro);
    transform: translateX(-50%);
}
.bc-cold__arrow { width: calc(80 * var(--bc-px)); color: var(--bc-danger); }
.bc-cold__arrow svg { display: block; width: 100%; overflow: visible; fill: none; stroke: currentColor; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.bc-cold__arrow path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: bc-draw 300ms 0.75s var(--bc-ease-out) forwards; }
.bc-cold__headline {
    max-width: 18em;
    text-shadow: 0 4px 24px rgba(0, 0, 0, 0.8);
    animation: dd-bc-rise var(--bc-dur-base) 0.5s var(--bc-ease-out) both;
}
/* Hard cut to the question at 2.3 s. */
.bc-cold__kicker {
    color: var(--bc-key);
    font-family: var(--bc-font-display);
    font-size: var(--bc-fs-title);
    font-stretch: 75%;
    font-style: italic;
    font-weight: 700;
    letter-spacing: 0.04em;
    animation: bc-cut 2.3s linear both;
}

.is-portrait .bc-cold__card { width: calc(200 * var(--bc-px)); }
.is-portrait .bc-cold__cards.is-duel .bc-cold__card.is-target { width: calc(170 * var(--bc-px)); }
.is-portrait .bc-cold__arrow { width: calc(44 * var(--bc-px)); }
.is-portrait .bc-cold__headline { max-width: 12em; }
.is-portrait .bc-cold__chips { top: calc(160 * var(--bc-1)); left: calc(48 * var(--bc-1)); flex-wrap: wrap; max-width: calc(850 * var(--bc-1)); }

@keyframes bc-push { from { transform: scale(1); } to { transform: scale(1.2); } }
@keyframes bc-shake {
    0%, 100% { translate: 0 0; }
    25% { translate: -4px 2px; }
    50% { translate: 4px -2px; }
    75% { translate: -2px -2px; }
}
@keyframes bc-card-in { from { opacity: 0; transform: translateY(calc(24 * var(--bc-px))) scale(0.92); } }
@keyframes bc-flash { 0% { opacity: 0; } 1% { opacity: 0.95; } 100% { opacity: 0; } }
@keyframes bc-hit { 0% { filter: brightness(1.8); } 100% { filter: saturate(0.6) brightness(0.85); } }
@keyframes bc-draw { to { stroke-dashoffset: 0; } }
@keyframes bc-cut { 0%, 99.9% { opacity: 0; } 100% { opacity: 1; } }

@media (prefers-reduced-motion: reduce) {
    .bc-cold__stage { animation: none; }
    .bc-cold__flash { display: none; }
}
</style>
