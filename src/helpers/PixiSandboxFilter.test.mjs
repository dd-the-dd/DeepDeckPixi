import { describe, expect, test } from 'vitest';
import {
    pixiAddFilter, pixiCardFilterEntries, pixiCardFits, pixiCreatureTypes, pixiCycleFilter, pixiEveryCreatureType, pixiEveryType, pixiFilterState, pixiFilterWords,
} from './PixiSandboxFilter.mjs';

const bolt = { name: 'Bolt', typeLine: 'Instant', manaValue: 1, colors: ['R'] };
const blast = { name: 'Blast', typeLine: 'Sorcery', manaValue: 4, colors: ['U', 'R'] };
const goblin = { name: 'Goblin', typeLine: 'Creature — Goblin Warrior', manaValue: 2, colors: ['R'], power: '2', toughness: '1' };
const goyf = { name: 'Goyf', typeLine: 'Creature — Lhurgoyf', manaValue: 2, colors: ['G'], power: '*', toughness: '1+*' };
const shifter = { name: 'Shifter', typeLine: 'Artifact Creature — Shapeshifter', manaValue: 3, colors: [], power: '3', toughness: '3', everyType: true };
const forest = { name: 'Forest', typeLine: 'Basic Land — Forest', manaValue: 9 };
const cards = [bolt, blast, goblin, goyf, shifter, forest];
const type = (value, state) => ({ kind: 'type', value, state });
const color = (value, state) => ({ kind: 'color', value, state });
const number = (kind, op, value, state) => ({ kind, op, value, state });
const subtype = (value, state = 'or') => ({ kind: 'subtype', value, state });
const names = filter => cards.filter(card => pixiCardFits(filter, card)).map(card => card.name);

describe('a card filter', () => {
    test('nothing set: every card fits', () => {
        expect(names([])).toHaveLength(cards.length);
        expect(names(undefined)).toHaveLength(cards.length);
        expect(names([{ kind: 'type', value: 'instant' }, { kind: 'unknown', value: 1, state: 'or' }]), 'entries that mean nothing').toHaveLength(cards.length);
    });

    test('each state alone', () => {
        expect(names([type('instant', 'or'), type('sorcery', 'or')])).toEqual(['Bolt', 'Blast']);
        expect(names([type('artifact', 'and'), type('creature', 'and')])).toEqual(['Shifter']);
        expect(names([type('creature', 'not'), type('land', 'not')])).toEqual(['Bolt', 'Blast']);
    });

    test('mixed: every AND, no NOT, one OR at least', () => {
        const filter = [type('instant', 'or'), type('sorcery', 'or'), type('creature', 'or'), number('manaValue', '<=', 3, 'and'), color('G', 'not')];
        expect(names(filter)).toEqual(['Bolt', 'Goblin', 'Shifter']);
        expect(names([type('creature', 'and'), color('R', 'not')])).toEqual(['Goyf', 'Shifter']);
    });

    test('numbers: a land is worth 0, a star counts as 0, and only cards that have power match on it', () => {
        expect(names([number('manaValue', '=', 0, 'and')])).toEqual(['Forest']);
        expect(names([number('manaValue', '>=', 2, 'and'), number('manaValue', '<=', 3, 'and')])).toEqual(['Goblin', 'Goyf', 'Shifter']);
        expect(names([number('power', '<=', 2, 'or')])).toEqual(['Goblin', 'Goyf']);
        expect(names([number('power', '=', 0, 'or')])).toEqual(['Goyf']);
        expect(names([number('toughness', '=', 1, 'or')])).toEqual(['Goblin', 'Goyf']);
        expect(names([number('power', '>=', 0, 'not')])).toEqual(['Bolt', 'Blast', 'Forest']);
    });

    test('creature types: whole words, no case nor accent, and a changeling has them all', () => {
        expect(names([subtype('gÓblin')])).toEqual(['Goblin', 'Shifter']);
        expect(names([subtype('Gob')])).toEqual(['Shifter']);
        expect(names([subtype('forest')]), 'a land type is no creature type').toEqual(['Forest']);
        expect(pixiCardFits([subtype('Elf')], { typeLine: 'Creature — Shelf' })).toBe(false);
        expect(pixiEveryCreatureType('Changeling (This card is every creature type.)')).toBe(true);
        expect(pixiEveryCreatureType('Flash, changeling')).toBe(true);
        expect(pixiEveryCreatureType('Create a token with changeling.')).toBe(false);
    });

    test('a land of every nonbasic land type has each of them, and no basic nor creature type', () => {
        const nexus = 'This land is every nonbasic land type. (Nonbasic land types include Cave, Desert, Gate, Lair, Locus.)\n{T}: Add {C}.';
        expect(pixiEveryType(nexus)).toBe('land');
        expect(pixiEveryType('Changeling')).toBe(true);
        expect(pixiEveryType('Search for a land card.')).toBe(false);
        const card = { typeLine: 'Land', everyType: pixiEveryType(nexus) };
        for (const value of ['Locus', 'Gate', 'Power-Plant', "Urza's", 'Tower']) expect(pixiCardFits([subtype(value)], card), value).toBe(true);
        for (const value of ['Forest', 'Goblin', 'Aura']) expect(pixiCardFits([subtype(value)], card), value).toBe(false);
    });

    test('a card with two faces is read from its front one', () => {
        const card = { typeLine: 'Instant // Land — Island', manaValue: 2 };
        expect(pixiCardFits([type('instant', 'and')], card)).toBe(true);
        expect(pixiCardFits([type('land', 'or')], card)).toBe(false);
    });

    test('a click goes from or to and, not, then takes the box away', () => {
        const box = { kind: 'type', value: 'instant' };
        const states = [];
        let filter = [];
        for (let click = 0; click < 4; click += 1) {
            filter = pixiCycleFilter(filter, box);
            states.push(pixiFilterState(filter, box));
        }
        expect(states).toEqual(['or', 'and', 'not', null]);
        expect(filter).toEqual([]);
    });

    test('a word typed twice is one box, and keeps its state', () => {
        const once = pixiCycleFilter(pixiAddFilter([], { kind: 'subtype', value: ' Time  Lord ' }), { kind: 'subtype', value: 'time lord' });
        expect(once).toEqual([subtype('Time Lord', 'and')]);
        expect(pixiAddFilter(once, { kind: 'subtype', value: 'TIME LORD' })).toEqual(once);
        expect(pixiAddFilter([], { kind: 'subtype', value: '  ' })).toEqual([]);
        expect(pixiCardFilterEntries([number('manaValue', '<', 'x', 'or'), number('manaValue', '~', '3', 'or')])).toEqual([number('manaValue', '<=', 3, 'or')]);
    });

    test('says itself in plain words', () => {
        const words = { or: 'or', and: 'and', not: 'not', manaValue: 'mana value', atMost: '{name} at most {value}', atLeast: '{name} at least {value}', exactly: '{name} {value}', colors: { R: 'red' }, types: { instant: 'Instant' } };
        expect(pixiFilterWords([type('instant', 'or'), type('sorcery', 'or'), number('manaValue', '<=', 3, 'and'), color('R', 'not')], words))
            .toBe('(Instant or Sorcery) and mana value at most 3 and not Red');
        expect(pixiFilterWords([subtype('Goblin'), color('R', 'not')], words)).toBe('Goblin and not Red');
        expect(pixiFilterWords([subtype('Goblin'), subtype('Elf')], words)).toBe('Goblin or Elf');
        expect(pixiFilterWords([color('R', 'not')], words)).toBe('not Red');
        expect(pixiFilterWords([])).toBe('');
    });

    test('suggests the creature types of the cards', () => {
        expect(pixiCreatureTypes([...cards, { typeLine: 'Kindred Instant — Elf' }, { typeLine: 'Artifact — Equipment' }]))
            .toEqual(['Elf', 'Goblin', 'Lhurgoyf', 'Shapeshifter', 'Warrior']);
    });
});
