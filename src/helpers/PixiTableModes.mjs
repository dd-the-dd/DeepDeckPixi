import { pixiBoardQuad } from './PixiTableLayout.mjs';
import { pixiTargetRefs } from './PixiTargetRefs.mjs';

/**
 * One table, two view modes. `player` is the seat of someone playing;
 * `spectator` is a broadcast view of a match being watched or replayed
 * (docs/design/spectator-mockup.html). Both share the same battlefield,
 * cards, piles, arrows, phase track, zone viewer and hover preview; a mode
 * only turns overlay layers on or off.
 *
 * Every value shown here comes from the host scene. These helpers select and
 * arrange; they never compute game values.
 */

export const PIXI_VIEW_MODES = Object.freeze(['player', 'spectator']);

// Overlay layers per mode. The shared base (board, cards, arrows, phase track,
// zone viewer, hover preview) is not a layer: it is always drawn.
const MODE_LAYERS = Object.freeze({
    player: Object.freeze({
        actions: true,
        cinematic: false,
        commentator: false,
        drawer: true,
        evaluation: false,
        handCastables: true,
        handFan: true,
        handsVisible: false,
        letterbox: false,
        // Deck panels from the host's matchup context: spectators only, since
        // they reveal every decklist.
        matchContext: false,
        opponentHandBacks: true,
        plates: true,
        prompt: true,
        scoreboard: false,
        spectatorControls: false,
        stackCard: true,
        story: false,
    }),
    spectator: Object.freeze({
        actions: false,
        cinematic: true,
        commentator: true,
        drawer: true,
        evaluation: true,
        handCastables: true,
        handFan: false,
        handsVisible: true,
        letterbox: false,
        matchContext: true,
        opponentHandBacks: false,
        // Each player keeps the player view's portrait and life plate by their
        // board; the scoreboard shrinks to turn, phase and match score.
        plates: true,
        prompt: false,
        scoreboard: true,
        spectatorControls: true,
        stackCard: false,
        // The plain-language story rail with its Beginner / Expert level.
        story: true,
    }),
});

export const PIXI_TABLE_LAYERS = Object.freeze(Object.keys(MODE_LAYERS.player));

export function pixiViewMode(scene) {
    return scene?.viewMode === 'spectator' ? 'spectator' : 'player';
}

/**
 * The overlay layers of a mode. The broadcast scoreboard is a duel layout:
 * a spectated multiplayer table keeps the seat plates instead. Host
 * overrides (`scene.layers`) may turn known layers on or off, except that
 * player mode never shows the win-probability bar.
 *
 * `portrait` (the 9:16 spectator table) keeps only what fits a Short:
 * the scorebug row with the lives, the boards and the focus card. Plates,
 * deck panels, the story drawer, hands and the centre prompt go, whatever
 * the host asked; the broadcast lower third carries the events.
 */
export const PIXI_PORTRAIT_LAYERS = Object.freeze({
    drawer: false,
    handFan: false,
    handsVisible: false,
    letterbox: false,
    matchContext: false,
    opponentHandBacks: false,
    plates: false,
    prompt: false,
    stackCard: true,
    story: false,
});

/**
 * The spectator's "Standard" presentation (a visual preference): the table as
 * a player sees it, without the broadcast staging (scoreboard, story rail,
 * cinematics, commentator, win bar, deck panels), and with no action of its
 * own. "Artistic", the default, is the broadcast view above.
 */
export const PIXI_SPECTATOR_STANDARD_LAYERS = Object.freeze({
    ...MODE_LAYERS.player,
    actions: false,
    prompt: false,
    spectatorControls: true,
});

export function pixiTableLayers(mode, { playerCount = 2, overrides = {}, portrait = false, presentation = 'artistic' } = {}) {
    const viewMode = PIXI_VIEW_MODES.includes(mode) ? mode : 'player';
    const standard = viewMode === 'spectator' && presentation === 'standard' && !portrait;
    const layers = { ...(standard ? PIXI_SPECTATOR_STANDARD_LAYERS : MODE_LAYERS[viewMode]) };
    if (viewMode === 'spectator' && playerCount > 2) {
        layers.scoreboard = false;
        layers.evaluation = false;
    }
    for (const [key, value] of Object.entries(overrides ?? {})) {
        if (key in layers && typeof value === 'boolean') layers[key] = value;
    }
    if (viewMode === 'player') {
        layers.evaluation = false;
        // Player mode keeps the rules' hidden information: no decklists.
        layers.matchContext = false;
    } else if (portrait) {
        Object.assign(layers, PIXI_PORTRAIT_LAYERS);
    }
    return layers;
}

/**
 * The stack as the table shows it beside the board: the top object as a large
 * card, then up to `maxBelow` smaller entries (next to resolve first) and a
 * count of the rest. `items` are top first.
 */
export function pixiStackShowcase(items = [], { maxBelow = 4 } = {}) {
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    const limit = Math.max(0, Math.floor(Number(maxBelow) || 0));
    const below = list.slice(1, 1 + limit);
    return { below, hidden: Math.max(0, list.length - 1 - below.length), top: list[0] ?? null };
}

/** The host's win probability for seat A (0–1), or null when it is hidden. */
export function pixiEvaluation(scene, layers) {
    if (!layers?.evaluation) return null;
    const value = Number(scene?.evaluation);
    if (scene?.evaluation === null || scene?.evaluation === undefined || !Number.isFinite(value)) return null;
    const seatA = Math.min(1, Math.max(0, value));
    return { a: seatA, b: 1 - seatA, aPercent: Math.round(seatA * 100), bPercent: 100 - Math.round(seatA * 100) };
}

/** The two seats of a spectated duel: A is the scene's local (bottom) seat. */
export function pixiSpectatorSeats(players = []) {
    const a = players.find(player => player.local) ?? players[0] ?? null;
    const b = players.find(player => player !== a) ?? null;
    return { a, b };
}

/** A record as people read it: wins–losses–draws, or wins–losses when the host does not count draws. */
export function pixiRecordText(record) {
    if (!record) return '';
    return [record.wins, record.losses, ...(record.draws == null ? [] : [record.draws])].join('–');
}

/**
 * Where a player stands in the competition, for their plate during a match:
 * rank ("#3") and record ("5–2–0"), from the host's match context. They need
 * no deck analysis, so they show while the context is still pending. Null when
 * the match is not part of a competition.
 */
export function pixiPlayerStanding(matchContext, playerId, labels = {}) {
    const { rank = null, record = null } = matchContext?.players?.[playerId] ?? {};
    if (!record && !rank) return null;
    const words = record
        ? String(record.draws == null ? labels.recordNoDraws ?? '' : labels.record ?? '')
            .replace('{wins}', record.wins).replace('{losses}', record.losses).replace('{draws}', record.draws ?? 0)
        : '';
    return {
        rank: rank ? `#${rank}` : '',
        record: pixiRecordText(record),
        title: [rank ? String(labels.rank ?? '').replace('{rank}', rank) : '', words].filter(Boolean).join(' · '),
    };
}

/**
 * A short name for a narrow slot (the portrait scorebug): the deck name
 * from a ready match context, else the player name without the pilot
 * suffix a host appends (" · Playbook", " (r12, frozen)", " | AI v12").
 */
export function pixiShortPlayerName(player, matchContext = null) {
    const deck = matchContext?.status === 'ready' ? matchContext.players?.[player?.id]?.deckName : '';
    if (deck && String(deck).trim()) return String(deck).trim();
    const name = String(player?.name ?? '').trim();
    const head = name.split(/\s+[·•|]\s+|\s*\(/u)[0].trim();
    return head || name;
}

/**
 * Each laid-out board with its player, seat colour and name-tag anchor: the
 * outer corner, away from the combat middle (near-left of the bottom board,
 * far-left of the others). `entries` pair a board with a player.
 */
export function pixiSeatBoards(entries = [], players = []) {
    const colors = pixiSeatColors(players);
    return entries.filter(entry => entry?.board && entry?.player).map(({ board, player }) => {
        const seat = colors.get(player.id) ?? null;
        const quad = pixiBoardQuad(board);
        const corner = board.side === 'local' ? quad[3] : quad[0];
        return {
            board,
            player,
            seat,
            tag: seat ? { color: seat.color, glyph: seat.glyph, id: player.id, key: seat.key, name: player.name ?? '', side: board.side, x: corner.x, y: corner.y } : null,
        };
    });
}

/**
 * How far an attacking card leans off its slot: `distance` toward its target
 * point (the defending player's portrait), or straight toward the middle of
 * the table (`forward`: -1 up, 1 down) when the target is unknown.
 */
export function pixiAttackLean(from, target, forward, distance) {
    const dx = Number(target?.x) - Number(from?.x);
    const dy = Number(target?.y) - Number(from?.y);
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length < 1) return { x: 0, y: forward * distance };
    return { x: (dx / length) * distance, y: (dy / length) * distance };
}

/**
 * Seat colours: a and b are the scoreboard's left and right sides. Okabe-Ito
 * based hues, distinct under every colour-vision deficiency, each with its
 * own glyph so colour is never the only cue.
 */
export const PIXI_SEAT_COLORS = Object.freeze({ a: '#f5a623', b: '#56b4e9', c: '#1fbf8f', d: '#e07ab8' });
export const PIXI_SEAT_GLYPHS = Object.freeze({ a: '◆', b: '●', c: '▲', d: '■' });

/**
 * Each player's seat colour, by seat: the scoreboard's seat a (the local
 * player, else the first) then the others in table order. A table larger
 * than four seats reuses the palette.
 */
export function pixiSeatColors(players = []) {
    const { a } = pixiSpectatorSeats(players);
    const keys = Object.keys(PIXI_SEAT_COLORS);
    const ordered = a ? [a, ...players.filter(player => player !== a)] : [];
    return new Map(ordered.map((player, index) => {
        const key = keys[index % keys.length];
        return [player.id, { color: PIXI_SEAT_COLORS[key], glyph: PIXI_SEAT_GLYPHS[key], key }];
    }));
}

function seatSubtitle(player) {
    if (player?.subtitle) return String(player.subtitle);
    const rating = Number(player?.rating);
    return [player?.deckName, Number.isFinite(rating) && player?.rating !== null && player?.rating !== '' ? `ELO ${rating}` : '']
        .filter(Boolean)
        .join(' · ');
}

/**
 * Broadcast scoreboard data. The life bar shows the host's life against the
 * host's starting life (20 when the host gives none); it measures, it
 * never decides anything.
 */
export function pixiScoreboard(scene, { winsNeeded = 0, avatarUrl = () => '' } = {}) {
    const { a, b } = pixiSpectatorSeats(scene?.players ?? []);
    const side = (player, key) => {
        if (!player) return null;
        const life = Number(player.life ?? 0);
        const starting = Number(player.startingLife) > 0 ? Number(player.startingLife) : 20;
        const wins = Math.min(Math.max(Number(player.matchWins) || 0, 0), winsNeeded);
        return {
            active: Boolean(player.active),
            avatarUrl: avatarUrl(player) || '',
            id: player.id,
            key,
            life,
            lifeRatio: Math.min(1, Math.max(0, life / starting)),
            name: player.name ?? '',
            pips: Array.from({ length: winsNeeded }, (_, index) => index < wins),
            priority: Boolean(player.priority),
            subtitle: seatSubtitle(player),
        };
    };
    return {
        a: side(a, 'a'),
        b: side(b, 'b'),
        turn: Number(scene?.turn?.number) || null,
    };
}

const CARD_RATIO = 88 / 63;
const tall = width => width * CARD_RATIO;

/**
 * Symmetric duel layout of the spectator view. Seat B's board sits under
 * the scoreboard, seat A's below the middle; both have the same card sizes
 * and lean away from the viewer. The result has the shape of
 * pixiTableLayout's, plus the scoreboard and the face-up hands.
 */
export function pixiSpectatorLayout({ width, height, drawerWidth = 0, letterbox = false, topReserve = 0 }) {
    const vw = width / 100;
    const vh = height / 100;
    const rightLimit = drawerWidth > 0 ? width - drawerWidth - vw : width;
    const x0 = 16 * vw;
    const x1 = Math.max(x0 + 20 * vw, Math.min(84 * vw, rightLimit));
    // `topReserve` px are kept free above seat B's board (the spectator's
    // why and coach lines): both boards shrink alike so nothing moves into
    // the middle, and seat B's board starts that much lower.
    const fullDepth = tall(13 * vh) + 1.2 * vh + tall(8.5 * vh);
    const shrink = Math.max(0.6, (fullDepth - Math.max(0, topReserve)) / fullDepth);
    const creatureHeight = tall(13 * vh) * shrink;
    const landHeight = tall(8.5 * vh) * shrink;
    const gap = 1.2 * vh * shrink;
    const depth = creatureHeight + gap + landHeight;
    const sideWidth = Math.min(30 * vw, 520);
    const midWidth = Math.max(9 * vw, 96);
    // Cinema mode's letterbox bars push the scoreboard and the portraits in.
    const shift = letterbox ? 5.5 * vh : 0;
    // Portraits sit in the corners by their boards, as in the player view;
    // each face-up hand row runs beside its player's plate, clear of the boards.
    const seatRadius = 4.4 * vh;
    const seatInset = 2.2 * vh;
    const handX = Math.max(23 * vw, 1.6 * vw + 2 * seatRadius + 16 * vw);
    // Face-up hands stay readable at 1080p (QA: 42 px wide cards were too small).
    // At least 58 px wide (81 px tall) when the table is embedded small.
    const handCard = Math.max(8 * vh, 58);
    const handStep = Math.max(4.4 * vh, handCard * 0.55);
    const scoreTop = 1.6 * vh + shift;
    const scoreHeight = 8.6 * vh;
    const pad = 1.4 * vw;
    const portrait = 3 * vh;
    const board = (side, y0, tiltDeg, perspective) => {
        const hingeY = side === 'local' ? y0 : y0 + depth;
        return {
            creatureHeight,
            gap,
            landHeight,
            projection: { hingeY, originX: (x0 + x1) / 2, perspective, tiltDeg },
            side,
            tiltDeg,
            x0,
            x1,
            y0,
            y1: y0 + depth,
        };
    };
    return {
        dividers: [],
        evaluation: { top: 6.8 * vh + shift, width: 22 * vw, x: width / 2 },
        local: {
            avatar: { radius: seatRadius, x: 1.6 * vw + seatRadius, y: height - shift - seatInset - seatRadius },
            board: board('local', 52 * vh, 10, height * 1.7),
            hand: { align: 'left', bottom: height - shift - seatInset, cardWidth: handCard, step: handStep, x: handX },
        },
        lowerThird: { bottom: 9 * vh, x: width / 2 },
        middleY: 49.5 * vh,
        opponents: [{
            avatar: { radius: seatRadius, x: 1.6 * vw + seatRadius, y: shift + seatInset + seatRadius },
            board: board('opponent', 47 * vh - depth, 14, height * 1.55),
            compact: false,
            hand: { align: 'left', bottom: shift + 3.6 * vh + tall(handCard), cardWidth: handCard, step: handStep, x: handX },
        }],
        prompt: { x: width / 2, y: 49.5 * vh },
        scoreboard: { height: scoreHeight, midWidth, pad, portrait, sideWidth, top: scoreTop, x: width / 2 },
    };
}

/**
 * Clockwise quadrant slots for a spectated table of three or four players,
 * in turn order: top-left, top-right, then the bottom row. Three players
 * share the bottom row as one wide board.
 */
const MULTI_SLOTS = Object.freeze({
    3: Object.freeze(['tl', 'tr', 'b']),
    4: Object.freeze(['tl', 'tr', 'br', 'bl']),
});

/**
 * Spectator layout of a three- or four-player table: every player gets an
 * equal quadrant, in turn order clockwise from the top-left, with a turn
 * ring at the centre. Each quadrant has a plate column on its outer side
 * (portrait, life, zones and the deck), a face-up hand row along
 * its outer edge and its tilted board with the creatures toward the middle.
 *
 * `players` are `{ id, local }` in turn order (the scene's order). The
 * result has pixiTableLayout's shape (`local`, `opponents` in the order of
 * the non-local players) plus `seats`, `ring` and `multi: true`.
 */
export function pixiSpectatorMultiLayout({ width, height, players = [], drawerWidth = 0 }) {
    const vw = width / 100;
    const vh = height / 100;
    const count = Math.min(4, Math.max(3, players.length));
    const slots = MULTI_SLOTS[count];
    // The phase rail keeps the left edge; the open drawer the right one.
    const left = 1.6 * vw + 8 * vh;
    const right = drawerWidth > 0 ? width - drawerWidth - vw : width - 1.6 * vw;
    const top = 1.2 * vh;
    const bottom = height - 1.2 * vh;
    const gutter = 1.2 * vh;
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const ringRadius = 8.6 * vh;
    const pad = 1.2 * vh;
    const column = Math.min(Math.max(11.5 * vw, 190), 250);
    const handCard = 6.8 * vh;
    const handHeight = tall(handCard);
    const rects = {
        b: { x0: left, x1: right, y0: cy + gutter / 2, y1: bottom },
        bl: { x0: left, x1: cx - gutter / 2, y0: cy + gutter / 2, y1: bottom },
        br: { x0: cx + gutter / 2, x1: right, y0: cy + gutter / 2, y1: bottom },
        tl: { x0: left, x1: cx - gutter / 2, y0: top, y1: cy - gutter / 2 },
        tr: { x0: cx + gutter / 2, x1: right, y0: top, y1: cy - gutter / 2 },
    };
    const seats = players.slice(0, count).map((player, index) => {
        const slot = slots[index];
        const rect = rects[slot];
        const upper = slot.startsWith('t');
        const columnLeft = slot !== 'tr' && slot !== 'br';
        const areaX0 = columnLeft ? rect.x0 + column + pad : rect.x0 + pad;
        const areaX1 = columnLeft ? rect.x1 - pad : rect.x1 - column - pad;
        // The board stops short of the ring: a little for the quadrant
        // corners, a full radius for the wide bottom board of three players.
        const ringClear = slot === 'b' ? ringRadius + pad : ringRadius * 0.8 + pad;
        const handEdge = upper ? rect.y0 + pad : rect.y1 - pad;
        const boardOuter = upper ? handEdge + handHeight + pad : handEdge - handHeight - pad;
        const boardInner = upper ? rect.y1 - ringClear : rect.y0 + ringClear;
        const depth = Math.abs(boardInner - boardOuter);
        const gap = 1.1 * vh;
        // Creatures stay readable on a small embedded table: never under
        // 96 px (critique 2, item 13); the lands give up depth first.
        const creatureHeight = Math.max(Math.min(16 * vh, (depth - gap) / 1.62), Math.min(96, depth - gap));
        const landHeight = Math.max(creatureHeight * 0.45, Math.min(creatureHeight * 0.62, depth - gap - creatureHeight));
        const used = creatureHeight + gap + landHeight;
        // Creatures meet in the middle; spare depth goes to the outer side.
        const y0 = upper ? boardInner - used : boardInner;
        const y1 = y0 + used;
        const side = upper ? 'opponent' : 'local';
        const boardGeometry = {
            creatureHeight,
            gap,
            landHeight,
            projection: { hingeY: upper ? y1 : y0, originX: (areaX0 + areaX1) / 2, perspective: height * 1.6, tiltDeg: 6 },
            side,
            tiltDeg: 6,
            x0: areaX0,
            x1: areaX1,
            y0,
            y1,
        };
        const plateX = columnLeft ? rect.x0 + pad : rect.x1 - column - pad;
        const avatarRadius = 3.6 * vh;
        const plate = upper
            ? { anchor: 'top', width: column, x: plateX, y: rect.y0 + pad }
            : { anchor: 'bottom', width: column, x: plateX, y: rect.y1 - pad };
        const quadCenter = { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 };
        return {
            angle: Math.atan2(quadCenter.y - cy, quadCenter.x - cx),
            avatar: {
                radius: avatarRadius,
                x: plateX + avatarRadius,
                // Bottom plates grow upward from the edge: about here.
                y: upper ? rect.y0 + pad + avatarRadius : rect.y1 - pad - 8 * vh,
            },
            board: boardGeometry,
            compact: true,
            hand: {
                align: 'left',
                bottom: upper ? handEdge + handHeight : handEdge,
                cardWidth: handCard,
                maxWidth: areaX1 - areaX0,
                step: handCard * 0.72,
                x: areaX0,
            },
            playerId: player.id,
            plate,
            rect,
            slot,
        };
    });
    const local = seats.find(seat => players.find(player => player.id === seat.playerId)?.local) ?? seats[0];
    return {
        dividers: [],
        local,
        middleY: cy,
        multi: true,
        opponents: seats.filter(seat => seat !== local),
        prompt: { x: cx, y: cy },
        ring: { radius: ringRadius, x: cx, y: cy },
        seats,
    };
}

/**
 * The centre turn ring: every seat in turn order with its colour, glyph
 * and angle toward its quadrant, the active seat and the eliminated ones.
 * Only host data is read (who is active, who has lost).
 */
export function pixiTurnRing(players = [], seats = [], { turn = null } = {}) {
    const colors = pixiSeatColors(players);
    const angles = new Map(seats.map(seat => [seat.playerId, seat.angle]));
    const entries = players.filter(player => angles.has(player.id)).map(player => {
        const seat = colors.get(player.id);
        return {
            active: Boolean(player.active),
            angle: angles.get(player.id),
            color: seat?.color ?? '#9aa3ad',
            eliminated: pixiPlayerEliminated(player),
            glyph: seat?.glyph ?? '',
            id: player.id,
            name: player.name ?? '',
        };
    });
    const active = entries.find(entry => entry.active) ?? null;
    return { active, seats: entries, turn: Number(turn) || null };
}

/** Whether the host marked a player as out of the game. */
export function pixiPlayerEliminated(player) {
    return Boolean(player?.hasLost ?? player?.eliminated ?? player?.raw?.hasLost);
}

/**
 * The turn each player was eliminated: the host's `eliminatedTurn` when it
 * sends one, else the turn of the first scene this table saw them out.
 * `known` is the previous result; players never seen in play stay `null`.
 */
export function pixiEliminationTurns(players = [], turn = null, known = {}) {
    const result = {};
    for (const player of players) {
        if (!pixiPlayerEliminated(player)) continue;
        const sent = Number(player.eliminatedTurn ?? player.raw?.eliminatedTurn);
        result[player.id] = Number.isFinite(sent) && sent > 0
            ? sent
            : player.id in known ? known[player.id] : Number(turn) || null;
    }
    return result;
}

/**
 * The player to watch: the highest momentum among those still in the game,
 * when it clearly leads (`margin` above an even share). `byPlayer` is the
 * director's estimate (Contract 3); without one there is no threat.
 */
export function pixiThreatPlayerId(byPlayer, players = [], { margin = 0.05 } = {}) {
    if (!byPlayer) return null;
    const alive = players.filter(player => !pixiPlayerEliminated(player));
    if (alive.length < 3) return null;
    let best = null;
    for (const player of alive) {
        const value = Number(byPlayer[player.id]);
        if (Number.isFinite(value) && (!best || value > best.value)) best = { id: player.id, value };
    }
    const total = alive.reduce((sum, player) => sum + (Number(byPlayer[player.id]) || 0), 0);
    return best && total > 0 && best.value / total >= 1 / alive.length + margin ? best.id : null;
}

/**
 * Face-up spectator hand: an overlapping row, left to right. `strips` is the
 * width each card keeps in view under the next one (0: none asked).
 */
export function pixiSpectatorHandRow({ count, x, bottom, cardWidth, step, maxWidth = Infinity, strips = [] }) {
    const cardHeight = tall(cardWidth);
    const kept = Array.from({ length: Math.max(0, count - 1) }, (_, index) => strips[index] ?? 0);
    // A crowded hand overlaps more to stay inside `maxWidth`; the asked strips stay.
    if (count > 1 && Number.isFinite(maxWidth)) {
        const room = Math.max(0, maxWidth - cardWidth);
        step = Math.min(step, room / (count - 1));
        const wide = kept.filter(strip => strip > step);
        const left = room - wide.reduce((sum, strip) => sum + strip, 0);
        if (wide.length < kept.length) step = Math.min(step, Math.max(0, left) / (kept.length - wide.length));
    }
    let left = x + cardWidth / 2;
    return Array.from({ length: Math.max(0, count) }, (_, index) => {
        const slot = { rotation: 0, x: left, y: bottom - cardHeight / 2 };
        left += Math.max(step, kept[index] ?? 0);
        return slot;
    });
}

/**
 * How far each card of a crowded hand rises so that the zone's name at its
 * top-left corner clears the cards drawn over it. `names` holds the name's size
 * for a card of another zone, null for a card of the hand; `step` is the space
 * between two cards. No card rises when every name fits in it.
 */
export function pixiHandZoneLifts(names = [], step = Infinity) {
    if (!names.some((name, index) => name && index < names.length - 1 && name.width > step)) return names.map(() => 0);
    const lifts = names.map(() => 0);
    for (let index = names.length - 2; index >= 0; index -= 1) {
        if (names[index]) lifts[index] = names[index].height + (names[index + 1] ? lifts[index + 1] : 0);
    }
    return lifts;
}

const CASTING_ACTION = /^(cast|play)/iu;

/** Whether the engine offers to cast or play this card from where it is. */
function playableFromZone(card) {
    const state = card?.raw?.actionState ?? card?.actionState ?? {};
    // A seat told only its playable cards has no options until it opens one.
    if (state.opens) return Boolean(state.plays);
    return Array.isArray(state.options) && state.options.some(option => CASTING_ACTION.test(String(option?.kind ?? '')));
}

/**
 * The cards of the graveyards and exile zones that a player may cast or play
 * right now (flashback, escape, an adventure on exile, a land to play…).
 * They stay in their zone; the table shows linked copies with that player's
 * hand. The engine alone says which: its actions, its playable cards, or the
 * action a watched frame says was chosen. The card's text is never read.
 *
 * Without `watchedPlayerId`, those the local player may act on. With it, those
 * the watched frame says that player plays, never a face-down one.
 */
export function pixiHandZoneCastables(players = [], { watchedPlayerId = null } = {}) {
    const offered = watchedPlayerId === null
        ? card => card.actionable && playableFromZone(card)
        : card => {
            const playedBy = (card.raw?.actionState ?? card.actionState)?.playedBy ?? null;
            return playedBy !== null && String(playedBy) === String(watchedPlayerId);
        };
    return ['graveyard', 'exile'].flatMap(zone => players.flatMap(player => (
        ((player?.zones ?? []).find(candidate => candidate.id === zone)?.cards ?? [])
            .filter(card => card && !card.faceDown && offered(card))
            .map(card => ({ card, player, zone }))
    )));
}

function stackTop(scene) {
    const stack = scene?.stack ?? [];
    return stack.length ? stack[stack.length - 1] : null;
}

function findBattlefieldCard(scene, cardId) {
    for (const player of scene?.players ?? []) {
        const card = (player.battlefield ?? []).find(candidate => candidate.id === cardId);
        if (card) return { card, player };
    }
    return null;
}

/** What a stack object targets, as the scenes show it: a permanent, a player, a spell or a card in a pile. */
function sceneTarget(scenes, id) {
    for (const scene of scenes) {
        const permanent = findBattlefieldCard(scene, id)?.card;
        if (permanent) return { cardId: permanent.id, imageUrl: permanent.imageUrl ?? '', name: permanent.raw?.name ?? permanent.name ?? '' };
        const player = (scene?.players ?? []).find(candidate => candidate.id === id);
        if (player) return { name: player.name ?? '', playerId: player.id };
        const item = (scene?.stack ?? []).find(candidate => candidate.id === id || candidate.card?.id === id);
        if (item) return { imageUrl: item.imageUrl || item.card?.imageUrl || '', name: pixiStackItemName(item.name ?? item.card?.name ?? ''), stackId: item.id };
        for (const owner of scene?.players ?? []) {
            const card = (owner.zones ?? []).flatMap(zone => zone.cards ?? []).find(candidate => candidate.id === id && !candidate.faceDown);
            if (card) return { imageUrl: card.imageUrl ?? '', name: card.name ?? '' };
        }
    }
    return null;
}

function cardStats(card) {
    const raw = card?.raw ?? {};
    const power = card?.currentPower ?? raw.currentPower ?? card?.power ?? raw.power;
    const toughness = card?.currentToughness ?? raw.currentToughness ?? card?.toughness ?? raw.toughness;
    const numeric = value => (value === null || value === undefined || value === '' ? null : Number(value));
    return { power: numeric(power), toughness: numeric(toughness) };
}

/**
 * Whether a permanent shows summoning sickness: a creature the engine marks
 * `summoningSick` (under its controller's control since before this turn: no),
 * unless the engine's effective keywords give it haste, so it can attack and tap
 * anyway. Only the host's flags are read: the table never works it out.
 */
export function pixiSummoningSick(card) {
    const raw = card?.raw ?? {};
    const state = { ...(raw.state ?? {}), ...(card?.state ?? {}) };
    if (!(card?.summoningSick ?? state.summoningSick ?? raw.summoningSick)) return false;
    const type = String(raw.typeLine ?? card?.typeLine ?? '');
    // Only a creature cares (a host may send a token with no type line).
    if (type && !/\bCreature\b/iu.test(type)) return false;
    const keywords = card?.keywords ?? raw.keywords;
    return !(Array.isArray(keywords) && keywords.includes('haste'));
}

function stackController(item) {
    return item?.controllerId ?? item?.controllerKey ?? item?.raw?.controllerKey ?? item?.raw?.controller ?? null;
}

/**
 * Who controls a stack object (a spell, an ability or a trigger): the seat whose
 * id is the engine's controller of that object, with its place among `players`.
 * Null when the host gives no controller, or one that sits at no seat: the
 * table never guesses it.
 */
export function pixiStackController(item, players = []) {
    const id = stackController(item);
    if (id === null || id === undefined || id === '') return null;
    const index = (players ?? []).findIndex(player => String(player?.id) === String(id));
    return index < 0 ? null : { id: String(id), index, player: players[index] };
}

function stackTargetIds(item) {
    return pixiTargetRefs(item?.targets ?? item?.raw?.targets ?? item?.targetIds).map(ref => ref.id);
}

function cardDamage(card) {
    const raw = card?.raw ?? {};
    const value = card?.damageMarked ?? card?.state?.damageMarked ?? raw.state?.damageMarked ?? raw.damageMarked ?? 0;
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

/**
 * A stack object's name without the engine kind some hosts append
 * ("Dragon's Rage Channeler - triggeredAbility" reads "Dragon's Rage Channeler").
 */
export function pixiStackItemName(name) {
    return String(name ?? '').replace(/\s+[-–—]\s+[a-z]+Ability$/u, '');
}

/** The kind of a stack object in plain words, from the engine's type name. */
export function pixiStackKindLabel(item, labels = {}) {
    const type = String(item?.type ?? item?.kind ?? '');
    const names = { activatedAbility: 'Activated ability', spell: 'Spell', triggeredAbility: 'Triggered ability', ...labels };
    if (/^trigger/iu.test(type)) return names.triggeredAbility;
    if (/^activat/iu.test(type) || /^ability$/iu.test(type)) return names.activatedAbility;
    if (/^(spell|instant|sorcery)$/iu.test(type)) return names.spell;
    return type;
}

function stackKind(item) {
    return String(item?.type ?? '').toLowerCase() === 'spell' || item?.type === 'INSTANT' ? 'spell' : 'ability';
}

/** Most stack objects the cinema centre shows at once. */
export const PIXI_CINEMA_STACK_LIMIT = 5;

/**
 * What changed between two displayed scenes, for the spectator's cinema
 * layer. Only engine-sent data is read: stack objects, combat links, life
 * totals, damage marked and which permanents left the battlefield.
 *
 * - `stackCast`: a spell or ability just went on the stack. The centre shows
 *   the whole stack (oldest first, at most PIXI_CINEMA_STACK_LIMIT), each card
 *   with its own caster. Casts are the only centre beats.
 * - `snaps`: outcomes shown where they happen. A combat attacker flies onto
 *   the player it hit (`hit`) or the creature it fought (`clash`); a resolved
 *   spell with an engine-given target flies onto it (`spell`). `destroyedIds`
 *   are the permanents that left the battlefield in that exchange.
 *   Attack declarations alone produce nothing.
 * - `lifeDeltas`: every life change; losses also become a `damage` caption.
 */
/**
 * The between-games sideboard interlude for cinema mode: the swaps the host
 * sent for a game transition that the previous scene did not have yet. One
 * entry per player the host reported, in seat order; nothing is inferred for
 * players the host left out.
 */
export function pixiSideboardInterlude(previous, next) {
    if (!previous || !next) return null;
    const changes = next.match?.sideboardChanges ?? [];
    if (!changes.length) return null;
    const transition = entry => `${entry.fromGame}>${entry.toGame}`;
    const known = new Set((previous.match?.sideboardChanges ?? []).map(transition));
    const fresh = changes.filter(entry => !known.has(transition(entry)));
    if (!fresh.length) return null;
    const latest = fresh.reduce((best, entry) => (entry.toGame > best.toGame ? entry : best));
    const players = next.players ?? [];
    const { a } = pixiSpectatorSeats(players);
    // The spectated seat first (left, as on the scoreboard), then table order.
    const seatIndex = id => {
        if (a && id === a.id) return -1;
        const index = players.findIndex(player => player.id === id);
        return index < 0 ? players.length : index;
    };
    const entries = fresh
        .filter(entry => transition(entry) === transition(latest))
        .sort((left, right) => seatIndex(left.playerId) - seatIndex(right.playerId))
        .map(entry => {
            const player = players.find(candidate => candidate.id === entry.playerId) ?? null;
            return {
                in: entry.in,
                name: player?.name ?? entry.playerId,
                out: entry.out,
                player,
                playerId: entry.playerId,
                side: a && entry.playerId === a.id ? 'a' : 'b',
                unchanged: !entry.in.length && !entry.out.length,
            };
        });
    return { fromGame: latest.fromGame, players: entries, toGame: latest.toGame };
}

export function pixiSpectatorEvents(previous, next, { labels = {} } = {}) {
    const empty = { actingPlayerId: null, caption: null, exiled: [], lifeDeltas: [], snaps: [], stackCast: null, statDeltas: [] };
    if (!previous || !next) return empty;
    const players = next.players ?? [];
    const playerById = id => players.find(player => player.id === id) ?? null;
    const playerName = id => playerById(id)?.name ?? '';
    const { a } = pixiSpectatorSeats(players);
    const sideOf = id => (id && a && id === a.id ? 'a' : 'b');

    const previousCards = new Map();
    for (const player of previous.players ?? []) {
        for (const card of player.battlefield ?? []) previousCards.set(card.id, { card, playerId: player.id });
    }
    const nextCards = new Map();
    for (const player of players) {
        for (const card of player.battlefield ?? []) nextCards.set(card.id, { card, playerId: player.id });
    }
    const leftBattlefield = id => previousCards.has(id) && !nextCards.has(id);
    const tookDamage = id => nextCards.has(id) && previousCards.has(id) &&
        cardDamage(nextCards.get(id).card) > cardDamage(previousCards.get(id).card);

    const previousPlayers = new Map((previous.players ?? []).map(player => [player.id, player]));
    const lifeDeltas = players.flatMap(player => {
        const before = previousPlayers.get(player.id);
        const delta = before ? Number(player.life) - Number(before.life) : 0;
        return Number.isFinite(delta) && delta !== 0
            ? [{ delta, from: Number(before.life), playerId: player.id, side: sideOf(player.id), to: Number(player.life) }]
            : [];
    });
    const lostLife = new Set(lifeDeltas.filter(delta => delta.delta < 0).map(delta => delta.playerId));

    // Casts: the centre shows the stack as it grows.
    let stackCast = null;
    const stack = next.stack ?? [];
    const previousIds = new Set((previous.stack ?? []).map(item => item.id));
    const newIds = stack.filter(item => !previousIds.has(item.id)).map(item => item.id);
    if (newIds.length) {
        const shown = stack.slice(-PIXI_CINEMA_STACK_LIMIT);
        stackCast = {
            cards: shown.map(item => {
                const controllerId = stackController(item);
                const targets = stackTargetIds(item).map(id => sceneTarget([next, previous], id)).filter(target => target?.name);
                return {
                    caster: controllerId ? { id: controllerId, name: playerName(controllerId) } : null,
                    id: item.id,
                    imageUrl: item.imageUrl || item.card?.imageUrl || '',
                    isNew: newIds.includes(item.id),
                    kind: stackKind(item),
                    name: pixiStackItemName(item.name ?? item.card?.name ?? ''),
                    side: controllerId ? sideOf(controllerId) : null,
                    target: targets[0] ?? null,
                    targets,
                };
            }),
            hidden: Math.max(0, stack.length - shown.length),
            newIds,
        };
    }

    // Outcomes, snapped onto their targets.
    const snaps = [];
    const previousCombat = previous.combat ?? [];
    const attacks = previousCombat.filter(link => link.kind === 'attack');
    const blocks = previousCombat.filter(link => link.kind === 'block');
    const blockedAttackers = new Set(blocks.map(link => link.targetCardId));
    for (const block of blocks) {
        const fighters = [block.targetCardId, block.sourceCardId];
        if (!fighters.some(id => leftBattlefield(id) || tookDamage(id))) continue;
        snaps.push({
            destroyedIds: fighters.filter(leftBattlefield),
            kind: 'clash',
            sourceCardId: block.targetCardId,
            targetCardId: block.sourceCardId,
        });
    }
    for (const attack of attacks) {
        if (blockedAttackers.has(attack.sourceCardId)) continue;
        if (attack.targetPlayerId && lostLife.has(attack.targetPlayerId)) {
            snaps.push({ destroyedIds: [], kind: 'hit', sourceCardId: attack.sourceCardId, targetPlayerId: attack.targetPlayerId });
        } else if (attack.targetCardId && (leftBattlefield(attack.targetCardId) || tookDamage(attack.targetCardId))) {
            snaps.push({
                destroyedIds: leftBattlefield(attack.targetCardId) ? [attack.targetCardId] : [],
                kind: 'hit',
                sourceCardId: attack.sourceCardId,
                targetCardId: attack.targetCardId,
            });
        }
    }
    const nextIds = new Set(stack.map(item => item.id));
    for (const item of previous.stack ?? []) {
        if (nextIds.has(item.id)) continue;
        for (const targetId of stackTargetIds(item)) {
            const source = { kind: 'spell', sourceImageUrl: item.imageUrl || item.card?.imageUrl || '', sourceName: pixiStackItemName(item.name ?? '') };
            if (previousCards.has(targetId) && (leftBattlefield(targetId) || tookDamage(targetId))) {
                snaps.push({ ...source, destroyedIds: leftBattlefield(targetId) ? [targetId] : [], targetCardId: targetId });
            } else if (lostLife.has(targetId)) {
                snaps.push({ ...source, destroyedIds: [], targetPlayerId: targetId });
            }
        }
    }

    const statDeltas = players.flatMap(player => (player.battlefield ?? []).flatMap(card => {
        const before = previousCards.get(card.id)?.card;
        if (!before) return [];
        const now = cardStats(card);
        const then = cardStats(before);
        if (now.power === null || then.power === null) return [];
        const power = now.power - then.power;
        const toughness = (now.toughness ?? 0) - (then.toughness ?? 0);
        return power || toughness ? [{ cardId: card.id, power, toughness }] : [];
    }));

    const exiled = players.flatMap(player => {
        const exile = (player.zones ?? []).find(zone => zone.id === 'exile');
        return (exile?.cards ?? []).filter(card => previousCards.has(card.id)).map(card => ({ cardId: card.id, name: card.name ?? '' }));
    });

    const text = {
        ability: 'CAPACITÉ',
        casts: 'lance',
        damage: 'DÉGÂTS',
        loses: 'perd',
        on: 'sur',
        spell: 'SORT',
        ...labels,
    };
    let caption = null;
    const newest = stackCast?.cards.at(-1);
    if (newest) {
        const who = newest.caster?.name ?? '';
        const target = newest.target ? ` ${text.on} ${newest.targets.map(entry => entry.name).join(', ')}` : '';
        caption = newest.kind === 'spell'
            ? { playerId: newest.caster?.id ?? null, side: newest.side, tag: text.spell, text: `${who ? `${who} ${text.casts} ` : ''}${newest.name}${target}` }
            : { playerId: newest.caster?.id ?? null, side: newest.side, tag: text.ability, text: `${newest.name}${target}` };
    } else {
        const loss = lifeDeltas.find(delta => delta.delta < 0);
        if (loss) caption = { playerId: loss.playerId, side: loss.side, tag: text.damage, text: `${playerName(loss.playerId)} ${text.loses} ${-loss.delta}` };
    }

    return {
        actingPlayerId: newest?.caster?.id ?? null,
        caption,
        exiled,
        lifeDeltas,
        snaps,
        stackCast,
        statDeltas,
    };
}
