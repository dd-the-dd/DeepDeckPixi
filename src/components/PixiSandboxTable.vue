<template>
  <PixiGame
    :scene="scene"
    :labels="labels"
    :auto-pass-stops="false"
    :show-diagnostics="showDiagnostics"
    :brand-name="brandName"
    :brand-logo-url="brandLogoUrl"
    mode="play"
    @sandbox-action="choose({ kind: 'action', actionId: $event?.id })"
    @sandbox-card-action="choose({ kind: 'card-action', actionId: $event?.actionId, cardId: $event?.cardId, count: $event?.count })"
    @sandbox-zone-action="choose({ kind: 'zone-action', actionId: $event?.actionId, count: $event?.count })"
    @sandbox-pick="choose({ kind: 'pick', cardId: $event?.cardId, to: $event?.to })"
    @sandbox-random="choose({ ...$event, kind: 'random' })"
    @sandbox-opponents="choose({ ...$event, kind: 'opponents' })"
    @sandbox-drop="choose({ kind: 'card-drop', ...$event })"
    @card-double-click="choose({ kind: 'card-double-click', cardId: $event?.card?.id })"
  />
</template>

<script setup>
// The table in sandbox mode, ready to use: give it a deck and it runs a
// one-player playtest by itself (shuffle, opening hand and mulligans, draw,
// zones one card or a whole pile at a time, tap, counters, extra turns, the
// deck's tokens, restart). No engine, no rule, no
// request: the host only supplies the decklist, its tokens and the text.
import { computed, shallowRef, watch } from 'vue';
import PixiGame from './PixiGamePrototype.vue';
import {
    createPixiSandboxGame,
    pixiSandboxGameAction,
    pixiSandboxGameReduce,
    pixiSandboxGameScene,
    resolvePixiSandboxGameLabels,
} from '../helpers/PixiSandboxGame.mjs';
import { loadPixiSandboxOpponents, savePixiSandboxOpponents } from '../helpers/PixiSandboxOpponents.mjs';

const props = defineProps({
    // { name, cards: [{ name, quantity, zone, typeLine, imageUrl, power, toughness }],
    //   tokens: [{ name, typeLine, imageUrl, power, toughness, makers }], (`makers`: the cards that offer it)
    //   startingLife, opponents: { count, life, library, commanderDamage, format } }
    deck: {
        required: true,
        type: Object,
    },
    // The table's text (see defaultPixiLabels).
    labels: {
        default: () => ({}),
        type: Object,
    },
    // The sandbox's own text: actions, menus, log (see defaultPixiSandboxGameLabels).
    sandboxLabels: {
        default: () => ({}),
        type: Object,
    },
    // The first shuffle; a restart always draws a new one.
    seed: {
        default: null,
        type: Number,
    },
    brandName: {
        default: 'DeepDeck Pixi',
        type: String,
    },
    brandLogoUrl: {
        default: '',
        type: String,
    },
    showDiagnostics: {
        default: false,
        type: Boolean,
    },
});
const emit = defineEmits(['change']);

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
const sandboxLabels = computed(() => resolvePixiSandboxGameLabels(props.sandboxLabels));
const state = shallowRef(null);

watch(() => props.deck, deck => {
    // The number of opponents and their life, as the player last set them for this format.
    const faced = { ...deck, opponents: loadPixiSandboxOpponents(deck.opponents) };
    state.value = createPixiSandboxGame(faced, props.seed ?? randomSeed(), sandboxLabels.value);
    emit('change', state.value);
}, { immediate: true });

const scene = computed(() => pixiSandboxGameScene(state.value, sandboxLabels.value));

function choose(event) {
    const action = pixiSandboxGameAction(state.value, event, randomSeed);
    if (!action) return;
    const next = pixiSandboxGameReduce(state.value, action, sandboxLabels.value);
    if (next === state.value) return;
    if (action.verb === 'setting') savePixiSandboxOpponents(props.deck.opponents?.format, next.opponentSetting);
    state.value = next;
    emit('change', next);
}

defineExpose({ choose, state });
</script>
