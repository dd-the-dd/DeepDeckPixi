<template>
  <span class="pixi-seat-mana">
    <span v-if="sources?.total" class="pixi-seat-mana-group sources" :title="labels.seatMana.sourcesTitle">
      {{ labels.seatMana.sources }} <b>{{ sources.ready }}/{{ sources.total }}</b>
    </span>
    <span v-if="pool.length" class="pixi-seat-mana-group pool" :title="labels.manaPool">
      {{ labels.seatMana.pool }}
      <span v-for="mana in pool" :key="mana.symbol" class="pixi-mana-chip" :data-mana="mana.symbol"><i>{{ mana.symbol }}</i><b>{{ mana.amount }}</b></span>
    </span>
    <span v-if="paid" class="pixi-seat-mana-group paid" :title="labels.seatMana.paidTitle">
      {{ labels.seatMana.paid }}
      <span v-for="mana in paid" :key="mana.symbol" class="pixi-mana-chip" :data-mana="mana.symbol"><i>{{ mana.symbol }}</i><b>{{ mana.amount }}</b></span>
    </span>
  </span>
</template>

<script setup>
/**
 * A watched player's mana, beside the name of their board: the sources still
 * untapped, the pool, and what was just paid, kept long enough to be read.
 * The letters and colours are our own.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { pixiManaPaid, pixiManaPool } from '../helpers/PixiSeatMana.mjs';

const PAID_MS = 3000;
const props = defineProps({
    labels: { required: true, type: Object },
    playerId: { required: true, type: String },
    scene: { default: null, type: Object },
});

const player = computed(() => (props.scene?.players ?? []).find(({ id }) => id === props.playerId));
const pool = computed(() => pixiManaPool(player.value));
const sources = computed(() => player.value?.manaSources ?? null);
const paid = ref(null);
let timer = 0;
watch(() => props.scene, (scene, previous) => {
    const spent = pixiManaPaid(previous, scene, props.playerId);
    if (!spent.length) return;
    clearTimeout(timer);
    paid.value = spent;
    timer = setTimeout(() => { paid.value = null; }, PAID_MS);
});
onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped>
.pixi-seat-mana { display: inline-flex; align-items: center; gap: .8cqh; color: var(--ink); white-space: nowrap; }
.pixi-seat-mana-group { display: inline-flex; align-items: center; gap: .5cqh; padding: .25cqh .9cqh; border-radius: 1cqh; background: rgb(12 14 18 / 80%); color: var(--muted); }
.pixi-seat-mana-group b { color: var(--ink); font-variant-numeric: tabular-nums; }
.pool { outline: 1px solid var(--gold); color: var(--ink); }
.pixi-mana-chip { display: inline-flex; align-items: center; gap: .3cqh; }
.pixi-mana-chip i {
    display: grid;
    place-items: center;
    width: 1.45em;
    height: 1.45em;
    border-radius: 50%;
    background: var(--mana, #b9b4aa);
    color: var(--mana-ink, #1c1a16);
    font-size: .9em;
    font-style: normal;
    font-weight: 800;
}
.pixi-mana-chip b { font-size: 1.15em; }
[data-mana=W] { --mana: #f3e9c6; }
[data-mana=U] { --mana: #4c9be0; }
[data-mana=B] { --mana: #6b5a78; --mana-ink: #fff; }
[data-mana=R] { --mana: #e2614a; }
[data-mana=G] { --mana: #4fae6b; }
</style>
