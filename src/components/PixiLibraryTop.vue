<template>
  <button
    type="button"
    class="pixi-library-top"
    :class="{ chosen, usable: highlight && (card.actionable || card.targetable) }"
    :aria-pressed="chosen || undefined"
    :data-card-id="card.id"
    :aria-label="`${labels.libraryTop} · ${card.name}`"
    :title="labels.libraryTop"
    @pointerenter="$event.pointerType !== 'touch' && emit('hover', card)"
    @pointerleave="$event.pointerType !== 'touch' && emit('leave')"
    @focus="$event.target.matches(':focus-visible') && emit('hover', card)"
    @blur="emit('leave')"
    @pointerdown="emit('press', card, $event)"
    @dragstart.prevent
    @click="emit('pick', card, $event)"
  >
    <PixiCardArt :src="card.imageUrl ? imageUrl(card.imageUrl) : ''" :name="card.name" :type-line="card.typeLine ?? card.raw?.typeLine ?? ''" />
    <b aria-hidden="true">{{ count }}</b>
  </button>
</template>

<script setup>
// The top card of a library the viewer may see, face up on its pile beside the
// seat: what the scene shows (pixiLibraryTopCard), the same in a match, a
// playtest and a watched table. It acts like any card: hovered it is read
// large, clicked it opens what can be done with it. A finger does not hover:
// its tap alone opens the large card, and the next one closes it.
import PixiCardArt from './PixiCardArt.vue';

defineProps({
    card: { required: true, type: Object },
    // Taken for the choice made on the table: the next click puts it back.
    chosen: { default: false, type: Boolean },
    count: { required: true, type: Number },
    labels: { required: true, type: Object },
    // Mark a card that can be played from there (a match).
    highlight: { default: false, type: Boolean },
    imageUrl: { default: url => url, type: Function },
});
const emit = defineEmits(['hover', 'leave', 'pick', 'press']);
</script>

<style scoped>
.pixi-library-top {
    --w: max(38px, 6.4cqh);
    position: relative;
    flex: none;
    width: var(--w);
    height: calc(var(--w) * 88 / 63);
    padding: 0;
    border: 0;
    border-radius: 4.75% / 3.4%;
    background: none;
    /* The pile below it. */
    box-shadow: 2px 2px 0 #3a2c1c, 4px 4px 0 #1d1710, 0 0 0 1px rgb(0 0 0 / 65%);
    cursor: pointer;
    touch-action: none;
}

.pixi-library-top > :first-child { display: block; width: 100%; height: 100%; border-radius: inherit; pointer-events: none; }
.pixi-library-top b { position: absolute; right: -4px; bottom: -4px; padding: 0 4px; border-radius: 6px; background: #12161b; color: #f4f1ea; font-size: 11px; line-height: 1.4; }
.pixi-library-top:hover,
.pixi-library-top:focus-visible { outline: 2px solid #e0b85c; outline-offset: 1px; }
.pixi-library-top.usable { outline: 2px solid #59b3ff; outline-offset: 1px; }
.pixi-library-top.chosen { outline: 3px solid #4ade80; outline-offset: 1px; }
</style>
