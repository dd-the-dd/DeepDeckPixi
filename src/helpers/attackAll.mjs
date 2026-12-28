// "Attack all", MTG Arena style.
//
// Pure selection over the attack options the Engine already offers: no rules
// are decided here. The Engine declares attackers one at a time
// (`declareAttacker`, one option per attacker and legal defender), lets the
// player withdraw one (`cancelAttacker`) and confirms with `finishAttackers`.
// Creatures that cannot attack have no option, so they are never selected;
// creatures forced to attack are enforced by the Engine itself.

function defenderPlayerId(action) {
    const defender = action?.targets?.defender ?? {};
    return defender.player?.playerId ?? defender.player?.player_id ??
        defender.playerId ?? defender.player_id ?? null;
}

function attackerId(action) {
    return action?.attackerId ?? action?.attacker_id ??
        action?.cardInstanceId ?? action?.card_instance_id ?? null;
}

// An attack tax would spend mana: leave that choice to the player.
function needsPayment(action) {
    return Boolean(action?.decisions?.manaPayment) ||
        (action?.paymentSources ?? action?.payment_sources ?? []).length > 0;
}

/** Flattens presented options (grouped by defender) back to Engine actions. */
export function engineAttackActions(options = []) {
    return options.flatMap(option => {
        return option?.engineTargetActions?.length ? option.engineTargetActions : [option];
    }).filter(Boolean);
}

/**
 * @param {object[]} options Engine actions of the current decision (raw or
 *   presented with `engineTargetActions`).
 * @param {{ preferredPlayerId?: string }} [settings] defender player to pick
 *   when several players may be attacked (multiplayer).
 * @returns {{ declare: string[], cancel: string[], allSelected: boolean }}
 *   `declare`: one action id per creature not yet attacking, aimed at a
 *   player; `cancel`: the offered withdrawals; `allSelected`: nothing left to
 *   declare while at least one attacker can be withdrawn.
 */
export function attackAllPlan(options = [], settings = {}) {
    const actions = engineAttackActions(options);
    const chosen = new Map();
    for (const action of actions) {
        if (action.kind !== 'declareAttacker' || needsPayment(action)) continue;
        const playerId = defenderPlayerId(action);
        const creatureId = attackerId(action);
        if (!playerId || !creatureId) continue;
        const current = chosen.get(creatureId);
        if (!current || (playerId === settings.preferredPlayerId &&
            defenderPlayerId(current) !== settings.preferredPlayerId)) {
            chosen.set(creatureId, action);
        }
    }
    const declare = [...chosen.values()].map(action => action.id);
    const cancel = actions.filter(action => action.kind === 'cancelAttacker').map(action => action.id);
    return {
        allSelected: declare.length === 0 && cancel.length > 0,
        cancel,
        declare,
    };
}

/**
 * Everyone and everything the offered creatures may attack: players,
 * planeswalkers and battles, players first. `declare` holds one action id per
 * creature not yet attacking; attacks that cost mana are left to the player.
 * @param {object[]} options Engine actions of the current decision.
 * @returns {{ id: string, kind: 'player' | 'permanent', declare: string[] }[]}
 */
export function attackDefenders(options = []) {
    const defenders = new Map();
    for (const action of engineAttackActions(options)) {
        if (action.kind !== 'declareAttacker' || needsPayment(action)) continue;
        const target = action.targets?.defender ?? {};
        const playerId = defenderPlayerId(action);
        const id = playerId ?? target.permanent?.instanceId ?? target.permanent?.instance_id;
        const creatureId = attackerId(action);
        if (!id || !creatureId) continue;
        const defender = defenders.get(id) ?? { byCreature: new Map(), id: String(id), kind: playerId ? 'player' : 'permanent' };
        if (!defender.byCreature.has(creatureId)) defender.byCreature.set(creatureId, action.id);
        defenders.set(id, defender);
    }
    return [...defenders.values()]
        .map(({ byCreature, id, kind }) => ({ declare: [...byCreature.values()], id, kind }))
        .sort((left, right) => Number(right.kind === 'player') - Number(left.kind === 'player'));
}

/** Attack options offered on a player's battlefield cards in a Pixi scene. */
export function sceneAttackOptions(player) {
    return (player?.battlefield ?? []).flatMap(card => {
        const actionState = card.actionState ?? card.raw?.actionState ?? {};
        return actionState.options ?? [];
    });
}
