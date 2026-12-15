<template>
  <aside
    class="dd-bc dd-bc-scale bc-lower"
    :class="{ 'is-portrait': format === '9:16', 'has-seat': !!color }"
    :style="color ? { '--seat': color } : null"
    data-test="lower-third"
  >
    <div class="bc-lower__tag dd-bc-tag">
      <span v-if="glyph" class="bc-lower__glyph" aria-hidden="true">{{ glyph }}</span>
      <span>{{ tag }}</span>
    </div>
    <div class="bc-lower__text">
      <strong v-if="parts.lead">{{ parts.lead }}</strong>
      <span v-if="parts.rest">{{ parts.rest }}</span>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';

const props = defineProps({
    tag: { type: String, default: '' },
    text: { type: String, default: '' },
    /** Seat colour of the player the line is about, or null for a neutral (key) tag. */
    color: { type: String, default: null },
    /** Seat glyph shown with the seat colour (◆ ● ▲ ■). */
    glyph: { type: String, default: '' },
    format: { type: String, default: '16:9' },
});

/** The first sentence reads in bold, the rest as plain text. */
const parts = computed(() => {
    const match = /^(.+?[.!?:])\s+(\S.*)$/su.exec(props.text.trim());
    return match ? { lead: match[1], rest: match[2] } : { lead: props.text.trim(), rest: '' };
});
</script>

<style scoped>
.bc-lower {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: calc(1000 * var(--bc-px));
}
.bc-lower__tag {
    position: relative;
    z-index: 1;
    gap: 0.4em;
    margin-left: calc(20 * var(--bc-px));
    margin-bottom: calc(-6 * var(--bc-px));
    padding-top: 0.25em;
    padding-bottom: 0.25em;
    font-size: var(--bc-fs-small);
}
.bc-lower.has-seat .bc-lower__tag { background: var(--seat); }
.bc-lower__glyph { font-size: 0.9em; }
.bc-lower__text {
    padding: calc(16 * var(--bc-px)) calc(24 * var(--bc-px)) calc(14 * var(--bc-px));
    border: 1px solid var(--bc-line);
    border-left: calc(6 * var(--bc-px)) solid var(--bc-key);
    border-radius: var(--bc-r-lg);
    background: var(--bc-surface);
    box-shadow: var(--bc-shadow-3);
    font-size: calc(28 * var(--bc-px));
    line-height: 1.25;
    text-wrap: pretty;
}
.bc-lower.has-seat .bc-lower__text { border-left-color: var(--seat); }
.bc-lower__text strong { color: var(--bc-ink); font-weight: 700; margin-right: 0.3em; }
.bc-lower__text span { color: var(--bc-ink-2); }
.is-portrait { max-width: none; }
</style>
