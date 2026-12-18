// Which sound an engine change calls for: effect cues from engine events,
// the music layer of a Pixi scene, and the director's audio cues (contract 4).
import { BROADCAST_SOUNDS } from './audioEngine.mjs';
import { CLIMAX_LIFE, TENSION_LIFE } from './matchAudio.mjs';

/** Engine event kinds and the cue each one plays. */
export const EVENT_CUES = {
    spellCast: 'cast', landPlayed: 'land', attackersDeclared: 'attack', attackerDeclared: 'attack', blockersDeclared: 'block', blockerDeclared: 'block',
    damageDealt: 'damage', creatureDied: 'death', permanentDied: 'death', permanentDestroyed: 'removal', permanentExiled: 'removal', lifeGained: 'lifeGain',
    cardMovedToBattlefield: 'arrival', permanentEnteredBattlefield: 'arrival',
    activatedAbilityPutOnStack: 'ability', triggeredAbilityPutOnStack: 'trigger', reflexiveTriggeredAbilityPutOnStack: 'trigger',
    spellCountered: 'counter', stackObjectCountered: 'counter', cardDrawn: 'draw', cardsMilled: 'mill', cardMilled: 'mill', libraryShuffled: 'shuffle',
    zoneShuffled: 'shuffle', graveyardShuffledIntoLibrary: 'shuffle', handAndGraveyardShuffledIntoLibrary: 'shuffle',
};

/** When several cues compete, the most important plays. */
export const CUE_IMPORTANCE = { finish: 10, damage: 8, removal: 7, death: 7, counter: 7, attack: 6, block: 6, lifeGain: 6, land: 5, cast: 5, arrival: 5, ability: 4, trigger: 4, draw: 3, mill: 3, shuffle: 3, turn: 2, phase: 1 };

const STEP_PHASES = {
    untap: 'beginning', upkeep: 'beginning', draw: 'beginning', precombatMain: 'precombatMain', main1: 'precombatMain',
    beginCombat: 'combat', beginningOfCombat: 'combat', declareAttackers: 'combat', declareBlockers: 'combat', firstStrikeDamage: 'combat',
    combatDamage: 'combat', endCombat: 'combat', endOfCombat: 'combat', postcombatMain: 'postcombatMain', main2: 'postcombatMain',
    end: 'ending', endStep: 'ending', cleanup: 'ending',
};

/** The phase of an engine step. */
export function phaseForStep(step) {
    return STEP_PHASES[step ?? ''];
}

const lifeOf = (state, id) => state?.players?.find(player => player.id === id)?.life;

/** The cue between two engine views of one game (null when nothing audible changed). */
export function matchCue(previous, next) {
    if (!previous || !next || previous.sessionId !== next.sessionId || next.revision <= previous.revision) return null;
    if (next.state?.outcome?.winner && !previous.state?.outcome?.winner) return 'finish';
    const players = next.state?.players ?? [];
    const changed = sign => players.some(player => {
        const prior = lifeOf(previous.state, player.id);
        return typeof player.life === 'number' && typeof prior === 'number' && Math.sign(player.life - prior) === sign;
    });
    if (changed(-1)) return 'damage';
    const priorSequence = Math.max(0, ...(previous.state?.events ?? []).map(event => Number(event.sequence ?? 0)));
    const cues = (next.state?.events ?? []).filter(event => Number(event.sequence ?? 0) > priorSequence)
        .map(event => EVENT_CUES[String(event.kind)]).filter(Boolean);
    if (cues.length) return cues.sort((a, b) => CUE_IMPORTANCE[b] - CUE_IMPORTANCE[a])[0];
    if (changed(1)) return 'lifeGain';
    const action = next.state?.events?.length ? '' : next.selectedAction?.kind ?? '';
    if (/attack/i.test(action)) return 'attack';
    if (/block/i.test(action)) return 'block';
    if (/playLand/i.test(action)) return 'land';
    if (/activate/i.test(action)) return 'ability';
    if (/cast/i.test(action)) return 'cast';
    if (next.state?.turnNumber !== previous.state?.turnNumber) return 'turn';
    // Only real phase changes, not individual steps or priority passes.
    const phase = state => state?.phase ?? phaseForStep(state?.step);
    if (phase(previous.state) && phase(next.state) && phase(previous.state) !== phase(next.state)) return 'phase';
    return null;
}

/**
 * The music layer of a Pixi scene, for hosts that give none: silent once
 * the game is over, climax at CLIMAX_LIFE or attacking at TENSION_LIFE,
 * tension at TENSION_LIFE, in combat or with two objects on the stack.
 */
export function sceneLayer(scene) {
    if (!scene) return 'silent';
    if (scene.outcome) return 'silent';
    const lives = (scene.players ?? []).map(player => Number(player?.life)).filter(Number.isFinite);
    if (!lives.length) return 'silent';
    const lowest = Math.min(...lives);
    const attacking = (scene.combat?.length ?? 0) > 0;
    if (lowest <= CLIMAX_LIFE || (attacking && lowest <= TENSION_LIFE)) return 'climax';
    if (lowest <= TENSION_LIFE || attacking || (scene.stack?.length ?? 0) >= 2) return 'tension';
    return 'calm';
}

/** The cards a scene shows (any object with a type line), for the music theme when the host gives no decklists. */
export function sceneThemeCards(scene) {
    const cards = [];
    const seen = new Set();
    const walk = (value, depth) => {
        if (!value || typeof value !== 'object' || depth > 6 || seen.has(value)) return;
        seen.add(value);
        if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return; }
        if (typeof value.typeLine === 'string' && value.typeLine) {
            cards.push({ typeLine: value.typeLine, manaCost: value.manaCost ?? value.raw?.manaCost ?? '', isToken: value.raw?.isToken ?? value.isToken });
            return;
        }
        for (const key of ['players', 'zones', 'battlefield', 'hand', 'graveyard', 'exile', 'cards', 'creatures', 'lands', 'other', 'stack']) walk(value[key], depth + 1);
    };
    walk(scene, 0);
    return cards;
}

/** Reads one director cue for the audio: `tension` (0–1) or a `sound` stinger; null for anything else. */
export function broadcastAudioCue(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.kind === 'tension') {
        const level = Number(payload.level);
        return Number.isFinite(level) ? { kind: 'tension', level: Math.min(1, Math.max(0, level)) } : null;
    }
    if (payload.kind === 'sound' && BROADCAST_SOUNDS.includes(payload.cue)) return { kind: 'sound', cue: payload.cue };
    return null;
}
