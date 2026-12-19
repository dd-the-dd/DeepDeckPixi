<template>
  <span
    class="pixi-card-art"
    :class="{ 'is-loaded': loaded }"
    :style="color ? { '--art-seat': color } : null"
    role="img"
    :aria-label="name"
    data-test="card-art"
  >
    <span class="pixi-card-art__fallback" aria-hidden="true" data-test="card-fallback">
      <span class="pixi-card-art__bar">
        <strong>{{ name }}</strong>
        <em v-if="manaSymbols.length" class="pixi-card-art__mana">
          <i v-for="(symbol, index) in manaSymbols" :key="index">{{ symbol }}</i>
        </em>
      </span>
      <span class="pixi-card-art__window"><b>{{ monogram }}</b></span>
      <span class="pixi-card-art__type">{{ typeLine }}</span>
    </span>
    <img
      v-if="src && !failed"
      :key="src"
      class="pixi-card-art__img"
      :src="src"
      alt=""
      decoding="async"
      draggable="false"
      @load="loaded = true"
      @error="retryOnce"
    >
  </span>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

/**
 * A card image that is never an empty outline (critique 3, item 1). Until the
 * image has loaded, or when it fails, a designed fallback draws the card's
 * frame in the seat colour: name and mana cost, an art window with the card's
 * monogram, and the type line. The image then fades in over 160 ms. The
 * parent sizes the root (its width; the height follows the card ratio unless
 * the parent sets one). Used by the table's stack and cast columns and, via
 * BroadcastCardImage, by the broadcast hero shots.
 */
const props = defineProps({
    /** Image URL, already routed through the host cache. */
    src: { type: String, default: '' },
    name: { type: String, default: '' },
    typeLine: { type: String, default: '' },
    /** Oracle mana cost, `{2}{U}{U}`. */
    manaCost: { type: String, default: '' },
    /** Seat colour of the card's owner (any CSS colour), for the frame. */
    color: { type: String, default: null },
});

const loaded = ref(false);
const failed = ref(false);
let retried = false;
watch(() => props.src, () => {
    loaded.value = false;
    failed.value = false;
    retried = false;
});
// One more try after a short pause (a cold host cache can time out once);
// the designed fallback stays up meanwhile, and for good after a second failure.
function retryOnce(event) {
    const image = event?.target;
    const source = props.src;
    if (retried || !image) {
        failed.value = true;
        return;
    }
    retried = true;
    setTimeout(() => {
        if (props.src === source && image.isConnected) image.src = source;
    }, 1_000);
}

const manaSymbols = computed(() => [...String(props.manaCost ?? '').matchAll(/\{([^}]+)\}/g)]
    .map(match => match[1].replace('/', ''))
    .slice(0, 8));
const monogram = computed(() => String(props.name ?? '')
    .split(/[\s,-]+/)
    .filter(word => /^[\p{L}\p{N}]/u.test(word) && word.length > 2)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join('') || String(props.name ?? '').slice(0, 1).toUpperCase());
</script>

<style scoped>
.pixi-card-art {
    --art-seat: #ffe08a;
    position: relative;
    display: block;
    overflow: hidden;
    aspect-ratio: 63 / 88;
    container-type: inline-size;
    background: #161b22;
}
.pixi-card-art__fallback {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    gap: 3cqw;
    padding: 5cqw;
    border: 2.4cqw solid color-mix(in srgb, var(--art-seat) 55%, #1e242d);
    border-radius: inherit;
    background: linear-gradient(160deg, #1e242d 30%, color-mix(in srgb, var(--art-seat) 18%, #1e242d) 100%);
    color: #edeae3;
    font-family: Inter, "Segoe UI", system-ui, sans-serif;
    text-align: left;
}
.pixi-card-art__bar,
.pixi-card-art__type {
    display: flex;
    flex: none;
    align-items: center;
    gap: 3cqw;
    padding: 2.5cqw 4cqw;
    border-radius: 2.5cqw;
    background: rgb(8 10 13 / 55%);
    box-shadow: inset 0 0 0 .6cqw color-mix(in srgb, var(--art-seat) 40%, transparent);
}
.pixi-card-art__bar strong {
    flex: 1;
    min-width: 0;
    font-size: 9.5cqw;
    font-weight: 700;
    line-height: 1.12;
    overflow-wrap: anywhere;
}
.pixi-card-art__mana { display: flex; flex: none; gap: 1cqw; font-style: normal; }
.pixi-card-art__mana i {
    display: grid;
    place-items: center;
    width: 8cqw;
    height: 8cqw;
    border-radius: 50%;
    background: #d9d3c4;
    color: #111;
    font: 700 5.5cqw/1 Inter, "Segoe UI", system-ui, sans-serif;
    font-style: normal;
}
.pixi-card-art__window {
    position: relative;
    display: grid;
    flex: 1;
    place-items: center;
    min-height: 0;
    overflow: hidden;
    border-radius: 2cqw;
    background:
        radial-gradient(ellipse 80% 70% at 50% 35%, color-mix(in srgb, var(--art-seat) 38%, transparent), transparent 75%),
        #10141a;
}
.pixi-card-art__window b {
    color: color-mix(in srgb, var(--art-seat) 55%, #edeae3);
    font: 800 30cqw/1 "Barlow Condensed", Bahnschrift, "Arial Narrow", sans-serif;
    letter-spacing: -.02em;
    opacity: .5;
}
.pixi-card-art__window::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / 8%) 50%, transparent 65%);
    background-size: 250% 100%;
    animation: pixi-card-art-shimmer 1.4s linear infinite;
}
.pixi-card-art__type {
    min-height: 1.2em;
    color: #b9b4a9;
    font-size: 6.5cqw;
    line-height: 1.2;
}
.pixi-card-art__type:empty { visibility: hidden; }
.pixi-card-art__img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
    opacity: 0;
    transition: opacity 160ms cubic-bezier(.2, .8, .2, 1);
}
.is-loaded .pixi-card-art__img { opacity: 1; }
.is-loaded .pixi-card-art__fallback { visibility: hidden; }
.is-loaded .pixi-card-art__window::after { animation: none; }

@keyframes pixi-card-art-shimmer { from { background-position: 100% 0; } to { background-position: -150% 0; } }
@media (prefers-reduced-motion: reduce) {
    .pixi-card-art__window::after { animation: none; }
    .pixi-card-art__img { transition: none; }
}
</style>
