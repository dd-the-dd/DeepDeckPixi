<template>
  <section class="dd-bc dd-bc-scale dd-bc-shot bc-outro" :class="{ 'is-portrait': format === '9:16' }" data-test="outro">
    <div class="bc-outro__grid">
      <header class="bc-outro__head">
        <div class="dd-bc-kicker">
          {{ t.result }}
        </div>
        <h2 class="bc-outro__headline dd-bc-display" :style="winner ? { '--seat': winner.color } : null">
          {{ headline }}
        </h2>
        <div v-if="score" class="bc-outro__score dd-bc-display" data-test="outro-score">
          {{ score }}
        </div>
      </header>
      <ol v-if="chips.length" class="bc-outro__chips" data-test="outro-highlights">
        <li v-for="chip in chips" :key="`${chip.frame}:${chip.label}`" :style="{ '--seat': chip.color }">
          <span class="dd-bc-tag">{{ chip.reason }}</span>
          <strong><i aria-hidden="true">{{ chip.glyph }}</i> {{ chip.label }}</strong>
        </li>
      </ol>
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
                <stop :offset="chart.midOffset" :stop-color="chart.topColor" stop-opacity="0.06" />
                <stop :offset="chart.midOffset" :stop-color="chart.bottomColor" stop-opacity="0.06" />
                <stop offset="1" :stop-color="chart.bottomColor" stop-opacity="0.55" />
              </linearGradient>
            </defs>
            <line v-if="chart.midY !== null" x1="0" :y1="chart.midY" :x2="W" :y2="chart.midY" class="bc-outro__mid" />
            <path v-if="chart.area" :d="chart.area" :fill="`url(#${uid}-fill)`" class="bc-outro__area" />
            <path
              v-for="line in chart.lines"
              :key="line.playerId"
              :d="line.path"
              :stroke="line.color"
              :class="{ 'is-faded': line.faded }"
              :style="{ strokeWidth: `${line.width}px` }"
              class="bc-outro__line"
            />
          </svg>
          <span
            v-if="chart.midY !== null"
            class="bc-outro__even"
            :style="{ top: `${(chart.midY / H) * 100}%` }"
            data-test="outro-even"
          >{{ t.momentumEven }}</span>
          <div class="bc-outro__marks">
            <span
              v-for="mark in chart.marks"
              :key="`${mark.frame}:${mark.label}`"
              :class="`is-${mark.side}`"
              :style="{ left: `${(mark.x / W) * 100}%`, top: `${(mark.y / H) * 100}%`, '--mark': mark.color }"
              :data-side="mark.side"
              :data-player="mark.playerId"
              data-test="outro-mark"
            ><b :style="{ '--lane': mark.lane }">{{ mark.glyph ? `${mark.glyph} ` : '' }}{{ mark.label }}</b></span>
          </div>
        </div>
        <div v-if="chart.legend" class="bc-outro__legend">
          <span :style="{ color: chart.topColor }">{{ chart.legend.topGlyph }} {{ chart.legend.top }} ↑</span>
          <span :style="{ color: chart.bottomColor }">{{ chart.legend.bottomGlyph }} {{ chart.legend.bottom }} ↓</span>
        </div>
      </figure>
      <div v-if="card" class="bc-outro__card" data-test="outro-card">
        <BroadcastCardImage :name="card.name" :mana-cost="card.manaCost || ''" :type-line="card.typeLine" :image-url="card.imageUrl" :color="card.color" />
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
import BroadcastCardImage from './BroadcastCardImage.vue';
import {
    HIGHLIGHT_REASON_LABELS, broadcastLabels, broadcastSeats, findContextCard, momentumDomain, momentumPoints, pointsToPath,
} from './broadcastModel.mjs';
import { fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';

const props = defineProps({
    /** Outro cue summary: `{ text?, winnerId?, score? }`. */
    summary: { type: Object, default: null },
    players: { type: Array, default: () => [] },
    /** Momentum frames `{ frame, byPlayer }` of the whole game (Contract 3 `analyzeGame().momentum`). */
    momentum: { type: Array, default: () => [] },
    /** `'estimate'` labels the curve as an engine estimate. */
    momentumSource: { type: String, default: 'estimate' },
    /**
     * Director markers `{ frame, label, kind, playerId }` (summary.markers, at
     * most 3, already spaced). Without them the strongest highlights are marked.
     */
    markers: { type: Array, default: null },
    /** Highlights `{ frame, score, cardName }`: the outro chips, and the marks without `markers`. */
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
    const duel = ids.length === 2;
    const winnerId = props.summary?.winnerId ?? null;
    // Duel: seat a's share (seat b mirrors it). 4p: one line per player.
    const plotted = duel ? [ids[0]] : ids;
    const domain = momentumDomain(props.momentum, plotted);
    const [low, high] = domain;
    const lines = plotted.map(playerId => {
        const points = momentumPoints(props.momentum, playerId, W, H, domain);
        const faded = !duel && winnerId !== null && playerId !== winnerId;
        return {
            color: duel ? '#edeae3' : colors.value.get(playerId),
            faded,
            path: pointsToPath(points),
            playerId,
            points,
            width: duel || playerId === winnerId || winnerId === null ? 3 : 1.5,
        };
    }).filter(line => line.points.length > 1);
    if (!lines.length) return null;
    const main = lines[0].points;
    const midY = low < 0.5 && high > 0.5 ? Math.round(((high - 0.5) / (high - low)) * H * 10) / 10 : null;
    const areaBase = midY ?? (high <= 0.5 ? 0 : H);
    const area = duel ? `${pointsToPath(main)} L${main[main.length - 1].x} ${areaBase} L${main[0].x} ${areaBase} Z` : '';
    const name = id => {
        const deck = props.matchContext?.status === 'ready' ? props.matchContext.players?.[id] : null;
        return deck?.deckName || props.players.find(player => player.id === id)?.name || '';
    };
    const source = Array.isArray(props.markers)
        ? props.markers.filter(entry => Number.isFinite(entry?.frame) && entry.label).slice(0, 3)
        : [...props.highlights]
            .filter(entry => Number.isFinite(entry?.frame) && entry.cardName)
            .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
            .filter((entry, index, list) => list.findIndex(other => other.frame === entry.frame) === index)
            .slice(0, 3)
            .map(entry => ({ frame: entry.frame, kind: entry.kind, label: entry.cardName, playerId: entry.playerId }));
    // A marker sits on its player's line in 4p (the win on the winner's),
    // on the duel curve otherwise, in its player's seat colour.
    const lineOf = id => lines.find(line => line.playerId === id)?.points ?? main;
    const marks = source
        .map(entry => {
            const playerId = entry.kind === 'gameWon' ? (winnerId ?? entry.playerId ?? null) : (entry.playerId ?? null);
            return {
                color: colors.value.get(playerId) ?? 'var(--bc-danger)',
                frame: entry.frame,
                glyph: entry.kind === 'gameWon' ? seats.value.get(playerId)?.glyph ?? '' : '',
                label: entry.label,
                playerId,
                ...pointAt(duel ? main : lineOf(playerId), entry.frame),
            };
        })
        .filter(mark => mark.x !== null)
        .sort((a, b) => a.x - b.x)
        .map((mark, index) => ({ ...mark, ...markPlacement(mark, index) }));
    return {
        area,
        bottomColor: colors.value.get(ids[1]) ?? '#4aa8ff',
        domain,
        legend: duel
            ? { bottom: name(ids[1]), bottomGlyph: seats.value.get(ids[1])?.glyph, top: name(ids[0]), topGlyph: seats.value.get(ids[0])?.glyph }
            : null,
        lines,
        marks,
        midOffset: midY === null ? (high <= 0.5 ? 0 : 1) : midY / H,
        midY,
        topColor: colors.value.get(ids[0]) ?? '#e0703c',
    };
});

const card = computed(() => {
    const best = props.cardOfTheMatch;
    if (!best?.name) return null;
    const found = findContextCard(props.matchContext, best.name, best.playerId);
    return {
        color: colors.value.get(best.playerId) ?? null,
        imageUrl: best.imageUrl || found?.imageUrl || '',
        name: best.name,
        reason: best.reason || '',
        typeLine: best.typeLine || found?.typeLine || '',
    };
});

/**
 * Marker labels never overlap: by x order they alternate above and below the
 * curve, and a marker too close to the top or bottom edge flips inside.
 * `lane` stacks a second label on the same side a step further out.
 */
function markPlacement(mark, index) {
    let side = index % 2 === 0 ? 'above' : 'below';
    if (side === 'above' && mark.y < H * 0.22) side = 'below';
    else if (side === 'below' && mark.y > H * 0.78) side = 'above';
    return { lane: index >= 2 ? 1 : 0, side };
}

/** Highlight chips: the three strongest highlights, one per card. */
const chips = computed(() => [...props.highlights]
    .filter(entry => entry?.cardName || entry?.text)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .filter((entry, index, list) => list.findIndex(other => (other.cardName || other.text) === (entry.cardName || entry.text)) === index)
    .slice(0, 3)
    .map(entry => ({
        color: seats.value.get(entry.playerId)?.color ?? 'var(--bc-key)',
        frame: entry.frame,
        glyph: seats.value.get(entry.playerId)?.glyph ?? '',
        label: entry.cardName || entry.text,
        reason: t.value[HIGHLIGHT_REASON_LABELS[entry.kind]] ?? t.value.reasonKeyCard,
    })));

/** Match score under the headline, from the summary only: the event's score predates this game. */
const score = computed(() => props.summary?.score || '');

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

</script>

<style scoped>
/* A 2 x 2 grid filling the title-safe frame: result and score | highlights,
   momentum chart | card of the match. */
.bc-outro.dd-bc-shot { justify-content: stretch; align-items: stretch; }
.bc-outro__grid {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 960fr) minmax(0, 640fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: calc(40 * var(--bc-px)) calc(48 * var(--bc-px));
    width: 100%;
    min-height: 0;
}
.bc-outro__head { align-self: end; display: flex; flex-direction: column; gap: calc(10 * var(--bc-px)); animation: dd-bc-rise var(--bc-dur-base) 120ms var(--bc-ease-out) both; }
.bc-outro__headline { margin: 0; font-size: calc(56 * var(--bc-px)); font-weight: 800; text-wrap: balance; }
.bc-outro__headline[style] { color: color-mix(in srgb, var(--seat) 35%, var(--bc-ink)); }
.bc-outro__score {
    align-self: flex-start;
    padding: calc(4 * var(--bc-px)) calc(16 * var(--bc-px));
    border-radius: var(--bc-r-md);
    background: var(--bc-surface-2);
    color: var(--bc-key);
    font-size: var(--bc-fs-title);
    font-weight: 800;
    letter-spacing: 0.04em;
}
.bc-outro__chips { align-self: end; display: flex; flex-direction: column; gap: calc(12 * var(--bc-px)); margin: 0; padding: 0; list-style: none; }
.bc-outro__chips li {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--bc-px));
    padding: calc(10 * var(--bc-px)) calc(16 * var(--bc-px)) calc(10 * var(--bc-px)) 0;
    border: 1px solid var(--bc-line);
    border-left: calc(4 * var(--bc-px)) solid var(--seat);
    border-radius: var(--bc-r-md);
    background: var(--bc-surface);
    animation: dd-bc-slide-right var(--bc-dur-base) var(--bc-ease-out) both;
}
.bc-outro__chips li:nth-child(2) { animation-delay: 80ms; }
.bc-outro__chips li:nth-child(3) { animation-delay: 160ms; }
.bc-outro__chips .dd-bc-tag { font-size: var(--bc-fs-micro); }
.bc-outro__chips strong { min-width: 0; overflow: hidden; font-size: var(--bc-fs-body); text-overflow: ellipsis; white-space: nowrap; }
.bc-outro__chips i { color: var(--seat); font-style: normal; }
.bc-outro__chart {
    display: flex;
    flex-direction: column;
    min-height: 0;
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
/* Room above and below the curve for the marker labels. */
.bc-outro__plot { position: relative; flex: 1; min-height: calc(260 * var(--bc-px)); margin: calc(44 * var(--bc-px)) 0; }
.bc-outro__plot svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; overflow: visible; }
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
.bc-outro__marks { position: absolute; inset: 0; pointer-events: none; }
.bc-outro__line.is-faded { opacity: 0.5; }
.bc-outro__even {
    position: absolute;
    right: 0;
    color: var(--bc-muted);
    font-size: var(--bc-fs-micro);
    transform: translateY(-120%);
}
.bc-outro__marks span {
    --mark: var(--bc-danger);
    position: absolute;
    width: calc(18 * var(--bc-px));
    height: calc(18 * var(--bc-px));
    border-radius: 50%;
    background: var(--bc-bg);
    box-shadow: 0 0 0 3px var(--mark), 0 0 12px var(--mark);
    transform: translate(-50%, -50%);
    animation: dd-bc-fade var(--bc-dur-fast) 1.6s both;
}
.bc-outro__marks b {
    --lane: 0;
    position: absolute;
    left: 50%;
    padding: calc(2 * var(--bc-px)) calc(10 * var(--bc-px));
    border-radius: var(--bc-r-sm);
    background: color-mix(in srgb, var(--mark) 70%, #000);
    color: #fff;
    font-size: var(--bc-fs-micro);
    font-weight: 700;
    white-space: nowrap;
    transform: translateX(-50%);
}
.bc-outro__marks .is-above b { bottom: calc(100% + 10 * var(--bc-px) + var(--lane) * 34 * var(--bc-px)); }
.bc-outro__marks .is-below b { top: calc(100% + 10 * var(--bc-px) + var(--lane) * 34 * var(--bc-px)); }
.bc-outro__legend { display: flex; justify-content: space-between; font-size: var(--bc-fs-small); font-weight: 700; }
.bc-outro__card { display: flex; gap: calc(28 * var(--bc-px)); align-items: center; min-height: 0; animation: dd-bc-slide-right 420ms 360ms var(--bc-ease-out) both; }
.bc-outro__card .dd-bc-card { flex: none; height: calc(360 * var(--bc-px)); box-shadow: 0 0 0 3px var(--bc-key), 0 0 32px rgba(255, 224, 138, 0.4), var(--bc-shadow-3); }
.bc-outro__card-text { min-width: 0; }
.bc-outro__card-text .dd-bc-tag { font-size: var(--bc-fs-micro); }
.bc-outro__card-name { margin-top: calc(10 * var(--bc-px)); font-size: var(--bc-fs-headline); font-weight: 800; }
.bc-outro__card p { margin: calc(10 * var(--bc-px)) 0 0; color: var(--bc-ink-2); font-size: var(--bc-fs-body); }

/* 9:16: one column, chips hidden (the caption band holds the story). */
.is-portrait .bc-outro__grid { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; }
.is-portrait .bc-outro__chips { display: none; }
.is-portrait .bc-outro__headline { font-size: var(--bc-fs-headline); }
.is-portrait .bc-outro__plot { min-height: calc(160 * var(--bc-px)); }
.is-portrait .bc-outro__card .dd-bc-card { height: calc(210 * var(--bc-px)); }

@keyframes bc-draw { from { clip-path: inset(-10% 100% -10% 0); } to { clip-path: inset(-10% 0 -10% 0); } }
</style>
