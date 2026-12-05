import type { DefineComponent } from 'vue';

export const PixiGame: DefineComponent<{
    brandLogoUrl?: string;
    brandName?: string;
    cardBackUrl?: string;
    decision?: Record<string, unknown> | null;
    labels?: PixiLabelOverrides;
    mode?: 'play' | 'replay';
    scene?: Record<string, unknown> | null;
    showDiagnostics?: boolean;
}>;

export interface PixiLabels {
    advance: string;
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

export * from './shared/PixiReplayV2Element.mjs';
