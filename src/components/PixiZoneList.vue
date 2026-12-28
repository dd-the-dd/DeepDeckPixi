<template>
  <section
    class="pixi-zone-list"
    :data-zone="zone.id"
    :data-player-id="player.id"
    :aria-label="title"
  >
    <header class="pixi-zone-list-head">
      <strong>{{ title }}</strong>
      <span class="pixi-zone-list-count">{{ list.total }}</span>
      <button
        type="button"
        class="pixi-zone-list-open"
        :title="labels.zoneListOpen"
        :aria-label="`${labels.zoneListOpen} · ${title}`"
        @click="emit('open-zone')"
      >
        ⤢
      </button>
    </header>
    <ul class="pixi-zone-list-names">
      <li v-for="entry in list.entries" :key="entry.id">
        <button
          type="button"
          :data-card-id="entry.card.id"
          :class="{ on: previewName === entry.name, usable: entry.card.playable || (highlight && (entry.card.actionable || entry.card.targetable)) }"
          @mouseenter="emit('hover', entry.card)"
          @mouseleave="emit('leave')"
          @focus="emit('hover', entry.card)"
          @blur="emit('leave')"
          @pointerdown="emit('press', entry.card, $event)"
          @click="emit('pick', entry.card, $event)"
        >
          <span>{{ entry.name }}</span>
          <b v-if="entry.count > 1">×{{ entry.count }}</b>
        </button>
      </li>
      <li v-if="list.hidden" class="pixi-zone-list-hidden">
        {{ list.hidden }} {{ labels.zoneListHidden }}
      </li>
    </ul>
  </section>
</template>

<script setup>
// One zone of one player unrolled as a list of names (see PixiZoneLists.mjs):
// the same component for every pile and every seat, in a sandbox or a match.
import { computed } from 'vue';
import { pixiZoneListEntries } from '../helpers/PixiZoneLists.mjs';

const props = defineProps({
    player: { required: true, type: Object },
    zone: { required: true, type: Object },
    labels: { required: true, type: Object },
    // The name of the card whose preview shows, to mark it.
    previewName: { default: '', type: String },
    // Mark the cards that can be acted on (a match; in a sandbox they all can).
    highlight: { default: false, type: Boolean },
});
const emit = defineEmits(['hover', 'leave', 'pick', 'press', 'open-zone']);

const list = computed(() => pixiZoneListEntries(props.zone));
const title = computed(() => {
    const name = props.labels.zoneNames?.[props.zone.id] ?? props.zone.id;
    return props.player.local ? name : `${name} ${props.labels.zoneOf} ${props.player.name}`;
});
</script>

<style scoped>
.pixi-zone-list {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    min-height: 0;
    width: max(150px, 14cqw);
    max-width: 100%;
    padding: .5cqh .7cqh;
    border: 1px solid var(--line);
    border-radius: 1cqh;
    background: rgb(12 14 18 / 92%);
    color: var(--ink);
    font-size: max(11px, 1.35cqh);
}

.pixi-zone-list-head {
    display: flex;
    align-items: center;
    gap: .6cqh;
}

.pixi-zone-list-head strong {
    overflow: hidden;
    flex: 1;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-zone-list-count { color: var(--gold-soft); font-weight: 700; }

.pixi-zone-list-open {
    padding: 0 .5cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
}

.pixi-zone-list-names {
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgb(255 255 255 / 22%) transparent;
    min-height: 0;
    max-height: max(120px, 22cqh);
    margin: .4cqh 0 0;
    padding: 0;
    list-style: none;
}

.pixi-zone-list-names button {
    display: flex;
    justify-content: space-between;
    gap: .6cqh;
    width: 100%;
    padding: .25cqh .4cqh;
    border: 0;
    border-radius: .5cqh;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    /* A finger scrolls the list up and down, and drags a card out of it sideways. */
    touch-action: pan-y;
}

@media (pointer: coarse) {
    .pixi-zone-list-names button { align-items: center; min-height: 28px; }
    .pixi-zone-list-open { min-width: 28px; min-height: 28px; }
}

.pixi-zone-list-names button span {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-zone-list-names button:hover,
.pixi-zone-list-names button:focus-visible,
.pixi-zone-list-names button.on { background: rgb(255 255 255 / 10%); outline: none; }

.pixi-zone-list-names button.usable { box-shadow: inset 2px 0 0 #59b3ff; }

.pixi-zone-list-names b { color: var(--gold-soft); }

/* A phone on its side: smaller names, in the seat's own column (see the table's CSS). */
@container (max-height: 520px) {
    .pixi-zone-list { padding: 2px 4px; font-size: 10px; }
    .pixi-zone-list-head { gap: 3px; }
    /* A scrollbar would hide the counts of a list this narrow: it scrolls without one. */
    .pixi-zone-list-names { margin-top: 1px; scrollbar-width: none; }
}

.pixi-zone-list-hidden {
    margin: .3cqh 0 0;
    padding: .25cqh .4cqh;
    color: var(--muted, #9aa3ad);
    font-style: italic;
}
</style>
