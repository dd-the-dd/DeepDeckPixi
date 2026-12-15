import { pixiBoardQuad } from './PixiTableLayout.mjs';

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
        handCastables: false,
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
 */
export function pixiTableLayers(mode, { playerCount = 2, overrides = {} } = {}) {
    const viewMode = PIXI_VIEW_MODES.includes(mode) ? mode : 'player';
    const layers = { ...MODE_LAYERS[viewMode] };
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
export function pixiSpectatorLayout({ width, height, drawerWidth = 0, letterbox = false }) {
    const vw = width / 100;
    const vh = height / 100;
    const rightLimit = drawerWidth > 0 ? width - drawerWidth - vw : width;
    const x0 = 16 * vw;
    const x1 = Math.max(x0 + 20 * vw, Math.min(84 * vw, rightLimit));
    const creatureHeight = tall(13 * vh);
    const landHeight = tall(8.5 * vh);
    const gap = 1.2 * vh;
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
    const handCard = 6.4 * vh;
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
            hand: { align: 'left', bottom: height - shift - seatInset, cardWidth: handCard, step: 3.2 * vh, x: handX },
        },
        lowerThird: { bottom: 9 * vh, x: width / 2 },
        middleY: 49.5 * vh,
        opponents: [{
            avatar: { radius: seatRadius, x: 1.6 * vw + seatRadius, y: shift + seatInset + seatRadius },
            board: board('opponent', 47 * vh - depth, 14, height * 1.55),
            compact: false,
            hand: { align: 'left', bottom: shift + 3.6 * vh + tall(handCard), cardWidth: handCard, step: 3.2 * vh, x: handX },
        }],
        prompt: { x: width / 2, y: 49.5 * vh },
        scoreboard: { height: scoreHeight, midWidth, pad, portrait, sideWidth, top: scoreTop, x: width / 2 },
    };
}

/** Face-up spectator hand: an overlapping row, left to right. */
export function pixiSpectatorHandRow({ count, x, bottom, cardWidth, step }) {
    const cardHeight = tall(cardWidth);
    return Array.from({ length: Math.max(0, count) }, (_, index) => ({
        rotation: 0,
        x: x + cardWidth / 2 + index * step,
        y: bottom - cardHeight / 2,
    }));
}

const CASTING_ACTION = /^(cast|play)/iu;

function castOrPlayOptions(card) {
    const options = card?.raw?.actionState?.options ?? card?.actionState?.options ?? [];
    return Array.isArray(options)
        ? options.filter(option => CASTING_ACTION.test(String(option?.kind ?? '')))
        : [];
}

/**
 * Cards the engine lets the local player cast or play right now from a
 * graveyard or an exile zone (flashback, escape, "you may play cards exiled
 * with…", an adventure on exile…). They stay in their zone; the hand fan
 * shows linked copies at its end. Playability is the engine's alone: only a
 * card it offers a cast/play action for, from that zone, is picked.
 */
export function pixiHandZoneCastables(players = []) {
    const picked = [];
    for (const zoneId of ['graveyard', 'exile']) {
        for (const player of players) {
            const zone = (player?.zones ?? []).find(candidate => candidate.id === zoneId);
            for (const card of zone?.cards ?? []) {
                if (card?.actionable && !card.faceDown && castOrPlayOptions(card).length) {
                    picked.push({ card, player, zone: zoneId });
                }
            }
        }
    }
    return picked;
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

function cardStats(card) {
    const raw = card?.raw ?? {};
    const power = card?.currentPower ?? raw.currentPower ?? card?.power ?? raw.power;
    const toughness = card?.currentToughness ?? raw.currentToughness ?? card?.toughness ?? raw.toughness;
    const numeric = value => (value === null || value === undefined || value === '' ? null : Number(value));
    return { power: numeric(power), toughness: numeric(toughness) };
}

function stackController(item) {
    return item?.controllerId ?? item?.controllerKey ?? item?.raw?.controllerKey ?? item?.raw?.controller ?? null;
}

function stackTargetIds(item) {
    const targets = item?.targets ?? item?.raw?.targets ?? item?.targetIds ?? [];
    return (Array.isArray(targets) ? targets : [])
        .map(target => (typeof target === 'string' ? target : target?.cardId ?? target?.playerId ?? target?.id))
        .filter(Boolean);
}

function cardDamage(card) {
    const raw = card?.raw ?? {};
    const value = card?.damageMarked ?? card?.state?.damageMarked ?? raw.state?.damageMarked ?? raw.damageMarked ?? 0;
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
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
                const targetId = stackTargetIds(item)[0] ?? null;
                const targetCard = targetId ? findBattlefieldCard(next, targetId) : null;
                const targetPlayer = targetId && !targetCard ? playerById(targetId) : null;
                return {
                    caster: controllerId ? { id: controllerId, name: playerName(controllerId) } : null,
                    id: item.id,
                    imageUrl: item.imageUrl || item.card?.imageUrl || '',
                    isNew: newIds.includes(item.id),
                    kind: stackKind(item),
                    name: item.name ?? item.card?.name ?? '',
                    side: controllerId ? sideOf(controllerId) : null,
                    target: targetCard
                        ? { cardId: targetCard.card.id, imageUrl: targetCard.card.imageUrl ?? '', name: targetCard.card.name ?? '' }
                        : targetPlayer ? { name: targetPlayer.name ?? '', playerId: targetPlayer.id } : null,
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
            const source = { kind: 'spell', sourceImageUrl: item.imageUrl || item.card?.imageUrl || '', sourceName: item.name ?? '' };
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
        const target = newest.target ? ` ${text.on} ${newest.target.name}` : '';
        caption = newest.kind === 'spell'
            ? { side: newest.side, tag: text.spell, text: `${who ? `${who} ${text.casts} ` : ''}${newest.name}${target}` }
            : { side: newest.side, tag: text.ability, text: `${newest.name}${target}` };
    } else {
        const loss = lifeDeltas.find(delta => delta.delta < 0);
        if (loss) caption = { side: loss.side, tag: text.damage, text: `${playerName(loss.playerId)} ${text.loses} ${-loss.delta}` };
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
