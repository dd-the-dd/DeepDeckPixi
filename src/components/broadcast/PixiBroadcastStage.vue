<template>
  <div
    class="pixi-broadcast-stage"
    :class="{ 'is-directed': directed, 'is-portrait': portrait }"
    :data-frame="displayFrame"
  >
    <!-- 9:16: a centred, letterboxed portrait frame inside the host. -->
    <div class="pixi-broadcast-stage__frame">
      <div class="pixi-broadcast-stage__table">
        <PixiGame
          ref="game"
          v-bind="$attrs"
          :scene="tableScene"
          :match-context="matchContext"
          :labels="labels"
          :format="resolved.format"
          :directed="directed"
          :camera="cameraShot"
          :history="history"
          @broadcast-cue="forwardCue"
        />
      </div>
      <div
        v-if="directed && resolved.momentum && scorebug"
        class="pixi-broadcast-stage__scorebug"
        role="status"
      >
        {{ scorebug }}
      </div>
      <BroadcastLayer
        v-if="directed"
        v-model:decklist-player-id="decklistPlayerId"
        class="pixi-broadcast-stage__overlay"
        :cues="activeCues"
        :match-context="matchContext"
        :settings="resolved"
        :players="overlayPlayers"
        :labels="labels"
        :analysis="analysis"
      />
    </div>
  </div>
</template>

<script setup>
/**
 * The broadcast stage: the table plus the director (contract 3) and its
 * overlays. The same component serves replays and live games:
 * - replay: the host passes every frame as `scenes` and drives `frameIndex`;
 *   the director sees the whole game. The table shows the host's `scene`
 *   when given (it may carry more than the director's frames), else
 *   `scenes[frameIndex]`.
 * - live: the host passes each new `scene`; when the settings direct anything,
 *   the stage shows the game `bufferFrames` behind the newest frame (like a TV
 *   delay) so the director can anticipate, and advances on its own clock.
 * With the spectator preset (no direction) the stage is the plain table.
 *
 * Events: `broadcast-cue` (sound and tension cues, contract 4),
 * `update:playbackRate` (the director's time-lapse rate for the shown frame)
 * and `hold` (milliseconds the host should hold the frame for a full-screen
 * shot: cold open, intro).
 */
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from 'vue';
import PixiGame from '../PixiGamePrototype.vue';
import BroadcastLayer from './BroadcastLayer.vue';
import { preloadBroadcastImages } from './broadcastImages.mjs';
import { createBroadcastDirector } from '../../helpers/broadcast/director.mjs';
import { resolveBroadcastSettings } from '../../helpers/broadcast/presets.mjs';
import { pixiSeatColors, pixiSpectatorSeats } from '../../helpers/PixiTableModes.mjs';
import { CAMERA_LIMITS, pixiCameraShot } from '../../helpers/broadcast/camera.mjs';

defineOptions({ inheritAttrs: false });

const props = defineProps({
    /** Replay: every frame as a table scene, in order. */
    scenes: { type: Array, default: null },
    /** Replay: the frame the host shows. */
    frameIndex: { type: Number, default: 0 },
    /** Live: the newest scene (each frame a new object). Replay: the shown frame's scene, optional. */
    scene: { type: Object, default: null },
    /** Live: false pauses the stage's own clock. */
    playing: { type: Boolean, default: true },
    matchContext: { type: Object, default: null },
    /** A preset name, a settings object or `{ preset, ...overrides }`. */
    settings: { type: [String, Object], default: 'spectator' },
    labels: { type: Object, default: () => ({}) },
    /** Live delay in frames; default from the settings (bufferMs / frameMs). */
    bufferFrames: { type: Number, default: null },
});
const emit = defineEmits(['broadcast-cue', 'hold', 'update:playbackRate']);

/** How long a cue stays on screen when the director gives no duration. */
const DEFAULT_CUE_MS = Object.freeze({
    caster: 4500, coldOpen: 2500, focus: 2400, intro: 7000, lowerThird: 4000, outro: Infinity, stinger: 900,
});
const SIGNAL_KINDS = new Set(['sound', 'tension']);
const SHOT_KINDS = new Set(['coldOpen', 'intro']);

const replay = computed(() => Array.isArray(props.scenes));
const resolved = computed(() => resolveBroadcastSettings(props.settings));
const portrait = computed(() => resolved.value.format === '9:16');
const directed = computed(() => {
    const value = resolved.value;
    return ['coldOpen', 'intro', 'casters', 'lowerThirds', 'stingers', 'timelapse', 'outro', 'music']
        .some(key => value[key]);
});

const director = shallowRef(null);
const liveScenes = shallowRef([]);
const liveFrame = ref(0);
const activeCues = ref([]);
const camera = ref(null);
const game = ref(null);
const decklistPlayerId = ref(null);
const analysis = shallowRef(null);
let cueSerial = 0;
let lastFrame = -1;
let clock = null;
let holdUntil = 0;

/**
 * Start loading the images the opening and highlights show (deck tops,
 * early frames, the cold open and highlight frames, the card of the match)
 * while the intro plays; the overlays show a designed fallback meanwhile.
 */
function warmImages() {
    if (!directed.value || props.matchContext?.status !== 'ready') return;
    const frames = replay.value ? toRaw(props.scenes) ?? [] : liveScenes.value;
    const marked = (analysis.value?.highlights ?? []).map(item => item.frame);
    if (Number.isInteger(analysis.value?.coldOpenFrame)) marked.push(analysis.value.coldOpenFrame);
    preloadBroadcastImages(props.matchContext, frames, { extraFrames: [...new Set(marked)].slice(0, 24) });
}

function buildDirector() {
    const next = createBroadcastDirector({
        bufferFrames: props.bufferFrames ?? undefined,
        context: props.matchContext?.status === 'ready' ? props.matchContext : null,
        labels: props.labels,
        mode: replay.value ? 'replay' : 'live',
        settings: resolved.value,
    });
    if (replay.value) next.setScenes(toRaw(props.scenes).map(scene => toRaw(scene)));
    else for (const scene of liveScenes.value) next.pushScene(scene);
    director.value = next;
    analysis.value = replay.value ? next.analysis() : null;
    warmImages();
    activeCues.value = [];
    lastFrame = -1;
}

/** A new director (late match context, new settings or frames): in replay,
 *  play the shown frame again so its cold open, intro and hold are not lost. */
function rebuild() {
    buildDirector();
    if (replay.value) playFrame(displayFrame.value);
}
watch(() => [props.matchContext, resolved.value, props.labels, props.bufferFrames, replay.value], rebuild);
watch(() => props.scenes, () => { if (replay.value) rebuild(); });
watch(() => props.scene, value => {
    const scene = toRaw(value);
    if (replay.value || !scene || scene === liveScenes.value.at(-1)) return;
    liveScenes.value = [...liveScenes.value, scene];
    director.value?.pushScene(scene);
    if (!directed.value) liveFrame.value = liveScenes.value.length - 1;
}, { immediate: true });
buildDirector();

/** The frame on screen: the host's in replay, the delayed clock live. */
const displayFrame = computed(() => {
    if (replay.value) return Math.max(0, Math.min(props.frameIndex, (props.scenes?.length ?? 1) - 1));
    return Math.max(0, Math.min(liveFrame.value, liveScenes.value.length - 1));
});
const displayScene = computed(() => {
    // Replay: the host's own rich scene when it passes one (the `scenes` it
    // gives the director may be lighter); otherwise the frame itself.
    if (replay.value) return props.scene ?? props.scenes?.[displayFrame.value] ?? null;
    return liveScenes.value[displayFrame.value] ?? props.scene ?? null;
});

/** Overlay players, with the table's own seat colours (seat a = the local
 *  player, else the first), so a deck keeps one colour on the table and in
 *  every overlay. */
/** The director's momentum for the shown frame, once the frame is decided. */
const momentum = computed(() => {
    if (!director.value || displayFrame.value > director.value.readyFrame()) return null;
    return director.value.momentumAt(displayFrame.value);
});

/**
 * The table's scene: when directed, its win bar shows the director's
 * momentum for seat a unless the host gave its own evaluation; at game over
 * the result (100/0) always wins.
 */
const tableScene = computed(() => {
    const scene = displayScene.value;
    const bar = momentum.value;
    if (!scene || !directed.value || !bar?.byPlayer) return scene;
    const hostValue = Number(scene.evaluation);
    const hostGave = scene.evaluation !== null && scene.evaluation !== undefined && Number.isFinite(hostValue);
    if (hostGave && !bar.final) return scene;
    const { a } = pixiSpectatorSeats(scene.players ?? []);
    const share = a ? bar.byPlayer[a.id] : undefined;
    if (!Number.isFinite(share)) return scene;
    return { ...scene, evaluation: share, evaluationSource: bar.final ? 'result' : (scene.evaluationSource ?? 'estimate') };
});

const overlayPlayers = computed(() => {
    const players = displayScene.value?.players ?? [];
    const seats = pixiSeatColors(players);
    return players.map(player => ({
        color: player.color ?? seats.get(player.id)?.color,
        glyph: seats.get(player.id)?.glyph,
        id: player.id,
        life: player.life,
        name: player.name,
    }));
});

const scorebug = computed(() => momentum.value?.text ?? '');

function cueDuration(cue) {
    return Number.isFinite(cue.durationMs) ? cue.durationMs : DEFAULT_CUE_MS[cue.kind] ?? 3000;
}

function prune(now = Date.now()) {
    const kept = activeCues.value.filter(entry => entry.expiresAt > now);
    if (kept.length !== activeCues.value.length) activeCues.value = kept;
}

/**
 * The camera zooms the board only (the table's canvas), aimed at the focus
 * card: see pixiCameraShot. A player focus without a card frames that
 * player's board at the minimum zoom. No zoom in 9:16 yet.
 */
function focusCamera(cue, now) {
    if (resolved.value.format === '9:16') return;
    const table = game.value;
    const bounds = cue.cardId ? table?.getCardBounds?.(cue.cardId) : null;
    let shot = pixiCameraShot(bounds);
    if (!shot) {
        const element = table?.$el;
        const width = element?.clientWidth ?? 0;
        const height = element?.clientHeight ?? 0;
        if (!width || !height) return;
        const players = displayScene.value?.players ?? [];
        let playerId = cue.playerId ?? null;
        if (!playerId && cue.cardId) {
            // The card's controller: on the stack, on a battlefield or in a hand.
            const stacked = (displayScene.value?.stack ?? []).find(item => item.id === cue.cardId || item.card?.id === cue.cardId);
            playerId = stacked?.controllerId ?? players.find(player => [...(player.battlefield ?? []), ...(player.hand ?? [])]
                .some(card => card.id === cue.cardId))?.id ?? null;
        }
        const { a } = pixiSpectatorSeats(players);
        const bottom = !playerId || (a && playerId === a.id);
        // Frame that player's half of the table, which ends above the overlay
        // band (200 px at 1080p), at the minimum zoom.
        const inset = Math.round(height * 200 / 1080);
        const half = (height - inset) / 2;
        shot = pixiCameraShot({
            height: half,
            insets: { bottom: inset },
            viewport: { height, width },
            width: width * 0.6,
            x: width * 0.2,
            y: bottom ? half : 0,
        });
        if (shot) shot.zoom = CAMERA_LIMITS.min;
    }
    camera.value = { ...shot, until: now + cueDuration(cue) };
}

function playFrame(frame) {
    const current = director.value;
    if (!current || frame > current.readyFrame()) return;
    const now = Date.now();
    if (frame < lastFrame) activeCues.value = [];
    if (frame !== lastFrame + 1 && frame > lastFrame) {
        // A seek forward: only the target frame's cues, no replay of skipped ones.
        activeCues.value = [];
    }
    lastFrame = frame;
    prune(now);
    const added = [];
    for (const cue of current.cuesAt(frame)) {
        if (SIGNAL_KINDS.has(cue.kind)) {
            emit('broadcast-cue', cue);
            continue;
        }
        if (cue.kind === 'focus') {
            focusCamera(cue, now);
            continue;
        }
        if (SHOT_KINDS.has(cue.kind)) {
            const ms = cueDuration(cue);
            holdUntil = Math.max(holdUntil, now + ms);
            emit('hold', ms);
        }
        cueSerial += 1;
        added.push({ ...cue, expiresAt: now + cueDuration(cue), id: cue.id ?? `cue-${cueSerial}` });
    }
    if (added.length) activeCues.value = [...activeCues.value, ...added];
    emit('update:playbackRate', current.playbackRateAt(frame));
}

watch(displayFrame, frame => playFrame(frame), { immediate: true });

// Replays without direction show the story rail: it rebuilds from the
// frames up to the shown one after a seek.
const history = computed(() => (replay.value && !directed.value
    ? props.scenes.slice(0, displayFrame.value + 1)
    : null));

const cameraShot = computed(() => {
    const shot = camera.value;
    if (!shot || !directed.value) return null;
    return { x: shot.x, y: shot.y, zoom: shot.zoom };
});

/** Live clock: advance the delayed frame; also expires cues and camera moves. */
function tick() {
    const now = Date.now();
    prune(now);
    if (camera.value && camera.value.until <= now) camera.value = null;
    if (replay.value || !directed.value || !props.playing || now < holdUntil) return;
    const current = director.value;
    if (!current || liveFrame.value >= current.readyFrame()) return;
    const rate = current.playbackRateAt(liveFrame.value) || 1;
    const due = (current.settings.frameMs ?? 900) / rate;
    if (!tick.last || now - tick.last >= due) {
        tick.last = now;
        liveFrame.value += 1;
    }
}
clock = setInterval(tick, 100);
onBeforeUnmount(() => clearInterval(clock));

function forwardCue(cue) {
    emit('broadcast-cue', cue);
}

defineExpose({ director, displayFrame });
</script>

<style scoped>
.pixi-broadcast-stage {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
}
.pixi-broadcast-stage__frame {
    position: absolute;
    inset: 0;
    overflow: hidden;
}
/* A Short: the largest 9:16 box the host allows, centred on black bars,
   whatever shape the host gives the stage. The table inside sees a portrait
   host and lays itself out in bands. */
.pixi-broadcast-stage.is-portrait {
    display: grid;
    place-items: center;
    background: #000;
    container-type: size;
}
.pixi-broadcast-stage.is-portrait .pixi-broadcast-stage__frame {
    position: relative;
    inset: auto;
    width: min(100cqw, calc(100cqh * 9 / 16));
    aspect-ratio: 9 / 16;
}
.pixi-broadcast-stage__table {
    position: absolute;
    inset: 0;
}
.pixi-broadcast-stage__overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.pixi-broadcast-stage__overlay :deep(button),
.pixi-broadcast-stage__overlay :deep([role="dialog"]) {
    pointer-events: auto;
}
.pixi-broadcast-stage__scorebug {
    position: absolute;
    /* Below the table's turn pill and win bar. */
    top: 168px;
    left: 50%;
    transform: translateX(-50%);
    max-width: min(70%, 720px);
    padding: 6px 16px;
    border-radius: 999px;
    background: rgba(8, 10, 13, .9);
    border: 1px solid rgba(255, 255, 255, .12);
    color: #ebe7dd;
    font: 600 15px/1.3 Inter, "Segoe UI", system-ui, sans-serif;
    text-align: center;
    pointer-events: none;
    z-index: 5;
}
/* Portrait: one line under the table's scorebug row (150 px of 1920),
   clear of the right 180 px; sizes follow the frame. */
.is-portrait .pixi-broadcast-stage__frame { container-type: size; }
.is-portrait .pixi-broadcast-stage__scorebug {
    top: 7.9%;
    right: 16.67%;
    left: 4.44%;
    max-width: none;
    padding: .4cqh 1.6cqw;
    overflow: hidden;
    font-size: 2.4cqw;
    text-overflow: ellipsis;
    white-space: nowrap;
    transform: none;
}
</style>
