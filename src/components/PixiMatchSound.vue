<template>
  <span class="pixi-match-sound" hidden />
</template>

<script setup>
/**
 * The table's sound, renderless. The table mounts it when its `sound` prop
 * is given and passes it the scene; the host keeps its own sound controls
 * and hears `sound-state` ({ running, needsGesture, error, theme }).
 *
 * - `settings`: { enabled, volume, music, effects, voice, chimes, theme },
 *   theme being 'auto' (from the decks), 'shuffle' (one per game) or a
 *   theme id (see MUSIC_THEMES).
 * - `layer`: the music layer the host settled on; without it, the scene's.
 * - `tension`: the director's tension (0–1); once given it leads the layer.
 * - `signal`: { id, cue, amount }, one effect cue per new id.
 * - `stinger`: { id, sound }, one director stinger per new id.
 * - `decks`: the decks' cards ({ typeLine, manaCost, quantity }) for the
 *   automatic theme; without them, the cards the scene shows.
 * - `gameKey`: names the game (Shuffle keeps one theme per game);
 *   `resetKey`: a new value cuts the sounding effects (a seek, a new game).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { PixiMatchAudio } from '../helpers/audio/PixiMatchAudio.mjs';
import { musicLayer } from '../helpers/audio/matchAudio.mjs';
import { sceneLayer, sceneThemeCards } from '../helpers/audio/matchCues.mjs';
import { autoMusicTheme } from '../helpers/audio/musicThemeChoice.mjs';

const props = defineProps({
    settings: { default: null, type: Object },
    scene: { default: null, type: Object },
    layer: { default: null, type: String },
    tension: { default: null, type: Number },
    signal: { default: null, type: Object },
    stinger: { default: null, type: Object },
    decks: { default: null, type: Array },
    gameKey: { default: '', type: String },
    resetKey: { default: '', type: String },
});
const emit = defineEmits(['sound-state']);

const hidden = ref(typeof document !== 'undefined' && document.visibilityState === 'hidden');
const followVisibility = () => { hidden.value = document.visibilityState === 'hidden'; };
let audio = null;

const autoTheme = computed(() => autoMusicTheme(props.decks?.length ? props.decks : [sceneThemeCards(props.scene)]));
const heuristic = computed(() => props.layer ?? sceneLayer(props.scene));
const layer = computed(() => musicLayer(heuristic.value, props.tension));
const input = computed(() => ({
    settings: props.settings ?? undefined,
    layer: layer.value,
    tension: props.tension,
    autoTheme: autoTheme.value,
    gameKey: props.gameKey,
    hidden: hidden.value,
}));

onMounted(() => {
    audio = new PixiMatchAudio({ onState: state => emit('sound-state', state) });
    audio.update(input.value);
    document.addEventListener('visibilitychange', followVisibility);
});
watch(input, value => audio?.update(value));
watch(() => props.signal?.id, id => { if (id !== undefined && id !== null) audio?.cue(props.signal.cue, props.signal.amount ?? 0); });
watch(() => props.stinger?.id, id => { if (id !== undefined && id !== null) audio?.stinger(props.stinger.sound); });
watch(() => props.resetKey, () => audio?.stopCues());
onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', followVisibility);
    audio?.dispose();
    audio = null;
});
</script>
