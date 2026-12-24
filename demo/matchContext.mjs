// Sample matchup context (Contract 2) for the spectator demo: fixed data in
// the shape the Learner sends, keyed by the demo scene's player ids.
import { pixiDemoImageUrl } from '../src/helpers/PixiDemoScene.mjs';

const entry = (key, name, count, extra = {}) => ({ count, imageUrl: pixiDemoImageUrl(key), name, rank: null, tone: null, ...extra });

export function demoMatchContext() {
    return {
        event: { label: 'Legacy Challenge', score: '1-1', stage: 'Finale' },
        favourite: { playerId: 'me', samples: 420, winRate: 0.56 },
        players: {
            mathilde: {
                answers: [{ card: 'Solitude', cuts: ['saga'], text: 'Exile le Construct' }],
                archetype: 'Aggro',
                colors: ['W'],
                deckName: 'Boros Humains',
                deckVersionId: 'demo-b',
                main: [
                    entry('thalia', 'Thalia, Guardian of Thraben', 4, { rank: 2, tone: 'good' }),
                    entry('adeline', 'Adeline, Resplendent Cathar', 4, { rank: 1, tone: 'good' }),
                    entry('esper', 'Esper Sentinel', 4, { rank: 3, tone: 'neutral' }),
                    entry('solitude', 'Solitude', 3),
                    entry('bolt', 'Lightning Bolt', 4),
                    entry('plains', 'Plains', 18),
                ],
                pilot: { kind: 'ai', label: 'IA v12 (agressive)' },
                plans: [
                    { id: 'humans', kind: 'aggro', label: 'Attaquer avec Adeline et Thalia', pieces: ['Adeline, Resplendent Cathar', 'Thalia, Guardian of Thraben', 'Esper Sentinel'], share: 0.64, typicalTurn: 5 },
                    { id: 'burn', kind: 'burn', label: 'Finir au Bolt', pieces: ['Lightning Bolt'], share: 0.2, typicalTurn: 7 },
                ],
                rating: 1795,
                rank: 5,
                record: { draws: 0, losses: 3, wins: 6 },
                sideboard: [entry('esper', 'Esper Sentinel', 2), entry('solitude', 'Solitude', 1)],
                top: [
                    { imageUrl: pixiDemoImageUrl('adeline'), name: 'Adeline, Resplendent Cathar', reason: '64 % des victoires avant le tour 6' },
                    { imageUrl: pixiDemoImageUrl('thalia'), name: 'Thalia, Guardian of Thraben', reason: 'ralentit les sorts' },
                    { imageUrl: pixiDemoImageUrl('solitude'), name: 'Solitude', reason: 'coupe la ligne Saga' },
                ],
            },
            me: {
                answers: [{ card: 'Lightning Bolt', cuts: ['humans'], text: 'Tue Thalia' }],
                archetype: 'Tempo',
                colors: ['U', 'R', 'G'],
                deckName: 'Temur Saga',
                deckVersionId: 'demo-a',
                main: [
                    entry('drc', 'Dragon’s Rage Channeler', 4, { rank: 3, tone: 'good' }),
                    entry('goyf', 'Tarmogoyf', 4),
                    entry('ragavan', 'Ragavan, Nimble Pilferer', 4, { rank: 2, tone: 'good' }),
                    entry('saga', 'Urza’s Saga', 4, { rank: 1, tone: 'good' }),
                    entry('bolt', 'Lightning Bolt', 4),
                    entry('ponder', 'Ponder', 4),
                    entry('consider', 'Consider', 2),
                    entry('bauble', 'Mishra’s Bauble', 4),
                    entry('plating', 'Cranial Plating', 1),
                    entry('foothills', 'Wooded Foothills', 4),
                    entry('mountain', 'Mountain', 3),
                    entry('forest', 'Forest', 2),
                    entry('island', 'Island', 1),
                ],
                pilot: { kind: 'ai', label: 'IA v12 (tempo)' },
                plans: [
                    { id: 'saga', kind: 'value', label: 'Saga puis Construct équipé', pieces: ['Urza’s Saga', 'Cranial Plating', 'Urza’s Saga Construct'], share: 0.58, typicalTurn: 5 },
                    { id: 'tempo', kind: 'tempo', label: 'Ragavan au tour 1', pieces: ['Ragavan, Nimble Pilferer'], share: 0.3, typicalTurn: 3 },
                ],
                rating: 1840,
                rank: 2,
                record: { draws: 1, losses: 2, wins: 7 },
                sideboard: [entry('solitude', 'Solitude', 2), entry('adeline', 'Adeline, Resplendent Cathar', 1)],
                top: [
                    { imageUrl: pixiDemoImageUrl('saga'), name: 'Urza’s Saga', reason: '58 % des victoires' },
                    { imageUrl: pixiDemoImageUrl('ragavan'), name: 'Ragavan, Nimble Pilferer', reason: 'pression dès le tour 1' },
                    { imageUrl: pixiDemoImageUrl('drc'), name: 'Dragon’s Rage Channeler', reason: 'vole tôt' },
                ],
            },
        },
        status: 'ready',
    };
}

// The two extra seats of the three- and four-player demo tables.
function extraSeat(id, deckName, archetype, colors, pilot, top) {
    return {
        answers: [],
        archetype,
        colors,
        deckName,
        deckVersionId: `demo-${id}`,
        main: top.map(([key, name]) => entry(key, name, 4)),
        pilot: { kind: 'ai', label: pilot },
        plans: [],
        rating: null,
        record: null,
        sideboard: [],
        top: top.map(([key, name, reason]) => ({ imageUrl: pixiDemoImageUrl(key), name, reason })),
    };
}

export function demoMultiplayerContext() {
    const context = demoMatchContext();
    context.players.jules = extraSeat('jules', 'Esper Contrôle', 'Control', ['W', 'U', 'B'], 'IA v12 (contrôle)', [
        ['solitude', 'Solitude', 'répond à tout'], ['esper', 'Esper Sentinel', 'pioche'], ['consider', 'Consider', 'trouve les réponses'],
    ]);
    context.players.ines = extraSeat('ines', 'Sultai Goyf', 'Midrange', ['B', 'G', 'U'], 'IA v12 (midrange)', [
        ['goyf', 'Tarmogoyf', 'grandit vite'], ['foothills', 'Wooded Foothills', 'remplit le cimetière'], ['ponder', 'Ponder', 'cherche Goyf'],
    ]);
    return context;
}
