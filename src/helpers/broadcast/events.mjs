import { pixiFreshEvents, pixiIsChoiceEvent } from '../PixiGameChoices.mjs';
import { pixiSpectatorEvents } from '../PixiTableModes.mjs';
import {
    battlefield,
    cardImage,
    cardName,
    cardStats,
    gameOverState,
    handCards,
    isCreature,
    isEliminated,
    isLand,
    isPermanentCard,
    isTapped,
    zone,
    nameKey,
    players,
    stackCardName,
    stackController,
    stackIsSpell,
    stackItems,
    stackOracle,
    stackTargetIds,
    turnNumber,
    zoneCards,
} from './facts.mjs';
import { zoneMoveEvents } from './zoneMoves.mjs';

/**
 * Game events between two consecutive scenes, in the order a viewer reads
 * them. Built on pixiSpectatorEvents (casts, life deltas, combat snaps) and
 * completed with zone moves, combat declarations, counters, eliminations and
 * the end of the game. Pure: the same two scenes always give the same list.
 *
 * Event types: turnStart, land, enter, counter, leave, cast, choice, move, attack,
 * block, life, eliminated, gameOver. A `move` is a card moving between zones
 * off the battlefield (a draw, a mill, a discard; see zoneMoves.mjs). A `leave` with `by.playerId` different from the
 * card's controller is a removal.
 */

const COUNTER_TEXT = /\bcounter target\b/iu;

function cardRef(card, playerId) {
    return {
        creature: isCreature(card),
        id: card?.id ?? null,
        imageUrl: cardImage(card),
        land: isLand(card),
        name: cardName(card),
        playerId: playerId ?? null,
        power: cardStats(card).power,
        toughness: cardStats(card).toughness,
    };
}

function stackRef(item) {
    return {
        id: item?.card?.id ?? item?.raw?.card?.id ?? null,
        imageUrl: String(item?.imageUrl || item?.card?.imageUrl || ''),
        name: stackCardName(item),
        oracleText: stackOracle(item),
        permanent: isPermanentCard(item?.card ?? item?.raw?.card ?? null),
        playerId: stackController(item),
        spell: stackIsSpell(item),
        stackId: item?.id ?? null,
    };
}

// Per-scene indexes, computed once: each scene is read as "next" then as "previous".
const sceneIndexes = new WeakMap();

function indexes(scene) {
    let value = sceneIndexes.get(scene);
    if (value) return value;
    const battlefieldIndex = new Map();
    const parts = [turnNumber(scene), scene?.outcome ? 'end' : ''];
    for (const player of players(scene)) {
        let tapped = 0;
        for (const card of battlefield(player)) {
            battlefieldIndex.set(card.id, { card, playerId: player.id });
            if (isTapped(card)) tapped += 1;
        }
        // Zone sizes stand for zone contents: within one engine decision a
        // card cannot leave and another arrive in every zone unnoticed.
        parts.push(player.id, player.life, isEliminated(player), battlefield(player).length, tapped,
            handCards(player).length, zoneCards(player, 'graveyard').length, zoneCards(player, 'exile').length,
            zoneCards(player, 'library').length, zone(player, 'library')?.count ?? '', player.handCount ?? '',
            zoneCards(player, 'commandZone').length, zoneCards(player, 'sideboard').length);
    }
    for (const item of stackItems(scene)) parts.push(item.id);
    for (const link of Array.isArray(scene?.combat) ? scene.combat : []) parts.push(link.key ?? `${link.kind}:${link.sourceCardId}`);
    // Two scenes with the same signature show no event (a priority pass).
    value = { battlefield: battlefieldIndex, signature: parts.join('|'), zones: null };
    if (scene && typeof scene === 'object') sceneIndexes.set(scene, value);
    return value;
}

/** Hands and other zones, indexed only when something moved. */
function otherZones(scene) {
    const value = indexes(scene);
    value.zones ??= indexOtherZones(scene);
    return value.zones;
}

function indexOtherZones(scene) {
    const where = new Map();
    const hand = new Set();
    const ids = { exile: new Set(), graveyard: new Set() };
    for (const player of players(scene)) {
        for (const card of handCards(player)) {
            if (!card?.id) continue;
            where.set(card.id, 'hand');
            hand.add(card.id);
        }
        for (const id of ['graveyard', 'exile', 'library', 'commandZone']) {
            for (const card of zoneCards(player, id)) {
                if (!card?.id) continue;
                where.set(card.id, id);
                ids[id]?.add(card.id);
            }
        }
    }
    return { hand, ids, where };
}

/** Names of the cards that arrived in a zone, mapped to the zone. */
function newZoneNames(previous, next, zoneId) {
    const before = otherZones(previous).ids[zoneId];
    const names = new Map();
    for (const player of players(next)) {
        for (const card of zoneCards(player, zoneId)) {
            if (!before.has(card.id)) names.set(nameKey(cardName(card)), zoneId);
        }
    }
    return names;
}

export function transitionEvents(previous, next) {
    if (!previous || !next) return [];
    if (indexes(previous).signature === indexes(next).signature) return [];
    const events = [];
    const spectator = pixiSpectatorEvents(previous, next);
    const before = indexes(previous).battlefield;
    const after = indexes(next).battlefield;
    const handBefore = { has: id => otherZones(previous).hand.has(id) };

    const turn = turnNumber(next);
    if (turn && turn !== turnNumber(previous)) {
        events.push({ playerId: players(next).find(player => player.active)?.id ?? null, turn, type: 'turnStart' });
    }

    const nextStackIds = new Set(stackItems(next).map(item => item.id));
    const resolved = stackItems(previous).filter(item => !nextStackIds.has(item.id)).map(stackRef);
    const resolvedNames = new Set(resolved.map(item => nameKey(item.name)));
    const resolvedIds = new Set(resolved.map(item => item.id).filter(Boolean));

    // Lands and other permanents that arrived.
    const entered = [];
    for (const player of players(next)) {
        for (const card of battlefield(player)) {
            if (before.has(card.id)) continue;
            const ref = cardRef(card, player.id);
            const viaStack = resolvedIds.has(card.id) || resolvedNames.has(nameKey(ref.name));
            entered.push(ref.id);
            if (isLand(card) && !viaStack) {
                events.push({ card: ref, fromHand: handBefore.has(card.id), playerId: player.id, type: 'land' });
            } else {
                events.push({
                    card: ref,
                    creature: isCreature(card),
                    playerId: player.id,
                    token: Boolean(card.isToken ?? card.raw?.isToken),
                    type: 'enter',
                    viaStack,
                });
            }
        }
    }
    const enteredNames = new Set(events.filter(event => event.type === 'enter').map(event => nameKey(event.card.name)));

    // Counters: a resolved "counter target" object took another player's
    // object off the stack in the same step, and that object never landed.
    const countered = new Set();
    for (const source of resolved) {
        if (!COUNTER_TEXT.test(source.oracleText)) continue;
        const victim = [...resolved].reverse().find(item => item !== source && item.playerId !== source.playerId &&
            !countered.has(item) && !(item.permanent && enteredNames.has(nameKey(item.name))));
        if (!victim) continue;
        countered.add(victim);
        events.push({
            playerId: source.playerId,
            source,
            target: { creature: false, id: victim.id, imageUrl: victim.imageUrl, land: false, name: victim.name, playerId: victim.playerId, power: 0, toughness: 0 },
            type: 'counter',
        });
    }

    // Permanents that left, with where they went and who sent them.
    const combatDestroyed = new Set(spectator.snaps.filter(snap => snap.kind === 'clash' || snap.kind === 'hit')
        .flatMap(snap => snap.destroyedIds ?? []));
    const removers = resolved.filter(item => !countered.has(item) && !(item.permanent && enteredNames.has(nameKey(item.name))));
    for (const [id, { card, playerId }] of before) {
        if (after.has(id)) continue;
        const ref = cardRef(card, playerId);
        const to = otherZones(next).where.get(id) ?? newZoneNames(previous, next, 'graveyard').get(nameKey(ref.name)) ??
            newZoneNames(previous, next, 'exile').get(nameKey(ref.name)) ?? null;
        const combat = combatDestroyed.has(id);
        let by = null;
        if (!combat && removers.length) {
            const targeted = removers.find(item => stackTargetIds(previous.stack?.find(entry => entry.id === item.stackId)).includes(id));
            const other = [...removers].reverse().find(item => item.playerId && item.playerId !== playerId);
            by = targeted ?? other ?? removers.at(-1);
        }
        events.push({ by, card: ref, combat, playerId, to, type: 'leave' });
    }

    // Casts: new objects on the stack, oldest first.
    const previousStackIds = new Set(stackItems(previous).map(item => item.id));
    for (const item of stackItems(next)) {
        if (previousStackIds.has(item.id)) continue;
        const ref = stackRef(item);
        const shown = spectator.stackCast?.cards.find(entry => entry.id === item.id);
        events.push({
            card: { creature: false, id: ref.id, imageUrl: ref.imageUrl, land: false, name: ref.name, playerId: ref.playerId, power: 0, toughness: 0 },
            fromHand: Boolean(ref.id && handBefore.has(ref.id)),
            permanent: ref.permanent,
            playerId: ref.playerId,
            spell: ref.spell,
            stackId: ref.stackId,
            target: shown?.target ?? null,
            targets: shown?.targets ?? [],
            type: 'cast',
        });
    }

    // What players chose meanwhile; the narrator words it in the broadcast's labels.
    for (const event of pixiFreshEvents(previous, next)) {
        if (pixiIsChoiceEvent(event)) events.push({ engineEvent: event, playerId: event.playerId ?? null, type: 'choice' });
    }

    events.push(...zoneMoveEvents(previous, next));

    // Combat declarations: attacks grouped by attacker and defender, then blocks.
    const linkKey = link => link.key ?? `${link.kind}:${link.sourceCardId}:${link.targetPlayerId || link.targetCardId}`;
    const previousLinks = new Set((previous.combat ?? []).map(linkKey));
    const freshLinks = (Array.isArray(next.combat) ? next.combat : []).filter(link => !previousLinks.has(linkKey(link)));
    const attacks = new Map();
    for (const link of freshLinks.filter(entry => entry.kind === 'attack')) {
        const attacker = after.get(link.sourceCardId);
        if (!attacker) continue;
        const defenderId = link.targetPlayerId || after.get(link.targetCardId)?.playerId || null;
        const key = `${attacker.playerId}>${defenderId}`;
        const group = attacks.get(key) ?? { attackers: [], defenderId, playerId: attacker.playerId, power: 0, type: 'attack' };
        const ref = cardRef(attacker.card, attacker.playerId);
        group.attackers.push(ref);
        group.power += Math.max(0, ref.power);
        attacks.set(key, group);
    }
    events.push(...attacks.values());
    for (const link of freshLinks.filter(entry => entry.kind === 'block')) {
        const blocker = after.get(link.sourceCardId);
        const attacker = after.get(link.targetCardId);
        if (!blocker || !attacker) continue;
        events.push({
            attacker: cardRef(attacker.card, attacker.playerId),
            blocker: cardRef(blocker.card, blocker.playerId),
            playerId: blocker.playerId,
            type: 'block',
        });
    }

    const combatHits = new Set(spectator.snaps.filter(snap => snap.kind === 'hit' && snap.targetPlayerId)
        .map(snap => snap.targetPlayerId));
    for (const delta of spectator.lifeDeltas) {
        const combat = delta.delta < 0 && combatHits.has(delta.playerId);
        // A non-combat loss is credited to the spell or ability that resolved
        // with it: one aimed at that player, else one of another player.
        const by = delta.delta < 0 && !combat
            ? removers.find(item => stackTargetIds(previous.stack?.find(entry => entry.id === item.stackId)).includes(delta.playerId)) ??
                [...removers].reverse().find(item => item.playerId && item.playerId !== delta.playerId) ?? null
            : null;
        events.push({
            by,
            combat,
            delta: delta.delta,
            from: delta.from,
            playerId: delta.playerId,
            to: delta.to,
            type: 'life',
        });
    }

    const wasOut = new Set(players(previous).filter(isEliminated).map(player => player.id));
    for (const player of players(next)) {
        if (isEliminated(player) && !wasOut.has(player.id)) events.push({ playerId: player.id, type: 'eliminated' });
    }
    // The end: the host's outcome, or one player left standing (whichever comes first).
    const over = gameOverState(next);
    if (over.final && !gameOverState(previous).final) {
        events.push({ playerId: over.winnerId, type: 'gameOver', winnerId: over.winnerId });
    }
    return events;
}

/** Events that make a frame worth watching at normal speed. */
export function isQuietEvent(event) {
    if (event.type === 'turnStart' || event.type === 'land' || event.type === 'move' || event.type === 'choice') return true;
    if (event.type === 'cast') return !event.spell;
    if (event.type === 'enter') return event.token && !event.creature;
    if (event.type === 'leave') return Boolean(event.card?.land) && !isRemoval(event);
    return false;
}

/** A permanent that another player's spell or ability took off the battlefield. */
export function isRemoval(event) {
    return event.type === 'leave' && !event.combat && Boolean(event.by?.playerId) && event.by.playerId !== event.playerId;
}
