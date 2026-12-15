<template>
  <div class="dd-bc-card bc-card-image" data-test="card-image">
    <PixiCardArt
      class="bc-card-image__art"
      :src="src"
      :name="name"
      :type-line="typeLine"
      :mana-cost="manaCost"
      :color="color"
    />
    <slot />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import PixiCardArt from '../PixiCardArt.vue';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

/**
 * A full card for the hero shots: the image through the host cache, with the
 * designed fallback of PixiCardArt (name, mana cost, art window, type line in
 * the seat colour) until it loads. Never an empty frame (critiques 2 and 3).
 */
const props = defineProps({
    name: { type: String, default: '' },
    typeLine: { type: String, default: '' },
    manaCost: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    /** Seat colour of the card's owner, for the fallback frame. */
    color: { type: String, default: null },
});

const src = computed(() => pixiImageUrl(props.imageUrl));
</script>

<style scoped>
.bc-card-image__art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    aspect-ratio: auto;
    border-radius: inherit;
}
</style>
