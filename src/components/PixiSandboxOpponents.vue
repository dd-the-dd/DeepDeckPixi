<template>
  <div class="pixi-foes" @click.self="close">
    <div ref="panel" class="pixi-foes-panel" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" @keydown.esc.stop="close">
      <header>
        <h3>{{ title }}</h3>
        <button type="button" data-close @click="close">
          {{ labels.close }}
        </button>
      </header>

      <!-- Attack: each creature with its damage and whom it attacks. -->
      <template v-if="opponents.panel === 'attack'">
        <p v-if="!opponents.attackers.length">
          {{ words.noAttacker }}
        </p>
        <div v-if="aimed.length > 1 && opponents.attackers.length" class="pixi-foes-row" role="group" :aria-label="words.everyone">
          <span>{{ words.everyone }}</span>
          <button v-for="seat in aimed" :key="seat.id" type="button" :data-all="seat.id" @click="sendAll(seat.id)">
            {{ seat.name }}
          </button>
        </div>
        <ul v-if="opponents.attackers.length" class="pixi-foes-attackers">
          <li v-for="attacker in opponents.attackers" :key="attacker.id" :data-attacker="attacker.id">
            <span class="pixi-foes-name">{{ attacker.name }}<small v-if="attacker.sick">{{ words.sick }}</small></span>
            <PixiNumberField v-model="damage[attacker.id]" clamp :labels="labels" :label="words.damageField" :minimum="0" />
            <span class="pixi-foes-row" role="group" :aria-label="attacker.name">
              <button
                v-for="seat in aimed"
                :key="seat.id"
                type="button"
                :data-foe="seat.id"
                :class="{ on: target[attacker.id] === seat.id }"
                :aria-pressed="target[attacker.id] === seat.id ? 'true' : 'false'"
                @click="target[attacker.id] = target[attacker.id] === seat.id ? null : seat.id"
              >
                {{ aimed.length > 1 ? seat.name : words.attacks }}
              </button>
            </span>
          </li>
        </ul>
        <div v-if="opponents.attackers.length" class="pixi-foes-row">
          <button type="button" class="primary" data-attack :disabled="!attacks.length" @click="emit('act', { verb: 'attack', attacks })">
            {{ words.attack.replace('{count}', String(total)) }}
          </button>
        </div>
      </template>

      <!-- One opponent: what the table cannot do by itself, and its counts to correct. -->
      <template v-else-if="foe">
        <p v-if="foe.note" class="pixi-foes-note">
          {{ foe.note }}
        </p>
        <div class="pixi-foes-row">
          <PixiNumberField v-model="amount" clamp :labels="labels" :label="words.number" :minimum="1" />
          <button v-for="act in acts" :key="act" type="button" class="suggested" :data-act="act" :disabled="!opponents.kept" @click="emit('act', { verb: 'act', id: foe.id, act, count: Number(amount) || 1 })">
            {{ words[act].replace('{count}', String(Number(amount) || 1)) }}
          </button>
        </div>
        <ul class="pixi-foes-counts" :aria-label="words.correct">
          <li v-for="count in counts" :key="`${count.key}:${count.card ?? ''}`" :data-count="count.key">
            <span>{{ count.label }}</span>
            <button type="button" data-step="down" :aria-label="`${count.label} −1`" :disabled="!opponents.kept" @click="change(count, -1)">
              ▼
            </button>
            <b>{{ count.value }}</b>
            <button type="button" data-step="up" :aria-label="`${count.label} +1`" :disabled="!opponents.kept" @click="change(count, 1)">
              ▲
            </button>
          </li>
        </ul>
      </template>

      <!-- This game: the setting, then what happened, turn by turn. -->
      <template v-else>
        <div class="pixi-foes-row" role="group" :aria-label="words.howMany">
          <span>{{ words.howMany }}</span>
          <button
            v-for="number in 4"
            :key="number"
            type="button"
            :data-number="number - 1"
            :class="{ on: opponents.setting.count === number - 1 }"
            :aria-pressed="opponents.setting.count === number - 1 ? 'true' : 'false'"
            @click="emit('act', { verb: 'setting', count: number - 1 })"
          >
            {{ number - 1 }}
          </button>
          <PixiNumberField
            v-if="opponents.setting.count"
            clamp
            :model-value="opponents.setting.life"
            :labels="labels"
            :label="words.startingLife"
            :minimum="1"
            :maximum="999"
            @update:model-value="setLife"
          />
        </div>
        <p v-for="seat in opponents.foes" :key="seat.id" :data-seat="seat.id">
          <b>{{ seat.name }}</b> · {{ words.seat.replace('{life}', String(seat.life)).replace('{library}', String(seat.library)) }}<template v-if="seat.note">
            · {{ seat.note }}
          </template>
        </p>
        <table v-if="opponents.turns.length" class="pixi-foes-figures">
          <thead>
            <tr>
              <th scope="col">
                {{ labels.turn }}
              </th>
              <th v-for="figure in figures" :key="figure" scope="col">
                {{ words[`figure${figure[0].toUpperCase()}${figure.slice(1)}`] }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in opponents.turns" :key="row.turn">
              <th scope="row">
                {{ row.turn }}
              </th>
              <td v-for="figure in figures" :key="figure">
                {{ row[figure] }}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">
                {{ words.total }}
              </th>
              <td v-for="figure in figures" :key="figure" :data-total="figure">
                {{ opponents.totals[figure] }}
              </td>
            </tr>
          </tfoot>
        </table>
        <p class="pixi-foes-small">
          {{ words.about }}
        </p>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import PixiNumberField from './PixiNumberField.vue';
import { PIXI_SANDBOX_OPPONENT_ACTS } from '../helpers/PixiSandboxOpponents.mjs';

/**
 * The passive opponents' one window: an attack (`panel` is `attack`), one
 * opponent (its id), or this game's setting and figures (`game`). `opponents`
 * is `scene.sandbox.opponents`; every choice is emitted as `act` and the host
 * answers with the next scene.
 */
const props = defineProps({
    opponents: { required: true, type: Object },
    labels: { required: true, type: Object },
});
const emit = defineEmits(['act']);

const acts = PIXI_SANDBOX_OPPONENT_ACTS;
const figures = ['damage', 'milled', 'drawn', 'mana'];
const panel = ref(null);
const amount = ref(1);
const damage = reactive({});
const target = reactive({});

const words = computed(() => props.labels.opponents);
const foe = computed(() => props.opponents.foes.find(entry => entry.id === props.opponents.panel) ?? null);
const aimed = computed(() => props.opponents.foes.filter(entry => entry.aimed));
const title = computed(() => (props.opponents.panel === 'attack' ? words.value.attackTitle : foe.value?.name ?? words.value.title));
const counts = computed(() => [
    ...['life', 'poison', 'library', 'hand', 'graveyard'].map(key => ({ key, label: words.value[key], value: foe.value[key] })),
    ...foe.value.commanders.map(card => ({ key: 'commander', card: card.id, label: words.value.commander.replace('{name}', () => card.name), value: card.count })),
]);
const attacks = computed(() => props.opponents.attackers.filter(({ id }) => target[id]).map(({ id }) => ({ id, foe: target[id], damage: Number(damage[id]) || 0 })));
const total = computed(() => attacks.value.reduce((sum, attack) => sum + attack.damage, 0));

// Proposed: every creature able to attack, at the first opponent still in the game.
watch(() => props.opponents.panel, shown => {
    if (shown !== 'attack') return;
    for (const attacker of props.opponents.attackers) {
        damage[attacker.id] = attacker.damage ?? 0;
        target[attacker.id] = attacker.ready ? aimed.value[0]?.id ?? null : null;
    }
}, { immediate: true });

const close = () => emit('act', { verb: 'close' });
const change = ({ card, key }, delta) => emit('act', { verb: 'change', id: foe.value.id, key, delta, ...(card ? { card } : {}) });
const sendAll = id => {
    for (const attacker of props.opponents.attackers) if (attacker.ready || target[attacker.id]) target[attacker.id] = id;
};
const setLife = life => {
    if (Number.isInteger(life) && life > 0) emit('act', { verb: 'setting', life });
};

onMounted(() => panel.value?.focus());
</script>

<style scoped>
.pixi-foes { position: absolute; z-index: 62; inset: 0; display: grid; place-items: center; background: rgb(0 0 0 / 55%); }
.pixi-foes-panel {
    display: grid;
    gap: 10px;
    box-sizing: border-box;
    width: min(620px, 96cqw);
    max-height: 96cqh;
    overflow: auto;
    padding: 14px 16px;
    border: 1px solid var(--gold-soft, #6b5a2c);
    border-radius: 10px;
    background: var(--panel, #101318);
    color: var(--ink, #ece6d6);
    font-size: 13px;
    outline: none;
}

.pixi-foes-panel header { display: flex; align-items: center; justify-content: space-between; }
.pixi-foes-panel h3 { margin: 0; font-size: 16px; }
.pixi-foes-panel p { margin: 0; }
.pixi-foes-panel ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pixi-foes-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pixi-foes-note { color: #ffb4a8; }
.pixi-foes-small { color: var(--muted, #9c968a); font-size: 12px; }

.pixi-foes-panel button,
.pixi-foes-panel :deep(button),
.pixi-foes-panel :deep(input) {
    box-sizing: border-box;
    min-height: 34px;
    padding: 4px 12px;
    border: 1px solid var(--line, rgb(255 255 255 / 16%));
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
}

.pixi-foes-panel button,
.pixi-foes-panel :deep(button) { cursor: pointer; }
.pixi-foes-panel button:disabled,
.pixi-foes-panel :deep(button:disabled) { opacity: .45; cursor: default; }
.pixi-foes-panel button:focus-visible,
.pixi-foes-panel :deep(input:focus-visible) { outline: 2px solid #facc15; outline-offset: 1px; }
.pixi-foes-panel button.on,
.pixi-foes-panel button.primary { border-color: #f4f1ea; background: #f4f1ea; color: #12161b; font-weight: 700; }
.pixi-foes-panel button.suggested { border-color: #e0b85c; color: #f6dfa6; }

.pixi-foes-attackers li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding-bottom: 6px; border-bottom: 1px solid rgb(255 255 255 / 8%); }
.pixi-foes-name { flex: 1 1 9em; min-width: 0; }
.pixi-foes-name small { display: block; color: var(--muted, #9c968a); }

.pixi-foes-panel .pixi-foes-counts { grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
.pixi-foes-counts li { display: grid; grid-template-columns: 1fr 40px 3.5ch 40px; align-items: center; gap: 6px; }
.pixi-foes-counts button { padding: 0; }
.pixi-foes-counts b { text-align: center; font-variant-numeric: tabular-nums; }

.pixi-foes-figures { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.pixi-foes-figures th,
.pixi-foes-figures td { padding: 3px 6px; text-align: right; }
.pixi-foes-figures th:first-child { text-align: left; }
.pixi-foes-figures thead th { color: var(--muted, #9c968a); font-weight: 600; }
.pixi-foes-figures tfoot { border-top: 1px solid var(--gold-soft, #6b5a2c); font-weight: 700; }

@container (max-height: 520px) {
    .pixi-foes-panel { gap: 6px; width: min(720px, 97cqw); padding: 8px 10px; }
}
</style>
