import type { DefineComponent } from 'vue';

export const PixiGame: DefineComponent<{
    brandLogoUrl?: string;
    brandName?: string;
    labels?: PixiLabelOverrides;
    /** Spectator commentary level; empty: the viewer's remembered choice. Emits `update:level`. */
    level?: '' | 'beginner' | 'expert';
    /** Matchup context for spectator plates (decklists, top three, plans); null hides them. */
    matchContext?: PixiMatchContext | null;
    mode?: 'play' | 'replay';
    scene?: Record<string, unknown> | null;
    showDiagnostics?: boolean;
}>;

export interface PixiLabels {
    advance: string;
    attackAll: string;
    clearAttackers: string;
    counters: string;
    exitToMenu: string;
    liveHint: string;
    log: string;
    logEmpty: string;
    localBattlefield: string;
    manaPool: string;
    /** Accessible name of the best-of-N pips; read as "<label> : 1/2". */
    matchScore: string;
    nextPlayer: string;
    opponentBattlefield: string;
    passPriority: string;
    passStack: string;
    passTurn: string;
    phases: Record<PixiPhaseId, string>;
    phaseSteps: Record<PixiPhaseId, string>;
    phaseTrack: string;
    playerNavigator: string;
    previousPlayer: string;
    priority: string;
    priorityHolder: string;
    prototypeHint: string;
    replayHint: string;
    stack: string;
    stackEmpty: string;
    stopPassStack: string;
    stopPassTurn: string;
    turn: string;
    turnShort: string;
}

/**
 * Best-of-N score shown as pips beside each player's name. Hosts set
 * `scene.match` and each `scene.players[i].matchWins`; a null match (single
 * game) hides the pips.
 */
export interface PixiMatchScene {
    gameNumber: number;
    winsNeeded: number;
}

export interface PixiMatchPlayer {
    matchWins?: number;
}

/** One player's matchup data, keyed by engine player id in `PixiMatchContext.players`. */
export interface PixiMatchContextPlayer {
    deckVersionId: string;
    deckName: string;
    archetype: string | null;
    colors: string[];
    pilot: { label: string; kind: 'ai' | 'human' };
    record: { wins: number; losses: number } | null;
    rating: number | null;
    main: Array<{ name: string; count: number; imageUrl: string; tone: 'good' | 'neutral' | 'bad' | null; rank: number | null }>;
    sideboard: Array<{ name: string; count: number; imageUrl: string }>;
    top: Array<{ name: string; imageUrl: string; reason: string }>;
    plans: Array<{ id: string; label: string; kind: string; typicalTurn: number | null; share: number; pieces: string[] }>;
    answers: Array<{ card: string; cuts: string[]; text: string }>;
}

export interface PixiMatchContext {
    status: 'ready' | 'pending' | 'unavailable';
    players: Record<string, PixiMatchContextPlayer>;
    favourite: { playerId: string; winRate: number; samples: number } | null;
    event: { label: string; stage: string | null; score: string | null } | null;
}

/** A story rail entry (same shape as the director's narrateTransition). */
export interface PixiStoryEntry {
    id: string;
    playerId: string | null;
    cardName: string;
    imageUrl: string;
    text: string;
    detail: string;
    highlight: null | { kind: string; text: string; score: number };
    turn?: number | null;
}

export type PixiPhaseId = 'blockers' | 'combat' | 'end' | 'main' | 'main2' | 'untap';

export type PixiLabelOverrides = Partial<Omit<PixiLabels, 'phases' | 'phaseSteps'>> & {
    phases?: Partial<PixiLabels['phases']>;
    phaseSteps?: Partial<PixiLabels['phaseSteps']>;
};

export const defaultPixiLabels: Readonly<PixiLabels>;
export function resolvePixiLabels(overrides?: PixiLabelOverrides): PixiLabels;

export interface AttackAllPlan {
    allSelected: boolean;
    cancel: string[];
    declare: string[];
}

/**
 * Attack options chosen by "Attack all" (emitted by PixiGame as `attack-all`
 * / `clear-attackers` with `{ actionIds }`). The Engine declares attackers one
 * at a time: a host submits each id that the refreshed decision still offers,
 * or recomputes the plan from each new decision's options.
 */
export function attackAllPlan(
    options?: Record<string, unknown>[],
    settings?: { preferredPlayerId?: string },
): AttackAllPlan;
export function engineAttackActions(options?: Record<string, unknown>[]): Record<string, unknown>[];
export function sceneAttackOptions(player?: Record<string, unknown> | null): Record<string, unknown>[];

/** A step of a quick-play loop: send an action, wait for another player, or stop. */
export type PixiQuickPlayStep =
    | { kind: 'submit'; actionId: string }
    | { kind: 'wait' }
    | { kind: 'stop'; reason: string };

/** The memory of a "Pass turn" run. */
export interface PixiPassTurnRun {
    playerId: string;
    seenStackIds: string[];
    turnNumber: number;
}

/** The memory of an "Attack all" run: attackers left to the player. */
export interface PixiAttackAllRun {
    skipped: string[];
}

export function startPassTurn(projection: Record<string, unknown> | null): PixiPassTurnRun | null;
export function passTurnStep(projection: Record<string, unknown> | null, run: PixiPassTurnRun | null): PixiQuickPlayStep;
export function rememberStack(run: PixiPassTurnRun, projection: Record<string, unknown> | null): PixiPassTurnRun;
export function attackAllStep(projection: Record<string, unknown> | null, run: PixiAttackAllRun | null): PixiQuickPlayStep;
export function canAttackAll(projection: Record<string, unknown> | null): boolean;

export * from './shared/PixiReplayV2Element.mjs';
