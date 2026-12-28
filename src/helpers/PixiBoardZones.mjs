/**
 * Where the unrolled zones lie around the local player's board, as cards: the
 * graveyard in a column on the left, exile in a row at the bottom beside the
 * hand, the sideboard in a row along the top. Pure geometry, in table pixels.
 * What must stay in view (the seat, the hand, the dock…) comes in as boxes, and
 * a zone only takes the room left between them: it tightens its overlap first,
 * then scrolls.
 */
const RATIO = 88 / 63;
const GAP = 8;
/** The narrowest card still recognised, and still caught by a thumb. */
const MIN_CARD = 44;
// How much of a covered card shows, in fractions of the card: its title in a column, its left side in a row.
const COLUMN_STEP = { min: 0.11, max: 0.15 };
const ROW_STEP = { min: 0.3, max: 1.06 };
/** The part of a card's height a short table shows along its top: its name and some art. */
const PEEK = 0.72;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** The width of a card set down around the board: unrolled or in the free area. */
export function pixiAsideCardWidth(height, width = Infinity) {
    return Math.round(clamp(Math.min(height * 0.115, width * 0.17), 52, 120));
}

/** The height a short table leaves above the board for its top row, `top` being where the row may start. */
export function pixiTopRowReserve(height, top) {
    return Math.round(top + pixiAsideCardWidth(height) * RATIO * PEEK + GAP);
}

/** The pieces of `[from, to]` that no box crossing the band leaves covered. */
function freeSpans([from, to], [low, high], boxes, along) {
    const [a0, a1, b0, b1] = along === 'x' ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'];
    let spans = [[from, to]];
    for (const box of boxes) {
        if (!(box[b1] > low && box[b0] < high)) continue;
        spans = spans.flatMap(([start, end]) => [[start, Math.min(end, box[a0] - GAP)], [Math.max(start, box[a1] + GAP), end]]
            .filter(([left, right]) => right > left));
    }
    return spans.sort((left, right) => left[0] - right[0]);
}

const length = span => (span ? span[1] - span[0] : 0);
const longest = spans => [...spans].sort((left, right) => length(right) - length(left))[0] ?? null;

/** How far apart the cards of a strip start: spread when there is room, tightened to `min` before it scrolls. */
function stepFor(count, card, room, { min, max }) {
    if (count < 2) return Math.round(card * max);
    return Math.round(clamp((room - card) / (count - 1), card * min, card * max));
}

const column = (count, cardWidth, x, span) => {
    const cardHeight = Math.round(cardWidth * RATIO);
    const step = stepFor(count, cardHeight, length(span), COLUMN_STEP);
    const height = Math.min(length(span), cardHeight + (Math.max(1, count) - 1) * step);
    return { cardHeight, cardWidth, direction: 'column', height, step, width: cardWidth, x, y: span[1] - height };
};

const row = (count, cardWidth, y, span, shown = Infinity) => {
    const cardHeight = Math.round(cardWidth * RATIO);
    const step = stepFor(count, cardWidth, length(span), ROW_STEP);
    const width = Math.min(length(span), cardWidth + (Math.max(1, count) - 1) * step);
    return { cardHeight, cardWidth, direction: 'row', height: Math.min(cardHeight, shown), step, width, x: span[0], y };
};

/**
 * The size and the span of the bottom row: left of the hand if three cards show there, else right of it;
 * smaller cards when that is what passes under the dock's buttons, one card at worst.
 */
function exileSpot(count, largest, spansFor) {
    let one = null;
    for (let size = largest; size >= MIN_CARD; size -= 2) {
        const spans = spansFor(size);
        const some = size * (1 + ROW_STEP.min * clamp(count - 1, 0, 2));
        const span = spans.find(entry => length(entry) >= some);
        if (span) return { size, span };
        const widest = longest(spans);
        if (!one && length(widest) >= size) one = { size, span: widest };
    }
    return one;
}

const boxOf = place => ({ x0: place.x, x1: place.x + place.width, y0: place.y, y1: place.y + place.height });

/**
 * The place of each zone of `counts` (`{ graveyard: 12, exile: 0 }`, an empty
 * one gets the room of one card), or null for a zone the table has no room for.
 *
 * `board` is the battlefield on screen, `hand` the hand's cards (or null),
 * `seat` the player's panel, `boxes` whatever else stays in view, `left` where
 * the left margin starts, `right` where the top row ends, `top` where it starts.
 */
export function pixiBoardZones({ board, boxes = [], counts = {}, hand = null, height, left = GAP, right, seat = null, top = GAP, width }) {
    const places = {};
    const wanted = zone => Object.hasOwn(counts, zone);
    const card = pixiAsideCardWidth(height, width);
    const fixed = [...boxes, seat, hand].filter(Boolean);

    if (wanted('sideboard')) {
        const count = counts.sideboard;
        const room = Math.min(card * 3, card * (1 + (count - 1) * ROW_STEP.min));
        // A short table has no height for a column under the row: the row leaves it the left margin.
        const short = board.y0 - GAP - top < card * RATIO && board.x0 - GAP - left >= MIN_CARD;
        const at = y => {
            const shown = Math.min(Math.round(card * RATIO), board.y0 - GAP - y);
            const span = longest(freeSpans([short ? board.x0 : left, right ?? width - GAP], [y, y + Math.max(1, shown)], fixed, 'x'));
            return shown >= card * RATIO * 0.5 && length(span) >= MIN_CARD ? { shown, span, y } : null;
        };
        // Beside a seat at the top of a narrow table, or under it.
        const spots = [at(top), seat && seat.y1 < height / 2 ? at(seat.y1 + GAP) : null].filter(Boolean);
        const spot = spots.find(entry => length(entry.span) >= room) ?? spots.sort((one, two) => length(two.span) - length(one.span))[0];
        places.sideboard = spot ? row(count, card, spot.y, spot.span, spot.shown) : null;
        if (places.sideboard && count) fixed.push(boxOf(places.sideboard));
    }

    // The column stands in the margin left of the board; without one (a narrow table), over the board.
    const margin = board.x0 - GAP - left;
    const beside = margin >= MIN_CARD;
    const columnWidth = beside ? Math.min(card, Math.floor(margin)) : card;
    const columnSpan = (() => {
        const spans = freeSpans([top, beside ? height - GAP : board.y0 - GAP], [left, left + columnWidth], fixed, 'y');
        return spans.filter(span => length(span) >= columnWidth * RATIO).at(-1) ?? longest(spans);
    })();
    const columnFits = length(columnSpan) >= MIN_CARD * RATIO;

    let exileAbove = false;
    if (wanted('exile')) {
        const count = counts.exile;
        const spot = exileSpot(count, Math.min(card, Math.floor((height - GAP * 2 - board.y1) / RATIO)), size => (
            freeSpans([left, width - GAP], [height - GAP - size * RATIO, height], fixed, 'x')));
        if (spot) places.exile = row(count, spot.size, Math.round(height - GAP - spot.size * RATIO), spot.span);
        else exileAbove = columnFits && beside && count > 0;
        // No room beside a full hand: it shares the left margin with the graveyard.
        if (exileAbove) {
            const half = wanted('graveyard') ? (columnSpan[0] + columnSpan[1] - GAP) / 2 : columnSpan[1];
            const share = [columnSpan[0], half];
            places.exile = length(share) >= MIN_CARD * RATIO
                ? column(count, Math.min(columnWidth, Math.floor(length(share) / RATIO)), left, share) : null;
        }
        places.exile ??= null;
    }

    if (wanted('graveyard')) {
        const span = exileAbove && places.exile ? [places.exile.y + places.exile.height + GAP, columnSpan[1]] : columnSpan;
        places.graveyard = columnFits
            ? column(counts.graveyard, Math.min(columnWidth, Math.floor(length(span) / RATIO)), left, span) : null;
    }
    return places;
}
