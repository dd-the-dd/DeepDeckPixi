<template>
  <div class="pixi-activity-host">
    <!-- Read once per wait: the seconds stay out of the live region. -->
    <span class="pixi-activity-live" role="status" aria-live="polite">{{ shown ? text : '' }}</span>
    <Transition name="pixi-activity">
      <div
        v-if="shown"
        class="pixi-activity"
        :class="`is-${notice.kind}`"
        :data-activity="notice.kind"
        :data-player-id="notice.playerId ?? undefined"
        :title="text"
        aria-hidden="true"
      >
        <i class="pixi-activity-dots"><b /><b /><b /></i>
        <span class="pixi-activity-text">{{ text }}</span>
        <span class="pixi-activity-seconds">{{ labels.activity.seconds.replace('{seconds}', seconds) }}</span>
      </div>
    </Transition>
  </div>
</template>

<script setup>
/**
 * Who the table waits for (see helpers/PixiActivity.mjs), with the seconds
 * elapsed. It appears once the wait lasts, and floats: it moves nothing.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PIXI_ACTIVITY_DELAY_MS, pixiActivityKey, pixiActivityNotice } from '../helpers/PixiActivity.mjs';

const props = defineProps({
    activity: { default: null, type: Object },
    labels: { required: true, type: Object },
    scene: { default: null, type: Object },
    viewMode: { default: 'player', type: String },
});

const notice = computed(() => pixiActivityNotice(props.activity, props.scene, props.viewMode));
const key = computed(() => (notice.value ? pixiActivityKey(props.activity) : ''));
const elapsed = ref(0);
let startedAt = 0;
let timer = 0;

function tick() {
    elapsed.value = performance.now() - startedAt;
    // Wake at the next whole second: the first one shows the notice.
    timer = setTimeout(tick, Math.max(50, 1000 - (elapsed.value % 1000) + 5));
}
function stop() {
    clearTimeout(timer);
    timer = 0;
}
// The host reads the Engine again and again: only a new wait restarts the clock.
watch(key, value => {
    stop();
    elapsed.value = 0;
    if (!value) return;
    startedAt = performance.now() - Math.max(0, Number(props.activity.elapsedMs) || 0);
    tick();
}, { flush: 'sync', immediate: true });
onBeforeUnmount(stop);

const shown = computed(() => Boolean(notice.value) && elapsed.value >= PIXI_ACTIVITY_DELAY_MS);
const seconds = computed(() => Math.floor(elapsed.value / 1000));
const text = computed(() => (notice.value
    ? props.labels.activity[notice.value.kind].replace('{name}', () => notice.value.name)
    : ''));
</script>

<style scoped>
.pixi-activity-host { display: contents; }
.pixi-activity-live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}
/* Between the two boards, at their left end: the prompt keeps the centre, the stack the right. */
.pixi-activity {
    position: absolute;
    z-index: 6;
    top: 48.5%;
    left: 17cqw;
    display: flex;
    align-items: center;
    gap: .8cqh;
    box-sizing: border-box;
    max-width: 24cqw;
    padding: .5cqh 1.4cqh;
    border: 1px solid var(--line);
    border-radius: 2cqh;
    background: var(--panel);
    color: var(--ink);
    font-size: max(12px, 1.55cqh);
    line-height: 1.4;
    white-space: nowrap;
    pointer-events: none;
    transform: translateY(-50%);
}
.pixi-activity-text { overflow: hidden; min-width: 0; text-overflow: ellipsis; }
.pixi-activity-seconds { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
.pixi-activity-dots { display: flex; flex: none; gap: 3px; color: #4aa8ff; }
.is-computing .pixi-activity-dots { color: var(--gold); }
.is-waiting .pixi-activity-dots { color: var(--muted); }
.pixi-activity-dots b {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentcolor;
    animation: pixi-activity-dot 1.2s ease-in-out infinite;
}
.pixi-activity-dots b:nth-child(2) { animation-delay: .2s; }
.pixi-activity-dots b:nth-child(3) { animation-delay: .4s; }
.pixi-activity-enter-active, .pixi-activity-leave-active { transition: opacity .2s ease; }
.pixi-activity-enter-from, .pixi-activity-leave-to { opacity: 0; }
/* A directed duel leaves the bottom band free: its boards sit higher. */
:global(.pixi-directed.pixi-spectator-duel .pixi-activity) { top: 40.3%; left: 18.5cqw; }
/* Narrow or portrait: the name needs the width, so the notice takes the line under the prompt. */
@container (max-width: 700px) {
    .pixi-activity { top: calc(48.5% + 30px); right: 8cqw; left: auto; max-width: 66cqw; }
}
:global(.pixi-game-mobile-focus .pixi-activity) { top: calc(52cqh + 30px); }
:global(.pixi-portrait .pixi-activity),
:global(.pixi-directed.pixi-portrait .pixi-activity) { top: 48.5%; right: 8cqw; left: auto; max-width: 66cqw; }
@keyframes pixi-activity-dot { 0%, 60%, 100% { opacity: .3; } 30% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
    .pixi-activity-dots b { animation: none; }
    .pixi-activity-enter-active, .pixi-activity-leave-active { transition: none; }
}
</style>
