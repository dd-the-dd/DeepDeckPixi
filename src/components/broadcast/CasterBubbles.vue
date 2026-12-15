<template>
  <div class="dd-bc dd-bc-scale bc-casters" :class="{ 'is-portrait': format === '9:16' }" data-test="casters">
    <TransitionGroup name="bc-caster">
      <div
        v-for="(line, index) in shown"
        :key="`${line.role}:${line.text}`"
        class="bc-caster"
        :class="`is-${line.role}`"
        :style="{ '--delay': `${index * stagger}s` }"
        data-test="caster-line"
      >
        <span class="bc-caster__avatar" aria-hidden="true">{{ line.initials }}</span>
        <span class="bc-caster__body">
          <span class="bc-caster__who dd-bc-micro">{{ line.name }} <small>· {{ line.title }}</small></span>
          <span class="bc-caster__text">{{ line.text }}</span>
        </span>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import { broadcastLabels, initials } from './broadcastModel.mjs';

const props = defineProps({
    /** Caster cues `{ role: 'playByPlay' | 'color', text }`; the newest line of each role is shown. */
    lines: { type: Array, default: () => [] },
    /** Seconds between the play-by-play line and the colour line. */
    stagger: { type: Number, default: 0.9 },
    /** Lines shown at most; with 1 only the newest line (9:16 caption band). */
    limit: { type: Number, default: 2 },
    format: { type: String, default: '16:9' },
    labels: { type: Object, default: null },
});

const t = computed(() => broadcastLabels(props.labels));

const roles = computed(() => {
    if (props.limit >= 2) return ['playByPlay', 'color'];
    const newest = [...props.lines].reverse().find(entry => ['playByPlay', 'color'].includes(entry?.role) && entry.text);
    return newest ? [newest.role] : [];
});

const shown = computed(() => roles.value.map(role => {
    const line = [...props.lines].reverse().find(entry => entry?.role === role && entry.text);
    if (!line) return null;
    const name = role === 'playByPlay' ? t.value.casterPlayByPlayName : t.value.casterColorName;
    return {
        initials: initials(name),
        name,
        role,
        text: line.text,
        title: role === 'playByPlay' ? t.value.casterPlayByPlay : t.value.casterColor,
    };
}).filter(Boolean));
</script>

<style scoped>
.bc-casters { display: flex; flex-direction: column; gap: calc(10 * var(--bc-px)); width: calc(540 * var(--bc-px)); }
.bc-caster {
    --accent: var(--bc-info);
    display: flex;
    gap: calc(14 * var(--bc-px));
    align-items: flex-start;
    padding: calc(10 * var(--bc-px)) calc(18 * var(--bc-px)) calc(12 * var(--bc-px)) calc(12 * var(--bc-px));
    border: 1px solid var(--bc-line);
    border-left: calc(4 * var(--bc-px)) solid var(--accent);
    border-radius: var(--bc-r-lg);
    background: var(--bc-surface);
    box-shadow: var(--bc-shadow-3);
    animation: dd-bc-slide-right var(--bc-dur-base) var(--bc-ease-out) both;
    animation-delay: var(--delay);
}
.bc-caster.is-color { --accent: var(--bc-caster-color); }
.bc-caster__avatar {
    flex: none;
    display: grid;
    place-items: center;
    width: calc(40 * var(--bc-px));
    height: calc(40 * var(--bc-px));
    border-radius: 50%;
    background: var(--accent);
    color: var(--bc-on-fill);
    font-family: var(--bc-font-display);
    font-size: var(--bc-fs-small);
    font-weight: 800;
}
.bc-caster__body { display: flex; flex-direction: column; gap: calc(4 * var(--bc-px)); min-width: 0; }
.bc-caster__who { color: var(--accent); }
.bc-caster__who small { color: var(--bc-muted); font-size: 1em; }
.bc-caster__text { color: var(--bc-ink); font-size: calc(28 * var(--bc-px)); line-height: 1.2; text-wrap: pretty; }
.is-portrait { width: 100%; }
.bc-caster-leave-active { transition: opacity 200ms var(--bc-ease-in); }
.bc-caster-leave-to { opacity: 0; }
</style>
