import { describe, expect, test } from 'vitest';
import { defaultPixiLabels } from './PixiLabels.mjs';
import { defaultBroadcastLabels } from './PixiBroadcastLabels.mjs';
import { pixiLabelsEn } from './PixiLabelsEn.mjs';

/** `{name}`, `{de:name}` and `{count|one|other}` placeholders of a template. */
const placeholders = text => [...new Set([...text.matchAll(/\{(?:[a-z]+:)?([A-Za-z]+)(?:\|[^}]*)?\}/gu)].map(match => match[1]))].sort();

function mismatched(defaults, ours, path = '') {
    if (typeof defaults === 'string') {
        return typeof ours === 'string' && placeholders(defaults).join() !== placeholders(ours).join() ? [path] : [];
    }
    if (typeof defaults !== 'object' || defaults === null) return [];
    return Object.entries(defaults).flatMap(([key, value]) => mismatched(value, ours?.[key], path ? `${path}.${key}` : key));
}

function missingKeys(defaults, ours, path = '') {
    if (typeof defaults !== 'object' || defaults === null) return [];
    return Object.entries(defaults).flatMap(([key, value]) => {
        const at = path ? `${path}.${key}` : key;
        return ours?.[key] === undefined ? [at] : missingKeys(value, ours[key], at);
    });
}

const texts = value => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));

describe('English table text', () => {
    test('has an English value for every label key, the broadcast group included', () => {
        expect(missingKeys(defaultPixiLabels, pixiLabelsEn)).toEqual([]);
        expect(missingKeys(defaultBroadcastLabels, pixiLabelsEn.broadcast)).toEqual([]);
    });

    test('fills the same values as the French templates', () => {
        expect(mismatched(defaultPixiLabels, pixiLabelsEn)).toEqual([]);
        expect(mismatched(defaultBroadcastLabels, pixiLabelsEn.broadcast, 'broadcast')).toEqual([]);
    });

    test('has no French left, and no host-specific wording', () => {
        for (const text of texts(pixiLabelsEn)) {
            expect(text).not.toMatch(/[àâçéèêëîïôûùü]|Retour|Passer|Joueur|Continuer|Contrôlé|invocation/u);
        }
        // A name never takes "'s": templates say "the wins for {deck}".
        expect(texts(pixiLabelsEn).filter(text => /\}['’]s\b/u.test(text))).toEqual([]);
        expect(pixiLabelsEn.exitToMenu).toBe('Back to menu');
        expect(pixiLabelsEn.labelValue, 'no space before an English colon').toBe('{label}: {value}');
        expect(pixiLabelsEn.stackControlledBy).toBe('Controlled by {name}');
        expect(pixiLabelsEn.summoningSick).toBe("Summoning sick: can't attack or tap this turn");
    });
});
