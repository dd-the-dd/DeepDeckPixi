import type { DefineComponent } from 'vue';

export const PixiGame: DefineComponent<{
    brandLogoUrl?: string;
    brandName?: string;
    labels?: PixiLabelOverrides;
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
    nextPlayer: string;
    opponentBattlefield: string;
    passPriority: string;
    passStack: string;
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
    turn: string;
    turnShort: string;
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

export * from './shared/PixiReplayV2Element.mjs';
