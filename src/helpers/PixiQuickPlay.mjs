/**
 * Quick-play loops over the Rust engine session: "Pass turn" and "Attack all".
 *
 * Each function reads the current projection (from GameSessionClient) and
 * returns the next step of its loop:
 *   { kind: 'submit', actionId }  send this action, then ask again
 *   { kind: 'wait' }              another player is deciding; ask again later
 *   { kind: 'stop', reason }      the loop is over (or needs the player)
 *
 * The engine stays authoritative: these helpers only pick among the legal
 * actions it offered.
 */
import { decidingPlayerId } from './PlayerControl.mjs';

/** Decisions the engine fills in by itself (mana already floating in the pool). */
const AUTOMATIC_ACTION_DECISIONS = new Set(['manaPoolPayment']);

function stop(reason) {
    return { kind: 'stop', reason };
}

function submit(action) {
    return { kind: 'submit', actionId: action.id };
}

/**
 * The state a "Pass turn" run remembers: the turn it passes, the player who
 * asked, and the stack objects already seen (only new ones stop the run).
 */
export function startPassTurn(projection) {
    const playerId = decidingPlayerId(projection?.decision) ?? '';
    if (!playerId || !projection?.passAction) {
        return null;
    }
    return {
        playerId,
        seenStackIds: (projection.stack ?? []).map(item => item.id).filter(Boolean),
        turnNumber: Number(projection.state?.turnNumber ?? 0),
    };
}

/**
 * The next step of "Pass turn": pass priority until the turn ends. The run
 * stops for anything the player should see: a spell or ability another
 * player puts on the stack, or any decision other than priority. During
 * its own declare-attackers step, the player attacks with nothing.
 */
export function passTurnStep(projection, run) {
    if (!run || !projection) {
        return stop('inactive');
    }
    if (projection.state?.outcome) {
        return stop('game-over');
    }
    if (Number(projection.state?.turnNumber ?? 0) !== run.turnNumber) {
        return stop('turn-ended');
    }
    const seen = new Set(run.seenStackIds);
    const opponentObject = (projection.stack ?? []).find(item => {
        return item.id && !seen.has(item.id) && item.controllerKey !== run.playerId;
    });
    if (opponentObject) {
        return stop('opponent-stack-object');
    }
    const decision = projection.decision;
    if (!decision) {
        return { kind: 'wait' };
    }
    if (decidingPlayerId(decision) !== run.playerId) {
        return { kind: 'wait' };
    }
    if (decision.kind === 'priority' && projection.passAction) {
        return submit(projection.passAction);
    }
    if (decision.kind === 'attackers') {
        const finish = (projection.actions ?? []).find(action => action.kind === 'finishAttackers');
        const declared = (projection.combat?.attackers ?? []).length > 0;
        if (finish && !declared) {
            return submit(finish);
        }
    }
    return stop('decision');
}

/** The stack ids a run has now seen, so the player's own objects never stop it. */
export function rememberStack(run, projection) {
    if (!run) {
        return run;
    }
    const ids = new Set(run.seenStackIds);
    for (const item of projection?.stack ?? []) {
        if (item.id && item.controllerKey === run.playerId) {
            ids.add(item.id);
        }
    }
    return { ...run, seenStackIds: [...ids] };
}

function playerDefender(action) {
    const defender = action.targets?.defender;
    return defender?.player?.playerId ?? null;
}

/**
 * An attack the player would otherwise configure: an attack tax to pay
 * (`manaPayment`), exert, or any other choice the engine attaches.
 */
function needsPlayerChoice(action) {
    return Object.keys(action.decisions ?? {}).some(key => !AUTOMATIC_ACTION_DECISIONS.has(key));
}

/**
 * Whether "Attack all" can start: the player holds a declare-attackers
 * decision with at least one free attack on a player.
 */
export function canAttackAll(projection) {
    return attackAllStep(projection, { skipped: [] }).kind === 'submit';
}

/**
 * The next step of "Attack all": declare one more creature attacking a
 * player, until none is left. The default defender is the first opponent
 * the engine offers for that creature. Attacks that cost something or need
 * another choice (attack taxes, exert) are left to the player, and the
 * loop never confirms: the player reviews and finishes the declaration.
 */
export function attackAllStep(projection, run) {
    const decision = projection?.decision;
    if (!decision || decision.kind !== 'attackers') {
        return stop('not-declaring-attackers');
    }
    const attacking = new Set((projection.combat?.attackers ?? []).map(attacker => attacker.attackerId));
    const skipped = new Set(run?.skipped ?? []);
    const candidates = (projection.actions ?? []).filter(action => {
        return action.kind === 'declareAttacker' &&
            action.attackerId &&
            !attacking.has(action.attackerId) &&
            !skipped.has(action.attackerId) &&
            playerDefender(action) &&
            !needsPlayerChoice(action);
    });
    const next = candidates[0];
    return next ? submit(next) : stop('all-declared');
}
