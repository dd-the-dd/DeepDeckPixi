// Broadcast overlays over the sample table, stepped like the approved mockup.
// Run `npm run demo`, then open http://localhost:5180/broadcast.html.
// Query: players=4, format=9:16, step=<id>, chrome=off (no demo controls),
// settings=on (settings panel), still=1 (skip animations, for screenshots).
import { computed, createApp, h, ref } from 'vue';
import {
    BROADCAST_PRESETS, BroadcastLayer, BroadcastSettings, PixiGame, PlanTracker, TopThree, pixiDemoScene,
} from '../src/index.mjs';
import { pixiDemoImageUrl } from '../src/helpers/PixiDemoScene.mjs';
import { broadcastLabelsEn } from './broadcastLabelsEn.mjs';

const query = new URLSearchParams(window.location.search);
const playerCount = Number(query.get('players')) === 4 ? 4 : 2;
const chrome = query.get('chrome') !== 'off';
// Pixi's defaults are French; a host passes its language, here English unless ?lang=fr.
const labels = query.get('lang') === 'fr' ? null : { broadcast: broadcastLabelsEn };
const scene = pixiDemoScene({ players: playerCount, viewMode: 'spectator' });
const seatIds = scene.players.map(player => player.id);
const [boros, esper, third, fourth] = seatIds;

const img = key => pixiDemoImageUrl(key);
const line = (key, name, count, extra = {}) => ({ count, imageUrl: img(key), name, rank: null, tone: null, ...extra });

const decks = {
    [boros]: {
        answers: [{ card: 'Lightning Bolt', cuts: ['esper-control'], text: 'Finishes Esper once it stabilises.' }],
        archetype: 'Aggro',
        colors: ['R', 'W'],
        deckName: 'Boros Aggro',
        deckVersionId: 'boros-v3',
        main: [
            line('adeline', 'Adeline, Resplendent Cathar', 4, { rank: 1, tone: 'good', type: 'Legendary Creature' }),
            line('ragavan', 'Ragavan, Nimble Pilferer', 4, { rank: 2, tone: 'good', type: 'Legendary Creature' }),
            line('thalia', 'Thalia, Guardian of Thraben', 4, { type: 'Legendary Creature' }),
            line('human', 'Thraben Inspector', 4, { tone: 'bad', type: 'Creature' }),
            line('bolt', 'Lightning Bolt', 4, { rank: 3, type: 'Instant' }),
            line('foothills', 'Wooded Foothills', 4, { type: 'Land' }),
            line('mountain', 'Mountain', 8, { type: 'Basic Land' }),
            line('plains', 'Plains', 8, { type: 'Basic Land' }),
        ],
        pilot: { kind: 'ai', label: 'AI v12 (aggressive)' },
        plans: [
            { id: 'boros-adeline', kind: 'tempo', label: 'Adeline beats', pieces: ['Adeline, Resplendent Cathar', 'Ragavan, Nimble Pilferer', 'Lightning Bolt'], share: 0.68, typicalTurn: 5 },
        ],
        rating: 1612,
        record: { losses: 3, wins: 14 },
        sideboard: [line('solitude', 'Solitude', 2), line('esper', 'Esper Sentinel', 1)],
        top: [
            { imageUrl: img('adeline'), name: 'Adeline, Resplendent Cathar', reason: 'Carries 68 % of the wins before turn 6.' },
            { imageUrl: img('ragavan'), name: 'Ragavan, Nimble Pilferer', reason: 'Extra mana and cards from turn one.' },
            { imageUrl: img('bolt'), name: 'Lightning Bolt', reason: 'Finishes Esper when it stabilises.' },
        ],
    },
    [esper]: {
        answers: [{ card: 'Solitude', cuts: ['boros-adeline'], text: 'Exiles Adeline for free.' }],
        archetype: 'Control',
        colors: ['W', 'U', 'B'],
        deckName: 'Esper Control',
        deckVersionId: 'esper-v7',
        main: [
            line('solitude', 'Solitude', 4, { rank: 1, tone: 'good', type: 'Creature' }),
            line('esper', 'Esper Sentinel', 4, { type: 'Artifact Creature' }),
            line('consider', 'Consider', 4, { rank: 3, type: 'Instant' }),
            line('ponder', 'Ponder', 4, { type: 'Sorcery' }),
            line('bauble', 'Mishra’s Bauble', 4, { tone: 'bad', type: 'Artifact' }),
            line('island', 'Island', 10, { type: 'Basic Land' }),
            line('plains', 'Plains', 6, { type: 'Basic Land' }),
        ],
        pilot: { kind: 'ai', label: 'AI v12 (control)' },
        plans: [
            { id: 'esper-control', kind: 'control', label: 'Answer, then take over', pieces: ['Solitude', 'Consider', 'Esper Sentinel'], share: 0.57, typicalTurn: 11 },
        ],
        rating: 1580,
        record: { losses: 5, wins: 11 },
        sideboard: [line('thalia', 'Thalia, Guardian of Thraben', 2)],
        top: [
            { imageUrl: img('solitude'), name: 'Solitude', reason: 'Free removal for Adeline or Ragavan: saves one game in three.' },
            { imageUrl: img('consider'), name: 'Consider', reason: 'Digs for the answer in time.' },
            { imageUrl: img('esper'), name: 'Esper Sentinel', reason: 'Taxes Boros’s cheap spells.' },
        ],
    },
};
if (third) {
    decks[third] = {
        answers: [], archetype: 'Midrange', colors: ['R', 'G'], deckName: 'Delver Midrange', deckVersionId: 'rg-1',
        main: [line('drc', 'Dragon’s Rage Channeler', 4, { rank: 1 }), line('goyf', 'Tarmogoyf', 4, { rank: 2 }), line('forest', 'Forest', 8)],
        pilot: { kind: 'human', label: 'Camille' }, plans: [{ id: 'rg', kind: 'beatdown', label: 'Big Goyf', pieces: ['Tarmogoyf'], share: 0.4, typicalTurn: 7 }],
        rating: 1490, record: { losses: 6, wins: 9 }, sideboard: [],
        top: [
            { imageUrl: img('goyf'), name: 'Tarmogoyf', reason: 'Outgrows every early blocker.' },
            { imageUrl: img('drc'), name: 'Dragon’s Rage Channeler', reason: 'Turns on delirium fast.' },
            { imageUrl: img('bolt'), name: 'Lightning Bolt', reason: 'Clears the way.' },
        ],
    };
}
if (fourth) {
    decks[fourth] = {
        answers: [], archetype: 'Combo', colors: [], deckName: 'Urza Artifacts', deckVersionId: 'art-2',
        main: [line('construct', 'Urza’s Saga Construct', 2, { rank: 1 }), line('plating', 'Cranial Plating', 4, { rank: 2 }), line('saga', 'Urza’s Saga', 4)],
        pilot: { kind: 'ai', label: 'AI v12 (combo)' }, plans: [{ id: 'art', kind: 'combo', label: 'Giant Construct', pieces: ['Urza’s Saga', 'Cranial Plating', 'Urza’s Saga Construct'], share: 0.44, typicalTurn: 6 }],
        rating: 1535, record: { losses: 4, wins: 8 }, sideboard: [],
        top: [
            { imageUrl: img('saga'), name: 'Urza’s Saga', reason: 'Finds Plating and builds Constructs.' },
            { imageUrl: img('plating'), name: 'Cranial Plating', reason: 'Wins out of nowhere.' },
            { imageUrl: img('construct'), name: 'Urza’s Saga Construct', reason: 'Grows with every artifact.' },
        ],
    };
}

const matchContext = {
    event: { label: 'Legacy Challenge', score: 'Boros leads 1–0', stage: 'Final · game 2' },
    favourite: { playerId: boros, samples: 2000, winRate: 0.61 },
    players: decks,
    status: 'ready',
};

const momentumFrames = [0.5, 0.52, 0.55, 0.58, 0.6, 0.62, 0.64, 0.66, 0.5, 0.47, 0.42, 0.38, 0.33, 0.27, 0.2, 0.12]
    .map((share, frame) => {
        const byPlayer = { [boros]: share, [esper]: 1 - share };
        if (playerCount === 4) {
            byPlayer[boros] = share / 2;
            byPlayer[esper] = (1 - share) / 2;
            byPlayer[third] = 0.25 - frame * 0.008;
            byPlayer[fourth] = 0.25 + frame * 0.008;
        }
        return { byPlayer, frame: frame * 6 };
    });

const analysis = {
    cardOfTheMatch: { name: 'Solitude', playerId: esper, reason: 'Swung the game from 62 % to 48 % by exiling Adeline.' },
    coldOpenFrame: 48,
    deadSpans: [],
    highlights: [
        { cardName: 'Solitude', frame: 48, kind: 'lineCut', playerId: esper, score: 0.95, text: 'Solitude cuts Boros’s plan' },
        { cardName: 'Adeline, Resplendent Cathar', frame: 48, kind: 'keyCard', playerId: boros, score: 0.7, text: 'Adeline lands' },
        { cardName: 'Lightning Bolt', frame: 30, kind: 'lifeSwing', playerId: boros, score: 0.5, text: 'Bolt to the face' },
    ],
    momentum: momentumFrames,
    momentumSource: 'estimate',
};

const steps = [
    { id: 'cold', name: 'Cold open · 0:00', cues: [{ frame: 48, kind: 'coldOpen', text: 'One card can stop Boros. Does Esper have it?' }] },
    { id: 'intro', name: 'Introductions · 0:03', cues: [{ kind: 'intro' }] },
    {
        id: 'timelapse',
        name: 'In play · 0:12 · turn 3 sped up',
        cues: [
            { kind: 'lowerThird', playerId: null, tag: 'Turn 3', text: 'Sped up ×4: two lands and a Ponder. Nothing moves… until Adeline.' },
            { kind: 'caster', role: 'playByPlay', text: 'Both players set up, so we fast-forward.' },
            { kind: 'caster', role: 'color', text: 'Keep an eye on Esper’s hand: Solitude has been there since the start.' },
        ],
    },
    {
        id: 'combat',
        name: 'In play · 0:31 · turn 5 combat',
        cues: [
            { kind: 'lowerThird', playerId: boros, tag: 'Combat', text: '7 damage on the way. Esper is at 14: without an answer, it drops to 7.' },
            { kind: 'caster', role: 'playByPlay', text: 'Boros sends everything: Ragavan, Adeline and a token.' },
            { kind: 'caster', role: 'color', text: 'This is THE moment for Solitude. Wait, and it is over.' },
            { kind: 'tension', level: 0.8 },
        ],
    },
    {
        id: 'cut',
        name: 'Highlight · 0:38 · line cut',
        cues: [
            { cardName: 'Solitude', kind: 'stinger', playerId: boros, text: 'Plan cut', tone: 'cut', pieces: [{ name: 'Ragavan', state: 'have' }, { name: 'Adeline', state: 'cut' }, { name: 'Bolt', state: 'missing' }] },
            { kind: 'lowerThird', playerId: esper, tag: 'Plan cut · −14 %', text: 'Solitude exiles Adeline. Boros loses the card behind 68 % of its wins.' },
            { kind: 'sound', cue: 'lineCut' },
        ],
    },
    {
        id: 'key',
        name: 'Highlight · key card',
        cues: [
            { cardName: 'Ragavan, Nimble Pilferer', kind: 'stinger', playerId: boros, text: 'Key card', tone: 'key' },
            { kind: 'lowerThird', playerId: boros, tag: '★ Plan 2/3', text: 'Ragavan connects. Boros has two pieces of its plan on the table.' },
        ],
    },
    {
        id: 'lethal',
        name: 'Highlight · lethal on board',
        cues: [
            { kind: 'stinger', playerId: esper, text: 'Lethal on board', tone: 'lethal' },
            { kind: 'caster', role: 'playByPlay', text: 'Esper has 9 power on the board against 6 life.' },
        ],
    },
    { id: 'outro', name: 'Summary · end', cues: [{ kind: 'outro', summary: { text: 'Esper wins on turn 11 and ties the match 1–1', winnerId: esper } }] },
    { id: 'spectator', name: 'Spectator · plates and decklist', cues: [], decklist: esper },
];

const initialStep = Math.max(0, steps.findIndex(step => step.id === query.get('step')));
const stepIndex = ref(initialStep);
const settings = ref({ ...BROADCAST_PRESETS.broadcast, format: query.get('format') === '9:16' ? '9:16' : '16:9' });
const decklistPlayerId = ref(steps[initialStep].decklist ?? null);
const showSettings = ref(query.get('settings') === 'on');
const playing = ref(false);
let timer = null;

const step = computed(() => steps[stepIndex.value]);
function go(delta) {
    stepIndex.value = (stepIndex.value + delta + steps.length) % steps.length;
    decklistPlayerId.value = step.value.decklist ?? null;
}
function togglePlay() {
    playing.value = !playing.value;
    window.clearInterval(timer);
    if (playing.value) timer = window.setInterval(() => go(1), 4200);
}

const players = scene.players.map(player => ({ id: player.id, life: player.life, name: player.name }));

const button = (label, onClick, extra = {}) => h('button', { onClick, type: 'button', ...extra }, label);

function demoPlate(playerId, side) {
    const deck = decks[playerId];
    return h('div', { class: `demo-plate demo-plate--${side} dd-bc dd-bc-glass` }, [
        h('div', { class: 'demo-plate__name' }, deck.deckName),
        h(TopThree, { cards: deck.top, labels, listButton: true, onOpenList: () => { decklistPlayerId.value = playerId; } }),
        h(PlanTracker, {
            color: playerId === boros ? '#f5a623' : '#56b4e9',
            labels,
            cards: [...deck.top, ...deck.main],
            cut: playerId === boros ? ['Adeline, Resplendent Cathar'] : [],
            found: playerId === boros ? ['Ragavan, Nimble Pilferer'] : ['Solitude', 'Consider'],
            plan: deck.plans[0],
        }),
    ]);
}

createApp({
    render: () => h('div', { class: 'demo-stage' }, [
        h(PixiGame, { autoPassStops: false, brandName: 'DeepDeck', format: settings.value.format, mode: 'replay', scene, showDiagnostics: false }),
        step.value.id === 'spectator' ? h('div', { class: 'demo-plates' }, [demoPlate(esper, 'top'), demoPlate(boros, 'bottom')]) : null,
        h(BroadcastLayer, {
            analysis,
            cues: step.value.cues,
            decklistPlayerId: decklistPlayerId.value,
            labels,
            matchContext,
            players,
            settings: settings.value,
            'onUpdate:decklistPlayerId': id => { decklistPlayerId.value = id; },
        }),
        chrome ? h('div', { class: 'demo-bar' }, [
            button('◀', () => go(-1)),
            h('span', step.value.name),
            button('▶', () => go(1)),
            button(playing.value ? '❚❚' : '▶ Play', togglePlay),
            button('⚙', () => { showSettings.value = !showSettings.value; }),
        ]) : null,
        showSettings.value ? h('div', { class: 'demo-settings' }, [
            h(BroadcastSettings, { labels, settings: settings.value, 'onUpdate:settings': value => { settings.value = value; } }),
        ]) : null,
    ]),
}).mount('#app');

const style = document.createElement('style');
style.textContent = `
.demo-stage { position: relative; width: 100%; height: 100%; overflow: hidden; }
.demo-bar { position: absolute; top: 10px; left: 50%; z-index: 60; display: flex; gap: 6px; align-items: center; padding: 4px 6px; transform: translateX(-50%); border: 1px solid rgba(255,255,255,.1); border-radius: 20px; background: rgba(8,10,13,.9); color: #ccc; font: 12px system-ui; }
.demo-bar button { padding: 4px 10px; border: 0; border-radius: 14px; background: rgba(255,255,255,.08); color: #eee; cursor: pointer; }
.demo-bar span { min-width: 220px; text-align: center; }
.demo-settings { position: absolute; top: 48px; right: 12px; z-index: 61; }
.demo-plates { position: absolute; inset: 0; z-index: 25; pointer-events: none; }
.demo-plate { position: absolute; left: 96px; width: 320px; padding: 14px 16px; border-radius: 16px; background: #161b22; border: 1px solid rgba(255,255,255,.1); display: flex; flex-direction: column; gap: 12px; pointer-events: auto; }
.demo-plate--top { top: 120px; }
.demo-plate--bottom { bottom: 120px; }
.demo-plate__name { font: 800 20px 'Bahnschrift', sans-serif; letter-spacing: .02em; text-transform: uppercase; }
`;
if (query.get('still') === '1') {
    style.textContent += '.dd-bc, .dd-bc * { animation-duration: 1ms !important; animation-delay: 0s !important; transition-duration: 1ms !important; }';
}
document.head.appendChild(style);
