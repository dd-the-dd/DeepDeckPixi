/**
 * The opening hand's commands, the same in a match and in the playtest: Keep
 * (with the cards the player ends up with) and Mulligan in the table's dock,
 * then "Put N on the bottom" while the player chooses them in the hand. The
 * order is the Engine's: keep first, then the cards for the bottom.
 */
export const PIXI_OPENING_HAND = 7;

export const defaultPixiMulliganLabels = Object.freeze({
    keep: 'Keep {count}',
    mulligan: 'Mulligan',
    putOnBottom: 'Put {count} on the bottom',
});

const whole = value => Math.max(0, Math.floor(Number(value) || 0));

/** How many cards go to the bottom once the hand is kept. */
export function pixiMulliganBottom(mulligans, freeMulligans = 0) {
    return Math.min(PIXI_OPENING_HAND, Math.max(0, whole(mulligans) - whole(freeMulligans)));
}

/**
 * The dock's commands. `bottom`: the cards for the bottom, still to choose
 * when `kept`. `keepId` and `mulliganId` are what the host receives back; no
 * `mulliganId` greys Mulligan out.
 */
export function pixiMulliganActions({ bottom = 0, kept = false, keepId = 'keep', mulliganId = null } = {}, labels = defaultPixiMulliganLabels) {
    const label = (key, count) => String(labels?.[key] ?? defaultPixiMulliganLabels[key]).replaceAll('{count}', String(count));
    if (kept) return bottom > 0 ? [{ id: 'bottom', label: label('putOnBottom', bottom), primary: true, disabled: true }] : [];
    return [
        { id: keepId, label: label('keep', PIXI_OPENING_HAND - bottom), primary: true },
        { id: mulliganId ?? 'mulligan', label: label('mulligan'), disabled: !mulliganId },
    ];
}

/**
 * The same commands for an Engine decision (`mulligan` or `mulliganBottom`),
 * each with its Engine action id; none for any other decision. `events` are
 * the game's, which say how many mulligans were taken.
 */
export function pixiMulliganDecisionActions(decision, { events = [], freeMulligans = 0, labels } = {}) {
    if (!['mulligan', 'mulliganBottom'].includes(decision?.kind)) return [];
    const taken = events.filter(event => event?.kind === 'mulliganTaken' && event.playerId === decision.playerId).length;
    const total = pixiMulliganBottom(taken, freeMulligans);
    if (decision.kind === 'mulliganBottom') {
        const done = whole(/:(\d+)$/u.exec(decision.id ?? '')?.[1]);
        return pixiMulliganActions({ bottom: Math.max(1, total - done), kept: true }, labels);
    }
    const option = kind => (decision.options ?? []).find(entry => entry.kind === kind)?.id ?? null;
    const keepId = option('keepHand');
    return keepId ? pixiMulliganActions({ bottom: total, keepId, mulliganId: option('takeMulligan') }, labels) : [];
}
