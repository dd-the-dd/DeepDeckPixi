<template>
  <div
    class="dd-bc-card bc-card-image"
    :class="{ 'is-loaded': loaded }"
    :style="color ? { '--card-seat': color } : null"
    role="img"
    :aria-label="name"
    data-test="card-image"
  >
    <div class="bc-card-image__fallback" aria-hidden="true" data-test="card-fallback">
      <strong>{{ name }}</strong>
      <span v-if="typeLine">{{ typeLine }}</span>
    </div>
    <img
      v-if="src && !failed"
      :key="src"
      class="bc-card-image__img"
      :src="src"
      alt=""
      decoding="async"
      draggable="false"
      @load="loaded = true"
      @error="failed = true"
    >
    <slot />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import './broadcast.css';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

/**
 * A full card for the hero shots. Until the image has loaded (or when it
 * fails) a designed fallback shows the card name and type line on a
 * seat-tinted gradient; the image then fades in over 160 ms. Never an empty
 * frame (critique 2, item 6).
 */
const props = defineProps({
    name: { type: String, default: '' },
    typeLine: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    /** Seat colour of the card's owner, for the fallback gradient. */
    color: { type: String, default: null },
});

const loaded = ref(false);
const failed = ref(false);
const src = computed(() => pixiImageUrl(props.imageUrl));

watch(src, () => {
    loaded.value = false;
    failed.value = false;
});
</script>

<style scoped>
.bc-card-image { --card-seat: var(--bc-key); }
.bc-card-image__fallback {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    gap: calc(6 * var(--bc-px, 1px));
    padding: 9% 8%;
    background:
        linear-gradient(160deg, var(--bc-surface-2) 30%, color-mix(in srgb, var(--card-seat) 18%, var(--bc-surface-2)) 100%);
    box-shadow: inset 0 0 0 calc(5 * var(--bc-px, 1px)) rgba(0, 0, 0, 0.35);
    overflow: hidden;
}
.bc-card-image__fallback strong {
    color: var(--bc-ink);
    font-size: calc(20 * var(--bc-px, 1px));
    font-weight: 700;
    line-height: 1.15;
    overflow-wrap: anywhere;
}
.bc-card-image__fallback span {
    color: var(--bc-ink-2);
    font-size: calc(14 * var(--bc-px, 1px));
    line-height: 1.2;
}
.bc-card-image__fallback::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, 0.06) 50%, transparent 65%);
    background-size: 250% 100%;
    animation: bc-shimmer 1.4s linear infinite;
}
.is-loaded .bc-card-image__fallback::after { animation: none; }
.bc-card-image__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
    opacity: 0;
    transition: opacity 160ms var(--bc-ease-out);
}
.is-loaded .bc-card-image__img { opacity: 1; }

@keyframes bc-shimmer { from { background-position: 100% 0; } to { background-position: -150% 0; } }
</style>
