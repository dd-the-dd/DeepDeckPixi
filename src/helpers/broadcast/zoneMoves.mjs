import { battlefield, cardImage, cardName, handCards, handCount, players, stackController, stackItems, zone, zoneCards } from './facts.mjs';

/**
 * Cards that moved between a player's zones off the battlefield (library,
 * hand, graveyard, exile, command zone, sideboard) between two consecutive
 * scenes: draws, mills, discards, cards exiled from the top, piles shuffled
 * back. The engine sends no such event: they are read from the scenes alone,
 * so a match, a spectated game and a sandbox show the same moves.
 *
 * A card with the same id in both scenes moved exactly. Hidden zones (a
 * library, an opponent's hand) only change size: cards that appear from
 * nowhere are matched to the zones of the same player that lost cards no one
 * saw go, the library first. When two zones lost such cards in one step (a
 * discard and a mill together) the match is a guess, and the move says so
 * (`ambiguous`). Cards that came from or went to the battlefield or the
 * stack belong to the other events (land, enter, leave, cast).
 */
export const PIXI_MOVE_ZONES = Object.freeze(['library', 'hand', 'graveyard', 'exile', 'commandZone', 'sideboard']);
// Where hidden cards most likely came from, most likely first.
const SOURCE_ORDER = ['library', 'hand', 'graveyard', 'exile', 'commandZone', 'sideboard'];

function zoneSnapshot(player, zoneId) {
    const cards = zoneId === 'hand' ? handCards(player) : zoneCards(player, zoneId);
    const ids = cards.filter(card => card?.id).map(card => card.id);
    const count = zoneId === 'hand' ? handCount(player) : Number(zone(player, zoneId)?.count ?? cards.length);
    return { cards: new Map(cards.filter(card => card?.id).map(card => [card.id, card])), count: Math.max(count, ids.length), ids };
}

// Each scene is read twice (as "next", then as "previous"): locate it once.
const located = new WeakMap();

function locate(scene) {
    if (located.has(scene)) return located.get(scene);
    const where = new Map();
    const zones = new Map();
    for (const player of players(scene)) {
        const own = {};
        for (const id of PIXI_MOVE_ZONES) {
            own[id] = zoneSnapshot(player, id);
            for (const cardId of own[id].ids) where.set(cardId, { playerId: player.id, zone: id });
        }
        for (const card of battlefield(player)) if (card?.id) where.set(card.id, { playerId: player.id, zone: 'battlefield' });
        zones.set(player.id, own);
    }
    for (const item of stackItems(scene)) {
        const id = item?.card?.id ?? item?.raw?.card?.id;
        if (id) where.set(id, { playerId: stackController(item), zone: 'stack' });
    }
    const value = { where, zones };
    if (scene && typeof scene === 'object') located.set(scene, value);
    return value;
}

function moveCard(card) {
    return card ? { id: card.id, imageUrl: cardImage(card), name: cardName(card) } : null;
}

export function zoneMoveEvents(previous, next) {
    if (!previous || !next) return [];
    const before = locate(previous);
    const after = locate(next);
    const moves = new Map();
    const add = (playerId, from, to, card, ambiguous = false) => {
        const key = `${playerId}|${from}|${to}`;
        const move = moves.get(key) ?? { ambiguous: false, cards: [], count: 0, from, playerId, to, type: 'move' };
        move.count += 1;
        move.ambiguous ||= ambiguous;
        if (card) move.cards.push(card);
        moves.set(key, move);
    };

    for (const player of players(next)) {
        const now = after.zones.get(player.id);
        const was = before.zones.get(player.id);
        if (!was) continue;
        const unseenIn = [];
        const lost = {};
        let castFromHidden = 0;
        for (const card of battlefield(player)) if (card?.id && !before.where.has(card.id)) castFromHidden += 1;
        for (const item of stackItems(next)) {
            const id = item?.card?.id ?? item?.raw?.card?.id;
            if (id && !before.where.has(id) && stackController(item) === player.id) castFromHidden += 1;
        }
        for (const zoneId of PIXI_MOVE_ZONES) {
            let knownIn = 0;
            let knownOut = 0;
            for (const id of now[zoneId].ids) {
                const from = before.where.get(id);
                if (!from) {
                    unseenIn.push({ card: now[zoneId].cards.get(id), zone: zoneId });
                    continue;
                }
                if (from.zone === zoneId && from.playerId === player.id) continue;
                knownIn += 1;
                if (PIXI_MOVE_ZONES.includes(from.zone)) add(from.playerId, from.zone, zoneId, moveCard(now[zoneId].cards.get(id)));
            }
            for (const id of was[zoneId].ids) {
                const to = after.where.get(id);
                if (to && (to.zone !== zoneId || to.playerId !== player.id)) knownOut += 1;
            }
            // What the zone lost or gained that no id accounts for.
            const net = was[zoneId].count - now[zoneId].count - knownOut + knownIn - unseenIn.filter(entry => entry.zone === zoneId).length;
            if (net > 0) lost[zoneId] = net;
            else if (net < 0) for (let index = 0; index < -net; index += 1) unseenIn.push({ card: null, zone: zoneId });
        }
        // A card cast or played from a hidden hand left that hand for the battlefield or the stack.
        if (lost.hand) lost.hand = Math.max(0, lost.hand - castFromHidden);
        const ambiguous = SOURCE_ORDER.filter(zoneId => lost[zoneId] > 0).length > 1;
        for (const arrival of unseenIn) {
            const from = SOURCE_ORDER.find(zoneId => zoneId !== arrival.zone && lost[zoneId] > 0);
            // A card from nowhere (a token, a card conjured into a zone): no move to show.
            if (!from) continue;
            lost[from] -= 1;
            add(player.id, from, arrival.zone, moveCard(arrival.card), ambiguous);
        }
    }
    return [...moves.values()];
}
