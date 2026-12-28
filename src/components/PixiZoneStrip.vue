<template>
  <section
    ref="strip"
    class="pixi-zone-strip"
    :class="place?.direction ?? 'column'"
    :data-zone="zone.id"
    :data-player-id="player.id"
    :aria-label="title"
    :style="stripStyle"
    @wheel="scrollRow"
  >
    <button
      v-for="card in cards"
      :key="card.id"
      type="button"
      :data-card-id="card.id"
      :class="{ usable: card.playable || (highlight && (card.actionable || card.targetable)) }"
      :aria-label="shown(card) ? card.name : labels.zoneListHidden"
      @mouseenter="emit('hover', card)"
      @mouseleave="emit('leave')"
      @focus="emit('hover', card)"
      @blur="emit('leave')"
      @pointerdown="emit('press', card, $event)"
      @dragstart.prevent
      @click="emit('pick', card, $event)"
    >
      <PixiCardArt v-if="shown(card)" :src="card.imageUrl ? imageUrl(card.imageUrl) : ''" :name="card.name" :type-line="card.typeLine ?? card.raw?.typeLine ?? ''" />
      <img v-else :src="imageUrl(backUrl)" alt="" draggable="false">
    </button>
    <!-- Cards the scene only counts. -->
    <span v-if="uncounted" class="pixi-zone-strip-hidden" :title="labels.zoneListHidden">
      <img :src="imageUrl(backUrl)" alt="" draggable="false"><b>×{{ uncounted }}</b>
    </span>
  </section>
</template>

<script setup>
// One zone of the local player unrolled as its cards, at the place the table
// found for it (PixiBoardZones.mjs): overlapping, the newest one whole, scrolling
// when there are too many. The same component in a sandbox and in a match.
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import PixiCardArt from './PixiCardArt.vue';
import { pixiCardFaceShown } from '../helpers/PixiZoneLists.mjs';

const props = defineProps({
    player: { required: true, type: Object },
    zone: { required: true, type: Object },
    labels: { required: true, type: Object },
    // Its box and its cards' size and spacing; null before the table is measured.
    place: { default: null, type: Object },
    // Mark the cards that can be acted on (a match; in a sandbox they all can).
    highlight: { default: false, type: Boolean },
    backUrl: { default: '', type: String },
    imageUrl: { default: url => url, type: Function },
});
const emit = defineEmits(['hover', 'leave', 'pick', 'press']);

const strip = ref(null);
const shown = pixiCardFaceShown;
const cards = computed(() => props.zone.cards ?? []);
const uncounted = computed(() => Math.max(0, (Number(props.zone.count) || 0) - cards.value.length));
const title = computed(() => props.labels.zoneNames?.[props.zone.id] ?? props.zone.id);
const px = value => `${Math.round(value)}px`;
const stripStyle = computed(() => props.place && {
    '--card-height': px(props.place.cardHeight),
    '--card-width': px(props.place.cardWidth),
    '--step': px(props.place.step),
    height: px(props.place.height),
    left: px(props.place.x),
    top: px(props.place.y),
    width: px(props.place.width),
});

// A pile grows at its end: its newest card stays in view. A sideboard is read from its start.
const showNewest = () => nextTick(() => {
    if (!strip.value || props.zone.id === 'sideboard') return;
    strip.value.scrollTop = strip.value.scrollHeight;
    strip.value.scrollLeft = strip.value.scrollWidth;
});
onMounted(showNewest);
watch([() => cards.value.length, () => props.place?.height, () => props.place?.width], showNewest);

// A wheel has one direction: it scrolls a row too.
function scrollRow(event) {
    const element = strip.value;
    if (props.place?.direction !== 'row' || !event.deltaY || element.scrollWidth <= element.clientWidth) return;
    event.preventDefault();
    element.scrollLeft += event.deltaY;
}
</script>

<style scoped>
/* Over the canvas, under everything the seat, the dock and the phase track show. */
.pixi-zone-strip {
    position: absolute;
    z-index: 2;
    display: flex;
    overflow: auto;
    border-radius: 6px;
    scrollbar-width: none;
}

.pixi-zone-strip.column { flex-direction: column; overflow-x: hidden; }
.pixi-zone-strip.row { overflow-y: hidden; }

.pixi-zone-strip-hidden b { position: absolute; right: 4px; bottom: 2px; width: auto; height: auto; padding: 0 4px; border-radius: 6px; background: #12161b; color: #f4f1ea; font-size: 12px; }

.pixi-zone-strip > * {
    position: relative;
    flex: none;
    width: var(--card-width, 80px);
    height: var(--card-height, 112px);
    padding: 0;
    border: 0;
    border-radius: 4.75% / 3.4%;
    background: none;
    cursor: pointer;
}

/* A finger scrolls the zone along it, and drags a card out of it the other way. */
.pixi-zone-strip.column button { touch-action: pan-y; }
.pixi-zone-strip.row button { touch-action: pan-x; }
.pixi-zone-strip.column > * + * { margin-top: calc(var(--step, 17px) - var(--card-height, 112px)); }
.pixi-zone-strip.row > * + * { margin-left: calc(var(--step, 80px) - var(--card-width, 80px)); }

.pixi-zone-strip button > *,
.pixi-zone-strip-hidden img {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 65%), 0 2px 6px rgb(0 0 0 / 45%);
    pointer-events: none;
}

.pixi-zone-strip button:focus-visible { outline: none; }
.pixi-zone-strip button.usable::after {
    content: "";
    position: absolute;
    inset: 0;
    border: 2px solid #59b3ff;
    border-radius: inherit;
    pointer-events: none;
}
.pixi-zone-strip button:hover::after,
.pixi-zone-strip button:focus-visible::after {
    content: "";
    position: absolute;
    inset: 0;
    border: 2px solid #e0b85c;
    border-radius: inherit;
    pointer-events: none;
}
</style>
