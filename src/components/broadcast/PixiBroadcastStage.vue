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
          :activity="shownActivity"
          :scene="tableScene"
          :match-context="matchContext"
          :labels="labels"
          :format="resolved.format"
          :directed="directed"
          :camera="cameraShot"
          :history="history"
          :sound="tableSound"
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
      <!-- Brand sting: covers the wait for the opening shots' images. -->
      <Transition name="pixi-broadcast-sting">
        <div v-if="sting" class="pixi-broadcast-stage__sting" role="presentation" data-test="brand-sting">
          <div class="pixi-broadcast-stage__wordmark">
            Deep<span>Deck</span>
          </div>
          <div v-if="sting.event" class="pixi-broadcast-stage__sting-event">
            {{ sting.event }}
          </div>
        </div>
      </Transition>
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
import { broadcastAudioCue } from '../../helpers/audio/matchCues.mjs';
import PixiGame from '../PixiGamePrototype.vue';
import BroadcastLayer from './BroadcastLayer.vue';
import { preloadBroadcastImages } from './broadcastImages.mjs';
import { createArtworkMemory } from '../../helpers/broadcast/lateArtwork.mjs';
import { createBroadcastDirector } from '../../helpers/broadcast/director.mjs';
import { resolveBroadcastSettings } from '../../helpers/broadcast/presets.mjs';
import { pixiSeatColors, pixiSpectatorSeats } from '../../helpers/PixiTableModes.mjs';
import { CAMERA_LIMITS, pixiBroadcastSafeArea, pixiCameraClip, pixiCameraShot } from '../../helpers/broadcast/camera.mjs';

defineOptions({ inheritAttrs: false });

const props = defineProps({
    /** Replay: every frame as a table scene, in order. */
    scenes: { type: Array, default: null },
    /** Replay: the frame the host shows. */
    frameIndex: { type: Number, default: 0 },
    /** Live: the newest scene (each frame a new object). A new `scene.gameKey` starts the next game of a
     *  series, once this one has played to its end. Replay: the shown frame's scene, optional. */
    scene: { type: Object, default: null },
    /** Live: false pauses the stage's own clock. */
    playing: { type: Boolean, default: true },
    /** Live: who the game waits for (PixiActivity); the stage adds its own delayed frames to `behind`. */
    activity: { type: Object, default: null },
    matchContext: { type: Object, default: null },
    /** A preset name, a settings object or `{ preset, ...overrides }`. */
    settings: { type: [String, Object], default: 'spectator' },
    labels: { type: Object, default: () => ({}) },
    /** Live delay in frames; default from the settings (bufferMs / frameMs). */
    bufferFrames: { type: Number, default: null },
    /** The table's sound (PixiTableSound); the stage adds the director's tension and stingers. */
    sound: { type: Object, default: null },
});
const emit = defineEmits(['broadcast-cue', 'hold', 'update:playbackRate']);

// The table's sound hears the director: its tension leads the music once
// given, and its sound cues play as stingers. A new `sound.resetKey` (a new
// game, a seek) forgets the tension until the director speaks again.
const directorAudio = ref({ tension: null, stinger: null });
function hearCue(cue) {
    const audio = broadcastAudioCue(cue);
    if (!audio) return;
    const current = directorAudio.value;
    directorAudio.value = audio.kind === 'tension'
        ? { ...current, tension: audio.level }
        : { ...current, stinger: { id: (current.stinger?.id ?? 0) + 1, sound: audio.cue } };
}
watch(() => props.sound?.resetKey, () => { directorAudio.value = { ...directorAudio.value, tension: null }; });
const tableSound = computed(() => {
    const sound = props.sound;
    if (!sound) return null;
    return {
        ...sound,
        tension: sound.tension ?? directorAudio.value.tension,
        stinger: sound.stinger ?? directorAudio.value.stinger,
    };
});

/** How long a cue stays on screen when the director gives no duration. */
const DEFAULT_CUE_MS = Object.freeze({
    caster: 4500, coldOpen: 2500, focus: 2400, intro: 7000, lowerThird: 4000, outro: Infinity, stinger: 900,
});
const SIGNAL_KINDS = new Set(['sound', 'tension']);
const SHOT_KINDS = new Set(['coldOpen', 'intro']);
/** The brand sting covering the opening images' preload: at least
 *  STING_MIN_MS on screen, and the preload waits at most PRELOAD_TIMEOUT_MS. */
const STING_MIN_MS = 800;
/** Live: how long the summary stays before the next game, when one is waiting. */
const LIVE_OUTRO_MS = 8000;
const PRELOAD_TIMEOUT_MS = 1500;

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
/** Live: card images learnt from every scene received, for the buffered frames made before them. */
const artwork = createArtworkMemory();
/** Live: the next game's scenes, received while this one still plays. */
let nextScenes = [];
/** Live: when the last frame of a finished game came on screen. */
let endedAt = null;
const activeCues = ref([]);
const camera = ref(null);
const game = ref(null);
const decklistPlayerId = ref(null);
const analysis = shallowRef(null);
let cueSerial = 0;
let lastFrame = -1;
/** Live: this game's intro was already shown. */
let introduced = false;
let clock = null;
let holdUntil = 0;
/** The sting on screen (`{ event }`) while a shot's images load, or null. */
const sting = ref(null);
/** The opening images were awaited once for these frames: later shots and
 *  seeks back play at once (the images are cached by then). */
let openingAwaited = false;
let gateSerial = 0;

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
    if (nextScenes.length) next.finish();
    director.value = next;
    analysis.value = replay.value ? next.analysis() : null;
    warmImages();
    activeCues.value = [];
    lastFrame = -1;
}

/** A new director (late match context, new settings or frames): in replay,
 *  play the shown frame again so its cold open, intro and hold are not lost.
 *  Live, the intro plays once: on screen, it goes on and takes the new context. */
function rebuild() {
    const played = lastFrame;
    const intro = activeCues.value.filter(cue => cue.kind === 'intro');
    if (!replay.value && !directed.value) {
        // Without direction the table shows the newest frame, of the newest game.
        if (nextScenes.length) liveScenes.value = nextScenes;
        nextScenes = [];
        endedAt = null;
        liveFrame.value = Math.max(0, liveScenes.value.length - 1);
    }
    buildDirector();
    if (replay.value) playFrame(displayFrame.value);
    else if (introduced && directed.value && played === liveFrame.value) {
        lastFrame = played;
        if (resolved.value.intro) activeCues.value = intro;
    }
}
const sameGame = (one, other) => !one?.gameKey || !other?.gameKey || one.gameKey === other.gameKey;

/** Live: leave the finished game, its summary included, for the next one. */
function startGame(scenes) {
    nextScenes = [];
    endedAt = null;
    introduced = false;
    holdUntil = 0;
    camera.value = null;
    decklistPlayerId.value = null;
    directorAudio.value = { ...directorAudio.value, tension: null };
    liveScenes.value = scenes;
    liveFrame.value = directed.value ? 0 : scenes.length - 1;
    buildDirector();
}

// A match context that turns ready brings the decks' images: await them again.
watch(() => props.matchContext?.status === 'ready', ready => { if (ready) openingAwaited = false; });
watch(() => [props.matchContext, resolved.value, props.labels, props.bufferFrames, replay.value], rebuild);
watch(() => props.scenes, () => {
    openingAwaited = false;
    if (replay.value) rebuild();
});
watch(() => props.scene, value => {
    const scene = toRaw(value);
    if (replay.value || !scene || scene === (nextScenes.at(-1) ?? liveScenes.value.at(-1))) return;
    artwork.learn(scene);
    if (nextScenes.length) {
        // A game later still (a jump to live) replaces the one that was waiting.
        nextScenes = sameGame(nextScenes.at(-1), scene) ? [...nextScenes, scene] : [scene];
        return;
    }
    if (!sameGame(liveScenes.value.at(-1), scene)) {
        if (!directed.value) {
            startGame([scene]);
            return;
        }
        nextScenes = [scene];
        director.value?.finish();
        return;
    }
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
    // Read after `liveScenes`: a new scene may bring the images this frame lacked.
    return artwork.complete(toRaw(liveScenes.value[displayFrame.value] ?? props.scene ?? null));
});

/** Overlay players, with the table's own seat colours (seat a = the local
 *  player, else the first), so a deck keeps one colour on the table and in
 *  every overlay. */
/** The director's momentum for the shown frame, once the frame is decided. */
/** True while a full-screen opening shot (cold open, intro) is on screen. */
const openingOnScreen = computed(() => activeCues.value.some(cue => cue.kind === 'intro' || cue.kind === 'coldOpen'));

/**
 * The director's momentum for the shown frame, once the frame is decided.
 * While the opening shot is up, the bar shows the series' first value, the
 * same odds the intro quotes, so the two never disagree on screen.
 */
const momentum = computed(() => {
    if (!director.value || displayFrame.value > director.value.readyFrame()) return null;
    const frame = openingOnScreen.value ? 0 : displayFrame.value;
    return director.value.momentumAt(frame);
});

/**
 * The table's scene: when directed, the win bar shows the director's
 * momentum series for seat a, the same series as the intro odds and the
 * outro chart, so the three never disagree. A host estimate is replaced;
 * only an AI evaluation (`evaluationSource: 'ai'`) is kept, until the result
 * (100/0) is known. A frame without a director value has no bar, never a
 * frozen number.
 */
const tableScene = computed(() => {
    const scene = displayScene.value;
    if (!scene || !directed.value) return scene;
    const bar = momentum.value;
    if (scene.evaluationSource === 'ai' && !bar?.final) return scene;
    const { a } = pixiSpectatorSeats(scene.players ?? []);
    const share = a && bar?.byPlayer ? bar.byPlayer[a.id] : undefined;
    if (!Number.isFinite(share)) return { ...scene, evaluation: null, evaluationSource: null };
    return { ...scene, evaluation: share, evaluationSource: bar.final ? 'result' : 'estimate' };
});

/** Live, whatever the table still has to show: the notice says how many actions it is behind. */
const shownActivity = computed(() => {
    if (!props.activity || replay.value || openingOnScreen.value) return null;
    // Read first: they tell when the director's last ready frame moves.
    const frames = liveScenes.value.length;
    const delayed = directed.value && frames ? Math.max(0, (director.value?.readyFrame() ?? 0) - liveFrame.value) : 0;
    return delayed ? { ...props.activity, behind: (Number(props.activity.behind) || 0) + delayed } : props.activity;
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
    const element = table?.$el;
    const width = bounds?.viewport?.width ?? element?.clientWidth ?? 0;
    const height = bounds?.viewport?.height ?? element?.clientHeight ?? 0;
    if (!width || !height) return;
    // The zoomed board stays inside the safe area (critique 3, issue 3):
    // the focus card is framed inside it, and the table clips the rest.
    const safe = pixiBroadcastSafeArea(height);
    let shot = pixiCameraShot(bounds ? { ...bounds, insets: safe } : null);
    if (!shot) {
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
        // Frame the middle of that player's half of the safe area, narrow
        // enough for the minimum zoom to fit.
        const top = safe.top;
        const half = (height - safe.bottom - top) / 2;
        const span = (width - safe.left - safe.right) / 1.25;
        shot = pixiCameraShot({
            height: half,
            insets: safe,
            viewport: { height, width },
            width: span,
            x: (width - span) / 2,
            y: bottom ? top + half : top,
        });
        if (shot) shot.zoom = CAMERA_LIMITS.min;
    }
    if (!shot) return;
    const clip = pixiCameraClip(shot, { height, width }, safe);
    camera.value = { ...shot, clip, until: now + cueDuration(cue) };
}

/**
 * Images the opening shots show: the cold open's frame and named cards, and
 * the decks' top three for the intro. Only those, so they load first.
 */
function shotPreload(cues) {
    const frames = replay.value ? toRaw(props.scenes) ?? [] : liveScenes.value;
    const cardNames = [];
    const extraFrames = [];
    for (const cue of cues) {
        if (cue.kind !== 'coldOpen') continue;
        if (Number.isInteger(cue.frame)) extraFrames.push(cue.frame);
        if (cue.cardName) cardNames.push(cue.cardName);
        for (const card of Array.isArray(cue.cards) ? cue.cards : []) if (card?.name) cardNames.push(card.name);
        for (const item of analysis.value?.highlights ?? []) if (item.frame === cue.frame && item.cardName) cardNames.push(item.cardName);
    }
    return preloadBroadcastImages(props.matchContext, frames, {
        cardNames,
        // The intro follows the cold open: its top three load in the same wait.
        deckLists: ['top'],
        extraFrames,
        frames: 0,
        timeoutMs: PRELOAD_TIMEOUT_MS,
    });
}

/**
 * Replay, directed: the first cold open or intro waits for the opening images
 * (at most PRELOAD_TIMEOUT_MS) behind the brand sting, and the host holds the
 * frame meanwhile. Returns true when the frame's cues are deferred.
 */
function gateShots(frame, cues) {
    if (!replay.value || !directed.value || openingAwaited) return false;
    if (!cues.some(cue => SHOT_KINDS.has(cue.kind))) return false;
    openingAwaited = true;
    const serial = (gateSerial += 1);
    const event = props.matchContext?.status === 'ready' ? props.matchContext.event : null;
    sting.value = { event: event ? [event.label, event.stage].filter(Boolean).join(' · ') : '' };
    holdUntil = Math.max(holdUntil, Date.now() + PRELOAD_TIMEOUT_MS);
    emit('hold', PRELOAD_TIMEOUT_MS);
    const minimum = new Promise(resolve => { setTimeout(resolve, STING_MIN_MS); });
    Promise.all([shotPreload(cues), minimum]).then(() => {
        if (serial !== gateSerial) return;
        sting.value = null;
        if (lastFrame === frame) applyCues(frame, cues);
    });
    return true;
}

function playFrame(frame) {
    const current = director.value;
    if (!current || frame > current.readyFrame()) return;
    if (frame !== lastFrame) {
        // Leaving a frame cancels its pending sting.
        gateSerial += 1;
        sting.value = null;
    }
    if (frame < lastFrame) activeCues.value = [];
    if (frame !== lastFrame + 1 && frame > lastFrame) {
        // A seek forward: only the target frame's cues, no replay of skipped ones.
        activeCues.value = [];
    }
    lastFrame = frame;
    const cues = current.cuesAt(frame);
    if (gateShots(frame, cues)) {
        prune();
        emit('update:playbackRate', current.playbackRateAt(frame));
        return;
    }
    applyCues(frame, cues);
}

function applyCues(frame, cues) {
    const current = director.value;
    if (!current) return;
    const now = Date.now();
    prune(now);
    const added = [];
    for (const cue of cues) {
        if (SIGNAL_KINDS.has(cue.kind)) {
            hearCue(cue);
            emit('broadcast-cue', cue);
            continue;
        }
        if (cue.kind === 'focus') {
            focusCamera(cue, now);
            continue;
        }
        if (cue.kind === 'intro') introduced = true;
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
onBeforeUnmount(() => { gateSerial += 1; });

watch(displayFrame, frame => playFrame(frame), { immediate: true });

// Replays without direction show the story rail: it rebuilds from the
// frames up to the shown one after a seek.
const history = computed(() => (replay.value && !directed.value
    ? props.scenes.slice(0, displayFrame.value + 1)
    : null));

const cameraShot = computed(() => {
    const shot = camera.value;
    if (!shot || !directed.value) return null;
    return { clip: shot.clip ?? null, x: shot.x, y: shot.y, zoom: shot.zoom };
});

/** Live clock: advance the delayed frame; also expires cues and camera moves. */
function tick() {
    const now = Date.now();
    prune(now);
    if (camera.value && camera.value.until <= now) camera.value = null;
    if (replay.value || !directed.value || !props.playing || now < holdUntil) return;
    const current = director.value;
    if (!current || liveFrame.value > current.readyFrame()) return;
    // The frame on screen was not decided when it came up (a game's first one).
    if (lastFrame !== liveFrame.value) {
        playFrame(liveFrame.value);
        if (now < holdUntil) return;
    }
    if (liveFrame.value >= current.readyFrame()) {
        if (liveFrame.value < liveScenes.value.length - 1) return;
        endedAt ??= now;
        const stay = activeCues.value.some(cue => cue.kind === 'outro') ? LIVE_OUTRO_MS : current.settings.frameMs ?? 900;
        if (nextScenes.length && now - endedAt >= stay) startGame(nextScenes);
        return;
    }
    endedAt = null;
    // A host faster than the stage's pace (or a hold) leaves frames behind the
    // buffer: play faster the further behind, so the delay stays bounded.
    const behind = Math.max(0, liveScenes.value.length - 1 - current.bufferFrames - liveFrame.value);
    const rate = (current.playbackRateAt(liveFrame.value) || 1) * (1 + behind / current.bufferFrames);
    const due = (current.settings.frameMs ?? 900) / rate;
    if (!tick.last || now - tick.last >= due) {
        tick.last = now;
        liveFrame.value += 1;
    }
}
clock = setInterval(tick, 100);
onBeforeUnmount(() => clearInterval(clock));

function forwardCue(cue) {
    hearCue(cue);
    emit('broadcast-cue', cue);
}

defineExpose({ director, displayFrame, sting });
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
.pixi-broadcast-stage__sting {
    position: absolute;
    inset: 0;
    z-index: 20;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.6cqh;
    background: radial-gradient(ellipse 70% 60% at 50% 45%, #161b22 0%, #0e1116 70%), #0e1116;
    color: #edeae3;
    container-type: size;
    pointer-events: none;
}
.pixi-broadcast-stage__wordmark {
    font: 800 11cqh/1 "Barlow Condensed", Bahnschrift, "Arial Narrow", sans-serif;
    letter-spacing: .02em;
    text-transform: uppercase;
    animation: pixi-broadcast-sting-in 700ms cubic-bezier(.2, .8, .2, 1) both;
}
.pixi-broadcast-stage__wordmark span { color: #ffe08a; }
.pixi-broadcast-stage__sting-event {
    color: #b9b4a9;
    font: 700 2.6cqh/1.2 "Barlow Condensed", Bahnschrift, "Arial Narrow", sans-serif;
    letter-spacing: .3em;
    text-transform: uppercase;
    animation: pixi-broadcast-sting-in 700ms 150ms cubic-bezier(.2, .8, .2, 1) both;
}
.pixi-broadcast-sting-leave-active { transition: opacity 220ms ease-in; }
.pixi-broadcast-sting-leave-to { opacity: 0; }
@keyframes pixi-broadcast-sting-in {
    from { opacity: 0; transform: scale(.94); letter-spacing: .12em; }
    to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
    .pixi-broadcast-stage__wordmark,
    .pixi-broadcast-stage__sting-event { animation: none; }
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
   as wide as it; sizes follow the frame. */
.is-portrait .pixi-broadcast-stage__frame { container-type: size; }
.is-portrait .pixi-broadcast-stage__scorebug {
    top: 7.9%;
    right: 3.704%;
    left: 3.704%;
    max-width: none;
    padding: .4cqh 1.6cqw;
    overflow: hidden;
    font-size: 2.4cqw;
    text-overflow: ellipsis;
    white-space: nowrap;
    transform: none;
}
</style>
