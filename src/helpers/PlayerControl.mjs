/**
 * One player making another's decisions (Mindslaver, Opposition Agent). The
 * Engine's contract is its docs/player-control.md: `decision.playerId` is the
 * player a decision is made for, `decision.decidedByPlayerId`, present only
 * while that player is controlled, the one who answers it.
 */

/** The player who answers this decision; null without one. */
export function decidingPlayerId(decision) {
    return decision?.decidedByPlayerId ?? decision?.playerId ?? null;
}

/** Who controls this player now, by the newest record still in force; null for no one. */
function directController(state, playerId) {
    const remaining = new Set((state?.players ?? []).filter(player => !player.hasLost).map(player => player.id));
    const record = (state?.ruleModifiers ?? [])
        .filter(modifier => modifier?.kind === 'playerControl' &&
            modifier.playerId === playerId &&
            modifier.pending !== true &&
            remaining.has(modifier.controllerId))
        .reduce((newest, modifier) => {
            return !newest || Number(modifier.createdAt ?? 0) >= Number(newest.createdAt ?? 0) ? modifier : newest;
        }, null);
    return record?.controllerId ?? null;
}

/**
 * The player who makes this player's decisions now, following a chain of
 * controls as the Engine does; null while they make their own.
 */
export function controllingPlayerId(state, playerId) {
    const first = directController(state, playerId);
    const seen = new Set([playerId]);
    let decider = first;
    while (decider && !seen.has(decider)) {
        seen.add(decider);
        const next = directController(state, decider);
        if (!next) return decider;
        decider = next;
    }
    // Two players controlling each other each decide for the other.
    return first === playerId ? null : first;
}
