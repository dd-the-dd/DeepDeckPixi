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
        opponentHandBacks: true,
        plates: true,
        prompt: true,
        scoreboard: false,
        spectatorControls: false,
        stackCard: true,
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
        opponentHandBacks: false,
        plates: false,
        prompt: false,
        scoreboard: true,
        spectatorControls: true,
        stackCard: false,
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
        layers.plates = true;
    }
    for (const [key, value] of Object.entries(overrides ?? {})) {
        if (key in layers && typeof value === 'boolean') layers[key] = value;
    }
    if (viewMode === 'player') layers.evaluation = false;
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
    // Cinema mode's letterbox bars push the scoreboard down.
    const shift = letterbox ? 5.2 * vh : 0;
    const scoreTop = 1.6 * vh + shift;
    const scoreHeight = 8.6 * vh;
    const pad = 1.4 * vw;
    const portrait = 3 * vh;
    const scoreLeft = width / 2 - midWidth / 2 - sideWidth;
    const scoreRight = width / 2 + midWidth / 2 + sideWidth;
    const anchorY = scoreTop + scoreHeight / 2;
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
        evaluation: { top: 11.2 * vh + shift, width: 44 * vw, x: width / 2 },
        local: {
            avatar: { radius: portrait, x: scoreLeft + pad + portrait, y: anchorY },
            board: board('local', 52 * vh, 10, height * 1.7),
            hand: { align: 'left', bottom: height - 3 * vh, cardWidth: 6.4 * vh, step: 4.4 * vh, x: 1.5 * vw },
        },
        lowerThird: { bottom: 9 * vh, x: width / 2 },
        middleY: 49.5 * vh,
        opponents: [{
            avatar: { radius: portrait, x: scoreRight - pad - portrait, y: anchorY },
            board: board('opponent', 47 * vh - depth, 14, height * 1.55),
            compact: false,
            hand: { align: 'left', bottom: 14 * vh + tall(6.4 * vh), cardWidth: 6.4 * vh, step: 4.4 * vh, x: 1.5 * vw },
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

/**
 * What changed between two displayed scenes, for the spectator's cinematic
 * layer: the spell or ability that just went on the stack (spotlight), new
 * attackers, life and P/T changes the engine reported, and permanents that
 * left the battlefield for exile. The first scene has no events.
 */
export function pixiSpectatorEvents(previous, next, { labels = {} } = {}) {
    const empty = { actingPlayerId: null, attack: null, caption: null, exiled: [], lifeDeltas: [], spotlight: null, statDeltas: [] };
    if (!previous || !next) return empty;
    const players = next.players ?? [];
    const playerName = id => players.find(player => player.id === id)?.name ?? '';
    const { a } = pixiSpectatorSeats(players);
    const sideOf = id => (id && a && id === a.id ? 'a' : 'b');

    let spotlight = null;
    const top = stackTop(next);
    const previousIds = new Set((previous.stack ?? []).map(item => item.id));
    if (top && !previousIds.has(top.id)) {
        const controllerId = stackController(top);
        const targetId = stackTargetIds(top)[0] ?? null;
        const targetCard = targetId ? findBattlefieldCard(next, targetId) : null;
        const targetPlayer = targetId && !targetCard ? players.find(player => player.id === targetId) : null;
        spotlight = {
            controllerId,
            id: top.id,
            imageUrl: top.imageUrl || top.card?.imageUrl || '',
            kind: String(top.type ?? '').toLowerCase() === 'spell' || top.type === 'INSTANT' ? 'spell' : 'ability',
            name: top.name ?? top.card?.name ?? '',
            side: controllerId ? sideOf(controllerId) : null,
            target: targetCard
                ? { cardId: targetCard.card.id, imageUrl: targetCard.card.imageUrl ?? '', name: targetCard.card.name ?? '' }
                : targetPlayer ? { name: targetPlayer.name ?? '', playerId: targetPlayer.id } : null,
        };
    }

    const previousAttackers = new Set((previous.combat ?? []).filter(link => link.kind === 'attack').map(link => link.sourceCardId));
    const newAttacks = (next.combat ?? []).filter(link => link.kind === 'attack' && !previousAttackers.has(link.sourceCardId));
    let attack = null;
    if (newAttacks.length) {
        const owner = findBattlefieldCard(next, newAttacks[0].sourceCardId)?.player ?? null;
        attack = {
            attackerCount: newAttacks.length,
            playerId: owner?.id ?? null,
            side: owner ? sideOf(owner.id) : null,
            targetPlayerIds: [...new Set(newAttacks.map(link => link.targetPlayerId).filter(Boolean))],
        };
    }

    const previousPlayers = new Map((previous.players ?? []).map(player => [player.id, player]));
    const lifeDeltas = players.flatMap(player => {
        const before = previousPlayers.get(player.id);
        const delta = before ? Number(player.life) - Number(before.life) : 0;
        return Number.isFinite(delta) && delta !== 0 ? [{ delta, playerId: player.id, side: sideOf(player.id) }] : [];
    });

    const previousCards = new Map();
    for (const player of previous.players ?? []) {
        for (const card of player.battlefield ?? []) previousCards.set(card.id, card);
    }
    const statDeltas = players.flatMap(player => (player.battlefield ?? []).flatMap(card => {
        const before = previousCards.get(card.id);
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
        attack: 'ATTAQUE',
        attacksWith: 'attaque avec',
        casts: 'lance',
        creature: 'créature',
        creatures: 'créatures',
        damage: 'DÉGÂTS',
        loses: 'perd',
        on: 'sur',
        spell: 'SORT',
        ...labels,
    };
    let caption = null;
    if (spotlight) {
        const who = playerName(spotlight.controllerId);
        const target = spotlight.target ? ` ${text.on} ${spotlight.target.name}` : '';
        caption = spotlight.kind === 'spell'
            ? { side: spotlight.side, tag: text.spell, text: `${who ? `${who} ${text.casts} ` : ''}${spotlight.name}${target}` }
            : { side: spotlight.side, tag: text.ability, text: `${spotlight.name}${target}` };
    } else if (attack) {
        const noun = attack.attackerCount > 1 ? text.creatures : text.creature;
        caption = { side: attack.side, tag: text.attack, text: `${playerName(attack.playerId)} ${text.attacksWith} ${attack.attackerCount} ${noun}` };
    } else {
        const loss = lifeDeltas.find(delta => delta.delta < 0);
        if (loss) caption = { side: loss.side, tag: text.damage, text: `${playerName(loss.playerId)} ${text.loses} ${-loss.delta}` };
    }

    return {
        actingPlayerId: spotlight?.controllerId ?? attack?.playerId ?? null,
        attack,
        caption,
        exiled,
        lifeDeltas,
        spotlight,
        statDeltas,
    };
}
