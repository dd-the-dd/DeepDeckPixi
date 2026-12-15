/**
 * Keyword icons of the table: which keywords a permanent shows, and our own
 * glyphs to draw them. The Rust engine decides which keywords a permanent has
 * (`calculatedStats[instanceId].keywords`); these helpers only pick what to
 * show and compare with the printed card to mark granted keywords.
 */

/** Keyword ids the engine may send (Contract 1), camelCase. */
export const PIXI_KEYWORD_IDS = Object.freeze([
    'deathtouch',
    'defender',
    'doubleStrike',
    'firstStrike',
    'flying',
    'haste',
    'hexproof',
    'indestructible',
    'lifelink',
    'menace',
    'protection',
    'reach',
    'shroud',
    'trample',
    'vigilance',
    'ward',
]);

// The order icons are shown in: what changes combat most first.
const DISPLAY_ORDER = [
    'flying', 'doubleStrike', 'firstStrike', 'deathtouch', 'trample', 'lifelink', 'menace',
    'vigilance', 'haste', 'reach', 'indestructible', 'hexproof', 'shroud', 'ward', 'protection', 'defender',
];

const KNOWN = new Set(PIXI_KEYWORD_IDS);

// Printed ability kinds that name one of our keywords under another id.
function keywordId(kind) {
    const value = String(kind ?? '');
    if (KNOWN.has(value)) return value;
    if (/^protection/u.test(value)) return 'protection';
    if (/^hexproofFrom/u.test(value)) return 'hexproof';
    if (/^ward/u.test(value)) return 'ward';
    return null;
}

/**
 * Keywords printed on a card face, read from its canonical rules:
 * `keywordAbility` rules (`ability.kind`) and static abilities carrying a
 * `keyword` effect. Rules bound to another face (`activeFaceIndex`) are
 * skipped. Only used to tell printed from granted keywords.
 */
export function pixiPrintedKeywords(canonicalRules = [], { faceIndex = 0 } = {}) {
    const found = new Set();
    for (const rule of Array.isArray(canonicalRules) ? canonicalRules : []) {
        if (!rule || typeof rule !== 'object') continue;
        if (Number.isInteger(rule.activeFaceIndex) && rule.activeFaceIndex !== faceIndex) continue;
        if (rule.kind === 'keywordAbility') {
            const id = keywordId(rule.ability?.kind);
            if (id) found.add(id);
        } else if (rule.kind === 'staticAbility') {
            for (const effect of rule.effects ?? []) {
                const id = effect?.kind === 'keyword' ? keywordId(effect.keyword) : null;
                if (id) found.add(id);
            }
        }
    }
    return [...found].sort();
}

/**
 * The engine's keyword list for one permanent and the keywords it has that
 * are not printed on it. Both are null when the engine sent no list (older
 * engines, or an empty list it omitted): the table then draws no icons.
 */
export function pixiCardKeywords(stats, canonicalRules = [], options = {}) {
    if (!Array.isArray(stats?.keywords)) {
        return { grantedKeywords: null, keywords: null };
    }
    const keywords = [...new Set(stats.keywords.filter(id => KNOWN.has(id)))].sort();
    const printed = new Set(pixiPrintedKeywords(canonicalRules, options));
    return { grantedKeywords: keywords.filter(id => !printed.has(id)), keywords };
}

/**
 * The icon row of a permanent: granted keywords first, then by display
 * order; at most `max` icons, the rest counted as `more`.
 */
export function pixiKeywordRow(keywords, grantedKeywords = [], { max = 4 } = {}) {
    if (!Array.isArray(keywords) || !keywords.length) return { icons: [], more: 0 };
    const granted = new Set(Array.isArray(grantedKeywords) ? grantedKeywords : []);
    const rank = id => {
        const index = DISPLAY_ORDER.indexOf(id);
        return (granted.has(id) ? 0 : 100) + (index < 0 ? 99 : index);
    };
    const sorted = [...new Set(keywords.filter(id => KNOWN.has(id)))].sort((left, right) => rank(left) - rank(right));
    const limit = Math.max(1, Math.floor(Number(max) || 4));
    // With one too many, a "+1" chip would take the last icon's place: show them all.
    const shown = sorted.length <= limit ? sorted : sorted.slice(0, limit - 1);
    return {
        icons: shown.map(id => ({ granted: granted.has(id), id })),
        more: sorted.length - shown.length,
    };
}

/**
 * Our keyword glyphs, 24×24 path data (no third-party art). `fill` glyphs
 * are filled, the others stroked with round caps.
 */
export const PIXI_KEYWORD_GLYPHS = Object.freeze({
    deathtouch: { d: 'M12 3a7 7 0 0 0-7 7c0 2.6 1.3 4.3 3 5.3V20h8v-4.7c1.7-1 3-2.7 3-5.3a7 7 0 0 0-7-7zM9.5 9.6v1.6M14.5 9.6v1.6M11 20v-2.5M13 20v-2.5' },
    defender: { d: 'M3 6h18v12H3zM3 12h18M10 6v6M15 12v6M6 12v6' },
    doubleStrike: { d: 'M4 4l11 11M20 4L9 15M6.5 13.5l4 4M17.5 13.5l-4 4M4 20l2.8-2.8M20 20l-2.8-2.8' },
    firstStrike: { d: 'M20 4l-10.5 10.5M20 4h-3.5M20 4v3.5M7 12l5 5M4 20l4-4' },
    flying: { d: 'M2.5 15.5c4.5.5 7.5-1.5 9.5-5l2.5-6.5c1.5 3.5 1 7-1.5 10 3-.5 6-2 8.5-4.5-1 5.5-5.5 9.5-11.5 9.5-3.3 0-5.8-1.2-7.5-3.5z', fill: true },
    haste: { d: 'M13.5 2L5 13.5h6.5L10 22l9-12h-6.5z', fill: true },
    hexproof: { d: 'M12 3l7.5 3v6c0 4.6-3.1 7.7-7.5 9.2C7.6 19.7 4.5 16.6 4.5 12V6z' },
    indestructible: { d: 'M12 2.5l8 9.5-8 9.5-8-9.5zM4 12h16M12 2.5v19' },
    lifelink: { d: 'M12 20.5S4 15.8 4 9.6A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8 2.2c0 6.2-8 10.9-8 10.9z', fill: true },
    menace: { d: 'M3 5h18M6 5l2.5 9L11 5M13 5l2.5 9L18 5M5 19h14' },
    protection: { d: 'M12 3l7.5 3v6c0 4.6-3.1 7.7-7.5 9.2C7.6 19.7 4.5 16.6 4.5 12V6zM12 8v8M8 12h8' },
    reach: { d: 'M12 21V5M6 11l6-6 6 6M4 21h16' },
    shroud: { d: 'M12 3l7.5 3v6c0 4.6-3.1 7.7-7.5 9.2C7.6 19.7 4.5 16.6 4.5 12V6zM7 7.5l10 10' },
    trample: { d: 'M4.5 5.5l6.5 6.5-6.5 6.5M12 5.5l6.5 6.5-6.5 6.5' },
    vigilance: { d: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z' },
    ward: { d: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z' },
});

/** The same glyph as inline SVG markup (for DOM legends and tooltips). */
export function pixiKeywordSvg(id) {
    const glyph = PIXI_KEYWORD_GLYPHS[id];
    if (!glyph) return '';
    return glyph.fill
        ? `<path d="${glyph.d}" fill="currentColor" stroke="none"/>`
        : `<path d="${glyph.d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}
