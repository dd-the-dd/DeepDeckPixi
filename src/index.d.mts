import type { DefineComponent } from 'vue';

export const PixiGame: DefineComponent<{
    brandLogoUrl?: string;
    brandName?: string;
    /** '9:16': the spectator table in portrait bands for a Short (also chosen when the host is taller than 1.3x its width). */
    format?: '16:9' | '9:16' | null;
    labels?: PixiLabelOverrides;
    /** Spectator commentary level; empty: the viewer's remembered choice. Emits `update:level`. */
    level?: '' | 'beginner' | 'expert';
    /** Matchup context for spectator plates (decklists, top three, plans); null hides them. */
    matchContext?: PixiMatchContext | null;
    mode?: 'play' | 'replay';
    scene?: Record<string, unknown> | null;
    showDiagnostics?: boolean;
    /** Card back image; hosts may route it through their image proxy. */
    cardBackUrl?: string;
    /** Base URL of the mana symbol SVGs (`${base}R.svg`); defaults to Scryfall's. */
    manaSymbolBaseUrl?: string;
    /** Live tables: who the game waits for ({@link pixiActivity}); null: nothing to say. */
    activity?: PixiActivity | null;
    /** A directed broadcast: hides the interactive HUD, keeps the bottom overlay band free. */
    directed?: boolean;
    /** Broadcast camera on the board only: zoom and origin in canvas pixels. */
    camera?: { zoom: number; x: number; y: number } | null;
    /** Replays: the scenes up to the shown one; a backward seek or a jump rebuilds the story rail. */
    history?: Record<string, unknown>[] | null;
    /** The table's music and effects; null: silent. Emits `sound-state` ({@link PixiSoundState}). */
    sound?: PixiTableSound | null;
    /**
     * Host defaults for the visual preferences ({@link PIXI_VISUAL_PREFERENCES});
     * the viewer's own choice in the settings' "Visual preferences" wins.
     * Emits `sandbox-zone-action` ({ actionId, count, playerId, zoneId }) for a
     * sandbox zone's `menu`. A zone's `cards` read newest first; `order: 'top-first'`
     * reads them as given, from the top. A `closed` zone (a sandbox library) lies face down:
     * opened, it shows its `menu` and names no card, until an entry with `shows` turns some up:
     * `'top'`, the cards just looked at among its `knownTop` first ones, or `'all'`, numbered
     * from the top (the table does this one alone and emits nothing).
     */
    visualPreferences?: Partial<PixiVisualPreferenceValues> | null;
}>;

/** The Engine's `activity`, beside its spectator frames; `waiting` when the Engine does not say. */
export interface PixiActivity {
    phase: 'computing' | 'awaitingDecision' | 'finished' | 'waiting';
    /** The player who has a decision to answer (`awaitingDecision`). */
    playerId?: string;
    /** The player it answers for, when it controls another one. */
    forPlayerId?: string;
    /** The same for as long as the phase lasts. */
    startedAtUnixMs?: number;
    /** Measured by the Engine when it answered. */
    elapsedMs?: number;
    /** Watching: how many actions already received are not shown yet; the wait is the game's own, ahead of them. */
    behind?: number;
}
export const PIXI_ACTIVITY_DELAY_MS: number;
/** The `activity` prop from the Engine's field, or a neutral wait since `lastFrameAt` (`Date.now()`) without it. */
export function pixiActivity(activity: unknown, lastFrameAt: number, now?: number): PixiActivity | null;
/** `Ada Byron « Night Owl »` without the nickname, for a narrow slot. */
export function pixiNameWithoutNickname(name?: string): string;
export function pixiActivityKey(activity: PixiActivity | null): string;
export function pixiActivityNotice(activity: PixiActivity | null, scene: Record<string, unknown> | null, viewMode: string): { kind: 'thinking' | 'deciding' | 'computing' | 'waiting'; name: string; playerId: string | null; forName?: string } | null;

/** The player who answers this decision: `decidedByPlayerId ?? playerId`. */
export function decidingPlayerId(decision: { playerId?: string; decidedByPlayerId?: string } | null | undefined): string | null;
/** The player who makes this player's decisions now; null while they make their own. */
export function controllingPlayerId(state: Record<string, unknown> | null | undefined, playerId: string): string | null;

export interface PixiManaAmount { symbol: string; amount: number }
/** A player's pool, in the order of the colours. */
export function pixiManaPool(player: Record<string, unknown> | null): PixiManaAmount[];
/** The mana a player paid between two frames that follow each other, from the Engine's events. */
export function pixiManaPaid(previous: Record<string, unknown> | null, scene: Record<string, unknown> | null, playerId: string): PixiManaAmount[];
/** The permanents that tap for mana, and those still untapped (`players[].manaSources`). */
export function pixiManaSources(battlefield?: unknown[], calculatedStats?: Record<string, unknown>): { ready: number; total: number };

/** What a player's cards say about storm (`players[].storm`, or `raw.storm`): `deck` counts hidden cards too. */
export interface PixiPlayerStorm { castThisTurn: number | null; deck: boolean; seen: boolean }
/** The spells cast this turn by all players, from the Engine's `spellCast` events; null without events. */
export function pixiSpellsCastThisTurn(state: Record<string, unknown> | null | undefined): number | null;
export function pixiPlayerStorm(state: Record<string, unknown> | null | undefined, player: Record<string, unknown>, knownHandIds?: Set<string>): PixiPlayerStorm;
/** The storm counter to show, only when the viewer knows of a storm card: never from an opponent's hidden cards. */
export function pixiStormCounter(scene: Record<string, unknown> | null | undefined, viewMode: string, label: string): { count: number; id: 'storm'; label: string } | null;

/** A visual preference, declared once; the settings menu draws its control. */
export interface PixiVisualPreference {
    key: string;
    /** A key of the `preferences` label group. */
    label: string;
    kind: 'toggle' | 'choice';
    default: boolean | string;
    options?: readonly string[];
    /** The view modes that show it; all when absent. */
    modes?: readonly ('player' | 'spectator')[];
}
export interface PixiVisualPreferenceValues {
    zoneListGraveyard: boolean;
    zoneListExile: boolean;
    zoneListSideboard: boolean;
    zoneListOpponents: boolean;
    zoneListPinned: boolean;
    animateCardMoves: boolean;
    spectatorPresentation: 'artistic' | 'standard';
}
export const PIXI_VISUAL_PREFERENCES: readonly PixiVisualPreference[];
export function resolvePixiVisualPreferences(saved?: Record<string, unknown> | null, hostDefaults?: Record<string, unknown> | null, declared?: readonly PixiVisualPreference[]): PixiVisualPreferenceValues;
export function pixiVisualPreferenceControls(values: Record<string, unknown>, labels: Record<string, string>, viewMode: string, declared?: readonly PixiVisualPreference[]): Array<{ key: string; kind: 'toggle' | 'choice'; label: string; value: boolean | string; options: { value: string; label: string }[] }>;
export function loadPixiVisualPreferences(storage?: Pick<Storage, 'getItem'> | null): Record<string, unknown>;
export function savePixiVisualPreference(key: string, value: boolean | string, storage?: Pick<Storage, 'getItem' | 'setItem'> | null): Record<string, unknown>;

export type PixiZoneListZone = 'graveyard' | 'exile' | 'sideboard';
export interface PixiZoneListSettings { zones: PixiZoneListZone[]; opponents: boolean; pinned: boolean }
export interface PixiZoneListEntry { id: string; name: string; count: number; card: Record<string, unknown> }
export const PIXI_ZONE_LIST_ZONES: readonly PixiZoneListZone[];
/** The zone-list settings from the visual preferences. */
export function pixiZoneListSettings(preferences: Partial<PixiVisualPreferenceValues> | null): PixiZoneListSettings;
/** Whether the viewer may see a card's face. */
export function pixiCardFaceShown(card: Record<string, unknown> | null | undefined): boolean;
/** A box on the table, in its pixels. */
export interface PixiTableBox { x0: number; x1: number; y0: number; y1: number }
/** Where an unrolled zone lies, and the size and spacing of its cards; it scrolls when they need more. */
export interface PixiBoardZonePlace {
    cardHeight: number;
    cardWidth: number;
    direction: 'column' | 'row';
    height: number;
    step: number;
    width: number;
    x: number;
    y: number;
}
/** The places of the local player's unrolled zones around the board; null for one without room. */
export function pixiBoardZones(table: {
    board: PixiTableBox;
    boxes?: PixiTableBox[];
    counts?: Partial<Record<PixiZoneListZone, number>>;
    hand?: PixiTableBox | null;
    height: number;
    left?: number;
    right?: number;
    seat?: PixiTableBox | null;
    top?: number;
    width: number;
}): Partial<Record<PixiZoneListZone, PixiBoardZonePlace | null>>;
/** The width of a card laid around the board (an unrolled zone, the free area). */
export function pixiAsideCardWidth(height: number, width?: number): number;
/** The height a short table keeps above the board for its top row, starting at `top`. */
export function pixiTopRowReserve(height: number, top: number): number;
/** A player's marker (dungeon, initiative, monarch, city's blessing, the Ring), drawn as a card beside their permanents. */
export interface PixiPlayerMarker {
    id: string;
    imageUrl: string;
    kind: 'other';
    /** The text on the card, and the current room's outline (x0, y0, x1, y1 in fractions of the card). */
    marker: { area: readonly [number, number, number, number] | null; note: string };
    name: string;
    typeLine: string;
}
export const PIXI_MARKER_MODIFIERS: readonly string[];
export const PIXI_DUNGEONS: Readonly<Record<string, { name: string; imageUrl: string; rooms: Record<string, readonly [number, number, number, number]> }>>;
export function pixiPlayerMarkers(ruleModifiers: unknown, playerId: string): PixiPlayerMarker[];
/** Whether a player's zone unrolls: a sideboard for its owner only. */
export function pixiZoneListed(settings: PixiZoneListSettings, player: { local?: boolean } | null, zoneId: string): boolean;
/** A zone's known cards newest first, copies grouped; `hidden` counts what the viewer may not see. */
/** The top card of a player's library when the scene shows it to the viewer, or null. */
export function pixiLibraryTopCard(player: { zones?: Array<{ id: string; cards?: Record<string, unknown>[] }> } | null): Record<string, unknown> | null;
export function pixiZoneListEntries(zone: { cards?: Record<string, unknown>[]; count?: number } | null): { entries: PixiZoneListEntry[]; total: number; hidden: number };

export interface PixiLabels {
    /**
     * Broadcast overlay texts (see `defaultBroadcastLabels`) and director
     * templates: {placeholders}, plural forms {count|one|other} in `locale`,
     * French elision {de:name}.
     */
    broadcast: Record<string, string>;
    /** Who a live table waits for; `{name}` in `thinking`, `{name}` and `{other}` in `deciding`, `{seconds}` in `seconds`. */
    seatMana: { paid: string; paidTitle: string; pool: string; sources: string; sourcesTitle: string };
    activity: { behind: string; behindTitle: string; computing: string; deciding: string; playing: string; seconds: string; thinking: string; waiting: string };
    advance: string;
    attackAll: string;
    attackAllCancel: string;
    attackAllTarget: string;
    attackAllTitle: string;
    clearAttackers: string;
    counters: string;
    exitToMenu: string;
    /** A label and its value, `{label}` and `{value}` (en: "{label}: {value}"). */
    labelValue: string;
    liveHint: string;
    /** A competitor's rank and record on their plate, in words (tooltip, screen readers). */
    standing: { rank: string; record: string; recordNoDraws: string };
    /** Tag of a linked-exile card in the zone viewer (en: "Linked exile"). */
    linkedExile: string;
    /** Linked-exile pile badge (en: "LINKED"). */
    linkedExileShort: string;
    log: string;
    logEmpty: string;
    localBattlefield: string;
    manaPool: string;
    /** A percentage, `{value}` the number: French '{value} %', English '{value}%'. */
    percent: string;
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
    /** A stack object's controller, `{name}` the seat's name (en: "Controlled by {name}"). */
    stackControlledBy: string;
    stackEmpty: string;
    stopPassStack: string;
    stopPassTurn: string;
    /** A creature's summoning sickness, on its mark and in the preview (en: "Summoning sick: can't attack or tap this turn"). */
    summoningSick: string;
    turn: string;
    turnShort: string;
    /** Spectator view: the active player's tag ("TO PLAY"). */
    toPlay: string;
    /** Stack object kinds as the engine names them (spell, triggeredAbility, activatedAbility). */
    stackKinds: Record<'activatedAbility' | 'spell' | 'triggeredAbility', string>;
    /** The card filter's boxes and words, and the random pick of a sandbox. */
    filter: Record<string, string>;
    random: Record<string, string>;
    /** The spectated table of three or four players. */
    table: Record<'canvas' | 'eliminated' | 'threat' | 'turnOrder', string>;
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
    /** Match wins, losses and draws in the competition. */
    record: { wins: number; losses: number; draws?: number } | null;
    /** Current rank in the competition's standings. */
    rank?: number | null;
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

export type PixiLabelOverrides = Partial<Omit<PixiLabels, 'activity' | 'phases' | 'phaseSteps' | 'broadcast' | 'seatMana' | 'stackKinds' | 'table'>> & {
    activity?: Partial<PixiLabels['activity']>;
    seatMana?: Partial<PixiLabels['seatMana']>;
    broadcast?: Record<string, string>;
    phases?: Partial<PixiLabels['phases']>;
    phaseSteps?: Partial<PixiLabels['phaseSteps']>;
    stackKinds?: Partial<PixiLabels['stackKinds']>;
    table?: Partial<PixiLabels['table']>;
};

export const defaultPixiLabels: Readonly<PixiLabels>;
/** The same text in English, for an English host: pass it as `labels`. */
export const pixiLabelsEn: Readonly<PixiLabels>;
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
/** Every player, planeswalker or battle the offered creatures may attack, players first. */
export function attackDefenders(options?: Record<string, unknown>[]): {
    id: string;
    kind: 'player' | 'permanent';
    declare: string[];
}[];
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

// Broadcast image preloading: hold the intro until the hero-shot images load.
export interface BroadcastPreloadResult {
    urls: string[];
    loaded: string[];
    failed: string[];
    timedOut: boolean;
}
export interface BroadcastPreloadOptions {
    /** Milliseconds before the promise resolves anyway (default 1500). */
    timeoutMs?: number;
    /** Leading scenes whose stack and battlefield are preloaded (default 20). */
    frames?: number;
    /** Extra scene indexes to preload, such as the highlight frames. */
    extraFrames?: number[];
    createImage?: () => HTMLImageElement;
}
export function broadcastImageUrls(
    matchContext: PixiMatchContext | null,
    scenes?: Record<string, unknown>[],
    options?: Pick<BroadcastPreloadOptions, 'frames' | 'extraFrames'>,
): string[];
/** Resolves (never rejects) once every image settles or `timeoutMs` passes. */
export function preloadBroadcastImages(
    matchContext: PixiMatchContext | null,
    scenes?: Record<string, unknown>[],
    options?: BroadcastPreloadOptions,
): Promise<BroadcastPreloadResult>;

// Broadcast director (contract 3): pure helpers over Pixi scenes.

/** A Pixi scene as the table receives it (players, stack, combat, turn, outcome). */
export type PixiScene = Record<string, unknown>;

/** Matchup context for the broadcast helpers: null or not ready = no matchup data. */
export type BroadcastMatchContext = PixiMatchContext | null;

export type BroadcastLevel = 'beginner' | 'expert';

export type BroadcastHighlightKind =
    | 'keyCard' | 'lineCut' | 'lifeSwing' | 'lethalOnBoard' | 'bigBlock' | 'comeback' | 'topdeck' | 'elimination' | 'gameWon';

export const HIGHLIGHT_KINDS: readonly BroadcastHighlightKind[];

export interface BroadcastNarrationEntry {
    id: string;
    kind: string;
    playerId: string | null;
    cardName: string;
    imageUrl: string;
    text: string;
    /** Beginner explanation of why it matters; null for experts. */
    detail: string | null;
    highlight: { kind: BroadcastHighlightKind; text: string; score: number } | null;
}

export function narrateTransition(
    previousScene: PixiScene | null,
    nextScene: PixiScene | null,
    options?: { level?: BroadcastLevel; context?: BroadcastMatchContext; labels?: PixiLabelOverrides | Record<string, string> },
): BroadcastNarrationEntry[];

export interface BroadcastMomentum {
    byPlayer: Record<string, number>;
    source: 'estimate';
    factors: Record<string, { board: number; hand: number; incoming: number; lands: number; life: number; others: number; plan: number; survival: number }>;
}

export const MOMENTUM_WEIGHTS: Readonly<Record<string, number>>;
export function estimateMomentum(scene: PixiScene | null, context?: BroadcastMatchContext): BroadcastMomentum;
export function smoothMomentum(previous: Record<string, number> | null, next: Record<string, number>, alpha?: number): Record<string, number>;

/** Longest scorebug sentence (60). */
export const MOMENTUM_TEXT_MAX: number;

/**
 * The table's win bar: the momentum shares (the director's when given),
 * forced to 1 / 0 once the game is over (outcome, or one player left).
 */
export function broadcastWinBar(
    scene: PixiScene | null,
    context?: BroadcastMatchContext,
    byPlayer?: Record<string, number> | null,
): { byPlayer: Record<string, number>; final: boolean; source: 'estimate'; winnerId: string | null };

/** Why the momentum leader is ahead, in one sentence (scorebug). leaderId is null when the estimate is even. */
export function explainMomentum(
    scene: PixiScene | null,
    context?: BroadcastMatchContext,
    /** `byPlayer`: the shares the win bar shows (the director's series); the leader is read on them. */
    options?: { byPlayer?: Record<string, number> | null; labels?: PixiLabelOverrides | Record<string, string> },
): {
    leaderId: string | null;
    text: string;
    reasons: Array<{ kind: 'lethal' | 'planCut' | 'lowLife' | 'board' | 'cards' | 'plan' | 'life'; text: string }>;
    factors: BroadcastMomentum['factors'];
};

export interface BroadcastHighlight {
    frame: number;
    kind: BroadcastHighlightKind;
    score: number;
    playerId: string | null;
    cardName: string;
    cardId: string | null;
    imageUrl: string;
    text: string;
    /** True for estimates (lethal on board ignores tricks and evasion). */
    approximate: boolean;
    targetPlayerId?: string;
    momentumBefore: Record<string, number>;
    momentumAfter: Record<string, number>;
}

export interface BroadcastMomentumMarker {
    frame: number;
    kind: BroadcastHighlightKind;
    label: string;
    playerId: string | null;
    score: number;
}

export interface BroadcastAnalysis {
    highlights: BroadcastHighlight[];
    coldOpenFrame: number | null;
    deadSpans: Array<{ from: number; to: number }>;
    cardOfTheMatch: { name: string; playerId: string; reason: string; frame: number; imageUrl: string } | null;
    momentum: Array<{ frame: number; byPlayer: Record<string, number> }>;
    /** At most 3 outro chart markers, a tenth of the game apart, in frame order. */
    markers: BroadcastMomentumMarker[];
}

export interface BroadcastSettings {
    coldOpen: boolean;
    intro: boolean;
    topThree: boolean;
    decklists: boolean;
    plan: boolean;
    momentum: boolean;
    coach: boolean;
    casters: boolean;
    lowerThirds: boolean;
    stingers: boolean;
    timelapse: boolean;
    outro: boolean;
    music: boolean;
    format: '16:9' | '9:16';
    level: BroadcastLevel;
    preset: BroadcastPresetName;
    bufferMs: number;
    frameMs: number;
    leadInFrames: number;
    lowerThirdThreshold: number;
    minDeadFrames: number;
    stingerSpacingMs: number;
    stingerThreshold: number;
    timelapseRate: number;
    /** Rate of frames neither quiet nor near a highlight (1; Short 2). */
    activeRate: number;
    coldOpenThreshold: number;
}

export type BroadcastPresetName = 'spectator' | 'broadcast' | 'short';
export type BroadcastSettingsInput = BroadcastPresetName | (Partial<BroadcastSettings> & { labels?: unknown });

export const BROADCAST_SETTING_KEYS: readonly string[];
export const BROADCAST_PRESETS: Readonly<Record<BroadcastPresetName, Readonly<BroadcastSettings>>>;
export function resolveBroadcastSettings(input?: BroadcastSettingsInput): BroadcastSettings;

export function analyzeGame(scenes: PixiScene[], context?: BroadcastMatchContext, settings?: BroadcastSettingsInput): BroadcastAnalysis;

export type BroadcastCue =
    | { kind: 'coldOpen'; frame: number; text: string; tag: string; reason: BroadcastHighlightKind; cardName: string; playerId: string | null; durationMs: number }
    | { kind: 'intro' }
    | { kind: 'outro'; summary: { winnerId: string | null; winnerName: string | null; turn: number; text: string; cardOfTheMatch: BroadcastAnalysis['cardOfTheMatch']; momentum: BroadcastAnalysis['momentum']; markers: BroadcastMomentumMarker[] } }
    | { kind: 'lowerThird'; tag: string; text: string; playerId: string | null; durationMs: number }
    | { kind: 'stinger'; text: string; tone: 'cut' | 'key' | 'lethal'; durationMs: number }
    | { kind: 'caster'; role: 'playByPlay' | 'color'; text: string }
    | { kind: 'focus'; cardId?: string; playerId?: string; zoom: number; durationMs: number }
    | { kind: 'sound'; cue: 'highlight' | 'lineCut' | 'lethal' | 'bigCast' | 'elimination' | 'victory' }
    | { kind: 'tension'; level: number };

export const BROADCAST_MOTION: Readonly<Record<string, number>>;
export function lowerThirdDuration(text: string): number;
export function tensionBand(level: number): 'calm' | 'tension' | 'climax';

export interface BroadcastDirector {
    mode: 'replay' | 'live';
    bufferFrames: number;
    settings: BroadcastSettings;
    setScenes(scenes: PixiScene[]): void;
    pushScene(scene: PixiScene): void;
    /** Live: no more frames will come; the buffered ones may play. */
    finish(): void;
    /** Last frame whose cues are decided (live: the newest frame minus bufferFrames, or the end). */
    readyFrame(): number;
    cuesAt(frameIndex: number): BroadcastCue[];
    playbackRateAt(frameIndex: number): number;
    narrationAt(frameIndex: number): BroadcastNarrationEntry[];
    /** Win-bar shares (1 / 0 when `final`) and the scorebug sentence ('' when no visible reason). */
    momentumAt(frameIndex: number): { byPlayer: Record<string, number>; final: boolean; source: 'estimate'; leaderId: string | null; text: string } | null;
    analysis(): BroadcastAnalysis;
}

export function createBroadcastDirector(options?: {
    context?: BroadcastMatchContext;
    settings?: BroadcastSettingsInput;
    mode?: 'replay' | 'live';
    bufferFrames?: number;
    labels?: PixiLabelOverrides | Record<string, string>;
}): BroadcastDirector;
/** An action of a sandbox table: an id the host handles, and its visible text. */
export interface PixiSandboxItem {
    id: string;
    label: string;
    primary: boolean;
    disabled: boolean;
    shortcut: string;
}

/**
 * `scene.sandbox`: the host enforces no rules. The table shows `notice`, puts `actions` (the game
 * commands) in the bottom-right dock a match uses, each emitting `sandbox-action` `{ id }`, and on
 * cards with `menu` items a floating menu that emits `sandbox-card-action`
 * `{ actionId, cardId, card, player, zone }`.
 */
export interface PixiSandboxBar {
    notice: string;
    /** The game commands; the `primary` one sits where a match's Pass priority does. An action with `items` opens them as a menu. */
    actions: Array<PixiSandboxItem & { items?: PixiSandboxItem[] }>;
    /** Abilities offered in one click when their card arrived, above the commands; each emits `sandbox-action`. */
    offers: Array<PixiSandboxItem & { suggested?: boolean }>;
    /** The local seat's own menu (a click on its portrait): each entry emits `sandbox-action`. */
    playerMenu: PixiSandboxItem[];
    /**
     * What a running ability waits for: a click on one of `pickable` in `zone` emits
     * `sandbox-pick` `{ cardId, to }` (`to` among `destinations` when there are some);
     * with `each`, every card shows a button per destination, one tap each (scry, surveil).
     * `step` names the ability's step: two in a row in one zone are two picks.
     * `stop` (Stop, Done, Choose none; empty: no such button) emits `sandbox-action`
     * `{ id: 'pick-stop' }`. A manual step has no zone: its `text`, the card's rules text
     * (`detail`) and `hints`, each a `sandbox-action` in one click; a "you may" step has no
     * zone either: its one hint says yes, `stop` says no; nor has a draw that dredge may
     * replace: one hint per dredge card of the graveyard, `stop` draws; nor the X of a card
     * being played: one hint per value, `stop` does not play it.
     */
    pick: {
        zone: 'library' | 'hand' | 'revealed' | 'graveyard' | 'exile' | 'sideboard' | 'battlefield' | null;
        step: string;
        each: boolean;
        title: string;
        stop: string;
        destinations: PixiSandboxItem[];
        pickable: string[];
        text: string;
        detail: string;
        /** The answers; a `quiet` one comes after the main one. */
        hints: Array<PixiSandboxItem & { quiet?: boolean }>;
    } | null;
    /**
     * The random pick, while its panel is open: the `zones` it can take from and the one shown, how
     * many cards are `wanted`, the `types`, `numbers` and `creatureTypes` its filter offers, and
     * `cards`, null for the library, which never says how many fit. Once `picked`, where they may
     * go. The panel emits `sandbox-random` with a `verb`: `open` (`zone`), `pick` (`count`,
     * `filter`, `words`, `discard`), `move` (`ids`, `to`) or `leave`.
     */
    random?: {
        zone: string;
        zones: Array<{ id: string; label: string; count: number }>;
        wanted: number;
        words: string;
        cards: Array<Record<string, unknown>> | null;
        types: unknown[];
        colors: boolean;
        numbers: string[];
        creatureTypes: string[];
        picked: Array<{ id: string; name: string; imageUrl: string }> | null;
        destinations: PixiSandboxItem[];
    } | null;
    /** The creature types of the deck, suggested by a zone's filter. */
    creatureTypes?: string[];
}

/** One box of a card filter: a card fits with every `and`, no `not`, and one `or` at least when there are some. */
export interface PixiFilterEntry {
    kind: 'type' | 'subtype' | 'color' | 'manaValue' | 'power' | 'toughness';
    value: string | number;
    /** For a number. */
    op?: '=' | '<=' | '>=';
    state: 'or' | 'and' | 'not';
}
type PixiFilterBox = Omit<PixiFilterEntry, 'state'> & { state?: PixiFilterEntry['state'] };
export function pixiCardFits(filter: PixiFilterEntry[], card: Record<string, unknown> | string): boolean;
/** One click on a box: or, and, not, then gone. */
export function pixiCycleFilter(filter: PixiFilterEntry[], entry: PixiFilterBox): PixiFilterEntry[];
/** Adds a box as `or`; one already there keeps its state. */
export function pixiAddFilter(filter: PixiFilterEntry[], entry: PixiFilterBox): PixiFilterEntry[];
export function pixiCardFilterEntries(filter: unknown): PixiFilterEntry[];
export function pixiFilterState(filter: PixiFilterEntry[], entry: PixiFilterBox): PixiFilterEntry['state'] | null;
/** The filter as a sentence: "(Instant or Sorcery) and not Red". */
export function pixiFilterWords(filter: PixiFilterEntry[], words?: Record<string, unknown>): string;

export const PIXI_SANDBOX_MAX_ACTIONS: number;
export const PIXI_SANDBOX_MAX_MENU_ITEMS: number;
export const PIXI_SANDBOX_MAX_PICK_HINTS: number;
/** The commands a host puts in the table's dock (`scene.controls.actions`, or a sandbox's), checked. */
export function pixiDockActions(entries: unknown, max?: number): PixiSandboxBar['actions'];
export const PIXI_OPENING_HAND: number;
export const defaultPixiMulliganLabels: Readonly<{ keep: string; mulligan: string; putOnBottom: string }>;
/** How many cards go to the bottom once the hand is kept. */
export function pixiMulliganBottom(mulligans: number, freeMulligans?: number): number;
/** Keep and Mulligan, then "Put N on the bottom": the same dock commands in a match and in the playtest. */
export function pixiMulliganActions(
    step?: { bottom?: number; kept?: boolean; keepId?: string; mulliganId?: string | null },
    labels?: Partial<Record<'keep' | 'mulligan' | 'putOnBottom', string>>,
): PixiSandboxItem[];
/** The same commands for an Engine `mulligan` or `mulliganBottom` decision, with its action ids; send them as `scene.controls.actions`. */
export function pixiMulliganDecisionActions(
    decision: Record<string, unknown> | null | undefined,
    options?: { events?: Array<Record<string, unknown>>; freeMulligans?: number; labels?: Partial<Record<'keep' | 'mulligan' | 'putOnBottom', string>> },
): PixiSandboxItem[];
export function pixiSandboxBar(scene: Record<string, unknown> | null | undefined): PixiSandboxBar | null;
/** A seat's counters (`player.counters`), shown as chips beside its zones: storm, say. */
export function pixiSeatCounters(player: Record<string, unknown> | null | undefined): Array<{ id: string; label: string; count: number }>;
/**
 * A sandbox seat's pool as counters with arrows (`player.manaCounters` of the scene): one per kind of
 * mana, 0 included. An arrow emits `sandbox-action` with `addId` or `removeId`. A match sends `mana` alone.
 */
export interface PixiManaCounter { symbol: 'W' | 'U' | 'B' | 'R' | 'G' | 'C'; amount: number; addId: string; removeId: string; disabled?: boolean }
export const PIXI_SEAT_MAX_COUNTERS: number;
/** The seat that controls a stack object (its `controllerId`, `controllerKey` or `raw.controller`), or null: never guessed. */
/** A creature the host marks summoning sick, without haste among its effective keywords. */
export function pixiSummoningSick(card: Record<string, unknown> | null | undefined): boolean;
export function pixiStackController(item: Record<string, unknown> | null | undefined, players?: Array<Record<string, unknown>>): { id: string; index: number; player: Record<string, unknown> } | null;
export function pixiSandboxCardMenu(scene: Record<string, unknown> | null | undefined, card: Record<string, unknown> | null | undefined): PixiSandboxItem[];
/** Where a floating menu opens: at `anchor`, flipped above or left when the page lacks room, inside the page. */
export function pixiFloatingMenuPlacement(
    anchor: { x: number; y: number } | null | undefined,
    menu: { width: number; height: number },
    viewport: { width: number; height: number },
    margin?: number,
): { left: number; top: number };
/**
 * Where a sandbox card may be dragged: a zone (`target` null), another permanent (`target`, its card id),
 * or `anywhere`: the free area, every place no other drop takes.
 */
export interface PixiSandboxDrop { id: string; label: string; target: string | null; anywhere?: true }
/**
 * A sandbox card's `drops`; the table emits `sandbox-drop` `{ cardId, to }` with the drop's id, and for the
 * free area `x` and `y`, the card's centre in fractions of the table. The scene gives it back as the `place`
 * of a card of the zone `free`.
 */
export function pixiSandboxCardDrops(scene: Record<string, unknown> | null | undefined, card: Record<string, unknown> | null | undefined): PixiSandboxDrop[];
/** A table this short gives a player alone the whole height. */
export const PIXI_SOLO_MAX_HEIGHT: number;
/** The zone of the cards set aside around the board. */
export const PIXI_SANDBOX_FREE: 'free';
export function pixiSandboxPlace(point: { x?: unknown; y?: unknown } | null | undefined): PixiSandboxPoint | null;
/** The centre, in pixels, of a card set at `place`: whole on the table, clear of `covers` on its right. */
export function pixiSandboxFreeSpot(place: PixiSandboxPoint, card: { height: number; width: number }, table: { height: number; width: number }, covers?: PixiTableBox[]): PixiSandboxPoint;
/** What a drop at a point means: the drop of the smallest box there, null when that box does not take the card, else `anywhere`. */
export function pixiSandboxDropMeaning<B>(point: PixiSandboxPoint, boxes: B, drops: PixiSandboxDrop[], dropAt: (point: PixiSandboxPoint, boxes: B) => string | null): string | null;
export const PIXI_SANDBOX_DRAG_DISTANCE: number;
export const PIXI_SANDBOX_LONG_PRESS_MS: number;
type PixiSandboxPoint = { x: number; y: number };
/** Tells a tap, a long press and a drag apart, one pointer at a time. */
export function pixiSandboxGesture<T = unknown>(options?: {
    delay?: number;
    distance?: number;
    onDrag?: (subject: T, point: PixiSandboxPoint) => void;
    onDrop?: (subject: T, point: PixiSandboxPoint) => void;
    onEnd?: () => void;
    onLongPress?: (subject: T, point: PixiSandboxPoint) => void;
    onStart?: (subject: T, point: PixiSandboxPoint) => void;
    timers?: Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>;
}): {
    readonly consumed: boolean;
    readonly dragging: boolean;
    cancel(): void;
    move(pointerId: number, point: PixiSandboxPoint): void;
    press(pointerId: number, point: PixiSandboxPoint, subject: T, options?: { draggable?: boolean; longPress?: boolean }): void;
    release(pointerId: number, point: PixiSandboxPoint): void;
};
/** The id of the smallest box under `point`, or null. */
export function pixiSandboxDropAt(point: PixiSandboxPoint, boxes: Array<{ id: string; box: { left: number; right: number; top: number; bottom: number } }>): string | null;
/** Two taps closer than this are a double-click. */
export const PIXI_SANDBOX_DOUBLE_TAP_MS: number;
/** Tells a single tap (run once the double-tap window is over) from a double tap. */
export function pixiSandboxTapper(
    delay?: number,
    timers?: Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>,
): { tap(onSingle: () => void, onDouble: () => void): void; cancel(): void };

/** The enabled entry with this one-letter shortcut, or null. */
export function pixiSandboxShortcut<T extends PixiSandboxItem>(entries: T[] | null | undefined, key: string): T | null;

/** Whether letters typed with the focus on this element are text. */
export function pixiTypesText(element: Element | null | undefined): boolean;
/** The card drawn at a page point now: in the page (`id`), or on the canvas (`view`). */
export function pixiSandboxCardAt<V = unknown>(point: PixiSandboxPoint | null, table: {
    canvas: Element | null;
    elementAt: (point: PixiSandboxPoint) => Element | null;
    hitTest: (point: PixiSandboxPoint) => V | null;
}): { id: string } | { view: V } | null;

/** A card of a sandbox deck. `zone`: `library` (default), `sideboard`, or `command` (commander, companion). */
export interface PixiSandboxDeckCard {
    name: string;
    quantity: number;
    zone?: 'library' | 'sideboard' | 'command';
    typeLine?: string;
    imageUrl?: string;
    power?: string | null;
    toughness?: string | null;
    /** A planeswalker's starting loyalty. */
    loyalty?: string | null;
    /** Read by a step whose amount is `per: 'manaValue'`. */
    manaValue?: number;
    /** What the card does, projected by the host from the engine's rule IR: its abilities, run in one click. */
    abilities?: PixiSandboxAbility[];
    /** What tapping it adds, one option each (`["{G}"]`, `["{C}{C}"]`); a land without it taps for its basic land types. */
    mana?: string[];
    /** Its colours (`["U", "R"]`), else read from `manaCost`: the mana of an imprint follows those of the card exiled with it. */
    colors?: string[];
    /** Its mana cost (`{1}{R}`): casting it from the hand, the command zone, or exile when it may be played, spends it from the pool. */
    manaCost?: string;
    /** What it changes in the cost of the player's spells while it is on the battlefield (Ruby Medallion: `[{ amount: -1, colors: ['R'] }]`). */
    costChanges?: PixiSandboxCostChange[];
    /** While it is on the battlefield, the top card of the library lies face up on its pile ("You may look at the top card of your library any time"). */
    showsLibraryTop?: boolean;
    /** Tapping it adds this many mana of a colour of the cards exiled with it (Chrome Mox: 1). */
    linkedMana?: number;
    /** It has storm: the seat then counts the spells cast this turn. */
    storm?: boolean;
    /** Its rules text, shown while the player finishes a manual step by hand; its "Dredge N" is read there. */
    oracleText?: string;
    /** How it enters: always tapped, or on a condition the table asks about (see `PixiSandboxEntersTapped`). */
    entersTapped?: PixiSandboxEntersTapped;
    /** The other faces that can be played (a split or a modal card); the card itself is its front face. */
    faces?: Array<Omit<PixiSandboxDeckCard, 'quantity' | 'zone' | 'faces' | 'effects' | 'storm'>>;
    /** Version 1: one operation per entry, read as one-step abilities. */
    effects?: Array<PixiSandboxStep & { when: PixiSandboxAbility['when'] }>;
}

/**
 * `true`: always tapped. An object: the table asks, tapped or untapped. `life` is the price of
 * untapped; `unless`, the permanents that keep it untapped, only puts the likely answer first.
 */
export type PixiSandboxEntersTapped = true | { life?: number; unless?: { filter: PixiSandboxCardFilter; count?: number } };

/** A permanent's change to the cost of the spells that fit every condition given; changes add up. */
export interface PixiSandboxCostChange {
    /** Generic mana: negative costs less (never under none), positive more. */
    amount: number;
    /** One of these colours (`['R']`). */
    colors?: string[];
    /** No colour at all. */
    colorless?: boolean;
    /** The spell's types, as in an ability's filter. */
    filter?: PixiSandboxCardFilter;
    /** Cast from this zone, or from any but this one. */
    from?: 'hand' | 'command' | 'exile';
    notFrom?: 'hand' | 'command' | 'exile';
}

/** A mana cost read: X is counted, and each symbol but generic mana has its ways to be paid. */
export interface PixiSandboxManaCost {
    generic: number;
    x: number;
    symbols: Array<{ symbol: string; options: string[]; generic?: number; life?: boolean }>;
}
type PixiSandboxManaPool = Partial<Record<'W' | 'U' | 'B' | 'R' | 'G' | 'C', number>>;
type PixiSandboxPayment = { x?: number; change?: number; needs?: Required<PixiSandboxManaPool> };
/** The changes of a deck card, cleaned; one with a condition that cannot be read is dropped. */
export function pixiSandboxCostChanges(card: Record<string, unknown> | null | undefined): PixiSandboxCostChange[];
/** The generic mana `changes` add to a card cast from `zone` (negative: take from it). */
export function pixiSandboxCostChange(changes: PixiSandboxCostChange[], card: { colors?: string[]; typeLine?: string }, zone: string): number;
export function pixiSandboxManaCost(manaCost: string | null | undefined): PixiSandboxManaCost | null;
export function pixiSandboxCostText(cost: PixiSandboxManaCost, change?: number): string;
/** How much of each colour these costs need: what a payment keeps when it can. */
export function pixiSandboxManaNeeds(manaCosts: Array<string | null | undefined>): Required<PixiSandboxManaPool>;
/** Pays a cost from a pool; with something `missing`, the pool is left alone. `life`: the Phyrexian symbols without mana. */
export function pixiSandboxPay(pool: PixiSandboxManaPool, cost: PixiSandboxManaCost, options?: PixiSandboxPayment): { pool: PixiSandboxManaPool; paid: string; missing: string; life: string };
/** The largest X the pool can pay. */
export function pixiSandboxMaxX(pool: PixiSandboxManaPool, cost: PixiSandboxManaCost, options?: Omit<PixiSandboxPayment, 'x'>): number;

/**
 * What a card must be: every type (or Basic), one of the subtypes, a permanent card, none of
 * `notTypes` and `notSubtypes`, and one of the `any` filters ("a creature or land card"); a word
 * is one category (`any`, `permanent`, `land`, `creature`…).
 */
export type PixiSandboxCardFilter = {
    types?: string[];
    subtypes?: string[];
    basic?: boolean;
    permanent?: boolean;
    notTypes?: string[];
    notSubtypes?: string[];
    any?: PixiSandboxCardFilter[];
    manaValue?: { min?: number; max?: number };
    power?: { min?: number; max?: number };
    toughness?: { min?: number; max?: number };
} | string | null;

/** A one-click suggestion of a manual step, on the ability's own card or the player. */
export interface PixiSandboxHint {
    op: 'move' | 'counter' | 'tap' | 'untap' | 'token' | 'life' | 'draw' | 'mill';
    /** `move`: where the card goes. */
    to?: 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'libraryTop' | 'libraryBottom';
    count?: number;
    /** `counter`: its kind, `+1/+1` by default. */
    counter?: string;
    /** `life`: gained (positive) or lost (negative). */
    amount?: number;
    token?: string;
    power?: string | number;
    toughness?: string | number;
    colors?: string[];
    types?: string[];
    subtypes?: string[];
    text?: string;
    /** `draw`, `mill`, `life`: may be clicked again. */
    repeat?: boolean;
}

/**
 * One step of an ability, costs first. `who: opponent`, unknown ops and counts that are not
 * 1 to 60 become `manual`: a run pauses there until the player says Done, then goes on.
 *
 * - `reveal`: the top `count` cards, face up in the revealed zone.
 * - `choose`: `count` revealed cards that fit `filter` go `to` a zone; with `may`, none is a choice.
 *   With `filters`, one card per filter, as many as the player wants ("a card of each type").
 * - `pick`: the same among the cards of the zone `from`; or, with `act`, permanents picked on the
 *   battlefield are tapped, untapped or given `amount` counters where they are. `other`: not the card itself.
 *   Cards put in a library one by one read from the top down: the first one picked is the highest.
 * - `rest`: every card still revealed (that fits `filter`) goes `to` a zone, as it lies, or in the
 *   player's `order`, or a random one.
 * - `sort`: scry and surveil: the top `count` cards, each kept on top or sent `to` its other place.
 * - `shuffle`: the library.
 * - `moveAll`: every card of `from` that fits `filter` goes `to` a zone (discard the hand).
 * - `revealUntil`: from the top, up to the first card that fits `filter`; `rest` or `choose` then moves them.
 * - `exileTop` with `play`: the exiled cards are marked and offered to play this turn, or until the end of the next.
 * - `gainLife`, `loseLife`, `draw`: `count`, or `per`: that value of the cards the ability just picked.
 * - `addMana`: `mana` (`{B}{B}{B}`), or `count` times one of `options` (any color by default), chosen by the player.
 * - `counter`, `tap`, `untap`, `sacrifice`, `move`: the card itself; `loyalty`: its loyalty changes by `amount`.
 * - `later`: its `steps` are offered at the next upkeep.
 * - `token`: `count` tokens named `token`, with their stats when the card gives them.
 * - `entryDiscard` (an `entering` ability): discard a card that fits `filter`, or the permanent goes to the graveyard.
 * - `random`: `count` cards of `from` that fit `filter`, picked by chance, go `to` a zone.
 * - `castFree`: offers to cast the cards the ability just took, without paying (X is 0), at most `max`; they are exiled after.
 * - `hit`: damage (`by: 'damage'`) or life lost (`'life'`) by a player the sandbox does not have: one log line.
 * - `either`: one of its `options`; `ask: 'mode'` takes `min` to `max` of them, `'condition'` asks whether it is met (the first) or not (the second).
 * - `manual`: the clause's `text`, and `hints` done in one click.
 *
 * With `may`, a step that picks no card asks yes or no first; `skip` is how many of the next steps
 * go with it ("if you do") and are left out when the player declines.
 */
export interface PixiSandboxStep {
    op: 'tap' | 'sacrifice' | 'loseLife' | 'discard' | 'draw' | 'mill' | 'exileTop' | 'look' | 'reveal' | 'choose' | 'rest'
        | 'pick' | 'sort' | 'shuffle' | 'token' | 'search' | 'entryDiscard' | 'moveAll' | 'revealUntil' | 'gainLife'
        | 'addMana' | 'counter' | 'untap' | 'move' | 'loyalty' | 'later' | 'random' | 'castFree' | 'hit' | 'either' | 'manual';
    count?: number;
    who?: 'self' | 'target' | 'targetOpponent' | 'each' | 'opponent';
    /** The token's name, for `token`; its stats when the card defines it. */
    token?: string;
    power?: string | number;
    toughness?: string | number;
    colors?: string[];
    types?: string[];
    subtypes?: string[];
    /** A token's rules text, or a manual step's clause. */
    text?: string;
    /** What fits a search, a choice or an entry cost. */
    filter?: PixiSandboxCardFilter;
    /** Where a searched, chosen or remaining card goes (null on a search: the player says). */
    to?: 'hand' | 'battlefield' | 'libraryTop' | 'libraryBottom' | 'graveyard' | 'exile' | null;
    /** `choose`: one card for each of these. */
    filters?: PixiSandboxCardFilter[];
    /** `pick`, `moveAll`: the zone the cards come from. */
    from?: 'hand' | 'graveyard' | 'revealed' | 'battlefield' | 'exile' | 'sideboard';
    /** `pick`: what happens to permanents that stay on the battlefield. */
    act?: 'tap' | 'untap' | 'counter';
    other?: boolean;
    /** `pick` (and `sacrifice`, the card itself): the card's own word, on the buttons and in the log; without it, the destination. */
    verb?: 'destroy' | 'exile' | 'sacrifice' | 'return';
    /**
     * `pick` on the battlefield, aimed at any player's permanent: "An opponent's permanent" is the
     * first answer, one of the player's the second, and nothing is asked without a legal one. Send
     * `may: true` with it: an older table then lets the player choose none.
     */
    anyone?: boolean;
    /** `pick`: part of a cost; a card exiled to pay does not stay under the permanent. */
    cost?: boolean;
    /** `counter`: its kind, `+1/+1` by default. */
    counter?: string;
    /** `loyalty`: its change; `pick` with `act: 'counter'`: counters on each. */
    amount?: number;
    per?: 'manaValue' | 'power' | 'toughness';
    play?: 'turn' | 'nextTurn';
    mana?: string;
    /** `addMana`: the choices; `either`: the steps of each option. */
    options?: string[] | Array<{ text?: string; steps: PixiSandboxStep[] }>;
    /**
     * `either`: `mode` or `condition`. On a step with a `count`: the name of a number only the player
     * knows (`x`, or any other), asked before the step; steps with the same one share the answer, and
     * `x` is the X the card was cast with when the table knows it.
     */
    ask?: 'mode' | 'condition' | 'x' | (string & {});
    min?: number;
    max?: number;
    by?: 'damage' | 'life';
    /** `later`: when, and what. */
    when?: 'upkeep';
    steps?: PixiSandboxStep[];
    /** `rest`: the player's order, or a random one. */
    order?: 'player' | 'random';
    /** A step the player may decline. */
    may?: boolean;
    skip?: number;
    tapped?: boolean;
    shuffle?: boolean;
    hints?: PixiSandboxHint[];
}
/**
 * `upkeep` and `drawStep` are offered each new turn, `cast` for a spell that fits `filter`,
 * `arrives` for a permanent that fits it (`other`: not this one), `dies` and `leaves` when the card
 * leaves the battlefield. A trigger is offered in one click, never run by itself. The table does not
 * see the others happen, so they are on the card's menu only: `mainPhase`, `combat` and `endStep`
 * (their beginning), `attacks`, `damage`, `chapter` and `trigger` (any other event).
 */
export interface PixiSandboxAbility {
    when: 'resolve' | 'enters' | 'activated' | 'entering' | 'upkeep' | 'drawStep' | 'cast' | 'arrives' | 'dies' | 'leaves'
        | 'mainPhase' | 'combat' | 'endStep' | 'attacks' | 'damage' | 'chapter' | 'trigger';
    /** `chapter`: the Saga's chapters that do this. */
    chapters?: number[];
    /** Where the card must be for this ability, when that is not in play: it is on the menu there only. */
    zone?: 'hand' | 'graveyard' | 'exile' | 'stack';
    steps: PixiSandboxStep[];
    filter?: PixiSandboxCardFilter;
    other?: boolean;
}
export const PIXI_SANDBOX_STEP_OPS: readonly PixiSandboxStep['op'][];
export const PIXI_SANDBOX_SEARCH_DESTINATIONS: readonly string[];
export const PIXI_SANDBOX_CHOOSE_DESTINATIONS: readonly string[];
export const PIXI_SANDBOX_REST_DESTINATIONS: readonly string[];
export const PIXI_SANDBOX_CHOICE_OPS: readonly string[];
export const PIXI_SANDBOX_PICK_ZONES: readonly string[];
export const PIXI_SANDBOX_PICK_ACTS: readonly string[];
export const PIXI_SANDBOX_ALL_ZONES: readonly string[];
export const PIXI_SANDBOX_SORT_DESTINATIONS: readonly string[];
export const PIXI_SANDBOX_HINT_OPS: readonly PixiSandboxHint['op'][];
export const PIXI_SANDBOX_VERBS: readonly NonNullable<PixiSandboxStep['verb']>[];
/** The words of `verb` and `anyone`, in English (the table's default) and in French, for `sandboxLabels`. */
export const pixiSandboxVerbLabels: Readonly<Record<string, string>>;
export const pixiSandboxVerbLabelsFr: Readonly<Record<string, string>>;
export function pixiSandboxTokenName(step: Pick<PixiSandboxStep, 'token' | 'power' | 'toughness'>): string;
export const PIXI_SANDBOX_MAX_STEP_COUNT: number;
export function pixiSandboxAbilities(card: Record<string, unknown> | null | undefined): PixiSandboxAbility[];
export function pixiSandboxStepLabel(step: PixiSandboxStep, labels: Record<string, string>): string;
export function pixiSandboxAbilityLabel(ability: PixiSandboxAbility, labels: Record<string, string>): string;
/** Whether these cards can each take a filter of their own ("a card of each type"). */
export function pixiSandboxFillsFilters(filters: Array<Exclude<PixiSandboxCardFilter, string>>, typeLines: string[]): boolean;
export function pixiSandboxCardFilter(filter: PixiSandboxCardFilter | undefined): Exclude<PixiSandboxCardFilter, string>;
/** `card`: the card, for a filter with a number, or its type line. */
export function pixiSandboxSearchMatches(filter: Exclude<PixiSandboxCardFilter, string>, card: Record<string, unknown> | string | null | undefined): boolean;

/** Cards moving between zones off the battlefield (draw, mill, discard…), read from two scenes. */
export interface PixiZoneMove {
    type: 'move';
    playerId: string;
    from: string;
    to: string;
    count: number;
    /** The cards the viewer may see, in order; fewer than `count` when some stay hidden. */
    cards: { id: string; name: string; imageUrl: string }[];
    /** Two hidden zones lost cards in one step: which one each came from is a guess. */
    ambiguous: boolean;
}
export const PIXI_MOVE_ZONES: readonly string[];
export function zoneMoveEvents(previous: unknown, next: unknown): PixiZoneMove[];

/** A token the deck makes; one "Create" choice per distinct name, type and power/toughness. */
export interface PixiSandboxDeckToken {
    name: string;
    typeLine?: string;
    imageUrl?: string;
    power?: string | null;
    toughness?: string | null;
    /** The deck cards that make it. */
    makers?: string[];
}

export interface PixiSandboxDeck {
    name?: string;
    cards: PixiSandboxDeckCard[];
    tokens?: PixiSandboxDeckToken[];
    /** Mulligans that put no card on the bottom: 1 in Commander. */
    freeMulligans?: number;
    /** Your life total (20 when absent). */
    startingLife?: number;
    /** Passive opponents: seats that never act and take what the deck does. Absent: none, and no command for them. */
    opponents?: PixiSandboxOpponentSetting | null;
}

export interface PixiSandboxOpponentSetting {
    /** 0 to 3. */
    count: number;
    /** `startingLife` when absent. */
    life?: number;
    /** The cards of their deck, before the opening hand (60 when absent). */
    library?: number;
    /** Combat damage from one commander that kills; 0 or absent: no such rule. */
    commanderDamage?: number;
    /** `PixiSandboxTable` keeps the player's own number and life on this device, one per format. */
    format?: string;
}
export type PixiSandboxOpponentsEvent =
    | { verb: 'open'; panel: string }
    | { verb: 'close' }
    | { verb: 'setting'; count?: number; life?: number }
    | { verb: 'attack'; attacks: Array<{ id: string; foe: string; damage?: number }> }
    | { verb: 'change'; id: string; key: 'life' | 'poison' | 'library' | 'hand' | 'graveyard' | 'commander'; delta: number; card?: string }
    | { verb: 'act'; id: string; act: 'damage' | 'mill' | 'draw' | 'discard'; count: number };
export const PIXI_SANDBOX_MAX_OPPONENTS: number;
/** The setting, checked; null when the host asked for none. */
export function pixiSandboxOpponentSetting(given: unknown, startingLife?: number): Required<Omit<PixiSandboxOpponentSetting, 'format'>> | null;
export function loadPixiSandboxOpponents(given: PixiSandboxOpponentSetting | null | undefined): PixiSandboxOpponentSetting | null | undefined;
export function savePixiSandboxOpponents(format: string | undefined, setting: Partial<PixiSandboxOpponentSetting> | null): void;

export type PixiSandboxGameLabels = typeof defaultPixiSandboxGameLabels;
export type PixiSandboxGameState = Record<string, unknown> & {
    name: string;
    /** The cards whose place in the library the player learned; a shuffle forgets them. */
    seen: string[];
    zones: Record<'library' | 'hand' | 'battlefield' | 'stack' | 'graveyard' | 'exile' | 'command' | 'sideboard' | 'revealed' | 'free', string[]>;
    kept: boolean;
    turn: number;
    life: number;
    log: string[];
};
export type PixiSandboxGameEvent =
    | { kind: 'action'; actionId: string }
    | { kind: 'card-action'; actionId: string; cardId: string }
    | { kind: 'card-double-click'; cardId: string }
    /** A dragged card: `to` is one of its `drops`; `x` and `y` place it in the free area. */
    | { kind: 'card-drop'; cardId: string; to: string; x?: number; y?: number }
    | { kind: 'zone-action'; actionId: string; count?: number }
    | ({ kind: 'opponents' } & PixiSandboxOpponentsEvent);

export const PIXI_SANDBOX_OPENING_HAND: number;
export const PIXI_SANDBOX_STARTING_LIFE: number;
export const PIXI_SANDBOX_MAX_CARDS: number;
export const PIXI_SANDBOX_MAX_TOKEN_CHOICES: number;
export const defaultPixiSandboxGameLabels: Readonly<Record<string, string>>;
export function resolvePixiSandboxGameLabels(labels?: Record<string, unknown> | null): PixiSandboxGameLabels;
export function pixiSandboxTokenChoices(tokens: PixiSandboxDeckToken[] | null | undefined): Array<Required<Omit<PixiSandboxDeckToken, 'makers'>> & { makers: string[] }>;
export function createPixiSandboxGame(deck: PixiSandboxDeck, seed?: number, labels?: PixiSandboxGameLabels): PixiSandboxGameState;
export function pixiSandboxGameReduce(state: PixiSandboxGameState, action: Record<string, unknown>, labels?: PixiSandboxGameLabels): PixiSandboxGameState;
export function pixiSandboxGameScene(state: PixiSandboxGameState, labels?: PixiSandboxGameLabels): Record<string, unknown>;
export function pixiSandboxGameAction(state: PixiSandboxGameState, event: PixiSandboxGameEvent, seed?: () => number): Record<string, unknown> | null;
export function pixiSandboxGameActions(state: PixiSandboxGameState, labels?: PixiSandboxGameLabels): PixiSandboxBar['actions'];
export function pixiSandboxGameOffers(state: PixiSandboxGameState, labels?: PixiSandboxGameLabels): PixiSandboxBar['offers'];
export function pixiSandboxGamePlayerMenu(state: PixiSandboxGameState, labels?: PixiSandboxGameLabels): PixiSandboxItem[];
export function pixiSandboxGameCardMenu(state: PixiSandboxGameState, card: Record<string, unknown>, zone: string, labels?: PixiSandboxGameLabels): PixiSandboxItem[];
/** A zone's operations (`zone:<from>:<to>`); a `counted` one takes the player's number. */
export function pixiSandboxGameZoneMenu(state: PixiSandboxGameState, zone: string, labels?: PixiSandboxGameLabels): Array<PixiSandboxItem & { counted?: boolean; shows?: 'top' | 'all' }>;
/** Where a card may be dragged from its zone, read from its menu. */
export function pixiSandboxGameCardDrops(state: PixiSandboxGameState, card: Record<string, unknown>, zone: string, labels?: PixiSandboxGameLabels): Array<{ id: string; label: string; target?: string }>;
export function pixiSandboxZoneOf(state: PixiSandboxGameState, id: string): string | null;
export function pixiSandboxRow(card: { typeLine?: string; name?: string; token?: boolean }): 'land' | 'creature' | 'other';
export function pixiSandboxIsSpell(typeLine: string): boolean;
/** The N of a card's own "Dredge N" in its rules text; 0 without it. */
export function pixiSandboxDredge(oracleText: string | null | undefined): number;
export function pixiSandboxAttaches(typeLine: string): boolean;
/** What a deck card taps for: its `mana` options, else its basic land types' colours. */
export function pixiSandboxManaOptions(card: Record<string, unknown> | null | undefined): string[];

/**
 * The table in sandbox mode, ready to use: a one-player playtest with no engine
 * and no rule. Give it a deck; it shuffles, deals, mulligans, draws, moves cards
 * between zones, taps, counts counters, makes the deck's tokens and restarts.
 * Emits `change` with the new state.
 */
export const PixiSandboxTable: DefineComponent<{
    deck: PixiSandboxDeck;
    labels?: PixiLabelOverrides;
    sandboxLabels?: Partial<PixiSandboxGameLabels>;
    seed?: number | null;
    brandName?: string;
    brandLogoUrl?: string;
    showDiagnostics?: boolean;
}>;

export * from './shared/PixiReplayV2Element.mjs';

export interface PixiPortraitBand { y0: number; y1: number }
/** The 9:16 frame the portrait table is designed on: 1080x1920. */
export const PIXI_PORTRAIT_FRAME: Readonly<{ width: number; height: number }>;
/** Portrait bands in frame pixels: scorebug, opponent, focus, local, shortsUi. */
export const PIXI_PORTRAIT_BANDS: Readonly<Record<'scorebug' | 'opponent' | 'focus' | 'local' | 'lowerThird' | 'shortsUi', PixiPortraitBand>>;
/** Frame margins; no text in the right one (the Shorts buttons). */
export const PIXI_PORTRAIT_MARGINS: Readonly<{ left: number; right: number }>;
/** Whether a table host gets the portrait layout. */
export function pixiPortraitTable(options?: { width?: number; height?: number; format?: string | null }): boolean;
/** Portrait spectator layout: the bands for a duel, a 2x2 grid for three or four players. */
export function pixiPortraitLayout(options: { width: number; height: number; players?: Array<{ id: string; local?: boolean }> }): Record<string, unknown>;

// ------------------------------------------------------------------ sound

export type MusicLayer = 'calm' | 'tension' | 'climax';
export type AmbientLayer = 'silent' | MusicLayer;
export type MusicThemeId = 'arena' | 'sylvan' | 'artifice' | 'savanna' | 'crypt' | 'dragonfire' | 'tides' | 'goblin' | 'celestial';
/** Auto: from the decks; shuffle: one theme per game; or one theme. */
export type MusicThemeChoice = 'auto' | 'shuffle' | MusicThemeId;
export type MatchCue =
    | 'cast' | 'land' | 'arrival' | 'attack' | 'block' | 'damage' | 'death' | 'removal' | 'lifeGain'
    | 'ability' | 'trigger' | 'counter' | 'draw' | 'mill' | 'shuffle' | 'phase' | 'turn' | 'finish';
export type BroadcastSound = 'highlight' | 'lineCut' | 'lethal' | 'bigCast' | 'elimination' | 'victory';

export type PixiSoundSettings = { enabled: boolean; volume: number; chimes: boolean; music: number; effects: number; voice: number; theme: MusicThemeChoice };
/** A card as decklists give it; only these fields are read for the theme. */
export type MusicThemeCard = { typeLine?: unknown; manaCost?: unknown; quantity?: unknown; isToken?: unknown; isGamePiece?: unknown };

/**
 * The table's one field for a whole number: typed, or a step up and down;
 * neither end needs to be known. Emits `update:modelValue`, and `confirm` with
 * the number when `action` or Enter sends it.
 */
export const PixiNumberField: DefineComponent<{
    modelValue: number | string;
    labels: Record<string, unknown>;
    label?: string;
    minimum?: number | null;
    maximum?: number | null;
    /** A button for each end that is known. */
    shortcuts?: boolean;
    /** Brings a number typed past an end back to it; otherwise it stays, with the reason. */
    clamp?: boolean;
    /** The sending button's text, `{count}` standing for the number. */
    action?: string;
    /** Why the host refused the number. */
    error?: string;
    busy?: boolean;
    focused?: boolean;
}>;

/**
 * `scene.tableChoice`: objects the player chooses by clicking them where they
 * are (`targetable` cards; `selectionOrder` for those chosen). The table emits
 * `table-choice` with `{ id }`: `undo`, `confirm`, `cancel` or one of `actions`.
 */
export type PixiTableChoice = {
    /** Names the question: a new one opens the pile it is about, and closes it after. */
    step: string;
    prompt: string;
    detail?: string;
    chosen: number;
    minimum: number;
    maximum: number;
    /** The chosen set can be confirmed as it is. */
    complete: boolean;
    cancel?: boolean;
    /** Asked for or not whatever the count; by default, all but a choice of exactly one ask for it. */
    confirm?: boolean;
    actions?: Array<{ id: string; label: string; disabled?: boolean }>;
};
export type PixiTableChoiceBarView = Required<Omit<PixiTableChoice, 'actions'>> & {
    actions: Array<{ id: string; label: string; disabled: boolean }>;
    undo: boolean;
};
export const PixiTableChoiceBar: DefineComponent<{
    bar: PixiTableChoiceBarView;
    labels: Record<string, string>;
    manaSymbolBaseUrl?: string;
    piles?: Array<{ playerId: string; zone: string; label: string }>;
}>;
/** A set chosen in any order among the sets offered: what may still join it, and the options it completes. */
export function pixiSetChoice(options?: string[][], chosen?: string[]): { complete: number[]; legal: string[]; maximum: number; minimum: number };
export function pixiManaTextParts(text?: string, baseUrl?: string): Array<{ text: string; url?: string }>;
/** What the engine asks of a set of cards as a whole, with the question (`setConstraints`). */
export type PixiSetConstraint = { kind: string; property?: string; value?: number; values?: Record<string, unknown>; onlyBetweenCards?: boolean };
/** Mana being shared between types, one number at a time (`numberChoice.manaDistribution`). */
export type PixiManaDistribution = { amount: number; chosen: string[]; symbol: string; types: string[] };
export type PixiCardSelectionStatus = { complete: boolean; totals: Array<{ atLeast: boolean; property: string; total: number; value: number }> };
/** Whether the cards chosen answer `resolutionCardChoice`, and the totals it asks for; the engine still checks the answer. */
export function pixiCardSelectionStatus(choice: { minimum?: number; maximum?: number; setConstraints?: PixiSetConstraint[] } | null | undefined, chosen?: string[]): PixiCardSelectionStatus;
export function pixiCardSelectionTotals(status: PixiCardSelectionStatus | null | undefined, labels: Record<string, string>): string;
export function pixiManaDistributionText(distribution: PixiManaDistribution | null | undefined, labels: Record<string, string>): string;
export function pixiTableChoiceOnOwnSide(scene: unknown): boolean;
export function pixiTableChoiceBar(scene: unknown): PixiTableChoiceBarView | null;
export function pixiTableChoiceCount(bar: PixiTableChoiceBarView | null, labels: Record<string, string>): string;
export function pixiTableChoicePiles(scene: unknown): Array<{ count: number; local: boolean; playerId: string; playerName: string; zone: string }>;
export function pixiTableChoiceOnlyInPiles(scene: unknown): boolean;

/** The `sound` prop of PixiGame and PixiBroadcastStage (see PixiMatchSound.vue). */
export type PixiTableSound = {
    settings?: Partial<PixiSoundSettings> | null;
    /** The host's settled music layer; without it, the scene's. */
    layer?: AmbientLayer | null;
    /** The director's tension (0–1); the broadcast stage fills it from its own cues. */
    tension?: number | null;
    /** One effect cue per new id. */
    signal?: { id: number; cue: MatchCue; amount?: number } | null;
    /** One director stinger per new id; the broadcast stage fills it from its own cues. */
    stinger?: { id: number; sound: BroadcastSound } | null;
    /** Decklists for the automatic theme; without them, the cards the scene shows. */
    decks?: MusicThemeCard[][] | null;
    gameKey?: string;
    resetKey?: string;
};
export type PixiSoundState = { running: boolean; needsGesture: boolean; error: string; theme: MusicThemeId };

export const PixiMatchSound: DefineComponent<PixiTableSound & { scene?: Record<string, unknown> | null }>;

export type SoundGraph = {
    context: AudioContext;
    master: GainNode;
    music: GainNode;
    effects: GainNode;
    voice: GainNode;
    duck: GainNode;
    limiter: DynamicsCompressorNode;
};
export type MixVolumes = { enabled: boolean; volume: number; music: number; effects: number; voice?: number };
export const BROADCAST_SOUNDS: readonly BroadcastSound[];
export const MUSIC_HEADROOM: number;
export const DUCK_LEVEL: number;
export const DUCK_SECONDS: number;
export const STINGER_CUES: ReadonlySet<MatchCue>;
export const STINGER_SECONDS: Readonly<Record<BroadcastSound, number>>;
export function createSoundGraph(context: AudioContext): SoundGraph;
/** The live graph of the page (the video recorder taps its limiter), or null. */
export function currentSoundGraph(): SoundGraph | null;
export function applyVolumes(graph: SoundGraph, volumes: MixVolumes): void;
export function duckMusic(graph: SoundGraph, seconds?: number): void;
export function disposeSoundGraph(graph: SoundGraph): void;
export function playCue(graph: SoundGraph, cue: MatchCue, amount?: number): AudioScheduledSourceNode[];
export function playStinger(graph: SoundGraph, sound: BroadcastSound): AudioScheduledSourceNode[];

export type MusicTheme = {
    id: MusicThemeId;
    name: string;
    evokes: string;
    tempo: number;
    stepsPerBar: number;
    swing: number;
    tonic: number;
    mode: readonly number[];
    [key: string]: unknown;
};
export const MUSIC_THEMES: Readonly<Record<MusicThemeId, MusicTheme>>;
export const MUSIC_THEME_IDS: readonly MusicThemeId[];
export const DEFAULT_MUSIC_THEME: MusicTheme;
export function isMusicThemeId(value: unknown): value is MusicThemeId;
export function autoMusicTheme(decks: ReadonlyArray<readonly MusicThemeCard[]>): MusicThemeId;
export function resolveMusicTheme(choice: MusicThemeChoice, auto: MusicThemeId, gameKey: string): MusicThemeId;

export const DEFAULT_SOUND_SETTINGS: Readonly<PixiSoundSettings>;
export function normalizeSoundSettings(settings?: Partial<PixiSoundSettings> | null): PixiSoundSettings;

/** Engine views as the cue rules read them (`sessionId`, `revision`, `state`). */
export type AudibleView = { sessionId: string; revision: number; state?: Record<string, any> | null; [key: string]: unknown };
export function matchCue(previous: AudibleView | null | undefined, next: AudibleView): MatchCue | null;
export function cueAmount(cue: string | null, previous: AudibleView | null | undefined, next: AudibleView | null | undefined, sequence?: number): number;
export function ambientLayer(view: AudibleView | null | undefined): AmbientLayer;
export function musicLayer(heuristic: AmbientLayer, tension: number | null | undefined): AmbientLayer;
export function tensionLayer(level: number): AmbientLayer;
export function phaseForStep(step?: string): string | undefined;
export function sceneLayer(scene: Record<string, unknown> | null | undefined): AmbientLayer;

/** What players choose, in words (helpers/PixiGameChoices.mjs). */
export type PixiChosenValue = { decisionId: string; value: string };
export type PixiTargetRef = { id: string; kind: 'card' | 'player' | 'stack' };
export type PixiChoiceNarrator = {
    observe(event: Record<string, any>): void;
    sentence(event: Record<string, any>): string | null;
    castDetails(event: Record<string, any>, later?: readonly Record<string, any>[]): string;
    modesSentence(event: Record<string, any>): string | null;
};
export function pixiChosenValues(instance: Record<string, any> | null | undefined, chosenValues?: Record<string, any> | null): PixiChosenValue[];
export function pixiChoiceValueText(choice: PixiChosenValue | string, options?: { labels?: unknown; playerName?: (id: string) => string }): string;
export function pixiCardChoiceText(card: Record<string, any> | null | undefined, options?: { labels?: unknown; playerName?: (id: string) => string }): string;
export function pixiModeTexts(oracleText?: string | null): string[];
export function pixiTargetRefs(targets: unknown): PixiTargetRef[];
export function pixiChoiceNarrator(options?: {
    cardNames?: Map<string, string>;
    cardText?: (cardName: string) => string;
    labels?: unknown;
    localPlayerId?: string | null;
    omniscient?: boolean;
    playerNames?: Map<string, string>;
}): PixiChoiceNarrator;
export function pixiIsChoiceEvent(event: Record<string, any> | null | undefined): boolean;
export function pixiFreshEvents(previous: unknown, next: unknown): Record<string, any>[];
export function pixiSceneChoices(previous: unknown, next: unknown, options?: { labels?: unknown }): {
    playerId: string | null; cardName: string; imageUrl: string; kind: string; sequence: number; stackId: string | null; text: string;
}[];
