<template>
  <span class="pixi-seat-mana">
    <span v-if="sources?.total" class="pixi-seat-mana-group sources" :title="labels.seatMana.sourcesTitle">
      {{ labels.seatMana.sources }} <b>{{ sources.ready }}/{{ sources.total }}</b>
    </span>
    <span v-for="group in groups" :key="group.id" class="pixi-seat-mana-group" :class="group.id" :title="group.title">
      {{ group.label }}
      <span v-for="mana in group.mana" :key="mana.symbol" class="pixi-mana-chip" :data-mana="mana.symbol">
        <img v-if="mana.url && !failed.has(mana.url)" :src="mana.url" :alt="mana.name" :title="mana.name" draggable="false" @error="failed.add(mana.url)">
        <i v-else role="img" :aria-label="mana.name" :title="mana.name">{{ mana.symbol }}</i>
        <b>{{ mana.amount }}</b>
      </span>
    </span>
  </span>
</template>

<script setup>
/**
 * A watched player's mana, beside the name of their board: the sources still
 * untapped, the pool, and what was just paid, kept long enough to be read.
 * The symbols are the table's; a letter on its colour stands in for an image that fails.
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { pixiManaPaid, pixiManaPool } from '../helpers/PixiSeatMana.mjs';
import { pixiManaSymbolUrl } from '../helpers/PixiTableLayout.mjs';

const PAID_MS = 3000;
const props = defineProps({
    labels: { required: true, type: Object },
    manaSymbolBaseUrl: { default: '', type: String },
    playerId: { required: true, type: String },
    scene: { default: null, type: Object },
});

const player = computed(() => (props.scene?.players ?? []).find(({ id }) => id === props.playerId));
const pool = computed(() => pixiManaPool(player.value));
const sources = computed(() => player.value?.manaSources ?? null);
const paid = ref(null);
const failed = reactive(new Set());
const drawn = mana => mana.map(({ amount, symbol }) => ({
    amount,
    name: props.labels.manaColors?.[symbol] ?? symbol,
    symbol,
    url: pixiManaSymbolUrl(symbol, props.manaSymbolBaseUrl),
}));
const groups = computed(() => [
    { id: 'pool', label: props.labels.seatMana.pool, mana: drawn(pool.value), title: props.labels.manaPool },
    { id: 'paid', label: props.labels.seatMana.paid, mana: drawn(paid.value ?? []), title: props.labels.seatMana.paidTitle },
].filter(group => group.mana.length));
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
.pixi-mana-chip img { width: 1.35em; height: 1.35em; }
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
