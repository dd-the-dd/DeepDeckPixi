/**
 * Who a live table waits for, from the Engine's `activity` (beside the frames
 * of `GET /game/sessions/<id>/spectator`):
 * `{ phase: 'computing' | 'awaitingDecision' | 'finished', playerId, forPlayerId, startedAtUnixMs, elapsedMs }`.
 * `playerId` answers; `forPlayerId` is there only when it answers for another
 * player, the one it controls.
 *
 * A frame is recorded once its decision is answered, so the frames alone never
 * tell a thinking player from a computing Engine: without a known phase the
 * table only says "Waiting…".
 */

/** Shorter steps show nothing, so the table never flickers. */
export const PIXI_ACTIVITY_DELAY_MS = 1000;

/**
 * Watching: the notice stays at its place for the whole game. It names a wait
 * once it has lasted this long, keeps the last one named meanwhile, and after
 * `PIXI_WATCH_IDLE_MS` of shorter steps only says the game goes on.
 */
export const PIXI_WATCH_DELAY_MS = 300;
export const PIXI_WATCH_IDLE_MS = 1200;

const PHASES = Object.freeze({ awaitingDecision: 'thinking', computing: 'computing', waiting: 'waiting' });

/**
 * The `activity` prop for a live table that has shown its newest frame.
 * An Engine that does not send the field gives a neutral wait, counted from
 * `lastFrameAt` (the host's clock, `Date.now()`), when that frame arrived.
 */
export function pixiActivity(activity, lastFrameAt, now = Date.now()) {
    if (activity?.phase === 'finished') return null;
    if (activity && Object.hasOwn(PHASES, activity.phase)) return activity;
    return { elapsedMs: Math.max(0, now - lastFrameAt), phase: 'waiting', startedAtUnixMs: lastFrameAt };
}

/** The same wait keeps its key from one read to the next: its clock goes on. */
export function pixiActivityKey(activity) {
    return activity ? [activity.phase, activity.playerId ?? '', activity.forPlayerId ?? '', activity.startedAtUnixMs ?? ''].join('|') : '';
}

/**
 * What the table says for this activity: `{ kind, playerId, name }`, `kind`
 * being 'thinking', 'deciding' (for the player `forName`), 'computing' or 'waiting'; null when there is nothing to
 * wait for: the game is over, or it is the viewer's own turn to choose.
 */
export function pixiActivityNotice(activity, scene, viewMode) {
    if (!activity || !scene || scene.outcome || activity.phase === 'finished') return null;
    const kind = Object.hasOwn(PHASES, activity.phase) ? PHASES[activity.phase] : 'waiting';
    if (kind !== 'thinking') return { kind, name: '', playerId: null };
    const player = (scene.players ?? []).find(candidate => candidate.id === activity.playerId);
    if (player?.local && viewMode === 'player') return null;
    // A player the scene does not know: no name to give, so no claim either.
    if (!player?.name) return { kind: 'waiting', name: '', playerId: null };
    const other = activity.forPlayerId && activity.forPlayerId !== player.id
        ? (scene.players ?? []).find(candidate => candidate.id === activity.forPlayerId)
        : null;
    if (other?.name) return { forName: other.name, kind: 'deciding', name: player.name, playerId: player.id };
    return { kind, name: player.name, playerId: player.id };
}

/** `Ada Byron « Night Owl »` without the nickname, for a narrow slot: the name alone. */
export function pixiNameWithoutNickname(name = '') {
    const text = String(name ?? '');
    return text.replace(/\s*«[^»]*»\s*/gu, ' ').trim() || text;
}
