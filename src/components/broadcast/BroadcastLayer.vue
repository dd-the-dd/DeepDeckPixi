<template>
  <div
    class="dd-bc dd-bc-scale bc-layer"
    :class="{ 'is-portrait': portrait, 'has-shot': !!shot, 'has-stinger': !fullScreen && !!stinger }"
    :data-format="current.format"
    data-test="broadcast-layer"
  >
    <Transition name="bc-shot" mode="out-in" @before-leave="shotLeaving = true" @after-leave="shotLeaving = false" @leave-cancelled="shotLeaving = false">
      <ColdOpen
        v-if="shot?.kind === 'coldOpen'"
        :key="`cold:${shot.cue.frame}:${shot.cue.text}`"
        :text="shot.cue.text"
        :eyebrow="eventLine"
        :reason="coldOpenReason"
        :cards="coldOpenCards"
        :format="current.format"
        :labels="labels"
      />
      <OutroSummary
        v-else-if="shot?.kind === 'outro'"
        key="outro"
        :summary="shot.cue.summary"
        :players="players"
        :momentum="momentum"
        :momentum-source="analysis?.momentumSource ?? 'estimate'"
        :highlights="analysis?.highlights ?? []"
        :markers="Array.isArray(shot.cue.summary?.markers) ? shot.cue.summary.markers : null"
        :card-of-the-match="shot.cue.summary?.cardOfTheMatch ?? analysis?.cardOfTheMatch ?? null"
        :match-context="matchContext"
        :format="current.format"
        :labels="labels"
      />
      <IntroVersus
        v-else-if="shot?.kind === 'intro'"
        key="intro"
        :players="players"
        :match-context="matchContext"
        :show-top="current.topThree"
        :show-plan="current.plan"
        :opening="momentum[0]?.byPlayer ?? null"
        :format="current.format"
        :labels="labels"
      />
    </Transition>

    <div v-if="!fullScreen" class="bc-layer__top">
      <Transition name="bc-pop" mode="out-in" appear>
        <Stinger
          v-if="stinger"
          :key="stingerKey(stinger)"
          :text="stinger.text"
          :tone="stinger.tone"
          :card="stingerCard"
          :color="seats.get(stinger.playerId)?.color ?? null"
          :pieces="Array.isArray(stinger.pieces) ? stinger.pieces : []"
          :format="current.format"
        />
      </Transition>
    </div>

    <div v-if="!fullScreen" class="bc-layer__bottom">
      <div class="bc-layer__lower">
        <Transition name="bc-lower" mode="out-in" appear>
          <LowerThird
            v-if="lowerThird"
            :key="`lower:${lowerThird.tag}:${lowerThird.text}`"
            :tag="lowerThird.tag"
            :text="lowerThird.text"
            :color="seats.get(lowerThird.playerId)?.color ?? null"
            :glyph="seats.get(lowerThird.playerId)?.glyph ?? ''"
            :format="current.format"
          />
        </Transition>
      </div>
      <CasterBubbles
        v-if="casterLines.length"
        class="bc-layer__casters"
        :lines="casterLines"
        :limit="portrait ? 1 : 2"
        :format="current.format"
        :labels="labels"
      />
    </div>

    <DecklistDrawer
      v-if="current.decklists"
      :open="!!decklistPlayerId"
      :player-id="decklistPlayerId"
      :match-context="matchContext"
      :players="players"
      :format="current.format"
      :labels="labels"
      @close="emit('update:decklistPlayerId', null)"
      @update:player-id="id => emit('update:decklistPlayerId', id)"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import './broadcast.css';
import {
    HIGHLIGHT_REASON_LABELS, broadcastLabels, broadcastSeats, findContextCard, normalizeBroadcastSettings,
} from './broadcastModel.mjs';
import CasterBubbles from './CasterBubbles.vue';
import ColdOpen from './ColdOpen.vue';
import DecklistDrawer from './DecklistDrawer.vue';
import IntroVersus from './IntroVersus.vue';
import LowerThird from './LowerThird.vue';
import OutroSummary from './OutroSummary.vue';
import Stinger from './Stinger.vue';

const props = defineProps({
    /** Contract 3 cues active now (`director.cuesAt(frame)`). Unknown kinds are ignored. */
    cues: { type: Array, default: () => [] },
    /** Contract 2 match context, or null; panels that need it hide when it is not ready. */
    matchContext: { type: Object, default: null },
    /** Contract 3 settings; missing keys read as the broadcast preset. */
    settings: { type: Object, default: null },
    /** Scene players in seat order: `{ id, name, life, color? }`. */
    players: { type: Array, default: () => [] },
    /** Pixi labels (full or partial); the overlays read the `broadcast` group. */
    labels: { type: Object, default: null },
    /** Optional `analyzeGame()` result: cold-open cards, outro momentum and card of the match. */
    analysis: { type: Object, default: null },
    /** Player whose decklist is open, or null (closed). */
    decklistPlayerId: { type: String, default: null },
});
const emit = defineEmits(['update:decklistPlayerId']);

const current = computed(() => normalizeBroadcastSettings(props.settings));
const portrait = computed(() => current.value.format === '9:16');
const seats = computed(() => broadcastSeats(props.players));
const cueList = computed(() => (Array.isArray(props.cues) ? props.cues.filter(cue => cue && typeof cue === 'object') : []));

function lastCue(kind) {
    for (let index = cueList.value.length - 1; index >= 0; index -= 1) {
        if (cueList.value[index].kind === kind) return cueList.value[index];
    }
    return null;
}

/** One full-screen shot at a time: cold open first, then outro, then intro. */
const shot = computed(() => {
    const order = [['coldOpen', 'coldOpen'], ['outro', 'outro'], ['intro', 'intro']];
    for (const [kind, setting] of order) {
        const cue = lastCue(kind);
        if (cue && current.value[setting]) return { cue, kind };
    }
    return null;
});

/** A full-screen shot is on screen or still leaving: no stinger, lower third or caster over it. */
const shotLeaving = ref(false);
const fullScreen = computed(() => !!shot.value || shotLeaving.value);

/** Default on-screen time of a stinger without `durationMs`, in milliseconds. */
const STINGER_MS = 1800;
function stingerKey(cue) {
    return `stinger:${cue.frame ?? ''}:${cue.tone ?? ''}:${cue.text ?? ''}`;
}
const stingerCues = computed(() => (current.value.stingers ? cueList.value.filter(cue => cue.kind === 'stinger') : []));
/** Keys of the stingers that have had their time on screen. */
const stingersDone = ref(new Set());
/** Stingers queue: one at a time, the next after the previous one's duration. */
const stinger = computed(() => stingerCues.value.find(cue => !stingersDone.value.has(stingerKey(cue))) ?? null);
let stingerTimer = null;
watch(() => (stinger.value ? stingerKey(stinger.value) : null), key => {
    clearTimeout(stingerTimer);
    stingerTimer = null;
    if (!key) return;
    const ms = Number(stinger.value.durationMs);
    stingerTimer = setTimeout(() => {
        stingersDone.value = new Set([...stingersDone.value, key]);
    }, Number.isFinite(ms) && ms > 0 ? ms : STINGER_MS);
}, { immediate: true });
/* A cue that is no longer active leaves the done list, so a seek back replays it. */
watch(stingerCues, cues => {
    const active = new Set(cues.map(stingerKey));
    const kept = [...stingersDone.value].filter(key => active.has(key));
    if (kept.length !== stingersDone.value.size) stingersDone.value = new Set(kept);
});
onBeforeUnmount(() => clearTimeout(stingerTimer));
const lowerThird = computed(() => (current.value.lowerThirds ? lastCue('lowerThird') : null));
/** Casters; one channel per fact: a lower third takes precedence in every format. */
const casterLines = computed(() => {
    if (!current.value.casters || lowerThird.value) return [];
    return cueList.value.filter(cue => cue.kind === 'caster');
});

/** The card a stinger is about: the cue's `card`, else its `cardName` found in the match context. */
const stingerCard = computed(() => {
    const cue = stinger.value;
    if (!cue) return null;
    if (cue.card?.name) return cue.card;
    if (!cue.cardName) return null;
    return findContextCard(props.matchContext, cue.cardName, cue.playerId) ?? { imageUrl: cue.imageUrl ?? '', name: cue.cardName };
});
const momentum = computed(() => shot.value?.cue?.summary?.momentum ?? props.analysis?.momentum ?? []);

const eventLine = computed(() => {
    const event = props.matchContext?.status === 'ready' ? props.matchContext.event : null;
    return event ? [event.label, event.stage].filter(Boolean).join(' · ') : '';
});

const REASON_LABEL = HIGHLIGHT_REASON_LABELS;

/** Reason chip of the cold open: the kind of the strongest highlight at its frame. */
const coldOpenReason = computed(() => {
    const cue = shot.value?.kind === 'coldOpen' ? shot.value.cue : null;
    if (!cue) return '';
    const best = (props.analysis?.highlights ?? [])
        .filter(entry => entry?.frame === cue.frame)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    const key = REASON_LABEL[cue.reason ?? best?.kind];
    return key ? broadcastLabels(props.labels)[key] : '';
});

const ROLE_BY_KIND = { keyCard: 'key', lethalOnBoard: 'key', lineCut: 'answer', topdeck: 'key' };

/**
 * Cards of the cold open: the cue's own `cards` when the director sends them,
 * else the strongest highlights of the cold-open frame (answer first).
 */
const coldOpenCards = computed(() => {
    const cue = shot.value?.kind === 'coldOpen' ? shot.value.cue : null;
    if (!cue) return [];
    if (Array.isArray(cue.cards)) return cue.cards;
    const highlights = (props.analysis?.highlights ?? [])
        .filter(entry => entry?.frame === cue.frame && entry.cardName)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const seen = new Set();
    const cards = [];
    for (const entry of highlights) {
        if (seen.has(entry.cardName)) continue;
        seen.add(entry.cardName);
        const card = findContextCard(props.matchContext, entry.cardName, entry.playerId);
        cards.push({
            color: seats.value.get(entry.playerId)?.color ?? null,
            imageUrl: card?.imageUrl ?? '',
            name: entry.cardName,
            role: ROLE_BY_KIND[entry.kind] ?? null,
            typeLine: card?.typeLine ?? '',
        });
    }
    return cards.sort((a, b) => Number(b.role === 'answer') - Number(a.role === 'answer')).slice(0, 2);
});
</script>

<style scoped>
.bc-layer {
    position: absolute;
    inset: 0;
    z-index: 30;
    container: bc / size;
    pointer-events: none;
    overflow: hidden;
}
/* Upper third, left of the scorebug: a stinger never sits on the board centre. */
.bc-layer__top {
    position: absolute;
    top: calc(var(--bc-safe-y) + 120 * var(--bc-1));
    left: var(--bc-safe-x);
    display: flex;
}
/* Title-safe bottom band: lower third left, casters right. */
.bc-layer__bottom {
    position: absolute;
    right: var(--bc-safe-x);
    bottom: calc(72 * var(--bc-1));
    left: var(--bc-safe-x);
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: calc(32 * var(--bc-1));
}
.bc-layer__lower { min-width: 0; }
.bc-layer__casters { flex: none; }
/* 9:16: clear of the Shorts UI (top 140, bottom 360 to 400, right 180 of 1080 x 1920). */
.is-portrait .bc-layer__top { top: calc(160 * var(--bc-1)); left: calc(48 * var(--bc-1)); right: calc(180 * var(--bc-1)); }
/* Portrait: the lower third and casters sit in the table's lower-third
   band (1270-1520 of 1920): under our board, above the Shorts interface. */
.is-portrait .bc-layer__bottom { flex-direction: column; align-items: stretch; gap: calc(12 * var(--bc-1)); right: calc(180 * var(--bc-1)); bottom: calc(420 * var(--bc-1)); left: calc(48 * var(--bc-1)); }

.bc-shot-enter-active { transition: opacity var(--bc-dur-base) var(--bc-ease-out); }
.bc-shot-leave-active { transition: opacity 200ms var(--bc-ease-in); }
.bc-shot-enter-from, .bc-shot-leave-to { opacity: 0; }
.bc-pop-leave-active { transition: opacity 200ms var(--bc-ease-in), transform 200ms var(--bc-ease-in); }
.bc-pop-leave-to { opacity: 0; transform: scale(0.96); }
.bc-lower-enter-active { transition: opacity var(--bc-dur-base) var(--bc-ease-out), transform var(--bc-dur-base) var(--bc-ease-out); }
.bc-lower-leave-active { position: absolute; transition: opacity 200ms var(--bc-ease-in); }
.bc-lower-enter-from { opacity: 0; transform: translateX(calc(-24 * var(--bc-px))); }
.bc-lower-leave-to { opacity: 0; }
</style>
