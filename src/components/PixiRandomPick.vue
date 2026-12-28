<template>
  <div class="pixi-random" @click.self="emit('act', { verb: 'leave' })">
    <div
      ref="panel"
      class="pixi-random-panel"
      role="dialog"
      aria-modal="true"
      :aria-label="words.title"
      tabindex="-1"
      @keydown.esc.stop="emit('act', { verb: 'leave' })"
    >
      <header>
        <h3>{{ words.title }}</h3>
        <button type="button" class="pixi-random-close" @click="emit('act', { verb: 'leave' })">
          {{ labels.close }}
        </button>
      </header>
      <template v-if="!random.picked">
        <div class="pixi-random-zones" role="group" :aria-label="words.from">
          <button
            v-for="zone in random.zones"
            :key="zone.id"
            type="button"
            :data-zone="zone.id"
            :class="{ on: zone.id === random.zone }"
            :aria-pressed="zone.id === random.zone ? 'true' : 'false'"
            :disabled="!zone.count"
            @click="openZone(zone.id)"
          >
            {{ zone.label }} <b>{{ zone.count }}</b>
          </button>
        </div>
        <PixiCardFilter
          v-model="filter"
          :types="random.types"
          :colors="random.colors"
          :numbers="random.numbers"
          :creature-types="random.creatureTypes"
          :labels="labels"
          :label="words.filter"
        />
        <p class="pixi-random-count" aria-live="polite">
          {{ fitting == null ? (filter.length ? words.matchesUnknown : '') : words.matches.replace('{count}', String(fitting)) }}
        </p>
        <div class="pixi-random-go">
          <button type="button" :aria-label="labels.zoneCountLess" :disabled="wanted <= 1" @click="count = wanted - 1">
            −
          </button>
          <label>
            {{ labels.zoneCount }}
            <input v-model.number="count" type="number" min="1" :max="size" inputmode="numeric" @change="count = wanted">
          </label>
          <button type="button" :aria-label="labels.zoneCountMore" :disabled="wanted >= size" @click="count = wanted + 1">
            +
          </button>
          <button type="button" class="primary" :disabled="fitting === 0" @click="pick(false)">
            {{ words.pick.replace('{count}', String(wanted)) }}
          </button>
          <button v-if="random.zone === 'hand'" type="button" data-discard :disabled="fitting === 0" @click="pick(true)">
            {{ words.discard.replace('{count}', String(wanted)) }}
          </button>
        </div>
      </template>
      <template v-else>
        <p>
          {{ words.picked.replace('{zone}', () => zoneLabel) }}<template v-if="random.words">
            : {{ random.words }}
          </template>
        </p>
        <p v-if="!random.picked.length" class="pixi-random-said">
          {{ words.nothing }}
        </p>
        <p v-else-if="fewer" class="pixi-random-said">
          {{ fewer }}
        </p>
        <div v-if="random.picked.length" class="pixi-random-cards">
          <button
            v-for="card in random.picked"
            :key="card.id"
            type="button"
            :data-card-id="card.id"
            :class="{ on: !left.includes(card.id) }"
            :aria-pressed="left.includes(card.id) ? 'false' : 'true'"
            @click="toggle(card.id)"
          >
            <img v-if="card.imageUrl" :src="image(card.imageUrl)" :alt="card.name">
            <span>{{ card.name }}</span>
          </button>
        </div>
        <p v-if="random.picked.length > 1" class="pixi-random-count">
          {{ words.choose }}
        </p>
        <div class="pixi-random-go">
          <template v-if="random.picked.length">
            <button
              v-for="destination in random.destinations"
              :key="destination.id"
              type="button"
              class="suggested"
              :data-to="destination.id"
              :disabled="!chosen.length"
              @click="emit('act', { verb: 'move', ids: chosen, to: destination.id })"
            >
              {{ destination.label }}
            </button>
          </template>
          <button type="button" data-leave @click="emit('act', { verb: 'leave' })">
            {{ words.leave }}
          </button>
          <button type="button" data-again @click="openZone(random.zone)">
            {{ words.again }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import PixiCardFilter from './PixiCardFilter.vue';
import { pixiCardFits, pixiFilterWords } from '../helpers/PixiSandboxFilter.mjs';

/**
 * The sandbox's random pick: a zone, a filter and a number, then the cards
 * chance took, with where each may go. `random` is `scene.sandbox.random`;
 * every choice is emitted as `act` and the host answers with the next scene.
 */
const props = defineProps({
    random: { required: true, type: Object },
    labels: { required: true, type: Object },
    // How the table reads a card's image.
    image: { default: url => url, type: Function },
});
const emit = defineEmits(['act']);

const panel = ref(null);
const filter = ref([]);
const count = ref(1);
// The picked cards the player took out of the action.
const left = ref([]);

const words = computed(() => props.labels.random);
const current = computed(() => props.random.zones.find(zone => zone.id === props.random.zone));
const zoneLabel = computed(() => current.value.label);
const size = computed(() => Math.max(1, current.value.count));
const wanted = computed(() => Math.max(1, Math.min(size.value, Math.floor(Number(count.value)) || 1)));
const fitting = computed(() => props.random.cards?.filter(card => pixiCardFits(filter.value, card)).length ?? null);
const chosen = computed(() => (props.random.picked ?? []).map(card => card.id).filter(id => !left.value.includes(id)));
// How many chance took, before any of them left the panel.
const took = ref(0);
const fewer = computed(() => (took.value < props.random.wanted
    ? words.value.fewer.replace('{count}', String(took.value)).replace('{wanted}', String(props.random.wanted)) : ''));

watch(() => props.random.picked, (picked, before) => {
    if (picked && !before) took.value = picked.length;
    left.value = left.value.filter(id => picked?.some(card => card.id === id));
}, { immediate: true });

const openZone = zone => emit('act', { verb: 'open', zone });
const filterWords = () => pixiFilterWords(filter.value, { ...props.labels.filter, types: props.labels.cardTypes, colors: props.labels.manaColors });
const pick = discard => emit('act', { verb: 'pick', count: wanted.value, filter: filter.value, words: filterWords(), discard });

function toggle(id) {
    left.value = left.value.includes(id) ? left.value.filter(entry => entry !== id) : [...left.value, id];
}

onMounted(() => panel.value?.focus());
</script>

<style scoped>
.pixi-random { position: absolute; z-index: 62; inset: 0; display: grid; place-items: center; background: rgb(0 0 0 / 55%); }
.pixi-random-panel {
    display: grid;
    gap: 10px;
    box-sizing: border-box;
    width: min(760px, 96cqw);
    max-height: 96cqh;
    overflow: auto;
    padding: 14px 16px;
    border: 1px solid var(--gold-soft, #6b5a2c);
    border-radius: 10px;
    background: var(--panel, #101318);
    color: var(--ink, #ece6d6);
    font-size: 13px;
}

.pixi-random-panel header { display: flex; align-items: center; justify-content: space-between; }
.pixi-random-panel h3 { margin: 0; font-size: 16px; }
.pixi-random-panel p { margin: 0; }
.pixi-random-count { min-height: 1.3em; color: var(--muted, #9c968a); }
.pixi-random-said { color: #ffb4a8; }
.pixi-random-zones,
.pixi-random-go { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pixi-random-go label { display: inline-flex; align-items: center; gap: 6px; }

.pixi-random-close,
.pixi-random-zones button,
.pixi-random-go button,
.pixi-random-go input {
    box-sizing: border-box;
    min-height: 34px;
    padding: 4px 12px;
    border: 1px solid var(--line, rgb(255 255 255 / 16%));
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
}

.pixi-random-go input { width: 4.5em; }
.pixi-random button { cursor: pointer; }
.pixi-random button:disabled { opacity: .45; cursor: default; }
.pixi-random button:focus-visible,
.pixi-random input:focus-visible { outline: 2px solid #facc15; outline-offset: 1px; }
.pixi-random-zones button.on,
.pixi-random-go button.primary { border-color: #f4f1ea; background: #f4f1ea; color: #12161b; font-weight: 700; }
.pixi-random-go button.suggested { border-color: #e0b85c; color: #f6dfa6; }

.pixi-random-cards { display: flex; flex-wrap: wrap; gap: 10px; }
.pixi-random-cards button { display: grid; gap: 4px; width: clamp(74px, 20cqh, 130px); padding: 0; border: 0; background: transparent; color: inherit; font: inherit; opacity: .4; }
.pixi-random-cards button.on { opacity: 1; }
.pixi-random-cards img { width: 100%; aspect-ratio: 63 / 88; border-radius: 6px; object-fit: cover; }
.pixi-random-cards button.on img { box-shadow: 0 0 0 3px #e0b85c; }
.pixi-random-cards span { overflow: hidden; font-size: 12px; text-align: center; text-overflow: ellipsis; }

@container (max-height: 520px) {
    .pixi-random-panel { gap: 6px; width: 97cqw; padding: 8px 10px; }
}
</style>
