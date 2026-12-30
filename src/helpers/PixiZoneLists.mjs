/**
 * Which of a player's public piles are unrolled, like a graveyard spread out on
 * a real table: the local player's without a click, the others' when the viewer
 * asks. The same rule in a sandbox and in a match. Mine are drawn as cards around
 * the board (PixiZoneStrip.vue), an opponent's as a compact list of names
 * (`pixiZoneListEntries`); neither shows more than the scene shows the viewer.
 * The viewer's choices live in the visual preferences (PixiVisualPreferences.mjs).
 */

/** The piles a list may unroll. */
export const PIXI_ZONE_LIST_ZONES = Object.freeze(['graveyard', 'exile', 'sideboard']);

/**
 * The zone-list settings from the visual preferences: the piles that unroll,
 * whether opponents' piles do too, and whether lists are unrolled at all
 * (`pinned`).
 */
export function pixiZoneListSettings(preferences) {
    const flag = (key, fallback) => (typeof preferences?.[key] === 'boolean' ? preferences[key] : fallback);
    return {
        zones: PIXI_ZONE_LIST_ZONES.filter(zone => flag(`zoneList${zone[0].toUpperCase()}${zone.slice(1)}`, true)),
        opponents: flag('zoneListOpponents', false),
        pinned: flag('zoneListPinned', true),
    };
}

/**
 * Whether a player's zone is unrolled as a list. A sideboard is listed only for
 * its owner (the local player), and only in a sandbox, where its cards can be
 * played with: it is hidden from the opponent.
 */
export function pixiZoneListed(settings, player, zoneId, { sandbox = false } = {}) {
    if (!player || settings?.pinned === false || !settings?.zones?.includes(zoneId)) return false;
    if (zoneId === 'sideboard') return sandbox && Boolean(player.local);
    return Boolean(player.local) || settings.opponents === true;
}

/** Whether the viewer may see a card's face: a face-down one is never named. */
export function pixiCardFaceShown(card) {
    const name = typeof card?.name === 'string' ? card.name.trim() : '';
    return Boolean(name) && (!card.faceDown || Boolean(card.knownToViewer));
}

/**
 * The top card of a player's library when the scene shows it to the viewer, or
 * null. A sandbox's library holds every card face down (`closed`) and says when
 * its top one is shown (`topShown`); a match gives the known card alone.
 */
export function pixiLibraryTopCard(player) {
    const zone = (player?.zones ?? []).find(candidate => candidate.id === 'library');
    const cards = zone?.cards ?? [];
    const card = zone?.order === 'top-first' ? cards[0] : cards.at(-1);
    if (!card || (zone.closed ? !zone.topShown : !card.knownToViewer)) return null;
    return pixiCardFaceShown({ ...card, knownToViewer: true }) ? card : null;
}

const usable = card => Boolean(card?.actionable || card?.targetable);

/**
 * The list of a zone: its known cards newest first, the copies of a name
 * grouped (`count`; `card` is the copy a click acts on: the newest one that can
 * be acted on, else the newest), and how many cards it holds that the viewer may not see
 * (face down, or counted by the engine without being shown). A face-down card
 * is never named.
 */
export function pixiZoneListEntries(zone) {
    const cards = Array.isArray(zone?.cards) ? zone.cards : [];
    const total = Math.max(cards.length, Number(zone?.count) || 0);
    const entries = [];
    const byName = new Map();
    for (const card of [...cards].reverse()) {
        if (!pixiCardFaceShown(card)) continue;
        const name = card.name.trim();
        const entry = byName.get(name);
        if (entry) {
            entry.count += 1;
            if (!usable(entry.card) && usable(card)) entry.card = card;
            continue;
        }
        const created = { id: String(card.id ?? name), name, count: 1, card };
        byName.set(name, created);
        entries.push(created);
    }
    const shown = entries.reduce((sum, entry) => sum + entry.count, 0);
    return { entries, total, hidden: Math.max(0, total - shown) };
}
