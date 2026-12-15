import { describe, expect, test } from 'vitest';
import {
    PIXI_KEYWORD_GLYPHS,
    PIXI_KEYWORD_IDS,
    pixiCardKeywords,
    pixiKeywordRow,
    pixiKeywordSvg,
    pixiPrintedKeywords,
} from './keywords.mjs';

describe('keyword icons', () => {
    test('every engine keyword id has one of our glyphs', () => {
        expect(Object.keys(PIXI_KEYWORD_GLYPHS).sort()).toEqual([...PIXI_KEYWORD_IDS].sort());
        expect(pixiKeywordSvg('flying')).toContain('fill="currentColor"');
        expect(pixiKeywordSvg('trample')).toContain('stroke="currentColor"');
        expect(pixiKeywordSvg('banding')).toBe('');
    });

    test('printed keywords come from keyword abilities and static keyword effects of the shown face', () => {
        const rules = [
            { ability: { kind: 'flying' }, kind: 'keywordAbility' },
            { ability: { kind: 'protectionFromColor', colors: ['R'] }, kind: 'keywordAbility' },
            { ability: { kind: 'wardMana', cost: '{2}' }, kind: 'keywordAbility' },
            { ability: { kind: 'cycling' }, kind: 'keywordAbility' },
            { effects: [{ keyword: 'lifelink', kind: 'keyword' }], kind: 'staticAbility' },
            { ability: { kind: 'trample' }, activeFaceIndex: 1, kind: 'keywordAbility' },
            null,
        ];
        expect(pixiPrintedKeywords(rules)).toEqual(['flying', 'lifelink', 'protection', 'ward']);
        expect(pixiPrintedKeywords(rules, { faceIndex: 1 })).toContain('trample');
        expect(pixiPrintedKeywords(undefined)).toEqual([]);
    });

    test('the engine list is the truth; granted keywords are the ones not printed', () => {
        const rules = [{ ability: { kind: 'firstStrike' }, kind: 'keywordAbility' }];
        expect(pixiCardKeywords({ currentPower: 2, keywords: ['vigilance', 'firstStrike', 'notAKeyword'] }, rules))
            .toEqual({ grantedKeywords: ['vigilance'], keywords: ['firstStrike', 'vigilance'] });
        // A printed keyword the permanent lost is simply absent.
        expect(pixiCardKeywords({ keywords: [] }, rules)).toEqual({ grantedKeywords: [], keywords: [] });
        // No list from the engine: nothing to draw.
        expect(pixiCardKeywords({ currentPower: 2, currentToughness: 2 }, rules)).toEqual({ grantedKeywords: null, keywords: null });
        expect(pixiCardKeywords(null, rules)).toEqual({ grantedKeywords: null, keywords: null });
    });

    test('the icon row shows granted keywords first, at most four icons, then a count', () => {
        expect(pixiKeywordRow(null)).toEqual({ icons: [], more: 0 });
        expect(pixiKeywordRow(['vigilance', 'flying'], ['vigilance'])).toEqual({
            icons: [{ granted: true, id: 'vigilance' }, { granted: false, id: 'flying' }],
            more: 0,
        });
        const all = ['flying', 'firstStrike', 'deathtouch', 'lifelink', 'trample', 'haste'];
        const row = pixiKeywordRow(all, []);
        expect(row.icons.map(icon => icon.id)).toEqual(['flying', 'firstStrike', 'deathtouch']);
        expect(row.more).toBe(3);
        // Exactly four fit without a "+n" chip.
        expect(pixiKeywordRow(all.slice(0, 4), []).more).toBe(0);
    });
});
