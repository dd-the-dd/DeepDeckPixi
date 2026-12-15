import { describe, expect, test } from 'vitest';
import {
    pixiCardHighlight,
    pixiCardNameKey,
    pixiDeckPanel,
    pixiMainPlan,
    pixiMatchContextReady,
    pixiPlanCuts,
    pixiPlanProgress,
    pixiPlayerCardLocations,
} from './planProgress.mjs';

function context(overrides = {}) {
    return {
        event: null,
        favourite: { playerId: 'boros', samples: 400, winRate: 0.58 },
        players: {
            boros: {
                answers: [],
                archetype: 'Aggro',
                colors: ['R', 'W'],
                deckName: 'Boros Aggro',
                deckVersionId: 'v1',
                main: [
                    { count: 4, imageUrl: '/adeline.jpg', name: 'Adeline, Resplendent Cathar', rank: 1, tone: 'good' },
                    { count: 4, imageUrl: '/ragavan.jpg', name: 'Ragavan, Nimble Pilferer', rank: 2, tone: 'good' },
                    { count: 4, imageUrl: '/bolt.jpg', name: 'Lightning Bolt', rank: null, tone: null },
                ],
                pilot: { kind: 'ai', label: 'AI v12' },
                plans: [
                    { id: 'tempo', kind: 'tempo', label: 'Burn them out', pieces: ['Lightning Bolt'], share: 0.2, typicalTurn: 7 },
                    { id: 'go-wide', kind: 'aggro', label: 'Attack with Adeline', pieces: ['Adeline, Resplendent Cathar', 'Ragavan, Nimble Pilferer', 'Thalia’s Lieutenant'], share: 0.68, typicalTurn: 5 },
                ],
                rating: 1840,
                record: { losses: 2, wins: 5 },
                sideboard: [{ count: 2, imageUrl: '/rip.jpg', name: 'Rest in Peace' }],
                top: [
                    { imageUrl: '/adeline.jpg', name: 'Adeline, Resplendent Cathar', reason: 'carries 68% of the wins' },
                    { imageUrl: '/ragavan.jpg', name: 'Ragavan, Nimble Pilferer', reason: 'early pressure' },
                    { imageUrl: '/bolt.jpg', name: 'Lightning Bolt', reason: 'reach' },
                    { imageUrl: '/extra.jpg', name: 'Extra', reason: 'ignored' },
                ],
            },
            esper: {
                answers: [{ card: 'Swords to Plowshares', cuts: ['go-wide'], text: 'Exiles Adeline' }],
                archetype: 'Control',
                colors: ['W', 'U', 'B'],
                deckName: 'Esper Control',
                main: [],
                plans: [{ id: 'control', label: 'Control then Solitude', pieces: ['Solitude'], share: 0.4 }],
                sideboard: [],
                top: [],
            },
        },
        status: 'ready',
        ...overrides,
    };
}

function scene({ esperGraveyard = [], stack = [] } = {}) {
    return {
        players: [
            {
                battlefield: [{ id: 'a1', name: 'Adeline, Resplendent Cathar' }],
                hand: [{ id: 'h1', name: 'Ragavan, Nimble Pilferer' }, { faceDown: true, id: 'h2', name: 'Hidden card' }],
                id: 'boros',
                zones: [{ cards: [{ id: 'g1', name: 'Lightning Bolt' }], id: 'graveyard' }, { cards: [], id: 'exile' }],
            },
            {
                battlefield: [],
                hand: [{ id: 'h3', name: 'Swords to Plowshares' }],
                id: 'esper',
                zones: [{ cards: esperGraveyard, id: 'graveyard' }],
            },
        ],
        stack,
    };
}

describe('match context readiness', () => {
    test('panels need a ready context', () => {
        expect(pixiMatchContextReady(null)).toBe(false);
        expect(pixiMatchContextReady({ players: {}, status: 'pending' })).toBe(false);
        expect(pixiMatchContextReady(context())).toBe(true);
        expect(pixiDeckPanel(context({ status: 'unavailable' }), scene(), 'boros')).toBeNull();
        expect(pixiDeckPanel(context(), scene(), 'nobody')).toBeNull();
    });
});

describe('card locations', () => {
    test('names match across case, curly apostrophes and split faces', () => {
        expect(pixiCardNameKey('Thalia’s Lieutenant')).toBe(pixiCardNameKey('thalia\'s lieutenant'));
        expect(pixiCardNameKey('Fire // Ice')).toBe('fire');
    });

    test('each name keeps its most present location; hidden cards are skipped', () => {
        const locations = pixiPlayerCardLocations(scene({ stack: [{ controllerId: 'boros', id: 's', name: 'Lightning Bolt' }] }), 'boros');
        expect(Object.fromEntries(locations)).toEqual({
            'adeline, resplendent cathar': 'battlefield',
            'lightning bolt': 'stack',
            'ragavan, nimble pilferer': 'hand',
        });
    });
});

describe('plan progress', () => {
    test('the main plan is the one with the largest share of wins', () => {
        expect(pixiMainPlan(context().players.boros.plans).id).toBe('go-wide');
        expect(pixiMainPlan([])).toBeNull();
    });

    test('pieces are lit in play, half lit in hand, missing in the library', () => {
        const plan = pixiMainPlan(context().players.boros.plans);
        const progress = pixiPlanProgress(plan, scene(), 'boros', context());
        expect(progress.pieces.map(piece => piece.status)).toEqual(['inPlay', 'inHand', 'missing']);
        expect(progress).toEqual(expect.objectContaining({ found: 2, label: 'Attack with Adeline', state: 'building', total: 3 }));
    });

    test('a plan is assembled when every piece is in play', () => {
        const progress = pixiPlanProgress({ id: 'x', label: 'X', pieces: ['Adeline, Resplendent Cathar'] }, scene(), 'boros');
        expect(progress.state).toBe('assembled');
        expect(pixiPlanProgress({ id: 'y', pieces: ['Nothing'] }, scene(), 'boros').state).toBe('waiting');
    });

    test('an answer the opponent played cuts the plan; one still in hand does not', () => {
        const plan = pixiMainPlan(context().players.boros.plans);
        expect(pixiPlanCuts(context(), scene(), 'boros', plan.id)).toEqual([]);
        const answered = scene({ esperGraveyard: [{ id: 'g2', name: 'Swords to Plowshares' }] });
        expect(pixiPlanCuts(context(), answered, 'boros', plan.id)).toEqual([
            { card: 'Swords to Plowshares', playerId: 'esper', text: 'Exiles Adeline' },
        ]);
        expect(pixiPlanProgress(plan, answered, 'boros', context()).state).toBe('cut');
    });
});

describe('deck panel', () => {
    test('gathers identity, top three with status, main plan and the decklist', () => {
        const panel = pixiDeckPanel(context(), scene(), 'boros');
        expect(panel).toEqual(expect.objectContaining({
            archetype: 'Aggro',
            deckName: 'Boros Aggro',
            otherPlans: 1,
            rating: 1840,
            record: { losses: 2, wins: 5 },
        }));
        expect(panel.favourite.winRate).toBe(0.58);
        expect(panel.top.map(card => [card.name, card.status])).toEqual([
            ['Adeline, Resplendent Cathar', 'inPlay'],
            ['Ragavan, Nimble Pilferer', 'inHand'],
            ['Lightning Bolt', 'gone'],
        ]);
        expect(panel.plan.id).toBe('go-wide');
        expect(panel.decklist.mainCount).toBe(12);
        expect(panel.decklist.sideboardCount).toBe(2);
        expect(pixiDeckPanel(context(), scene(), 'esper').favourite).toBeNull();
    });
});

describe('card highlights', () => {
    test('an answer that cuts the other deck\'s plan is a line cut', () => {
        expect(pixiCardHighlight(context(), 'esper', 'Swords to Plowshares')).toEqual({
            kind: 'lineCut', score: 0.9, text: 'Cuts the line · Attack with Adeline',
        });
    });

    test('top cards and plan pieces are key cards; other cards are not highlighted', () => {
        expect(pixiCardHighlight(context(), 'boros', 'Adeline, Resplendent Cathar', { keyCard: 'KEY' }))
            .toEqual({ kind: 'keyCard', score: 0.8, text: 'KEY · carries 68% of the wins' });
        expect(pixiCardHighlight(context(), 'boros', 'Thalia\'s Lieutenant').kind).toBe('keyCard');
        expect(pixiCardHighlight(context(), 'boros', 'Mountain')).toBeNull();
        expect(pixiCardHighlight(null, 'boros', 'Adeline, Resplendent Cathar')).toBeNull();
    });
});
