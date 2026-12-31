export const PIXI_CARD_OUTLINE_COLORS = Object.freeze({
    actionable: 0x59b3ff,
    commandZone: 0xd4a72c,
    exile: 0xf0453a,
    graveyard: 0xb57bff,
    targetable: 0xff5a48,
});

// Counter names come from the Engine, not a UI whitelist. Keep unlike counters
// separate (a +1/+1 and a -1/-1 are not a single anonymous “2” counter).
export function pixiCounterEntries(counters = {}) {
    if (typeof counters === 'number') {
        return Number.isFinite(counters) && counters > 0
            ? [{ name: 'Marqueurs', count: counters }]
            : [];
    }
    if (!counters || typeof counters !== 'object' || Array.isArray(counters)) {
        return [];
    }
    return Object.entries(counters).flatMap(([name, value]) => {
        const count = Number(value);
        return name.trim() && Number.isFinite(count) && count > 0
            ? [{ name, count }]
            : [];
    }).sort((left, right) => left.name.localeCompare(right.name));
}

export function pixiCardOutlineColor(card = {}) {
    if (card.targetable) {
        return PIXI_CARD_OUTLINE_COLORS.targetable;
    }
    // Shown with the hand: the frame says which zone it comes from.
    if (card.handZone) {
        return PIXI_CARD_OUTLINE_COLORS[card.handZone] ?? null;
    }
    if (card.actionable && card.sceneZone === 'graveyard') {
        return PIXI_CARD_OUTLINE_COLORS.graveyard;
    }
    if (card.actionable && card.sceneZone === 'exile') {
        return PIXI_CARD_OUTLINE_COLORS.exile;
    }
    if (card.actionable) {
        return PIXI_CARD_OUTLINE_COLORS.actionable;
    }
    if (card.commander && card.sceneZone === 'commandZone') {
        return PIXI_CARD_OUTLINE_COLORS.commandZone;
    }
    return null;
}

export function pixiHandCards(zones = {}) {
    if (Array.isArray(zones.hand)) {
        return zones.hand;
    }
    if (Array.isArray(zones.hand?.cards)) {
        return zones.hand.cards;
    }
    return (zones.playableHand ?? []).filter(card => {
        return !card?.sourceZone || card.sourceZone === 'hand';
    });
}

function transportValue(object, camelKey, snakeKey) {
    return object?.[camelKey] ?? object?.[snakeKey] ?? '';
}

export function pixiCombatLinks(combat = {}) {
    const attackLinks = (combat?.attackers ?? []).flatMap(assignment => {
        const attackerId = transportValue(assignment, 'attackerId', 'attacker_id');
        const defender = assignment?.defender ?? {};
        const targetCardId =
            transportValue(defender.permanent, 'instanceId', 'instance_id') ||
            transportValue(defender, 'permanentId', 'permanent_id');
        const targetPlayerId = targetCardId
            ? ''
            : transportValue(defender.player, 'playerId', 'player_id') ||
                transportValue(defender, 'playerId', 'player_id') ||
                transportValue(assignment, 'defendingPlayerId', 'defending_player_id');
        if (!attackerId || (!targetPlayerId && !targetCardId)) {
            return [];
        }
        return [{
            key: `attack:${attackerId}:${targetPlayerId || targetCardId}`,
            kind: 'attack',
            sourceCardId: attackerId,
            targetCardId,
            targetPlayerId,
        }];
    });
    const blockLinks = (combat?.blockers ?? []).flatMap(assignment => {
        const attackerId = transportValue(assignment, 'attackerId', 'attacker_id');
        const blockerId = transportValue(assignment, 'blockerId', 'blocker_id');
        if (!attackerId || !blockerId) {
            return [];
        }
        return [{
            key: `block:${blockerId}:${attackerId}`,
            kind: 'block',
            sourceCardId: blockerId,
            targetCardId: attackerId,
            targetPlayerId: '',
        }];
    });
    return [...attackLinks, ...blockLinks];
}

export function pixiPrivateZonePosition({
    anchorX,
    anchorY,
    local,
    regionWidth,
    width,
}) {
    const horizontalDirection = anchorX < width * 0.45 ? -1 : 1;
    const horizontalOffset = Math.min(regionWidth * 0.38, 150);
    return {
        x: Math.max(82, Math.min(width - 82, anchorX + horizontalDirection * horizontalOffset)),
        y: anchorY + (local ? 1 : -1) * 104,
    };
}

export function pixiHandScale({ cardCount = 0, local = false, width = 1280 }) {
    const roomyScale = local
        ? width >= 1200 ? 1.22 : width >= 900 ? 1.14 : width >= 700 ? 1.04 : 0.92
        : width >= 1200 ? 0.62 : width >= 900 ? 0.56 : 0.48;
    const densityPenalty = cardCount <= 7
        ? 0
        : cardCount <= 10
            ? local ? 0.08 : 0.05
            : cardCount <= 14
                ? local ? 0.18 : 0.1
                : local ? 0.3 : 0.16;
    return Math.max(local ? 0.82 : 0.4, roomyScale - densityPenalty);
}

// Keep the complete card (including its rotated corners) inside the canvas.
// The fan arches over the centered life orb, not beneath the bottom toolbar.
// With a `band`, the whole fan, corners included, stays inside that band.
export function pixiHandFan({ cardCount, width, height, cardWidth = 118, cardHeight = 166, band = null }) {
    const maxRotation = 0.16;
    const cornerFactor = cardHeight / 2 + (cardWidth / 2) * Math.sin(maxRotation);
    const arcHeight = band
        ? Math.min(24, (band.y1 - band.y0) * 0.1)
        : Math.min(32, height * .055);
    const handScale = pixiHandScale({ cardCount, local: true, width });
    const scale = band
        ? Math.max(0.3, Math.min(handScale, (band.y1 - band.y0 - arcHeight) / (2 * cornerFactor)))
        : Math.min(handScale, Math.max(.54, height * .26 / cardHeight));
    const halfWidth = cardWidth * scale / 2;
    const halfHeight = cardHeight * scale / 2;
    const cornerX = halfWidth + halfHeight * Math.sin(maxRotation);
    const cornerY = halfHeight + halfWidth * Math.sin(maxRotation);
    const centerX = band ? (band.x0 + band.x1) / 2 : width / 2;
    const available = band
        ? Math.max(0, band.x1 - band.x0 - cornerX * 2)
        : Math.max(0, Math.min(980, width - cornerX * 2 - 20));
    const spacing = cardCount <= 1 ? 0 : Math.min(cardWidth * scale * .66, available / (cardCount - 1));
    const baseY = band ? band.y1 - cornerY : height - 66 - cornerY;
    const topLimit = band ? band.y0 + cornerY : cornerY + 12;
    return Array.from({ length: cardCount }, (_, index) => {
        const relative = cardCount <= 1 ? 0 : (index / (cardCount - 1)) * 2 - 1;
        return {
            x: centerX + (index - (cardCount - 1) / 2) * spacing,
            y: Math.max(topLimit, baseY - arcHeight * (1 - relative * relative)),
            rotation: relative * maxRotation,
            scale,
        };
    });
}

// Pose of a hovered local hand card: upright, enlarged and lifted *upward*.
// The enlarged card's bottom edge stays at (or above) the resting card's bottom
// edge, so it never sinks under the hand or the toolbar; it is clamped fully
// inside the viewport. Neighbours keep their rest pose.
export function pixiHandHoverPose({
    rest,
    width,
    height,
    band = null,
    cardWidth = 118,
    cardHeight = 166,
    lift = 14,
    margin = 8,
}) {
    const restScale = rest?.scale ?? 1;
    const maxScale = Math.max(restScale, (height - margin * 2) / cardHeight);
    const scale = Math.min(maxScale, Math.max(1.18, restScale * 1.08));
    const halfWidth = cardWidth * scale / 2;
    const halfHeight = cardHeight * scale / 2;
    const restBottom = rest.y + cardHeight * restScale / 2;
    const floor = Math.min(band ? band.y1 : height - margin, height - margin);
    const bottom = Math.min(restBottom, floor) - lift;
    const y = Math.max(margin + halfHeight, Math.min(bottom - halfHeight, rest.y));
    const x = Math.max(margin + halfWidth, Math.min(width - margin - halfWidth, rest.x));
    return { x, y, scale };
}

export function pixiPermanentScale({ largestGroup = 0, playerCount = 2, width = 1280 }) {
    const roomyScale = playerCount <= 2
        ? width >= 1200 ? 1.08 : width >= 900 ? 0.98 : width >= 700 ? 0.88 : 0.76
        : width >= 1200 ? 0.92 : width >= 900 ? 0.84 : width >= 700 ? 0.76 : 0.68;
    const densityPenalty = largestGroup <= 4
        ? 0
        : largestGroup <= 6
            ? 0.1
            : largestGroup <= 9
                ? 0.22
                : 0.34;
    return Math.max(playerCount <= 2 ? 0.58 : 0.52, roomyScale - densityPenalty);
}

export function pixiToggledZoneKey(current, playerId, zoneId) {
    const next = { playerId: String(playerId), zoneId: String(zoneId) };
    return current?.playerId === next.playerId && current?.zoneId === next.zoneId
        ? null
        : next;
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

/**
 * Splits the live table into bands that never share pixels: each opponent's
 * strip (private zones, face-down hand) and battlefield, a label gutter on
 * the middle line, the local battlefield, then the local hand with its
 * private zones. Battlefields hold two rows: lands on the owner's edge and
 * every other permanent toward the middle.
 *
 * `top` is the first free pixel under the host's top bar, `bottomReserve`
 * the space kept under the local hand (life orb), `rightReserve` the width
 * an open stack panel covers, and `hudExtent` how far the opponent badge
 * reaches left and right of its column's centre. When the badge leaves too
 * little room on its left, that opponent's private zones move to the start
 * of their land row.
 */
export function pixiTableBands({
    width,
    height,
    top = 56,
    bottomReserve = 62,
    rightReserve = 0,
    opponentCount = 1,
    hudExtent = { left: 85, right: 85 },
}) {
    const margin = 16;
    const left = margin;
    const right = Math.max(left + 120, width - margin - rightReserve);
    const usable = Math.max(240, height - top);
    const handHeight = clamp(usable * 0.26, 118, 250);
    const stripHeight = clamp(usable * 0.1, 48, 80);
    const labelGutter = 15;
    const fieldsTop = top + stripHeight;
    const fieldsBottom = height - bottomReserve - handHeight;
    const middleY = (fieldsTop + fieldsBottom) / 2;
    const zoneWidth = clamp(width * 0.16, 120, 240);

    const rows = (y0, y1, landsOnTop) => {
        const split = y0 + (y1 - y0) * (landsOnTop ? 0.44 : 0.56);
        const upper = { y0, y1: split };
        const lower = { y0: split, y1 };
        return landsOnTop
            ? { lands: upper, nonlands: lower }
            : { lands: lower, nonlands: upper };
    };

    // Library, graveyard and a sideways exile pile at the strip's height.
    const zonesNeeded = (118 * 2 + 166) * ((stripHeight * 0.94) / 166) + 16;
    const count = Math.max(1, opponentCount);
    const columnWidth = (right - left) / count;
    const opponents = Array.from({ length: count }, (_, index) => {
        const x0 = left + index * columnWidth;
        const x1 = x0 + columnWidth;
        // The badge sits at the column centre unless its name would leave the column.
        const centerX = clamp((x0 + x1) / 2, x0 + hudExtent.left + 4, Math.max(x0 + hudExtent.left + 4, x1 - hudExtent.right - 4));
        const field = { x0, x1, y0: fieldsTop, y1: middleY - labelGutter };
        const fieldRows = rows(field.y0, field.y1, true);
        const handX0 = Math.min(x1 - 40, centerX + hudExtent.right + 8);
        const besideBadge = { x0, x1: centerX - hudExtent.left - 8, y0: top, y1: fieldsTop };
        if (besideBadge.x1 - besideBadge.x0 >= zonesNeeded) {
            return {
                centerX,
                field,
                hand: { x0: handX0, x1, y0: top, y1: fieldsTop },
                lands: { x0, x1, ...fieldRows.lands },
                nonlands: { x0, x1, ...fieldRows.nonlands },
                zones: besideBadge,
            };
        }
        const zones = { x0, x1: x0 + Math.min(zoneWidth, columnWidth * 0.3), ...fieldRows.lands };
        return {
            centerX,
            field,
            hand: { x0: handX0, x1, y0: top, y1: fieldsTop },
            lands: { x0: zones.x1 + 8, x1, ...fieldRows.lands },
            nonlands: { x0, x1, ...fieldRows.nonlands },
            zones,
        };
    });

    const field = { x0: left, x1: right, y0: middleY + labelGutter, y1: fieldsBottom };
    const fieldRows = rows(field.y0, field.y1, false);
    const handY0 = fieldsBottom + 6;
    const handY1 = height - bottomReserve;
    // Narrow screens give the whole width to the hand: the private zones
    // move to the start of the land row instead.
    const compact = width < 700;
    const zones = compact
        ? { x0: left, x1: left + zoneWidth, ...fieldRows.lands }
        : { x0: left, x1: left + zoneWidth, y0: handY0, y1: handY1 };
    return {
        middleY,
        opponents,
        local: {
            centerX: (left + right) / 2,
            field,
            hand: compact
                ? { x0: left, x1: right, y0: handY0, y1: handY1 }
                : { x0: left + zoneWidth + 12, x1: right - zoneWidth - 12, y0: handY0, y1: handY1 },
            lands: { x0: compact ? zones.x1 + 8 : left, x1: right, ...fieldRows.lands },
            nonlands: { x0: left, x1: right, ...fieldRows.nonlands },
            zones,
        },
    };
}

/**
 * Lays cards side by side inside one band, centred. Cards shrink to the
 * band's height, then to its width down to `minScale`; past that they
 * overlap each other, still inside the band. `sideways` cards (tapped
 * permanents, exile piles) are turned a quarter and take a card's height;
 * `beside` is the extra width, in card units, of what sticks out next to one.
 */
export function pixiRowSlots({
    cards,
    band,
    cardWidth = 118,
    cardHeight = 166,
    maxScale = 1.1,
    minScale = 0.3,
    gap = 8,
    align = 'center',
}) {
    const count = cards.length;
    if (!count) {
        return [];
    }
    const bandWidth = Math.max(1, band.x1 - band.x0);
    const bandHeight = Math.max(1, band.y1 - band.y0);
    const footprint = card => (card.sideways ? cardHeight : cardWidth) + (card.beside ?? 0);
    const naturalWidth = cards.reduce((sum, card) => sum + footprint(card), 0);
    const widest = Math.max(...cards.map(footprint));
    const tallest = Math.max(...cards.map(card => card.sideways ? cardWidth : cardHeight));
    // Never taller or wider than the band itself, whatever the minimum.
    // A little headroom keeps counter badges, which hang below a card, inside the band.
    const ceiling = Math.min(maxScale, (bandHeight * 0.88) / tallest, bandWidth / widest);
    const fitScale = (bandWidth - gap * (count - 1)) / naturalWidth;
    const scale = Math.min(ceiling, Math.max(minScale, fitScale));
    const widths = cards.map(card => footprint(card) * scale);
    const total = widths.reduce((sum, value) => sum + value, 0);
    const y = (band.y0 + band.y1) / 2;
    if (count > 1 && total + gap * (count - 1) > bandWidth) {
        // Crowded: overlap evenly so the first and last cards touch the band's edges.
        const first = widths[0] / 2;
        const step = (bandWidth - first - widths[count - 1] / 2) / (count - 1);
        return widths.map((cardSpan, index) => ({
            // A wide (sideways) card in the middle stays inside the band too.
            x: clamp(band.x0 + first + step * index, band.x0 + cardSpan / 2, band.x1 - cardSpan / 2),
            y,
            scale,
        }));
    }
    const rowWidth = total + gap * (count - 1);
    let x = align === 'start' ? band.x0 : align === 'end'
        ? band.x1 - rowWidth
        : band.x0 + (bandWidth - rowWidth) / 2;
    return widths.map(cardSpan => {
        const slot = { x: x + cardSpan / 2, y, scale };
        x += cardSpan + gap;
        return slot;
    });
}

/** The axis-aligned box a placed card covers, for overlap checks. */
export function pixiSlotBox(slot, { sideways = false, cardWidth = 118, cardHeight = 166 } = {}) {
    const halfWidth = ((sideways ? cardHeight : cardWidth) * slot.scale) / 2;
    const halfHeight = ((sideways ? cardWidth : cardHeight) * slot.scale) / 2;
    return {
        x0: slot.x - halfWidth,
        x1: slot.x + halfWidth,
        y0: slot.y - halfHeight,
        y1: slot.y + halfHeight,
    };
}

/** How much of the first card exiled with a permanent sticks out beside it, and of each next one, in card units. */
const LINKED_EXILE_SHOWN = 64;
const LINKED_EXILE_STEP = 20;
const LINKED_EXILE_MAX_STEPS = 60;

/**
 * The cards exiled with a permanent (an imprint, a hideaway, a "until this
 * leaves" exile) stay under it, turned a quarter, their top end showing on its
 * right: the first one down to its art, the next ones by their title. Gives
 * each card's offset from the permanent, and the width they take beside it.
 */
export function pixiLinkedExileFan({ count, tapped = false, cardWidth = 118, cardHeight = 166, scale = 0.92 }) {
    if (!count) return { beside: 0, offsets: [], scale };
    const step = count > 1 ? Math.min(LINKED_EXILE_STEP, LINKED_EXILE_MAX_STEPS / (count - 1)) : 0;
    const edge = (tapped ? cardHeight : cardWidth) / 2;
    const first = edge + LINKED_EXILE_SHOWN - (cardHeight * scale) / 2;
    return {
        beside: LINKED_EXILE_SHOWN + step * (count - 1),
        offsets: Array.from({ length: count }, (_, index) => first + step * index),
        scale,
    };
}
