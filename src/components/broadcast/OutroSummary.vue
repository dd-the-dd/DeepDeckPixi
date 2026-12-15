<template>
  <section class="dd-bc dd-bc-scale dd-bc-shot bc-outro" :class="{ 'is-portrait': format === '9:16' }" data-test="outro">
    <div class="dd-bc-kicker">
      {{ t.result }}
    </div>
    <h2 class="dd-bc-headline bc-outro__headline" :style="winner ? { '--seat': winner.color } : null">
      {{ headline }}
    </h2>
    <div class="bc-outro__grid">
      <figure v-if="chart" class="bc-outro__chart" data-test="outro-momentum">
        <figcaption>
          <span class="dd-bc-micro">{{ t.momentum }}</span>
          <small>{{ estimate ? t.momentumEstimate : t.momentumAi }}</small>
        </figcaption>
        <div class="bc-outro__plot">
          <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" role="img" :aria-label="t.momentum">
            <defs>
              <linearGradient :id="`${uid}-fill`" x1="0" y1="0" x2="0" :y2="H" gradientUnits="userSpaceOnUse">
                <stop offset="0" :stop-color="chart.topColor" stop-opacity="0.55" />
                <stop offset="0.5" :stop-color="chart.topColor" stop-opacity="0.06" />
                <stop offset="0.5" :stop-color="chart.bottomColor" stop-opacity="0.06" />
                <stop offset="1" :stop-color="chart.bottomColor" stop-opacity="0.55" />
              </linearGradient>
            </defs>
            <line x1="0" :y1="H / 2" :x2="W" :y2="H / 2" class="bc-outro__mid" />
            <path v-if="chart.area" :d="chart.area" :fill="`url(#${uid}-fill)`" class="bc-outro__area" />
            <path
              v-for="line in chart.lines"
              :key="line.playerId"
              :d="line.path"
              :stroke="line.color"
              class="bc-outro__line"
            />
          </svg>
          <div class="bc-outro__marks">
            <span
              v-for="mark in chart.marks"
              :key="`${mark.frame}:${mark.label}`"
              :style="{ left: `${(mark.x / W) * 100}%`, top: `${(mark.y / H) * 100}%` }"
            ><b>{{ mark.label }}</b></span>
          </div>
        </div>
        <div v-if="chart.legend" class="bc-outro__legend">
          <span :style="{ color: chart.topColor }">{{ chart.legend.topGlyph }} {{ chart.legend.top }} ↑</span>
          <span :style="{ color: chart.bottomColor }">{{ chart.legend.bottomGlyph }} {{ chart.legend.bottom }} ↓</span>
        </div>
      </figure>
      <div v-if="card" class="bc-outro__card" data-test="outro-card">
        <div class="dd-bc-card" :style="imageStyle(card.imageUrl)" role="img" :aria-label="card.name" />
        <div class="bc-outro__card-text">
          <span class="dd-bc-tag">★ {{ t.cardOfTheMatch }}</span>
          <div class="bc-outro__card-name dd-bc-display">
            {{ card.name }}
          </div>
          <p v-if="card.reason">
            {{ card.reason }}
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, useId } from 'vue';
import './broadcast.css';
import {
    broadcastLabels, broadcastSeats, findContextCard, momentumPoints, pointsToPath,
} from './broadcastModel.mjs';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

const props = defineProps({
    /** Outro cue summary: `{ text?, winnerId? }`. */
    summary: { type: Object, default: null },
    players: { type: Array, default: () => [] },
    /** Momentum frames `{ frame, byPlayer }` of the whole game (Contract 3 `analyzeGame().momentum`). */
    momentum: { type: Array, default: () => [] },
    /** `'estimate'` labels the curve as an engine estimate. */
    momentumSource: { type: String, default: 'estimate' },
    /** Highlights `{ frame, score, cardName }`: the strongest ones are marked on the curve. */
    highlights: { type: Array, default: () => [] },
    /** `{ name, playerId, reason, imageUrl? }`. */
    cardOfTheMatch: { type: Object, default: null },
    matchContext: { type: Object, default: null },
    format: { type: String, default: '16:9' },
    labels: { type: Object, default: null },
});

const W = 300;
const H = 120;
const uid = `bc-outro-${useId()}`;
const t = computed(() => broadcastLabels(props.labels));
const seats = computed(() => broadcastSeats(props.players));
const colors = computed(() => new Map([...seats.value].map(([id, seat]) => [id, seat.color])));
const estimate = computed(() => props.momentumSource === 'estimate');

const winner = computed(() => {
    const id = props.summary?.winnerId;
    const player = props.players.find(entry => entry.id === id);
    if (!player) return null;
    const deck = props.matchContext?.status === 'ready' ? props.matchContext.players?.[id] : null;
    return { color: colors.value.get(id), name: deck?.deckName || player.name || '' };
});

const headline = computed(() => props.summary?.text
    || props.summary?.headline
    || (winner.value ? fillBroadcastLabel(t.value.outroWins, { name: winner.value.name }) : ''));

const chart = computed(() => {
    if (props.momentum.length < 2 || !props.players.length) return null;
    const ids = props.players.map(player => player.id);
    const lines = (ids.length === 2 ? [ids[0]] : ids).map(playerId => {
        const points = momentumPoints(props.momentum, playerId, W, H);
        return { color: ids.length === 2 ? '#edeae3' : colors.value.get(playerId), path: pointsToPath(points), playerId, points };
    }).filter(line => line.points.length > 1);
    if (!lines.length) return null;
    const main = lines[0].points;
    const area = ids.length === 2 ? `${pointsToPath(main)} L${main[main.length - 1].x} ${H / 2} L${main[0].x} ${H / 2} Z` : '';
    const name = id => {
        const deck = props.matchContext?.status === 'ready' ? props.matchContext.players?.[id] : null;
        return deck?.deckName || props.players.find(player => player.id === id)?.name || '';
    };
    const marks = [...props.highlights]
        .filter(entry => Number.isFinite(entry?.frame) && entry.cardName)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .filter((entry, index, list) => list.findIndex(other => other.frame === entry.frame) === index)
        .slice(0, 3)
        .map(entry => ({ frame: entry.frame, label: entry.cardName, ...pointAt(main, entry.frame) }))
        .filter(mark => mark.x !== null);
    return {
        area,
        bottomColor: colors.value.get(ids[1]) ?? '#4aa8ff',
        legend: ids.length === 2
            ? { bottom: name(ids[1]), bottomGlyph: seats.value.get(ids[1])?.glyph, top: name(ids[0]), topGlyph: seats.value.get(ids[0])?.glyph }
            : null,
        lines,
        marks,
        topColor: colors.value.get(ids[0]) ?? '#e0703c',
    };
});

const card = computed(() => {
    const best = props.cardOfTheMatch;
    if (!best?.name) return null;
    const found = findContextCard(props.matchContext, best.name, best.playerId);
    return { imageUrl: best.imageUrl || found?.imageUrl || '', name: best.name, reason: best.reason || '' };
});

/** Point of the curve at a frame, interpolated between the two nearest samples. */
function pointAt(points, frame) {
    if (!points.length) return { x: null, y: null };
    const after = points.findIndex(point => point.frame >= frame);
    if (after <= 0) return after === 0 ? { x: points[0].x, y: points[0].y } : { x: null, y: null };
    const a = points[after - 1];
    const b = points[after];
    const ratio = b.frame === a.frame ? 0 : (frame - a.frame) / (b.frame - a.frame);
    return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
}

function imageStyle(url) {
    const src = pixiImageUrl(url);
    return src ? { backgroundImage: `url("${src}")` } : {};
}
</script>

<style scoped>
.bc-outro.dd-bc-shot { gap: calc(28 * var(--bc-px)); }
.bc-outro__headline { animation: dd-bc-rise var(--bc-dur-base) 120ms var(--bc-ease-out) both; }
.bc-outro__headline[style] { color: color-mix(in srgb, var(--seat) 35%, var(--bc-ink)); }
.bc-outro__grid {
    display: grid;
    grid-template-columns: 1.4fr 1fr;
    gap: calc(48 * var(--bc-px));
    align-items: center;
    width: min(calc(1500 * var(--bc-px)), 100%);
}
.bc-outro__chart {
    position: relative;
    margin: 0;
    padding: calc(20 * var(--bc-px)) calc(24 * var(--bc-px));
    border: 1px solid var(--bc-line);
    border-radius: var(--bc-r-lg);
    background: var(--bc-surface);
    box-shadow: var(--bc-shadow-3);
    animation: dd-bc-slide-left 420ms 240ms var(--bc-ease-out) both;
}
.bc-outro__chart figcaption { display: flex; justify-content: space-between; align-items: center; margin-bottom: calc(14 * var(--bc-px)); color: var(--bc-muted); }
.bc-outro__chart figcaption small { padding: calc(2 * var(--bc-px)) calc(10 * var(--bc-px)); border: 1px solid var(--bc-line); border-radius: var(--bc-r-sm); font-size: var(--bc-fs-micro); }
.bc-outro__chart svg { display: block; width: 100%; height: calc(300 * var(--bc-px)); overflow: visible; }
.bc-outro__mid { stroke: rgba(255, 255, 255, 0.2); stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; }
.bc-outro__area { animation: dd-bc-fade 600ms 1.4s both; }
.bc-outro__line {
    fill: none;
    stroke-width: 3;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
    animation: bc-draw 1.4s 400ms var(--bc-ease-out) both;
}
.bc-outro__plot { position: relative; }
.bc-outro__marks { position: absolute; inset: 0; pointer-events: none; }
.bc-outro__marks span {
    position: absolute;
    width: calc(18 * var(--bc-px));
    height: calc(18 * var(--bc-px));
    border-radius: 50%;
    background: var(--bc-bg);
    box-shadow: 0 0 0 3px var(--bc-danger), 0 0 12px var(--bc-danger);
    transform: translate(-50%, -50%);
    animation: dd-bc-fade var(--bc-dur-fast) 1.6s both;
}
.bc-outro__marks b {
    position: absolute;
    bottom: calc(100% + 10 * var(--bc-px));
    left: 50%;
    padding: calc(2 * var(--bc-px)) calc(10 * var(--bc-px));
    border-radius: var(--bc-r-sm);
    background: var(--bc-danger-strong);
    color: #fff;
    font-size: var(--bc-fs-micro);
    font-weight: 700;
    white-space: nowrap;
    transform: translateX(-50%);
}
.bc-outro__legend { display: flex; justify-content: space-between; margin-top: calc(12 * var(--bc-px)); font-size: var(--bc-fs-small); font-weight: 700; }
.bc-outro__card { display: flex; gap: calc(24 * var(--bc-px)); align-items: center; animation: dd-bc-slide-right 420ms 360ms var(--bc-ease-out) both; }
.bc-outro__card .dd-bc-card { flex: none; width: calc(230 * var(--bc-px)); box-shadow: 0 0 0 3px var(--bc-key), 0 0 32px rgba(255, 224, 138, 0.4), var(--bc-shadow-3); }
.bc-outro__card-text { min-width: 0; }
.bc-outro__card-text .dd-bc-tag { font-size: var(--bc-fs-micro); }
.bc-outro__card-name { margin-top: calc(10 * var(--bc-px)); font-size: var(--bc-fs-headline); font-weight: 800; }
.bc-outro__card p { margin: calc(10 * var(--bc-px)) 0 0; color: var(--bc-ink-2); font-size: var(--bc-fs-body); }

.is-portrait .bc-outro__grid { grid-template-columns: 1fr; gap: calc(24 * var(--bc-px)); }
.is-portrait .bc-outro__chart svg { height: calc(180 * var(--bc-px)); }
.is-portrait .bc-outro__card .dd-bc-card { width: calc(150 * var(--bc-px)); }
.is-portrait .bc-outro__headline { max-width: 12em; }

@keyframes bc-draw { from { clip-path: inset(-10% 100% -10% 0); } to { clip-path: inset(-10% 0 -10% 0); } }
</style>
