<template>
  <ol
    class="dd-bc bc-line"
    :class="{ 'is-sliced': cutIndex >= 0, 'has-art': art, 'has-names': names, 'is-animated': animate }"
    :style="{ '--seat': color }"
    data-test="plan-line"
  >
    <li
      v-for="(piece, index) in pieces"
      :key="`${index}:${piece.name}`"
      class="bc-line__node"
      :class="[`is-${piece.state || 'missing'}`, {
        'is-after-cut': cutIndex >= 0 && index > cutIndex,
        'is-link-lit': index > 0 && lit(index - 1) && lit(index),
      }]"
      :title="piece.stateLabel ? `${piece.name} · ${piece.stateLabel}` : piece.name"
      :data-state="piece.state || 'missing'"
      data-test="plan-node"
    >
      <span class="bc-line__dot" :class="{ 'dd-bc-art': art }" :style="art ? artStyle(piece.imageUrl) : null">
        <span v-if="piece.state === 'cut'" class="bc-line__slash" aria-hidden="true" />
      </span>
      <span v-if="names" class="bc-line__name">{{ piece.name }}</span>
    </li>
  </ol>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

/**
 * "The line": a deck's winning plan drawn as nodes on a line. Found pieces
 * light up in the seat colour; an answer slices the line at the cut piece and
 * the rest of the line drops and greys out. Used by the plan tracker, the
 * intro cards and the line-cut stinger.
 */
const props = defineProps({
    /** `{ name, imageUrl?, state: 'have' | 'missing' | 'cut' | 'preview', stateLabel? }` in plan order. */
    pieces: { type: Array, default: () => [] },
    color: { type: String, default: '#ffe08a' },
    /** Draw each node as the card's art. */
    art: { type: Boolean, default: false },
    /** Card names under the nodes. */
    names: { type: Boolean, default: false },
    animate: { type: Boolean, default: true },
});

const cutIndex = computed(() => props.pieces.findIndex(piece => piece?.state === 'cut'));

function lit(index) {
    return props.pieces[index]?.state === 'have' && !(cutIndex.value >= 0 && index > cutIndex.value);
}

function artStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-line {
    --node: calc(16 * var(--bc-px, 1px));
    --track: max(2px, calc(2 * var(--bc-px, 1px)));
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
}
.bc-line.has-art { --node: calc(44 * var(--bc-px, 1px)); }
.bc-line__node {
    position: relative;
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: center;
    gap: calc(6 * var(--bc-px, 1px));
    min-width: 0;
    transition: transform var(--bc-dur-base) var(--bc-ease-out) 280ms, filter var(--bc-dur-base) 280ms, opacity var(--bc-dur-base) 280ms;
}
/* The link from the previous node. */
.bc-line__node + .bc-line__node::before {
    content: "";
    position: absolute;
    top: calc(var(--node) / 2 - var(--track) / 2);
    right: 50%;
    left: -50%;
    height: var(--track);
    background: rgba(255, 255, 255, 0.16);
}
.bc-line__node.is-link-lit::before { background: var(--seat); box-shadow: 0 0 8px color-mix(in srgb, var(--seat) 60%, transparent); }
.bc-line__dot {
    position: relative;
    z-index: 1;
    width: var(--node);
    height: var(--node);
    border-radius: 50%;
    background-color: var(--bc-bg);
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.28);
}
.bc-line.has-art .bc-line__dot { opacity: 0.45; filter: grayscale(1); }
.is-have > .bc-line__dot {
    background-color: var(--seat);
    box-shadow: 0 0 0 2px var(--seat), 0 0 16px color-mix(in srgb, var(--seat) 55%, transparent);
}
.bc-line.has-art .is-have > .bc-line__dot { opacity: 1; filter: none; }
.is-cut > .bc-line__dot { box-shadow: 0 0 0 2px var(--bc-danger); }
.bc-line.has-art .is-cut > .bc-line__dot { opacity: 0.8; }
/* Preview (introductions): the plan before the game, nothing found or cut yet. */
.is-preview > .bc-line__dot { box-shadow: 0 0 0 2px color-mix(in srgb, var(--seat) 70%, transparent); }
.bc-line.has-art .is-preview > .bc-line__dot { opacity: 1; filter: none; }
.is-preview + .is-preview::before { background: color-mix(in srgb, var(--seat) 45%, transparent); }
.bc-line__slash {
    position: absolute;
    top: -35%;
    left: 50%;
    width: 2px;
    height: 170%;
    background: var(--bc-danger-strong);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.85), 0 0 10px var(--bc-danger);
    transform: translateX(-50%) rotate(35deg);
    transform-origin: center;
}
.bc-line.is-animated .bc-line__slash { animation: bc-slice 280ms var(--bc-ease-out) both; }
.bc-line__node.is-after-cut { transform: translateY(6px); filter: grayscale(1) brightness(0.75); opacity: 0.7; }
.bc-line__node.is-after-cut::before, .is-cut + .bc-line__node::before { background: rgba(255, 255, 255, 0.12); box-shadow: none; }
.bc-line__name {
    max-width: 100%;
    overflow: hidden;
    color: var(--bc-ink-2);
    font-size: var(--bc-fs-micro);
    line-height: 1.2;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.is-cut .bc-line__name { color: var(--bc-danger); text-decoration: line-through; }

@keyframes bc-slice { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
</style>
