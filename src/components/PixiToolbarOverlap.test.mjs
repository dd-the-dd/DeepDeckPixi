import postcss from 'postcss';
import { describe, expect, test } from 'vitest';
import source from './PixiGamePrototype.vue?raw';

const styles = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join('\n');
const sheet = postcss.parse(styles);

/** Last `bottom` declaration for an exact selector, in cascade (source) order. */
function effectiveBottoms(selector) {
    const values = [];
    sheet.walkRules((rule) => {
        if (!rule.selectors.includes(selector)) return;
        rule.walkDecls('bottom', (decl) => {
            const media = rule.parent?.type === 'atrule' ? rule.parent.params : 'all';
            values.push({ media, value: decl.value });
        });
    });
    const byMedia = new Map();
    for (const entry of values) byMedia.set(entry.media, entry.value);
    return byMedia;
}

describe('bottom overlays and the extension toolbar', () => {
    // The host app portals sound/replay controls into the bottom toolbar, which then spans the
    // full width and can wrap onto several lines. Anything anchored to the bottom of the table
    // must sit above its measured height, or the toolbar hides it (e.g. the turn status message).
    test.each([
        '.pixi-game-hint',
        '.pixi-counter-inspector',
        '.pixi-zone-inspector-opponent',
    ])('%s stays above the measured toolbar height', (selector) => {
        const bottoms = effectiveBottoms(selector);
        expect(bottoms.size).toBeGreaterThan(0);
        for (const [media, value] of bottoms) {
            expect(value, `${selector} @media ${media}`).toContain('var(--pixi-toolbar-height');
        }
    });
});
