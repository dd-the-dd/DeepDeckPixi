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
    exitToMenu: string;
    liveHint: string;
    localBattlefield: string;
    manaPool: string;
    nextPlayer: string;
    opponentBattlefield: string;
    passPriority: string;
    passStack: string;
    phases: Record<'blockers' | 'combat' | 'end' | 'main' | 'main2' | 'untap', string>;
    playerNavigator: string;
    previousPlayer: string;
    priority: string;
    prototypeHint: string;
    replayHint: string;
    stopPassStack: string;
}

export type PixiLabelOverrides = Partial<Omit<PixiLabels, 'phases'>> & {
    phases?: Partial<PixiLabels['phases']>;
};

export const defaultPixiLabels: Readonly<PixiLabels>;
export function resolvePixiLabels(overrides?: PixiLabelOverrides): PixiLabels;

export * from './shared/PixiReplayV2Element.mjs';
