import { defaultPixiLabels } from '../PixiLabels.mjs';

/**
 * Read-only accessors over a Pixi scene (the object the table receives:
 * `players[]` with `battlefield`, `hand`, `zones`, `life`; `stack`, `combat`,
 * `turn`, `outcome`). The director only reads what the host sent; it never
 * derives rules values (power and toughness are the engine's current stats).
 */

export const players = scene => (Array.isArray(scene?.players) ? scene.players : []);

export function playerById(scene, id) {
    return players(scene).find(player => player.id === id) ?? null;
}

export function playerName(scene, id) {
    return playerById(scene, id)?.name ?? String(id ?? '');
}

export function isEliminated(player) {
    if (!player) return false;
    if (player.hasLost || player.raw?.hasLost) return true;
    const life = Number(player.life);
    return Number.isFinite(life) && life <= 0;
}

export const alivePlayers = scene => players(scene).filter(player => !isEliminated(player));

/**
 * Whether the game is over, and who won: the host's `outcome` first; else,
 * at a table of two or more, one player left standing (the others lost or
 * are at 0 life). `winnerId` is null for a draw (nobody left).
 */
export function gameOverState(scene) {
    if (scene?.outcome) return { final: true, winnerId: scene.outcome.winnerId ?? null };
    const list = players(scene);
    if (list.length < 2) return { final: false, winnerId: null };
    const alive = list.filter(player => !isEliminated(player));
    if (alive.length === 1) return { final: true, winnerId: alive[0].id };
    if (alive.length === 0) return { final: true, winnerId: null };
    return { final: false, winnerId: null };
}

export function typeLine(card) {
    return String(card?.typeLine || card?.raw?.typeLine || '');
}

// The host's battlefield kind (land, creature, other) answers without parsing the type line.
const BOARD_KINDS = new Set(['creature', 'land', 'other']);

export function isCreature(card) {
    if (BOARD_KINDS.has(card?.kind)) return card.kind === 'creature';
    return /\bcreature\b/iu.test(typeLine(card));
}

export function isLand(card) {
    if (BOARD_KINDS.has(card?.kind)) return card.kind === 'land';
    return /\bland\b/iu.test(typeLine(card)) && !/\bcreature\b/iu.test(typeLine(card));
}

export function isPermanentCard(card) {
    return /\b(creature|artifact|enchantment|planeswalker|land|battle)\b/iu.test(typeLine(card));
}

export function isTapped(card) {
    return Boolean(card?.tapped ?? card?.raw?.state?.tapped ?? card?.state?.tapped);
}

const numeric = value => (value === null || value === undefined || value === '' ? null : Number(value));

/** The engine's current power/toughness (printed values only as a fallback). */
export function cardStats(card) {
    const raw = card?.raw ?? {};
    const power = numeric(card?.currentPower ?? raw.currentPower ?? card?.power ?? raw.power);
    const toughness = numeric(card?.currentToughness ?? raw.currentToughness ?? card?.toughness ?? raw.toughness);
    return {
        power: Number.isFinite(power) ? power : 0,
        toughness: Number.isFinite(toughness) ? toughness : 0,
    };
}

export function cardName(card) {
    return String(card?.name ?? card?.raw?.name ?? '');
}

export function cardImage(card) {
    return String(card?.imageUrl || card?.raw?.imageUrl || '');
}

export function oracleText(card) {
    return String(card?.oracleText ?? card?.raw?.oracleText ?? '');
}

export const battlefield = player => (Array.isArray(player?.battlefield) ? player.battlefield : []);
export const creatures = player => battlefield(player).filter(isCreature);
export const lands = player => battlefield(player).filter(isLand);

export function zone(player, id) {
    const zones = player?.zones;
    if (Array.isArray(zones)) return zones.find(entry => entry?.id === id) ?? null;
    return zones?.[id] ?? null;
}

export const zoneCards = (player, id) => {
    const value = zone(player, id);
    return Array.isArray(value?.cards) ? value.cards : [];
};

export function handCards(player) {
    return Array.isArray(player?.hand) ? player.hand : [];
}

export function visibleHand(player) {
    return handCards(player).filter(card => card && !card.faceDown);
}

export function handCount(player) {
    const count = Number(player?.handCount ?? handCards(player).length);
    return Number.isFinite(count) ? count : 0;
}

export function boardPower(player) {
    return creatures(player).reduce((sum, card) => sum + Math.max(0, cardStats(card).power), 0);
}

export function untappedBlockers(player, excludeIds = new Set()) {
    return creatures(player).filter(card => !isTapped(card) && !excludeIds.has(card.id));
}

export function turnNumber(scene) {
    const value = Number(scene?.turn?.number);
    return Number.isFinite(value) ? value : 0;
}

export function activePlayerId(scene) {
    return players(scene).find(player => player.active)?.id ?? null;
}

export function stackItems(scene) {
    return Array.isArray(scene?.stack) ? scene.stack.filter(Boolean) : [];
}

export function stackController(item) {
    return item?.controllerId ?? item?.controllerKey ?? item?.raw?.controllerKey ?? item?.raw?.controller ??
        item?.card?.controller ?? null;
}

export function stackCardName(item) {
    return String(item?.card?.name ?? item?.raw?.card?.name ?? item?.name ?? '');
}

export function stackIsSpell(item) {
    const type = String(item?.type ?? item?.raw?.type ?? '').toLowerCase();
    return type === 'spell' || type === 'instant' || type === 'sorcery';
}

export function stackTargetIds(item) {
    const targets = item?.targets ?? item?.raw?.targets ?? item?.targetIds ?? [];
    return (Array.isArray(targets) ? targets : [])
        .map(target => (typeof target === 'string' ? target : target?.cardId ?? target?.playerId ?? target?.id))
        .filter(Boolean);
}

export function stackOracle(item) {
    return String(item?.card?.oracleText ?? item?.raw?.rulesText ?? item?.rulesText ?? item?.card?.raw?.oracleText ?? '');
}

/** Card name key: case, curly quotes and the back face of a split name do not matter. */
export function nameKey(name) {
    return String(name ?? '')
        .split('//')[0]
        .replace(/[’‘`]/gu, '\'')
        .trim()
        .toLowerCase();
}

export function startingLife(scene) {
    const values = players(scene).map(player => Number(player.startingLife)).filter(value => value > 0);
    return values.length ? Math.max(...values) : 20;
}

const resolvedLabels = new WeakMap();
let defaultBroadcastLabels = null;

function withFormat(resolved) {
    const locale = resolved.locale || 'fr';
    return Object.assign(resolved, { format: (template, values) => formatText(template, values, locale) });
}

/**
 * Labels of the broadcast group: host overrides (whole labels or the group)
 * over the defaults, plus `format(template, values)` in the labels' locale.
 */
export function broadcastLabels(labels) {
    const group = labels?.broadcast ?? labels ?? null;
    if (!group || typeof group !== 'object') {
        defaultBroadcastLabels ??= withFormat({ ...defaultPixiLabels.broadcast });
        return defaultBroadcastLabels;
    }
    const cached = resolvedLabels.get(group);
    if (cached) return cached;
    const resolved = {};
    for (const [key, fallback] of Object.entries(defaultPixiLabels.broadcast)) {
        resolved[key] = typeof group[key] === 'string' ? group[key] : fallback;
    }
    withFormat(resolved);
    resolvedLabels.set(group, resolved);
    return resolved;
}

const pluralRules = new Map();

/** Plural category of a count in a locale ('one', 'other'...); French counts 0 and 1 as singular. */
export function pluralCategory(count, locale = 'fr') {
    let rules = pluralRules.get(locale);
    if (!rules) {
        try {
            rules = new Intl.PluralRules(locale);
        } catch {
            rules = new Intl.PluralRules('fr');
        }
        pluralRules.set(locale, rules);
    }
    return rules.select(Number(count));
}

/** French elision: "d’" before a vowel, "de " otherwise (a mute h is not guessed). */
export function frenchDe(word) {
    return /^[aeiouyàâäéèêëîïôöùûüœæ]/iu.test(String(word ?? '').trim()) ? 'd’' : 'de ';
}

/**
 * Fills a template. Besides `{key}`, two forms keep captions grammatical:
 * - `{key|one|other}`: the word matching the count in `key`, by the locale's
 *   plural rules ("{count} {count|créature|créatures}");
 * - `{de:key}`: French "de X", or "d’X" before a vowel ("la main {de:player}").
 */
export function formatText(template, values = {}, locale = 'fr') {
    const has = key => values[key] !== undefined && values[key] !== null;
    return String(template ?? '')
        .replace(/\{(\w+)\|([^|{}]*)\|([^{}]*)\}/gu, (match, key, one, other) => {
            if (!has(key)) return match;
            return pluralCategory(values[key], locale) === 'one' ? one : other;
        })
        .replace(/\{de:(\w+)\}/gu, (match, key) => (has(key) ? `${frenchDe(values[key])}${values[key]}` : match))
        .replace(/\{(\w+)\}/gu, (match, key) => (has(key) ? String(values[key]) : match));
}

/** "A", "A and B", "A, B and C"; repeated names become "Human ×2". */
export function listNames(names, andWord = 'and') {
    const counts = new Map();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    const items = [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name));
    if (items.length <= 1) return items[0] ?? '';
    return `${items.slice(0, -1).join(', ')} ${andWord} ${items.at(-1)}`;
}

export const clamp01 = value => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

export const percent = value => Math.round(clamp01(value) * 100);
