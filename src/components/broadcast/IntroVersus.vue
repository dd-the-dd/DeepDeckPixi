<template>
  <section
    class="dd-bc dd-bc-scale dd-bc-shot bc-intro"
    :class="{ 'is-portrait': portrait, 'is-multi': decks.length > 2, 'is-compact': decks.length > 2 || portrait }"
    data-test="intro"
  >
    <div v-if="eventLine" class="dd-bc-kicker bc-intro__event">
      {{ eventLine }}
    </div>
    <div class="bc-intro__grid" :class="`has-${decks.length}`">
      <template v-for="(deck, index) in decks" :key="deck.id">
        <div v-if="decks.length === 2 && index === 1" class="bc-intro__vs dd-bc-display" aria-hidden="true">
          {{ t.versus }}
        </div>
        <article
          class="bc-deck"
          :class="{ 'is-right': mirrored && index === 1 }"
          :style="{ '--seat': deck.color, '--i': index }"
          data-test="intro-deck"
        >
          <header class="bc-deck__head">
            <div class="bc-deck__avatar dd-bc-art" :style="artStyle(deck.avatarUrl)" aria-hidden="true">
              <span v-if="!deck.avatarUrl">{{ deck.initials }}</span>
            </div>
            <div class="bc-deck__titles">
              <div class="bc-deck__seat">
                <span class="bc-deck__glyph" aria-hidden="true">{{ deck.glyph }}</span>
                <span class="dd-bc-micro">{{ deck.archetype }}</span>
                <span v-if="deck.colors.length" class="bc-deck__pips" aria-hidden="true">
                  <i v-for="colour in deck.colors" :key="colour" :class="`is-${colour.toLowerCase()}`" />
                </span>
              </div>
              <h2 class="bc-deck__name dd-bc-display">
                {{ deck.deckName }}
              </h2>
            </div>
          </header>
          <dl class="bc-deck__facts">
            <div v-if="deck.pilot">
              <dt class="dd-bc-micro">
                {{ t.pilot }}
              </dt>
              <dd>{{ deck.pilot }}</dd>
            </div>
            <div v-if="deck.record || deck.rating">
              <dt class="dd-bc-micro">
                {{ deck.record ? t.record : t.rating }}
              </dt>
              <dd>
                {{ deck.record || deck.rating }}<small v-if="deck.record && deck.rating"> · {{ deck.rating }}</small>
              </dd>
            </div>
            <div v-if="deck.typicalTurn">
              <dt class="dd-bc-micro">
                {{ t.typicalWin }}
              </dt>
              <dd>{{ deck.typicalTurn }}</dd>
            </div>
          </dl>
          <ol v-if="showTop && deck.top.length" class="bc-deck__top" data-test="intro-top">
            <li v-for="(card, rank) in deck.top" :key="card.name" :style="{ '--r': rank }">
              <b class="bc-deck__rank dd-bc-display" aria-hidden="true">{{ rank + 1 }}</b>
              <BroadcastCardImage
                :class="{ 'is-first': rank === 0 }"
                :name="card.name"
                :type-line="card.typeLine"
                :image-url="card.imageUrl"
                :color="deck.color"
              />
              <p>{{ card.reason }}</p>
            </li>
          </ol>
          <div v-if="deck.plan" class="bc-deck__plan" data-test="intro-plan">
            <div class="bc-deck__plan-head">
              <span class="dd-bc-micro">{{ t.plan }}</span>
              <strong>{{ deck.plan.label }}</strong>
              <em v-if="deck.planShare">{{ deck.planShare }}</em>
            </div>
            <PlanLine :pieces="deck.planPieces" :color="deck.color" art :names="!compact" />
          </div>
        </article>
      </template>
    </div>
    <div v-if="odds" class="bc-odds" data-test="intro-odds">
      <div v-if="odds.bar" class="bc-odds__bar" role="img" :aria-label="odds.text">
        <i :style="{ flexBasis: `${odds.bar.left * 100}%`, background: odds.bar.leftColor }" />
        <i :style="{ background: odds.bar.rightColor }" />
      </div>
      <div class="bc-odds__legend">
        <span v-if="odds.bar" class="bc-odds__side">{{ odds.bar.leftText }}</span>
        <strong>{{ odds.text }}</strong>
        <span v-if="odds.bar" class="bc-odds__side">{{ odds.bar.rightText }}</span>
      </div>
      <div v-if="odds.samples" class="bc-odds__samples">
        {{ odds.samples }}
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import './broadcast.css';
import {
    broadcastLabels, broadcastSeats, cardTypeLine, contextPlayer, formatCount, formatPercent, initials, mainPlan, planPieces,
} from './broadcastModel.mjs';
import BroadcastCardImage from './BroadcastCardImage.vue';
import PlanLine from './PlanLine.vue';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';
import { pixiRecordText } from '../../helpers/PixiTableModes.mjs';

const props = defineProps({
    /** Scene players `{ id, name, life, color? }` in seat order. */
    players: { type: Array, default: () => [] },
    /** Contract 2 match context, or null. */
    matchContext: { type: Object, default: null },
    /** Show the top three cards of each deck. */
    showTop: { type: Boolean, default: true },
    /** Show each deck's main plan as "the line". */
    showPlan: { type: Boolean, default: true },
    format: { type: String, default: '16:9' },
    labels: { type: Object, default: null },
    /**
     * Frame 0 of the director's momentum series (`{ [playerId]: share }`).
     * It starts from the context favourite, so the intro odds, the table's
     * win bar and the outro chart read one number. Null: the favourite alone.
     */
    opening: { type: Object, default: null },
});

const t = computed(() => broadcastLabels(props.labels));
const portrait = computed(() => props.format === '9:16');
const seats = computed(() => broadcastSeats(props.players));
const compact = computed(() => portrait.value || props.players.length > 2);
const mirrored = computed(() => props.players.length === 2 && !portrait.value);

const decks = computed(() => props.players.slice(0, 4).map(player => {
    const deck = contextPlayer(props.matchContext, player.id);
    const plan = props.showPlan ? mainPlan(deck) : null;
    const top = (deck?.top ?? []).slice(0, 3);
    const seat = seats.value.get(player.id);
    return {
        archetype: deck?.archetype || t.value.archetypeUnknown,
        avatarUrl: player.avatarUrl || top[0]?.imageUrl || '',
        color: seat.color,
        colors: Array.isArray(deck?.colors) ? deck.colors : [],
        deckName: deck?.deckName || player.deckName || player.name || '',
        glyph: seat.glyph,
        id: player.id,
        initials: initials(deck?.deckName || player.name),
        pilot: deck?.pilot?.label || player.name || '',
        plan,
        planPieces: plan ? planPieces(plan, [...top, ...(deck?.main ?? [])], [], [], t.value).map(piece => ({ ...piece, state: 'preview', stateLabel: '' })) : [],
        planShare: Number.isFinite(plan?.share) ? fillBroadcastLabel(t.value.planShare, { percent: formatPercent(plan.share, t.value.locale) }) : '',
        rating: Number.isFinite(deck?.rating) ? `${t.value.rating} ${deck.rating}` : '',
        record: [deck?.rank ? `#${deck.rank}` : '', pixiRecordText(deck?.record)].filter(Boolean).join(' · '),
        top: top.map(card => ({ ...card, typeLine: card.typeLine || cardTypeLine(deck, card.name) })),
        typicalTurn: Number.isFinite(plan?.typicalTurn ?? mainPlan(deck)?.typicalTurn)
            ? fillBroadcastLabel(t.value.turnValue, { turn: plan?.typicalTurn ?? mainPlan(deck).typicalTurn })
            : '',
    };
}));

const eventLine = computed(() => {
    const event = props.matchContext?.status === 'ready' ? props.matchContext.event : null;
    return event ? [event.label, event.stage, event.score].filter(Boolean).join(' · ') : '';
});

const odds = computed(() => {
    const favourite = props.matchContext?.status === 'ready' ? props.matchContext.favourite : null;
    const opening = props.opening && typeof props.opening === 'object' ? props.opening : null;
    const share = id => {
        const value = Number(opening?.[id]);
        if (Number.isFinite(value)) return value;
        if (favourite && Number.isFinite(favourite.winRate) && decks.value.length === 2) {
            return favourite.playerId === id ? favourite.winRate : 1 - favourite.winRate;
        }
        return null;
    };
    // The favourite: the context's, else the leader of the series' first frame.
    let favouriteId = favourite && Number.isFinite(favourite.winRate) ? favourite.playerId : null;
    if (!favouriteId && opening) {
        const ranked = decks.value.map(deck => [deck.id, share(deck.id)]).filter(([, value]) => Number.isFinite(value))
            .sort((left, right) => right[1] - left[1]);
        if (ranked.length && ranked[0][1] > 1 / decks.value.length + 0.02) favouriteId = ranked[0][0];
    }
    const deck = decks.value.find(entry => entry.id === favouriteId);
    const rate = deck ? share(deck.id) ?? favourite?.winRate : null;
    if (!deck || !Number.isFinite(rate)) return null;
    const locale = t.value.locale;
    const text = fillBroadcastLabel(t.value.odds, {
        name: fillBroadcastLabel(t.value.favourite, { name: deck.deckName }),
        percent: formatPercent(rate, locale),
    });
    const samples = favourite?.playerId === deck.id && Number.isFinite(favourite.samples) && favourite.samples > 0
        ? fillBroadcastLabel(t.value.oddsSamples, { count: formatCount(favourite.samples, locale) })
        : '';
    let bar = null;
    if (decks.value.length === 2) {
        const [left, right] = decks.value;
        const leftShare = Math.min(1, Math.max(0, share(left.id) ?? (left.id === deck.id ? rate : 1 - rate)));
        bar = {
            left: leftShare,
            leftColor: left.color,
            leftText: `${left.glyph} ${formatPercent(leftShare, locale)}`,
            rightColor: right.color,
            rightText: `${formatPercent(1 - leftShare, locale)} ${right.glyph}`,
        };
    }
    return { bar, samples, text };
});

function artStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-intro.dd-bc-shot {
    gap: calc(20 * var(--bc-px));
    /* Opaque: the table never shows through the introductions. */
    background:
        radial-gradient(ellipse 80% 70% at 50% 40%, var(--bc-surface) 0%, var(--bc-bg) 70%),
        var(--bc-bg);
    backdrop-filter: none;
}
/* Exit (inside the layer's shot transition): the decks slide apart and fade. */
.bc-intro.bc-shot-leave-active .bc-deck { animation: none; opacity: 0; transform: translateX(calc(-48 * var(--bc-px))); transition: opacity 200ms var(--bc-ease-in), transform 200ms var(--bc-ease-in); }
.bc-intro.bc-shot-leave-active .bc-deck.is-right { transform: translateX(calc(48 * var(--bc-px))); }
.bc-intro.bc-shot-leave-active .bc-odds, .bc-intro.bc-shot-leave-active .bc-intro__vs { opacity: 0; transition: opacity 160ms var(--bc-ease-in); }
.bc-intro__event { animation: dd-bc-fade var(--bc-dur-base) both; }
.bc-intro__grid { display: grid; width: 100%; gap: calc(20 * var(--bc-px)); }
.bc-intro__grid.has-2 { grid-template-columns: 1fr calc(110 * var(--bc-px)) 1fr; align-items: stretch; gap: 0; }
.bc-intro__grid.has-3, .bc-intro__grid.has-4 { grid-template-columns: 1fr 1fr; }
.bc-intro__grid.has-1 { width: min(calc(820 * var(--bc-px)), 100%); }

.bc-intro__vs {
    display: grid;
    place-items: center;
    color: var(--bc-key);
    font-size: var(--bc-fs-display);
    font-style: italic;
    font-weight: 800;
    text-shadow: 0 0 24px rgba(255, 224, 138, 0.45);
    animation: bc-vs 320ms 380ms var(--bc-ease-snap) both;
}

.bc-deck {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: calc(18 * var(--bc-px));
    min-width: 0;
    padding: calc(24 * var(--bc-px)) calc(28 * var(--bc-px));
    border: 1px solid color-mix(in srgb, var(--seat) 45%, transparent);
    border-top: calc(6 * var(--bc-px)) solid var(--seat);
    border-radius: var(--bc-r-lg);
    background: linear-gradient(180deg, color-mix(in srgb, var(--seat) 14%, var(--bc-surface)) 0%, var(--bc-surface) 45%);
    box-shadow: var(--bc-shadow-3);
    animation: dd-bc-slide-left 420ms var(--bc-ease-out) both;
    animation-delay: calc(var(--i) * 90ms);
}
.bc-deck.is-right { text-align: right; animation-name: dd-bc-slide-right; }
.bc-deck__head { display: flex; gap: calc(18 * var(--bc-px)); align-items: center; }
.bc-deck.is-right .bc-deck__head { flex-direction: row-reverse; }
.bc-deck__avatar {
    flex: none;
    display: grid;
    place-items: center;
    width: calc(88 * var(--bc-px));
    height: calc(88 * var(--bc-px));
    border-radius: 50%;
    box-shadow: 0 0 0 3px var(--seat);
    font-weight: 800;
}
.bc-deck__titles { min-width: 0; }
.bc-deck__seat { display: flex; gap: calc(10 * var(--bc-px)); align-items: center; color: var(--seat); }
.bc-deck.is-right .bc-deck__seat { justify-content: flex-end; }
.bc-deck__glyph { font-size: var(--bc-fs-small); }
.bc-deck__name {
    margin: calc(4 * var(--bc-px)) 0 0;
    font-size: var(--bc-fs-headline);
    font-weight: 800;
    letter-spacing: 0.01em;
    text-transform: uppercase;
    overflow-wrap: anywhere;
}
.bc-deck__pips { display: inline-flex; gap: calc(4 * var(--bc-px)); }
.bc-deck__pips i { width: calc(14 * var(--bc-px)); height: calc(14 * var(--bc-px)); border-radius: 50%; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6); background: #bbb; }
.bc-deck__pips i.is-w { background: #f6efd2; }
.bc-deck__pips i.is-u { background: #3f8ee0; }
.bc-deck__pips i.is-b { background: #4a3d4c; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.4); }
.bc-deck__pips i.is-r { background: #e2553b; }
.bc-deck__pips i.is-g { background: #3fa564; }

.bc-deck__facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(10 * var(--bc-px)); margin: 0; }
.bc-deck__facts > div { min-width: 0; padding: calc(10 * var(--bc-px)) calc(14 * var(--bc-px)); border-radius: var(--bc-r-md); background: var(--bc-surface-2); }
.bc-deck__facts dt { color: var(--bc-muted); }
.bc-deck__facts dd { margin: calc(4 * var(--bc-px)) 0 0; overflow: hidden; font-size: var(--bc-fs-body); font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.bc-deck__facts dd small { color: var(--bc-muted); font-size: var(--bc-fs-micro); font-weight: 600; }

.bc-deck__top { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(16 * var(--bc-px)); margin: 0; padding: 0; list-style: none; }
.bc-deck__top li { position: relative; min-width: 0; animation: dd-bc-rise var(--bc-dur-base) var(--bc-ease-out) both; animation-delay: calc(420ms + var(--i) * 90ms + var(--r) * 80ms); }
.bc-deck__top .dd-bc-card { width: 100%; }
.bc-deck__top .dd-bc-card.is-first { box-shadow: 0 0 0 3px var(--bc-key), 0 0 20px rgba(255, 224, 138, 0.35), var(--bc-shadow-2); }
.bc-deck__rank {
    position: absolute;
    z-index: 1;
    top: calc(-18 * var(--bc-px));
    left: calc(-18 * var(--bc-px));
    display: grid;
    place-items: center;
    width: calc(36 * var(--bc-px));
    height: calc(36 * var(--bc-px));
    border-radius: 50%;
    background: var(--bc-bg);
    box-shadow: 0 0 0 2px var(--bc-key);
    color: var(--bc-key);
    font-size: var(--bc-fs-small);
    font-weight: 800;
}
.bc-deck.is-right .bc-deck__rank { left: auto; right: calc(-18 * var(--bc-px)); }
.bc-deck__top p { margin: calc(8 * var(--bc-px)) 0 0; color: var(--bc-ink-2); font-size: var(--bc-fs-small); line-height: 1.25; text-align: left; }
.bc-deck.is-right .bc-deck__top p { text-align: right; }

.bc-deck__plan { display: flex; flex-direction: column; gap: calc(10 * var(--bc-px)); padding-top: calc(14 * var(--bc-px)); border-top: 1px solid var(--bc-line); }
.bc-deck__plan-head { display: flex; gap: calc(12 * var(--bc-px)); align-items: baseline; text-align: left; }
.bc-deck__plan-head .dd-bc-micro { color: var(--bc-muted); }
.bc-deck__plan-head strong { font-size: var(--bc-fs-body); }
.bc-deck__plan-head em { margin-left: auto; color: var(--bc-key); font-size: var(--bc-fs-small); font-style: normal; font-weight: 700; white-space: nowrap; }

.bc-odds { width: min(calc(900 * var(--bc-px)), 100%); animation: dd-bc-rise var(--bc-dur-base) 700ms var(--bc-ease-out) both; }
.bc-odds__bar { display: flex; height: calc(14 * var(--bc-px)); border-radius: var(--bc-r-sm); overflow: hidden; }
.bc-odds__bar i { display: block; flex: 1 1 0; }
.bc-odds__bar i:first-child { flex-grow: 0; border-right: 2px solid var(--bc-bg); }
.bc-odds__legend { display: flex; justify-content: space-between; gap: calc(16 * var(--bc-px)); align-items: baseline; margin-top: calc(8 * var(--bc-px)); font-size: var(--bc-fs-body); }
.bc-odds__legend strong { flex: 1; color: var(--bc-key); font-family: var(--bc-font-display); font-stretch: 75%; letter-spacing: 0.06em; text-align: center; text-transform: uppercase; }
.bc-odds__side { color: var(--bc-ink-2); font-weight: 700; white-space: nowrap; }
.bc-odds__samples { margin-top: calc(2 * var(--bc-px)); color: var(--bc-muted); font-size: var(--bc-fs-micro); text-align: center; }

/* Compact cards: three or four players, or 9:16. Top three as thumbnails. */
.is-compact .bc-deck { gap: calc(12 * var(--bc-px)); padding: calc(18 * var(--bc-px)) calc(20 * var(--bc-px)); }
.is-compact .bc-deck__avatar { width: calc(64 * var(--bc-px)); height: calc(64 * var(--bc-px)); }
.is-compact .bc-deck__name { font-size: var(--bc-fs-title); }
.is-compact .bc-deck__top { grid-template-columns: repeat(3, calc(72 * var(--bc-px))); }
.is-compact .bc-deck__top p { display: none; }
.is-compact .bc-deck__rank { width: calc(24 * var(--bc-px)); height: calc(24 * var(--bc-px)); font-size: var(--bc-fs-micro); top: calc(-10 * var(--bc-px)); left: calc(-10 * var(--bc-px)); }
.is-compact .bc-deck__facts { grid-template-columns: repeat(2, 1fr); }
.is-compact .bc-deck__facts > div:nth-child(3) { display: none; }
.is-multi .bc-deck__top { position: absolute; top: calc(18 * var(--bc-px)); right: calc(20 * var(--bc-px)); }
.is-multi .bc-deck__facts { margin-right: calc(256 * var(--bc-px)); }

.is-portrait .bc-intro__grid.has-2 { grid-template-columns: 1fr; grid-template-rows: auto calc(64 * var(--bc-px)) auto; }
.is-portrait .bc-intro__grid.has-3, .is-portrait .bc-intro__grid.has-4 { grid-template-columns: 1fr; gap: calc(10 * var(--bc-px)); }
.is-portrait.is-multi .bc-deck__plan { display: none; }
.is-portrait .bc-odds { width: 100%; }

@keyframes bc-vs { from { opacity: 0; transform: scale(2.2) rotate(-12deg); } }
</style>
