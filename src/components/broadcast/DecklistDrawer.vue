<template>
  <Transition name="bc-drawer">
    <aside
      v-if="open && deck"
      ref="panel"
      class="dd-bc bc-drawer"
      :class="[`is-${side === 'left' ? 'left' : 'right'}`, { 'is-portrait': format === '9:16' }]"
      :style="{ '--seat': deck.color }"
      role="dialog"
      :aria-label="fill(t.decklistOf, { name: deck.deckName })"
      tabindex="-1"
      data-test="decklist"
      @keydown.esc.stop="close"
    >
      <button type="button" class="bc-drawer__close" :aria-label="t.close" :title="t.close" @click="close">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
      </button>
      <nav v-if="tabs.length > 1" class="bc-drawer__tabs" :aria-label="t.decklistsTitle">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          :class="{ 'is-on': tab.id === deck.id }"
          :style="{ '--tab': tab.color }"
          :aria-pressed="tab.id === deck.id"
          data-test="decklist-tab"
          @click="emit('update:playerId', tab.id)"
        >
          <i aria-hidden="true">{{ tab.glyph }}</i>{{ tab.deckName }}
        </button>
      </nav>
      <header class="bc-drawer__head">
        <div class="dd-bc-micro bc-drawer__kicker">
          {{ t.decklist }}
        </div>
        <h3>{{ deck.deckName }}</h3>
        <small>{{ [deck.archetype, deck.pilot].filter(Boolean).join(' · ') }}</small>
      </header>
      <section v-for="group in deck.groups" :key="group.id" class="bc-drawer__group">
        <h4>
          <span>{{ group.label }}</span><b>{{ group.count }}</b>
        </h4>
        <ul>
          <li v-for="card in group.cards" :key="card.name" :class="{ 'is-top': card.rank }" data-test="decklist-card">
            <b class="bc-drawer__count">{{ card.count }}</b>
            <i class="bc-drawer__art dd-bc-art" :style="artStyle(card.imageUrl)" aria-hidden="true" />
            <span class="bc-drawer__name">{{ card.name }}</span>
            <em v-if="card.rank" class="bc-drawer__rank" :title="fill(t.rank, { rank: card.rank })">#{{ card.rank }}</em>
            <em v-if="card.tone === 'good'" class="bc-drawer__tone is-good">{{ t.toneGood }}</em>
            <em v-else-if="card.tone === 'bad'" class="bc-drawer__tone is-bad">{{ t.toneBad }}</em>
          </li>
        </ul>
      </section>
    </aside>
  </Transition>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import './broadcast.css';
import { broadcastLabels, broadcastSeats, contextPlayer } from './broadcastModel.mjs';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

const props = defineProps({
    open: { type: Boolean, default: false },
    /** The player whose list is shown; spectators can switch to every other deck. */
    playerId: { type: String, default: null },
    matchContext: { type: Object, default: null },
    players: { type: Array, default: () => [] },
    /** Edge the drawer slides from: open it on the side away from the plate it came from. */
    side: { type: String, default: 'right' },
    format: { type: String, default: '16:9' },
    labels: { type: Object, default: null },
});
const emit = defineEmits(['close', 'update:playerId']);

const panel = ref(null);
const t = computed(() => broadcastLabels(props.labels));
const fill = fillBroadcastLabel;
const seats = computed(() => broadcastSeats(props.players));

const TYPE_ORDER = ['creature', 'planeswalker', 'instant', 'sorcery', 'artifact', 'enchantment', 'land', 'other'];
const TYPE_LABEL = {
    artifact: 'typeArtifact', creature: 'typeCreature', enchantment: 'typeEnchantment', instant: 'typeInstant',
    land: 'typeLand', other: 'typeOther', planeswalker: 'typePlaneswalker', sorcery: 'typeSorcery',
};

const tabs = computed(() => props.players
    .map(player => ({ player, deck: contextPlayer(props.matchContext, player.id) }))
    .filter(entry => entry.deck)
    .map(({ player, deck }) => ({ ...seats.value.get(player.id), deckName: deck.deckName || player.name, id: player.id })));

const deck = computed(() => {
    const id = props.playerId ?? tabs.value[0]?.id;
    const entry = contextPlayer(props.matchContext, id);
    if (!entry) return null;
    const player = props.players.find(candidate => candidate.id === id);
    const main = Array.isArray(entry.main) ? entry.main : [];
    const typed = main.some(card => cardType(card));
    const groups = typed
        ? TYPE_ORDER.map(type => ({ cards: main.filter(card => (cardType(card) ?? 'other') === type), id: type, label: t.value[TYPE_LABEL[type]] }))
        : [{ cards: main, id: 'main', label: t.value.main }];
    const side = Array.isArray(entry.sideboard) ? entry.sideboard : [];
    if (side.length) groups.push({ cards: side, id: 'sideboard', label: t.value.sideboard });
    return {
        archetype: entry.archetype || '',
        color: seats.value.get(id)?.color ?? '#ffe08a',
        deckName: entry.deckName || player?.name || '',
        groups: groups.filter(group => group.cards.length).map(group => ({
            ...group,
            count: group.cards.reduce((sum, card) => sum + (Number(card.count) || 0), 0),
        })),
        id,
        pilot: entry.pilot?.label || '',
    };
});

/** Card type from an optional `type` / `typeLine` field of the list entry. */
function cardType(card) {
    const line = String(card?.type ?? card?.typeLine ?? '').toLowerCase();
    if (!line) return null;
    if (line.includes('land')) return 'land';
    return TYPE_ORDER.find(type => line.includes(type)) ?? 'other';
}

function close() {
    emit('close');
}

function onWindowKey(event) {
    if (event.key === 'Escape' && props.open) close();
}

watch(() => props.open, async open => {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', onWindowKey);
    if (!open) return;
    window.addEventListener('keydown', onWindowKey);
    await nextTick();
    panel.value?.focus?.({ preventScroll: true });
}, { immediate: true });

onBeforeUnmount(() => {
    if (typeof window !== 'undefined') window.removeEventListener('keydown', onWindowKey);
});

function artStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-drawer {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: min(380px, 92%);
    padding: 18px 16px 24px 20px;
    border: 1px solid var(--bc-line);
    background: var(--bc-surface);
    box-shadow: var(--bc-shadow-3);
    overflow-y: auto;
    pointer-events: auto;
    outline: none;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}
.bc-drawer.is-right { right: 0; border-right: 0; border-radius: var(--bc-r-lg) 0 0 var(--bc-r-lg); box-shadow: inset 4px 0 0 var(--seat), var(--bc-shadow-3); }
.bc-drawer.is-left { left: 0; border-left: 0; border-radius: 0 var(--bc-r-lg) var(--bc-r-lg) 0; box-shadow: inset -4px 0 0 var(--seat), var(--bc-shadow-3); }
.bc-drawer__close {
    position: absolute;
    top: 14px;
    right: 14px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--bc-line);
    border-radius: 50%;
    background: var(--bc-surface-2);
    color: var(--bc-muted);
    cursor: pointer;
}
.bc-drawer__close:hover, .bc-drawer__close:focus-visible { color: var(--bc-ink); border-color: rgba(255, 255, 255, 0.35); }
.bc-drawer__close svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.bc-drawer__tabs { display: flex; flex-wrap: wrap; gap: 6px; padding-right: 40px; }
.bc-drawer__tabs button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-md);
    background: var(--bc-surface-2);
    color: var(--bc-ink-2);
    font: inherit;
    font-size: var(--bc-fs-small);
    cursor: pointer;
}
.bc-drawer__tabs button i { color: var(--tab); font-style: normal; }
.bc-drawer__tabs button.is-on { border-color: var(--tab); color: var(--bc-ink); box-shadow: inset 0 -2px 0 var(--tab); }
.bc-drawer__kicker { color: var(--seat); }
.bc-drawer__head h3 { margin: 2px 0; font-family: var(--bc-font-display); font-size: var(--bc-fs-headline); font-stretch: 75%; font-weight: 800; line-height: 1; text-transform: uppercase; }
.bc-drawer__head small { color: var(--bc-muted); font-size: var(--bc-fs-small); }
.bc-drawer__group h4 {
    display: flex;
    justify-content: space-between;
    margin: 0 0 6px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--bc-line);
    color: var(--bc-muted);
    font-size: var(--bc-fs-micro);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
}
.bc-drawer__group h4 b { color: var(--bc-ink); }
.bc-drawer__group ul { margin: 0; padding: 0; list-style: none; }
.bc-drawer__group li { display: flex; align-items: center; gap: 8px; padding: 4px; border-radius: var(--bc-r-sm); font-size: var(--bc-fs-small); }
.bc-drawer__group li:nth-child(odd) { background: rgba(255, 255, 255, 0.025); }
.bc-drawer__count { width: 20px; color: var(--bc-ink); font-family: var(--bc-font-display); font-weight: 800; text-align: right; }
.bc-drawer__art { flex: none; width: 44px; height: 24px; border-radius: var(--bc-r-sm); }
.bc-drawer__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-drawer__rank, .bc-drawer__tone { flex: none; padding: 1px 6px; font-size: var(--bc-fs-micro); font-style: normal; font-weight: 700; }
/* Rank and tone are different shapes, not only different colours. */
.bc-drawer__rank { border-radius: var(--bc-r-sm); background: var(--bc-key); color: var(--bc-on-fill); }
.bc-drawer__tone { border-radius: var(--bc-r-md); border: 1px solid currentColor; }
.bc-drawer__tone.is-good { color: var(--bc-good); }
.bc-drawer__tone.is-good::before { content: "+ "; }
.bc-drawer__tone.is-bad { color: var(--bc-danger); }
.bc-drawer__tone.is-bad::before { content: "− "; }
.is-portrait { top: auto; right: 0; left: 0; width: 100%; height: 62%; border-radius: var(--bc-r-lg) var(--bc-r-lg) 0 0; }
.bc-drawer-enter-active, .bc-drawer-leave-active { transition: transform var(--bc-dur-base) var(--bc-ease-out), opacity var(--bc-dur-base); }
.bc-drawer-enter-from.is-right, .bc-drawer-leave-to.is-right { transform: translateX(102%); opacity: 0.4; }
.bc-drawer-enter-from.is-left, .bc-drawer-leave-to.is-left { transform: translateX(-102%); opacity: 0.4; }
.is-portrait.bc-drawer-enter-from, .is-portrait.bc-drawer-leave-to { transform: translateY(102%); }
</style>
