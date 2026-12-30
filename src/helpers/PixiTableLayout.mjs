/**
 * Geometry of the "direction B" match table (docs/design/table-b-mockup.html):
 * a dark felt, two tilted battlefields, a fanned hand along the bottom edge,
 * the opponents' card backs hanging from the top edge, player seats with a
 * round portrait and an Arena-like five-step phase track.
 *
 * Everything here is pure presentation. No function computes a game value:
 * stats, counters, legal actions and the phase itself come from the Engine.
 */

const DEG = Math.PI / 180;
const CARD_RATIO = 88 / 63;
// The mockup sizes cards by width (in % of the table height); rows need heights.
const tall = cardWidth => cardWidth * CARD_RATIO;

/** The five Arena-like steps of the phase track, with the Engine phases each one covers. */
export const PIXI_PHASE_TRACK = Object.freeze([
    Object.freeze({ id: 'upkeep', icon: 'upkeep', phases: Object.freeze(['untap', 'upkeep', 'draw']) }),
    Object.freeze({ id: 'main', icon: 'main', phases: Object.freeze(['main', 'precombatMain']) }),
    Object.freeze({
        id: 'combat',
        icon: 'attack',
        phases: Object.freeze([
            'beginningOfCombat',
            'combat',
            'attack',
            'blockers',
            'damageOrder',
            'firstStrikeDamage',
            'combatDamage',
            'endOfCombat',
        ]),
    }),
    Object.freeze({ id: 'main2', icon: 'main', phases: Object.freeze(['main2', 'secondMain', 'postcombatMain']) }),
    Object.freeze({ id: 'end', icon: 'end', phases: Object.freeze(['end', 'endStep', 'discard', 'cleanup']) }),
]);

/** Track step id for a projected Engine phase, or '' outside the turn structure (mulligan…). */
export function pixiPhaseTrackStep(phase) {
    return PIXI_PHASE_TRACK.find(step => step.phases.includes(phase))?.id ?? '';
}

/** Each track step marked done, now or next for the current phase. */
export function pixiPhaseTrackStates(phase) {
    const current = PIXI_PHASE_TRACK.findIndex(step => step.phases.includes(phase));
    return PIXI_PHASE_TRACK.map((step, index) => ({
        id: step.id,
        icon: step.icon,
        state: current < 0 ? 'next' : index < current ? 'done' : index === current ? 'now' : 'next',
    }));
}

/**
 * Label of the big contextual button when it passes priority. It only names
 * what passing does from the visible phase; the Engine still decides.
 */
export function pixiPassLabel({ phase = '', stackCount = 0, localActive = false, labels = {} } = {}) {
    if (stackCount > 0) {
        return labels.resolve ?? 'Résoudre';
    }
    const step = pixiPhaseTrackStep(phase);
    if (localActive && step === 'main') {
        return labels.goToCombat ?? 'Aller au combat';
    }
    if (localActive && step === 'main2') {
        return labels.endTurn ?? 'Fin du tour';
    }
    return labels.passPriority ?? 'Passer';
}

function isToken(card) {
    return Boolean(card?.token ?? card?.raw?.isToken);
}

function hasCounters(card) {
    const counters = card?.counters;
    if (typeof counters === 'number') {
        return counters > 0;
    }
    return Boolean(counters && Object.values(counters).some(value => Number(value) > 0));
}

/**
 * Groups identical lands and tokens into piles shown once with an "×N"
 * badge. A card stays alone when anything makes it individually relevant:
 * counters, an attachment (either way), a selection rank, a combat role
 * (`excludeIds`) or a different interaction state.
 */
export function pixiPermanentGroups(cards = [], { excludeIds = new Set() } = {}) {
    const hosts = new Set(cards.map(card => card?.attachedTo).filter(Boolean));
    const groups = [];
    const byKey = new Map();
    for (const card of cards) {
        const stackable = (card?.kind === 'land' || isToken(card)) &&
            !hasCounters(card) &&
            !card.attachedTo &&
            !hosts.has(card.id) &&
            !(Number(card.selectionOrder) > 0) &&
            !excludeIds.has(card.id);
        const key = stackable
            ? JSON.stringify([
                card.kind,
                card.name ?? '',
                card.imageUrl ?? '',
                Boolean(card.tapped),
                Boolean(card.faceDown),
                Boolean(card.actionable),
                Boolean(card.targetable),
                card.stats ?? card.raw?.stats ?? '',
            ])
            : null;
        const existing = key ? byKey.get(key) : null;
        if (existing) {
            existing.cards.push(card);
            existing.count += 1;
            continue;
        }
        const group = { cards: [card], count: 1, key: key ?? `single:${card.id}` };
        if (key) byKey.set(key, group);
        groups.push(group);
    }
    return groups;
}

/** Offset of the n-th card under the top of a pile, like a small fanned stack. */
export function pixiPileOffset(depth, unit = 4) {
    const shown = Math.min(depth, 2);
    return { x: -shown * unit, y: shown * unit, visible: depth <= 2 };
}

/**
 * CSS-style `perspective(p) rotateX(tilt)` of a board plane hinged on the
 * horizontal line `hingeY`: flat board coordinates to screen coordinates and
 * a uniform scale. Cards are drawn upright at that scale (never keystoned),
 * which keeps their text sharp while rows recede and converge for real.
 */
export function pixiBoardProjection({ originX, hingeY, tiltDeg, perspective }) {
    const angle = tiltDeg * DEG;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return (x, y) => {
        const distance = y - hingeY;
        const depth = distance * sin;
        const scale = perspective / Math.max(1, perspective - depth);
        return {
            scale,
            x: originX + (x - originX) * scale,
            y: hingeY + distance * cos * scale,
        };
    };
}

/** The four screen corners of a projected board, for its felt mat. */
export function pixiBoardQuad(board) {
    const project = pixiBoardProjection(board.projection);
    return [
        project(board.x0, board.y0),
        project(board.x1, board.y0),
        project(board.x1, board.y1),
        project(board.x0, board.y1),
    ].map(({ x, y }) => ({ x, y }));
}

/**
 * Flat rows of a board, in board coordinates. Lands always sit behind the
 * creatures: at the top of an opponent's board (far from you), at the
 * bottom of yours.
 */
export function pixiBoardRows(board) {
    const { x0, x1, y0, creatureHeight, landHeight, gap } = board;
    // A row may keep its cards from shrinking under a height: past it they
    // overlap instead (the portrait table keeps creatures legible).
    const creatureMin = board.creatureMinHeight ? { minHeight: board.creatureMinHeight } : {};
    const landMin = board.landMinHeight ? { minHeight: board.landMinHeight } : {};
    if (board.side === 'opponent') {
        const creaturesY1 = board.y1;
        const creaturesY0 = creaturesY1 - creatureHeight;
        const landsY1 = creaturesY0 - gap;
        return {
            creatures: { x0, x1, y0: creaturesY0, y1: creaturesY1, cardHeight: creatureHeight, ...creatureMin },
            lands: { x0, x1, y0: landsY1 - landHeight, y1: landsY1, cardHeight: landHeight, ...landMin },
        };
    }
    const creaturesY1 = y0 + creatureHeight;
    return {
        creatures: { x0, x1, y0, y1: creaturesY1, cardHeight: creatureHeight, ...creatureMin },
        lands: { x0, x1, y0: creaturesY1 + gap, y1: creaturesY1 + gap + landHeight, cardHeight: landHeight, ...landMin },
    };
}

function board({ side, x0, x1, y0, y1, tiltDeg, perspective, creatureHeight, landHeight, gap }) {
    return {
        creatureHeight,
        gap,
        landHeight,
        projection: {
            hingeY: side === 'opponent' ? y1 : y0,
            originX: (x0 + x1) / 2,
            perspective,
            tiltDeg,
        },
        side,
        x0,
        x1,
        y0,
        y1,
    };
}

/** A table this short (a phone on its side) gives a player alone the whole height. */
export const PIXI_SOLO_MAX_HEIGHT = 520;

/**
 * Pixel geometry of the whole table for a viewport. One opponent gives the
 * two-player table; two or more give one column per opponent across the
 * top, each with a compact seat and a smaller tilted board. The local
 * player's board, hand and seat do not move between the two.
 *
 * No opponent on a phone on its side (a playtest): the local board takes the
 * opponent's half too, with a bigger hand and bigger cards.
 *
 * `passive`: opponents without a board (a playtest's). On a phone on its side their seats
 * fit above that taller local board, one or several.
 *
 * `drawerWidth` is the width the open "Pile · journal" drawer covers on the
 * right; boards stop before it. `topReserve` is the height a player alone
 * keeps above the board (the sideboard's row).
 */
export function pixiTableLayout({ width, height, opponentCount = 1, drawerWidth = 0, passive = false, topReserve = 0 }) {
    const vw = width / 100;
    const vh = height / 100;
    const multi = opponentCount >= 2;
    const solo = (opponentCount === 0 || passive) && height <= PIXI_SOLO_MAX_HEIGHT;
    const localY0 = solo ? Math.max(12 * vh, topReserve) : 51 * vh;
    // Its cards shrink by what the reserve takes: the board still ends above the hand.
    const soloCards = tall(22 * vh) + tall(17 * vh);
    const fit = solo ? (soloCards - (localY0 - 12 * vh)) / soloCards : 1;
    const creatureWidth = (solo ? 22 * fit : multi ? 13.5 : 14.5) * vh;
    const landWidth = (solo ? 17 * fit : multi ? 9 : 9.5) * vh;
    const handWidth = (solo ? 22 : 13) * vh;
    const rightLimit = drawerWidth > 0 ? width - drawerWidth - vw : width;
    const localX0 = 14 * vw;
    const localX1 = Math.max(localX0 + 20 * vw, Math.min(84 * vw, rightLimit));
    const local = {
        avatar: { radius: 4.75 * vh, x: 1.6 * vw + 4.75 * vh, y: height - 2.2 * vh - 4.75 * vh },
        board: board({
            creatureHeight: tall(creatureWidth),
            gap: 1.1 * vh,
            landHeight: tall(landWidth),
            perspective: height * 1.78,
            side: 'local',
            tiltDeg: 8,
            x0: localX0,
            x1: localX1,
            y0: localY0,
            y1: localY0 + tall(creatureWidth) + 1.1 * vh + tall(landWidth),
        }),
        hand: { cardWidth: handWidth, centerX: width / 2, spacing: handWidth * (8.6 / 13), bottom: height },
    };
    let opponents;
    if (!multi) {
        opponents = [{
            avatar: { radius: 4.75 * vh, x: 1.6 * vw + 4.75 * vh, y: 2.2 * vh + 4.75 * vh },
            board: board({
                creatureHeight: tall(12.5 * vh),
                gap: 1.1 * vh,
                landHeight: tall(8.4 * vh),
                perspective: height * 1.55,
                side: 'opponent',
                tiltDeg: 16,
                x0: localX0,
                x1: localX1,
                y0: 2 * vh,
                y1: 46 * vh,
            }),
            compact: false,
            hand: { backWidth: 9 * vh, centerX: width / 2 },
        }];
    } else {
        const left = 11 * vw;
        const right = Math.max(left + 30 * vw, Math.min(79 * vw, rightLimit));
        const gap = vw;
        const columnWidth = (right - left - gap * (opponentCount - 1)) / opponentCount;
        opponents = Array.from({ length: opponentCount }, (_, index) => {
            const x0 = left + index * (columnWidth + gap);
            const x1 = x0 + columnWidth;
            return {
                avatar: { radius: 3.2 * vh, x: x0 + 2 * vw + 3.2 * vh, y: 1.2 * vh + 3.2 * vh },
                board: board({
                    creatureHeight: tall(8.6 * vh),
                    gap: 0.8 * vh,
                    landHeight: tall(5.8 * vh),
                    perspective: height * 1.11,
                    side: 'opponent',
                    tiltDeg: 16,
                    x0,
                    x1,
                    y0: 9.5 * vh,
                    y1: 43.5 * vh,
                }),
                column: { x0, x1 },
                compact: true,
                hand: { backWidth: 5.2 * vh, centerX: x0 + columnWidth * 0.77 },
            };
        });
    }
    return {
        dividers: multi
            ? opponents.slice(1).map(opponent => opponent.column.x0 - vw / 2)
            : [],
        local,
        middleY: (solo ? 5 : 48.5) * vh,
        opponents,
        prompt: { x: width / 2, y: (solo ? 5 : 48) * vh },
    };
}


/** The 9:16 frame the portrait table is designed on (a YouTube Short). */
export const PIXI_PORTRAIT_FRAME = Object.freeze({ height: 1920, width: 1080 });

/**
 * Horizontal bands of the portrait table, in frame pixels from the top:
 * one scorebug row, the opponent's board, the focus band (stack or featured
 * card), our board, the broadcast lower third (BroadcastLayer's portrait
 * `bottom: 280px`), then the strip where a Shorts player writes the title.
 * No overlay sits on a board.
 */
export const PIXI_PORTRAIT_BANDS = Object.freeze({
    scorebug: Object.freeze({ y0: 0, y1: 150 }),
    opponent: Object.freeze({ y0: 150, y1: 710 }),
    focus: Object.freeze({ y0: 710, y1: 1010 }),
    local: Object.freeze({ y0: 1010, y1: 1480 }),
    lowerThird: Object.freeze({ y0: 1480, y1: 1650 }),
    shortsUi: Object.freeze({ y0: 1650, y1: 1920 }),
});

/** Frame margins, the same on both sides: the table is centred in the frame. */
export const PIXI_PORTRAIT_MARGINS = Object.freeze({ left: 40, right: 40 });

/**
 * Whether the table uses the portrait layout: a host asking for the 9:16
 * format, or a table host clearly taller than wide (height > 1.3 × width).
 */
export function pixiPortraitTable({ width = 0, height = 0, format = null } = {}) {
    if (format === '9:16') return true;
    return width > 0 && height > width * 1.3;
}

/**
 * Portrait (9:16) spectator table. Two players: the bands of
 * PIXI_PORTRAIT_BANDS, flat boards (no tilt) so creatures keep at least
 * 200 px of height on a 1080x1920 frame, lands in one overlapped row, no
 * hands. Three or four players: a 2x2 grid between the scorebug and the
 * lower-third band, boards against the outer edges, smaller cards, the
 * middle left to the focus card.
 *
 * Everything scales with the frame (x by width / 1080, y by height / 1920).
 * `players` are `{ id, local }` in turn order: grid seats follow it,
 * clockwise from the top-left. The result has pixiTableLayout's shape
 * (`local`, `opponents` in the order of the non-local players) plus
 * `portrait`, `bands`, `focus`, `lowerThird`, `textRight` and, for a duel,
 * `scoreboard` and `evaluation`; for a grid, `grid` and `seats`.
 */
export function pixiPortraitLayout({ width, height, players = [] }) {
    const playerCount = Math.max(2, players.length);
    const sx = width / PIXI_PORTRAIT_FRAME.width;
    const sy = height / PIXI_PORTRAIT_FRAME.height;
    const s = Math.min(sx, sy);
    const band = key => ({ y0: PIXI_PORTRAIT_BANDS[key].y0 * sy, y1: PIXI_PORTRAIT_BANDS[key].y1 * sy });
    const bands = Object.fromEntries(Object.keys(PIXI_PORTRAIT_BANDS).map(key => [key, band(key)]));
    const left = PIXI_PORTRAIT_MARGINS.left * sx;
    const right = width - PIXI_PORTRAIT_MARGINS.right * sx;
    const centerX = (left + right) / 2;
    const flat = ({ side, x0, x1, y0, creatureHeight, landHeight, gap, creatureMinHeight }) => {
        const y1 = y0 + creatureHeight + gap + landHeight;
        return {
            creatureHeight,
            creatureMinHeight,
            gap,
            landHeight,
            // Lands never shrink: a long mana base overlaps in one row.
            landMinHeight: landHeight,
            projection: { hingeY: side === 'opponent' ? y1 : y0, originX: (x0 + x1) / 2, perspective: height * 2, tiltDeg: 0 },
            side,
            tiltDeg: 0,
            x0,
            x1,
            y0,
            y1,
        };
    };
    // Hands are hidden in portrait; the geometry only keeps the views parked.
    const hand = y => ({ align: 'left', bottom: y, cardWidth: 40 * s, step: 10 * s, x: left });
    const focusCardHeight = 290 * s;
    const focusCardWidth = focusCardHeight / CARD_RATIO;
    const focus = {
        card: { height: focusCardHeight, width: focusCardWidth, x: left, y: bands.focus.y0 + (bands.focus.y1 - bands.focus.y0 - focusCardHeight) / 2 },
        x0: left,
        x1: right,
        y0: bands.focus.y0,
        y1: bands.focus.y1,
    };
    // The lower third has its own band under our board, its bottom 280 px
    // above the frame's bottom edge (over a Shorts player's title).
    const lowerThird = { bottom: height - 280 * sy, x0: left, x1: right, y0: bands.lowerThird.y0 };
    const middleY = (bands.focus.y0 + bands.focus.y1) / 2;
    const common = {
        bands,
        dividers: [],
        focus,
        lowerThird,
        middleY,
        portrait: true,
        prompt: { x: centerX, y: middleY },
        textRight: right,
    };
    if (playerCount <= 2) {
        const opponentBoard = flat({
            creatureHeight: 250 * s,
            creatureMinHeight: 200 * s,
            gap: 16 * s,
            landHeight: 150 * s,
            side: 'opponent',
            x0: left,
            x1: right,
            // Creatures meet the focus band; the name tag goes above the lands,
            // under the stage's lead line.
            y0: bands.opponent.y1 - 10 * sy - (250 + 16 + 150) * s,
        });
        // Our name tag sits inside the board's lower-left corner (CSS), so
        // the lower-third band under the lands stays free.
        const localBoard = flat({
            creatureHeight: 270 * s,
            creatureMinHeight: 200 * s,
            gap: 12 * s,
            landHeight: 170 * s,
            side: 'local',
            x0: left,
            x1: right,
            y0: bands.local.y0 + 4 * sy,
        });
        const scoreTop = 18 * sy;
        const scoreHeight = 112 * sy;
        // Wide sides for the names; the middle keeps turn, phase and the win bar.
        const sideWidth = 390 * sx;
        const midWidth = right - left - 2 * sideWidth;
        // Portraits are not drawn: the anchors are the life totals, opponent
        // left and ours right, for arrows and life changes.
        const lifeY = scoreTop + scoreHeight / 2;
        return {
            ...common,
            evaluation: { height: 12 * sy, top: scoreTop + scoreHeight - 30 * sy, width: midWidth - 32 * sx, x: centerX },
            local: {
                avatar: { radius: 40 * s, x: right - 60 * sx, y: lifeY },
                board: localBoard,
                hand: hand(bands.local.y1),
            },
            opponents: [{
                avatar: { radius: 40 * s, x: left + 60 * sx, y: lifeY },
                board: opponentBoard,
                compact: false,
                hand: hand(bands.opponent.y0),
            }],
            scoreboard: { height: scoreHeight, midWidth, pad: 16 * sx, portrait: 28 * s, sideWidth, top: scoreTop, x: centerX },
        };
    }
    // Three or four players: two rows of two (three: one wide bottom seat).
    const gutter = 16 * s;
    const top = bands.opponent.y0;
    const bottom = bands.lowerThird.y0;
    const midY = (top + bottom) / 2;
    const midX = (left + right) / 2;
    const slots = playerCount >= 4 ? ['tl', 'tr', 'br', 'bl'] : ['tl', 'tr', 'b'];
    const cells = {
        b: { x0: left, x1: right, y0: midY + gutter / 2, y1: bottom },
        bl: { x0: left, x1: midX - gutter / 2, y0: midY + gutter / 2, y1: bottom },
        br: { x0: midX + gutter / 2, x1: right, y0: midY + gutter / 2, y1: bottom },
        tl: { x0: left, x1: midX - gutter / 2, y0: top, y1: midY - gutter / 2 },
        tr: { x0: midX + gutter / 2, x1: right, y0: top, y1: midY - gutter / 2 },
    };
    const creatureHeight = 225 * s;
    const landHeight = 125 * s;
    const gap = 10 * s;
    const depth = creatureHeight + gap + landHeight;
    const seats = slots.map((slot, index) => {
        const cell = cells[slot];
        const upper = slot.startsWith('t');
        // Boards toward the outer edges (room for the lead line and the name
        // tag): the middle stays clear for the focus card.
        const y0 = upper ? cell.y0 + 134 * sy : cell.y1 - 16 * sy - depth;
        const board = flat({
            creatureHeight,
            creatureMinHeight: creatureHeight * 0.8,
            gap,
            landHeight,
            side: upper ? 'opponent' : 'local',
            x0: cell.x0,
            x1: cell.x1,
            y0,
        });
        return {
            avatar: { radius: 0, x: (cell.x0 + cell.x1) / 2, y: (board.y0 + board.y1) / 2 },
            board,
            cell,
            compact: true,
            hand: hand(upper ? cell.y0 : cell.y1),
            playerId: players[index]?.id ?? null,
            slot,
        };
    });
    const localIndex = players.findIndex(player => player.local);
    const localSeat = seats[localIndex >= 0 ? localIndex : 0];
    return {
        ...common,
        grid: true,
        local: localSeat,
        opponents: seats.filter(seat => seat !== localSeat),
        seats,
    };
}

/**
 * The local hand: a fan along the bottom edge, partly off-screen, each card
 * turning around a pivot far under the screen. Crowded hands tighten both
 * the spacing and the angle to stay inside `maxWidth`.
 */
export function pixiHandFanB({ count, centerX, bottom, cardWidth, spacing, maxWidth = Infinity }) {
    if (count <= 0) return [];
    const unit = cardWidth / 13;
    const cardHeight = cardWidth * CARD_RATIO;
    const pivotY = bottom + 16 * unit;
    const radius = (16 + 3.08) * unit;
    const spanFor = step => (count - 1) * step + 2 * radius * Math.sin(((count - 1) / 2) * 6 * (step / spacing) * DEG);
    let step = spacing;
    for (let pass = 0; pass < 4 && count > 1 && spanFor(step) > maxWidth - cardWidth; pass += 1) {
        step *= Math.max(0, maxWidth - cardWidth) / spanFor(step);
    }
    const angleStep = 6 * Math.min(1, step / spacing);
    return Array.from({ length: count }, (_, index) => {
        const offset = index - (count - 1) / 2;
        const rotation = offset * angleStep * DEG;
        return {
            cardHeight,
            rotation,
            x: centerX + offset * step + radius * Math.sin(rotation),
            y: pivotY - radius * Math.cos(rotation),
        };
    });
}

/** Lift of a hovered hand card along its own axis, in screen pixels, and its zoom. */
export function pixiHandHoverLift(cardWidth) {
    return { lift: (9 / 13) * cardWidth, scale: 1.3 };
}

/** Mirrored fan of card backs hanging from the top edge, centred on `centerX`. */
export function pixiOpponentHandFan({ count, centerX, backWidth }) {
    if (count <= 0) return [];
    const cardHeight = backWidth * CARD_RATIO;
    const pivotY = -0.58 * backWidth - 1.2 * cardHeight;
    const radius = -pivotY + (-0.58 * backWidth + cardHeight / 2);
    const step = count > 9 ? 0.55 * 9 / count : 0.55;
    const angle = count > 9 ? 9 * 9 / count : 9;
    return Array.from({ length: count }, (_, index) => {
        const offset = index - (count - 1) / 2;
        const rotation = -offset * angle * DEG;
        return {
            rotation,
            x: centerX + offset * step * backWidth - radius * Math.sin(rotation),
            y: pivotY + radius * Math.cos(rotation),
        };
    });
}

/**
 * An attack arrow from the attacker's top edge toward a player portrait,
 * ending outside the portrait's ring so it never covers the life total.
 */
export function pixiAttackArrow({ from, to, targetRadius = 0, bend = { x: 40, y: 20 } }) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const stop = Math.min(length * 0.8, targetRadius * 1.64);
    const end = { x: to.x - (dx / length) * stop, y: to.y - (dy / length) * stop };
    const control = { x: (from.x + end.x) / 2 + bend.x, y: (from.y + end.y) / 2 + bend.y };
    const angle = Math.atan2(end.y - control.y, end.x - control.x);
    return { angle, control, end, start: { ...from } };
}

/**
 * Where an attack on a player lands on a spectated table: the point of
 * that player's board edge nearest to the attacker (`rect` in screen
 * pixels), pulled `inset` pixels inside so the arrow head sits on the rim.
 */
export function pixiBoardEdgePoint(rect, from, inset = 0) {
    const clampX = Math.min(rect.x1, Math.max(rect.x0, from.x));
    const clampY = Math.min(rect.y1, Math.max(rect.y0, from.y));
    const inside = clampX === from.x && clampY === from.y;
    if (!inside) {
        // Outside: the nearest boundary point is the clamped point.
        const onVertical = clampX === rect.x0 || clampX === rect.x1;
        const onHorizontal = clampY === rect.y0 || clampY === rect.y1;
        const x = onVertical && !onHorizontal ? clampX + (clampX === rect.x0 ? inset : -inset) : clampX;
        const y = onHorizontal ? clampY + (clampY === rect.y0 ? inset : -inset) : clampY;
        return { x, y };
    }
    const distances = [
        { d: from.x - rect.x0, point: { x: rect.x0 + inset, y: from.y } },
        { d: rect.x1 - from.x, point: { x: rect.x1 - inset, y: from.y } },
        { d: from.y - rect.y0, point: { x: from.x, y: rect.y0 + inset } },
        { d: rect.y1 - from.y, point: { x: from.x, y: rect.y1 - inset } },
    ];
    return distances.reduce((best, entry) => (entry.d < best.d ? entry : best)).point;
}

/**
 * An attack on a player of a quadrant table, as a quadratic curve
 * (`start`, `control`, `end`, `angle` of the head). It starts on the
 * attacker's edge that faces the table's middle line. When the defender
 * sits in the same row, it ends on the defender's middle-facing edge, on
 * the attacker's side, and the curve dips toward the middle line, under
 * both rows of creatures; otherwise it ends at the nearest point of the
 * defender's board. `rect` is the defender's board in screen pixels.
 */
export function pixiQuadrantAttackPath({ from, halfHeight, middleY, rect, dip = 16 }) {
    const upper = from.y < middleY;
    const start = { x: from.x, y: from.y + (upper ? halfHeight : -halfHeight) };
    const rectUpper = (rect.y0 + rect.y1) / 2 < middleY;
    let end;
    let control;
    if (rectUpper === upper) {
        const width = rect.x1 - rect.x0;
        const x = Math.min(rect.x1 - width * 0.15, Math.max(rect.x0 + width * 0.15, start.x));
        end = { x, y: upper ? rect.y1 - 6 : rect.y0 + 6 };
        const low = upper ? Math.max(start.y, end.y) + dip : Math.min(start.y, end.y) - dip;
        control = { x: (start.x + end.x) / 2, y: low };
    } else {
        end = pixiBoardEdgePoint(rect, start, 6);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy) || 1;
        const bend = Math.min(40, length * 0.12);
        control = { x: (start.x + end.x) / 2 - (dy / length) * bend, y: (start.y + end.y) / 2 + (dx / length) * bend };
    }
    if (Math.hypot(end.x - start.x, end.y - start.y) < 8) return null;
    return { angle: Math.atan2(end.y - control.y, end.x - control.x), control, end, start };
}

/** Dashes along a quadratic curve, each one a polyline of points. */
export function pixiDashedQuadratic({ start, control, end }, dash = 10, gap = 6) {
    const samples = 64;
    const points = Array.from({ length: samples + 1 }, (_, index) => {
        const t = index / samples;
        const u = 1 - t;
        return {
            x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
            y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
        };
    });
    const dashes = [];
    let drawing = true;
    let left = dash;
    let cursor = points[0];
    let current = [cursor];
    for (let index = 1; index < points.length; index += 1) {
        const target = points[index];
        let span = Math.hypot(target.x - cursor.x, target.y - cursor.y);
        while (span > 1e-9) {
            const take = Math.min(span, left);
            const ratio = take / span;
            const next = { x: cursor.x + (target.x - cursor.x) * ratio, y: cursor.y + (target.y - cursor.y) * ratio };
            if (drawing) current.push(next);
            cursor = next;
            span -= take;
            left -= take;
            if (left <= 1e-9) {
                if (drawing) dashes.push(current);
                drawing = !drawing;
                left = drawing ? dash : gap;
                current = [cursor];
            }
        }
    }
    if (drawing && current.length > 1) dashes.push(current);
    return dashes;
}

export const PIXI_MANA_SYMBOL_BASE_URL = 'https://svgs.scryfall.io/card-symbols/';

/** The image of an Engine mana symbol such as "R" or "C": Scryfall's, or the one under the host's own base URL. */
export function pixiManaSymbolUrl(symbol, baseUrl = '') {
    const clean = String(symbol ?? '').toUpperCase().replace(/[^A-Z0-9/]/gu, '').replace('/', '');
    return clean ? `${baseUrl || PIXI_MANA_SYMBOL_BASE_URL}${clean}.svg` : '';
}

/** One icon per mana in the pool, capped; the rest becomes a "+N" count. */
export function pixiManaIcons(mana = [], cap = 8, baseUrl = '') {
    const icons = [];
    let hidden = 0;
    for (const entry of mana) {
        const amount = Math.max(0, Math.floor(Number(entry?.amount) || 0));
        for (let index = 0; index < amount; index += 1) {
            if (icons.length < cap) {
                icons.push({ key: `${entry.symbol}-${index}`, symbol: String(entry.symbol).toUpperCase(), url: pixiManaSymbolUrl(entry.symbol, baseUrl) });
            } else {
                hidden += 1;
            }
        }
    }
    return { hidden, icons };
}

/** The card types, in the order a zone viewer lists them. */
export const PIXI_CARD_TYPE_ORDER = Object.freeze(['land', 'creature', 'planeswalker', 'battle', 'instant', 'sorcery', 'artifact', 'enchantment', 'other']);

const TYPE_WORDS = PIXI_CARD_TYPE_ORDER.filter(type => type !== 'other').map(type => ({ type, word: new RegExp(`\\b${type}\\b`, 'iu') }));

/** A card's one coarse type: the first of its types in the listing order. */
export function pixiCardTypeCategory(typeLine = '') {
    return pixiCardTypes(typeLine)[0];
}

/** Every type of a card (an artifact creature has two), `other` when it has none. */
export function pixiCardTypes(typeLine = '') {
    const types = TYPE_WORDS.filter(({ word }) => word.test(String(typeLine))).map(({ type }) => type);
    return types.length ? types : ['other'];
}

// The front face: the other one is not what the card is in a pile.
const cardTypeLine = card => String(card?.typeLine ?? card?.raw?.typeLine ?? '').split('//')[0];

/**
 * The type check boxes of a zone's cards: each type present with how many
 * cards have it, in a fixed order; none when there is nothing to choose.
 */
export function pixiZoneFilters(cards = []) {
    const types = cards.map(card => pixiCardTypes(cardTypeLine(card)));
    const filters = PIXI_CARD_TYPE_ORDER
        .map(type => ({ count: types.filter(own => own.includes(type)).length, type }))
        .filter(filter => filter.count > 0);
    return filters.length > 1 ? filters : [];
}

const searchable = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Whether a card shows in a filtered zone: any of the checked types (none: all), and the searched name. */
export function pixiZoneCardShown(card, { search = '', types = [] } = {}) {
    if (types.length && !pixiCardTypes(cardTypeLine(card)).some(type => types.includes(type))) return false;
    const wanted = searchable(search);
    return !wanted || searchable(card?.name ?? card?.raw?.name).includes(wanted);
}

/** Scryfall image at another size (art_crop, large…); other URLs pass through. */
export function pixiScryfallImageVariant(url, variant) {
    const text = String(url ?? '');
    return /scryfall\.io\/|\/api\/scryfall-images\//u.test(text)
        ? text.replace(/\/(small|normal|large|png|art_crop|border_crop)\//u, `/${variant}/`)
        : text;
}

/**
 * Portrait of a seat: the host's `avatarUrl`, else the art of the player's
 * commander, else none (the seat then shows the player's initial).
 */
export function pixiPlayerAvatarUrl(player = {}) {
    if (player.avatarUrl) return player.avatarUrl;
    const commandCards = (player.zones ?? []).find(zone => zone.id === 'commandZone')?.cards ?? [];
    const commander = (player.battlefield ?? []).find(card => card.commander) ?? commandCards[0];
    const url = commander?.imageUrl ?? commander?.raw?.imageUrl ?? '';
    return url ? pixiScryfallImageVariant(url, 'art_crop') : '';
}
