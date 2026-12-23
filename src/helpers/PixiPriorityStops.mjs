// Arena-like default priority stops.
//
// The Engine hands the human a plain priority decision in every step. MTG Arena
// only stops by default in your own main phases, whenever something is on the
// stack, and for decisions other than plain priority (attackers, blockers,
// targets, ...). These steps are passed automatically when the stack is empty.
// Phase ids are the projected ones (see phaseFromEngineStep).
export const PIXI_AUTO_PASS_PHASES = Object.freeze([
    'untap',
    'upkeep',
    'draw',
    'beginningOfCombat',
    'combat',
    'firstStrikeDamage',
    'endOfCombat',
    'end',
]);

// Main phases are only stops on your own turn.
const OWN_TURN_ONLY_STOPS = new Set(['main', 'secondMain']);

/**
 * Whether the client should pass priority on the human's behalf.
 * `scene` is the host scene given to PixiGame: `phase`, `stack`, `players`
 * (`local`, `active`, `priority`), `controls.canPassPriority`, and optionally
 * `decisionKind` (any value other than 'priority' is a stop).
 * `stops` lists phases the user explicitly wants to stop in.
 */
export function pixiShouldAutoPass(scene, { enabled = true, stops = [] } = {}) {
    if (!enabled || !scene || scene.outcome || scene.replay) {
        return false;
    }
    const controls = scene.controls ?? {};
    if (!controls.canPassPriority || controls.showPassPriority === false) {
        return false;
    }
    if (scene.decisionKind != null && scene.decisionKind !== 'priority') {
        return false;
    }
    if ((scene.stack ?? []).length > 0) {
        return false;
    }
    const players = scene.players ?? [];
    const local = players.find(player => player.local);
    if (!local?.priority) {
        return false;
    }
    const phase = String(scene.phase ?? '');
    if (!phase || stops.includes(phase)) {
        return false;
    }
    // A stop on combat damage holds in both damage steps of a first-strike combat.
    if (phase === 'firstStrikeDamage' && stops.includes('combat')) {
        return false;
    }
    if (PIXI_AUTO_PASS_PHASES.includes(phase)) {
        return true;
    }
    // Opponent's main phases: nothing is pending, the opponent already passed.
    return OWN_TURN_ONLY_STOPS.has(phase) && players.some(player => player.active) && !local.active;
}

/** Identifies one priority window, so a pass is sent once per window. */
export function pixiAutoPassKey(scene) {
    const active = (scene?.players ?? []).find(player => player.active)?.id ?? '';
    return `${scene?.turn ?? ''}|${active}|${scene?.phase ?? ''}`;
}
