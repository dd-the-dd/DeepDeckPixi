/**
 * Zone lists: a visual preference that unrolls a player's public piles under
 * their seat as a compact list of card names, like a graveyard spread out on
 * a real table. One helper for every zone and every player, in a sandbox and
 * in a match alike: a list only ever names what the scene shows the viewer.
 * The viewer's choices live in the visual preferences (PixiVisualPreferences.mjs).
 */

/** The piles a list may unroll. */
export const PIXI_ZONE_LIST_ZONES = Object.freeze(['graveyard', 'exile', 'sideboard']);

/**
 * The zone-list settings from the visual preferences: the piles that unroll,
 * whether opponents' piles do too, and whether lists start open.
 */
export function pixiZoneListSettings(preferences) {
    const flag = (key, fallback) => (typeof preferences?.[key] === 'boolean' ? preferences[key] : fallback);
    return {
        zones: PIXI_ZONE_LIST_ZONES.filter(zone => flag(`zoneList${zone[0].toUpperCase()}${zone.slice(1)}`, true)),
        opponents: flag('zoneListOpponents', true),
        pinned: flag('zoneListPinned', false),
    };
}

/**
 * Whether a player's zone unrolls as a list. A sideboard is listed only for
 * its owner (the local player): it is hidden from the opponent.
 */
export function pixiZoneListed(settings, player, zoneId) {
    if (!player || !settings?.zones?.includes(zoneId)) return false;
    if (zoneId === 'sideboard') return Boolean(player.local);
    return Boolean(player.local) || settings.opponents !== false;
}

function visible(card) {
    const name = typeof card?.name === 'string' ? card.name.trim() : '';
    return Boolean(name) && (!card.faceDown || Boolean(card.knownToViewer));
}

/**
 * The list of a zone: its known cards newest first, the copies of a name
 * grouped (`count`), and how many cards it holds that the viewer may not see
 * (face down, or counted by the engine without being shown). A face-down card
 * is never named.
 */
export function pixiZoneListEntries(zone) {
    const cards = Array.isArray(zone?.cards) ? zone.cards : [];
    const total = Math.max(cards.length, Number(zone?.count) || 0);
    const entries = [];
    const byName = new Map();
    for (const card of [...cards].reverse()) {
        if (!visible(card)) continue;
        const name = card.name.trim();
        const entry = byName.get(name);
        if (entry) {
            entry.count += 1;
            continue;
        }
        const created = { id: String(card.id ?? name), name, count: 1, card };
        byName.set(name, created);
        entries.push(created);
    }
    const shown = entries.reduce((sum, entry) => sum + entry.count, 0);
    return { entries, total, hidden: Math.max(0, total - shown) };
}
