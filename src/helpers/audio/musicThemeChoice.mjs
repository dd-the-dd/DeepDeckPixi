// Which music theme fits the decks on the table: read from their cards'
// mana costs and type lines (colours, creature types, artifacts).
import { MUSIC_THEME_IDS } from './musicThemes.mjs';
/**
 * Each theme's colours and creature types. A creature type counts three
 * times as much as a colour: green elves are Sylvan, green cats Savanna.
 */
export const THEME_SIGNALS = {
    sylvan: { colors: { G: 1 }, tribes: ['elf', 'dryad', 'treefolk', 'druid', 'faerie', 'centaur', 'fungus', 'squirrel', 'satyr', 'nymph'] },
    artifice: { colors: { U: 0.3 }, tribes: ['construct', 'thopter', 'golem', 'servo', 'myr', 'robot', 'artificer', 'gnome', 'phyrexian', 'equipment', 'vehicle'], artifacts: 1.6 },
    savanna: { colors: { W: 0.4, G: 0.4 }, tribes: ['cat', 'rhino', 'elephant', 'hyena', 'antelope', 'boar', 'dog', 'wolf', 'hound'] },
    crypt: { colors: { B: 1 }, tribes: ['zombie', 'skeleton', 'vampire', 'horror', 'rat', 'shade', 'wraith', 'specter', 'lich', 'frog', 'ooze', 'demon', 'nightmare', 'bat'] },
    dragonfire: { colors: { R: 0.6 }, tribes: ['dragon', 'phoenix', 'elemental', 'giant', 'hellion', 'salamander', 'wurm', 'drake', 'dinosaur', 'minotaur'] },
    tides: { colors: { U: 0.8 }, tribes: ['merfolk', 'siren', 'kraken', 'leviathan', 'octopus', 'serpent', 'fish', 'crab', 'whale', 'jellyfish', 'turtle', 'eldrazi', 'sphinx', 'illusion'] },
    goblin: { colors: { R: 0.6 }, tribes: ['goblin', 'kobold', 'devil', 'gremlin', 'ork', 'orc', 'imp', 'monkey', 'ape'] },
    celestial: { colors: { W: 1 }, tribes: ['angel', 'cleric', 'soldier', 'knight', 'pegasus', 'unicorn', 'archon', 'avatar'] },
};
/** Below this score, nothing stands out: the Arena theme plays. */
export const THEME_MIN_SCORE = 0.25;
const TRIBE_WEIGHT = 3;
/** Colour shares (of coloured mana symbols), creature types and artifact share over every card, by copies. */
export function deckProfile(cards) {
    const colors = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    const tribes = new Map();
    let creatures = 0;
    let artifacts = 0;
    let spells = 0;
    let symbols = 0;
    for (const card of cards) {
        if (card.isToken === true || card.isGamePiece === true)
            continue;
        const copies = Math.max(1, Number(card.quantity) || 1);
        const typeLine = typeof card.typeLine === 'string' ? card.typeLine : '';
        const [types = '', subtypes = ''] = typeLine.split(/\s+[—-]\s+/u);
        if (/\bLand\b/u.test(types))
            continue;
        spells += copies;
        for (const symbol of String(card.manaCost ?? '').toUpperCase().match(/\{[^}]+\}/gu) ?? []) {
            for (const color of ['W', 'U', 'B', 'R', 'G'])
                if (symbol.includes(color)) {
                    colors[color] += copies;
                    symbols += copies;
                }
        }
        if (/\bArtifact\b/u.test(types))
            artifacts += copies;
        if (/\b(Creature|Kindred|Tribal)\b/u.test(types)) {
            if (/\bCreature\b/u.test(types))
                creatures += copies;
            // Double-faced cards: the front face's types.
            for (const subtype of subtypes.split('//')[0].toLowerCase().split(/\s+/u).filter(Boolean))
                tribes.set(subtype, (tribes.get(subtype) ?? 0) + copies);
        }
    }
    if (symbols)
        for (const color of Object.keys(colors))
            colors[color] /= symbols;
    return { colors, tribes, creatures, artifacts, spells };
}
/** Every theme's score for a profile, highest first. */
export function themeScores(profile) {
    const creatures = Math.max(1, profile.creatures);
    return Object.entries(THEME_SIGNALS).map(([theme, signal]) => {
        let score = 0;
        for (const [color, weight] of Object.entries(signal.colors))
            score += profile.colors[color] * weight;
        score += TRIBE_WEIGHT * signal.tribes.reduce((total, tribe) => total + (profile.tribes.get(tribe) ?? 0), 0) / creatures;
        if (signal.artifacts && profile.spells)
            score += signal.artifacts * profile.artifacts / profile.spells;
        return { theme, score };
    }).sort((a, b) => b.score - a.score);
}
/** The theme for the decks on the table; Arena when nothing is known or nothing stands out. */
export function autoMusicTheme(decks) {
    const cards = decks.flat();
    if (!cards.length)
        return 'arena';
    const [best] = themeScores(deckProfile(cards));
    return best && best.score >= THEME_MIN_SCORE ? best.theme : 'arena';
}
/** A stable small hash of a string (FNV-1a). */
function hash(text) {
    let value = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1)
        value = Math.imul(value ^ text.charCodeAt(index), 0x01000193);
    return value >>> 0;
}
/** The theme one game plays: the setting, resolved with the decks' theme and, for "shuffle", the game's id. */
export function resolveMusicTheme(choice, auto, gameKey) {
    if (choice === 'auto')
        return auto;
    if (choice === 'shuffle')
        return MUSIC_THEME_IDS[hash(gameKey) % MUSIC_THEME_IDS.length];
    return choice;
}
