<template>
  <div class="pixi-activity-host">
    <!-- Read once per wait: the seconds stay out of the live region, and so does a watched game, which changes hands all the time. -->
    <span class="pixi-activity-live" role="status" aria-live="polite">{{ shown && !watching ? text : '' }}</span>
    <Transition name="pixi-activity">
      <div
        v-if="shown"
        class="pixi-activity"
        :class="[`is-${said.kind}`, { 'is-watched': watching }]"
        :data-activity="said.kind"
        :data-player-id="said.playerId ?? undefined"
        :title="text"
        aria-hidden="true"
      >
        <i class="pixi-activity-dots"><b /><b /><b /></i>
        <!-- A long name gives way, never what it does. -->
        <span class="pixi-activity-text"><span>{{ parts[0] }}</span><span v-if="parts[1]" class="pixi-activity-name">{{ parts[1] }}</span><span v-if="parts[2]">{{ parts[2] }}</span></span>
        <span v-if="counting" class="pixi-activity-seconds">{{ labels.activity.seconds.replace('{seconds}', seconds) }}</span>
        <span
          v-if="behind"
          class="pixi-activity-behind"
          :title="labels.activity.behindTitle"
        >{{ labels.activity.behind.replace('{count}', behind) }}</span>
      </div>
    </Transition>
  </div>
</template>

<script setup>
/**
 * Who the table waits for (see helpers/PixiActivity.mjs), with the seconds
 * elapsed. It appears once the wait lasts, and floats: it moves nothing.
 * Watching, it never leaves its place while the game lasts.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PIXI_ACTIVITY_DELAY_MS, PIXI_WATCH_DELAY_MS, PIXI_WATCH_IDLE_MS, pixiActivityKey, pixiActivityNotice, pixiNameWithoutNickname } from '../helpers/PixiActivity.mjs';

const props = defineProps({
    activity: { default: null, type: Object },
    labels: { required: true, type: Object },
    scene: { default: null, type: Object },
    viewMode: { default: 'player', type: String },
});

const emit = defineEmits(['thinking']);

const watching = computed(() => props.viewMode !== 'player');
const notice = computed(() => pixiActivityNotice(props.activity, props.scene, props.viewMode));
const key = computed(() => (notice.value ? pixiActivityKey(props.activity) : ''));
const elapsed = ref(0);
/** Watching: the last wait that lasted, still named while quicker steps go by. */
const held = ref(null);
let startedAt = 0;
let timer = 0;
let settling = 0;
let idling = 0;

function tick() {
    elapsed.value = performance.now() - startedAt;
    // Wake at the next whole second: the first one shows the notice.
    timer = setTimeout(tick, Math.max(50, 1000 - (elapsed.value % 1000) + 5));
}
function stop() {
    clearTimeout(timer);
    timer = 0;
}
/** Names the current wait, or nobody when there is none. */
function name() {
    clearTimeout(settling);
    clearTimeout(idling);
    idling = 0;
    held.value = notice.value ? { ...notice.value, key: key.value } : null;
}
// The host reads the Engine again and again: only a new wait restarts the clock.
watch(key, value => {
    stop();
    elapsed.value = 0;
    if (!value) {
        name();
        return;
    }
    startedAt = performance.now() - Math.max(0, Number(props.activity.elapsedMs) || 0);
    tick();
    if (!watching.value) return;
    clearTimeout(settling);
    if (elapsed.value >= PIXI_WATCH_DELAY_MS) name();
    else {
        settling = setTimeout(name, PIXI_WATCH_DELAY_MS - elapsed.value);
        // Nothing named by then: only quick steps, so nobody is named.
        if (!idling) idling = setTimeout(() => { idling = 0; held.value = { kind: 'playing', name: '', playerId: null }; }, PIXI_WATCH_IDLE_MS);
    }
}, { flush: 'sync', immediate: true });
onBeforeUnmount(() => {
    stop();
    clearTimeout(settling);
    clearTimeout(idling);
});

const said = computed(() => (watching.value ? held.value : notice.value));
const counting = computed(() => !watching.value || (Boolean(held.value) && held.value.key === key.value && seconds.value > 0));
// One or two actions are the usual delay of a live view: not worth words that come and go.
const behind = computed(() => (watching.value && props.activity?.behind >= 3 ? props.activity.behind : 0));
const shown = computed(() => Boolean(notice.value && said.value) && (watching.value || elapsed.value >= PIXI_ACTIVITY_DELAY_MS));
const seconds = computed(() => Math.floor(elapsed.value / 1000));
/** The words before the name, the name, the words after it. */
const parts = computed(() => {
    if (!said.value) return [''];
    const other = said.value.forName ?? '';
    const words = props.labels.activity[said.value.kind]
        .replace('{other}', () => (watching.value ? pixiNameWithoutNickname(other) : other));
    const [before, after] = words.split('{name}');
    return after === undefined ? [before] : [before, watching.value ? pixiNameWithoutNickname(said.value.name) : said.value.name, after];
});
const text = computed(() => parts.value.join(''));
// The table lights this player's plate.
watch(() => (watching.value && shown.value ? said.value.playerId : null), id => emit('thinking', id), { immediate: true });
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
.pixi-activity-text > span:not(.pixi-activity-name) { flex: none; }
.pixi-activity-text { display: flex; min-width: 0; white-space: pre; }
.pixi-activity-name { overflow: hidden; min-width: 0; text-overflow: ellipsis; }
/* One width for the whole game: a new name or a new count moves nothing. */
.pixi-activity.is-watched { width: 28cqw; max-width: none; font-size: max(13px, 1.75cqh); font-weight: 600; }
.pixi-activity-behind { flex: none; margin-left: auto; color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
.is-playing .pixi-activity-dots { color: var(--muted); }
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
    .pixi-activity.is-watched { width: 66cqw; }
}
:global(.pixi-game-mobile-focus .pixi-activity) { top: calc(52cqh + 30px); }
:global(.pixi-portrait .pixi-activity),
:global(.pixi-directed.pixi-portrait .pixi-activity) { top: 48.5%; right: 8cqw; left: auto; max-width: 66cqw; }
:global(.pixi-portrait .pixi-activity.is-watched) { right: 17cqw; width: 66cqw; }
@keyframes pixi-activity-dot { 0%, 60%, 100% { opacity: .3; } 30% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
    .pixi-activity-dots b { animation: none; }
    .pixi-activity-enter-active, .pixi-activity-leave-active { transition: none; }
}
</style>
