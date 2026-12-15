import { describe, expect, test } from 'vitest';
import { pixiAppendStory, pixiCoachLine, pixiStoryEntriesFromEvents, pixiStoryLevel } from './PixiStoryRail.mjs';
import { pixiSpectatorEvents } from './PixiTableModes.mjs';
import { resolvePixiLabels } from './PixiLabels.mjs';

function scene(overrides = {}) {
    return {
        players: [
            { battlefield: [{ id: 'c1', name: 'Goblin' }], id: 'a', life: 20, local: true, name: 'Alpha' },
            { battlefield: [], id: 'b', life: 20, name: 'Bêta' },
        ],
        stack: [],
        turn: { number: 3 },
        ...overrides,
    };
}

describe('story rail entries', () => {
    test('a new cast is one entry in the director\'s shape, by player name', () => {
        const bolt = { card: { oracleText: 'Deal 3 damage.' }, controllerId: 'b', id: 's1', imageUrl: '/bolt.jpg', name: 'Bolt', targets: ['c1'], type: 'spell' };
        const previous = scene();
        const next = scene({ stack: [bolt] });
        const entries = pixiStoryEntriesFromEvents(pixiSpectatorEvents(previous, next), { next, serial: 7 });
        expect(entries).toEqual([{
            cardName: 'Bolt',
            concept: 'The spell waits on the stack; the opponent can respond before it resolves.',
            detail: 'Deal 3 damage.',
            highlight: null,
            id: 'story-7-s1',
            imageUrl: '/bolt.jpg',
            playerId: 'b',
            text: 'Bêta casts Bolt on Goblin',
            turn: 3,
        }]);
    });

    test('without rules text the beginner line explains the stack; abilities read "uses"', () => {
        const labels = resolvePixiLabels().story;
        const trigger = { controllerId: 'a', id: 't1', name: 'Goblin trigger', type: 'TRIGGER' };
        const next = scene({ stack: [trigger] });
        const [entry] = pixiStoryEntriesFromEvents(pixiSpectatorEvents(scene(), next), { labels, next });
        expect(entry.text).toBe('Alpha active Goblin trigger');
        expect(entry.detail).toBe(labels.abilityDetail);
    });

    test('a life loss without a cast is an entry with the totals', () => {
        const next = scene();
        next.players[1] = { ...next.players[1], life: 16 };
        const entries = pixiStoryEntriesFromEvents(pixiSpectatorEvents(scene(), next), { next, serial: 2 });
        expect(entries).toEqual([expect.objectContaining({ detail: 'Life 20 → 16', playerId: 'b', text: 'Bêta loses 4' })]);
        expect(pixiStoryEntriesFromEvents(pixiSpectatorEvents(scene(), scene()), { next: scene() })).toEqual([]);
    });

    test('the rail keeps the newest first, up to its limit', () => {
        const list = pixiAppendStory([{ id: 'old' }], [{ id: 'n1' }, { id: 'n2' }]);
        expect(list.map(entry => entry.id)).toEqual(['n2', 'n1', 'old']);
        expect(pixiAppendStory(list, [{ id: 'n3' }], 2).map(entry => entry.id)).toEqual(['n3', 'n2']);
        expect(pixiAppendStory(list, [])).toBe(list);
    });

    test('levels fall back to beginner', () => {
        expect(pixiStoryLevel('expert')).toBe('expert');
        expect(pixiStoryLevel('pro')).toBe('beginner');
        expect(pixiStoryLevel('', 'expert')).toBe('expert');
    });
});

describe('pixiCoachLine', () => {
    test('an empty stack gives no coach line', () => {
        expect(pixiCoachLine([])).toBe('');
        expect(pixiCoachLine(undefined)).toBe('');
    });

    test('the top object (last) picks the spell or ability rule', () => {
        expect(pixiCoachLine([{ type: 'spell' }])).toMatch(/^The spell waits on the stack/u);
        expect(pixiCoachLine([{ type: 'spell' }, { type: 'triggeredAbility' }])).toMatch(/^An ability waits/u);
        expect(pixiCoachLine([{ type: 'INSTANT' }], { spellDetail: 'Sort sur la pile.' })).toBe('Sort sur la pile.');
    });

    test('a long rule is cut at a word, 90 characters at most', () => {
        const line = pixiCoachLine([{ type: 'spell' }], { spellDetail: 'word '.repeat(40) });
        expect(line.length).toBeLessThanOrEqual(90);
        expect(line.endsWith('…')).toBe(true);
    });
});
