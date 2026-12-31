// Static demo of the match table with the sample scene of the approved mockups.
// Run `npm run demo`, then open http://localhost:5180/?players=2 (or 3, 4), and
// add &view=spectator for the broadcast view, which plays a short sequence.
// &format=9:16 lays the spectator table out for a Short; &stage=short mounts
// it in the broadcast stage with the Short preset (a letterboxed 9:16 frame
// whatever the window's shape).
// ?activity=thinking, computing, missing (an Engine without the field) or mine
// (the viewer's own turn) says who the table waits for; &elapsed=<ms>, &labels=en.
// ?storm=<n> gives the viewer's deck a storm card, with n spells cast this turn;
// ?mana=1 (watching) keeps mana in a pool and pays some every few seconds.
// ?sandbox=1 shows the sandbox table: a one-player playtest of a sample deck,
// no engine and no rules (PixiSandboxTable).
import { createApp, h, shallowRef } from 'vue';
import { PixiBroadcastStage, PixiGame, PixiSandboxTable, pixiActivity, pixiDemoScene, pixiLabelsEn, pixiPlayerMarkers } from '../src/index.mjs';
import { pixiDemoImageUrl } from '../src/helpers/PixiDemoScene.mjs';
import { demoMatchContext, demoMultiplayerContext } from './matchContext.mjs';

const query = new URLSearchParams(window.location.search);
const players = [3, 4].includes(Number(query.get('players'))) ? Number(query.get('players')) : 2;
const viewMode = query.get('view') === 'spectator' ? 'spectator' : 'player';
const initial = pixiDemoScene({ players, viewMode });
// `&out=<player id>` shows that player eliminated (greyed board, "out" tag).
for (const id of (query.get('out') ?? '').split(',').filter(Boolean)) {
    const player = initial.players.find(candidate => candidate.id === id);
    if (player) Object.assign(player, { eliminatedTurn: 4, hasLost: true, life: 0 });
}
// ?markers=1: the first two players keep a dungeon and other player markers.
if (query.get('markers') === '1') {
    const [one, two] = initial.players.map(player => player.id);
    const modifiers = [
        { dungeonId: 'builtin-dungeon:undercity', kind: 'dungeonPosition', playerId: one, room: 'Arena' },
        { kind: 'initiative', playerId: one },
        { dungeonId: 'builtin-dungeon:undercity', kind: 'dungeonPosition', playerId: two, room: 'Throne of the Dead Three' },
        { kind: 'cityBlessing', playerId: two },
    ];
    for (const player of initial.players) player.markers = pixiPlayerMarkers(modifiers, player.id);
}
if (query.has('storm')) {
    const player = initial.players.find(candidate => candidate.local);
    if (player) player.storm = { castThisTurn: Number(query.get('storm')) || 0, deck: true, seen: false };
}
// ?zones=1: every seat keeps a commander in its command zone; watching, the viewer's seat
// is about to play the sample graveyard and exile cards. &hand=<n> sizes the open hands.
if (query.get('zones') === '1') {
    const commanders = { ines: 'goyf', jules: 'solitude', mathilde: 'adeline', me: 'ragavan' };
    for (const player of initial.players) {
        const key = commanders[player.id];
        player.zones.push({ cards: [{ actionable: Boolean(player.local) && viewMode === 'player', commander: true, id: `commander-${player.id}`, imageUrl: pixiDemoImageUrl(key), kind: 'zone', name: key, sourceZone: 'commandZone' }], count: 1, id: 'commandZone' });
    }
}
if (viewMode === 'spectator') {
    for (const zone of initial.players.find(player => player.local).zones) {
        for (const card of zone.cards) if (card.actionable) card.raw = { ...card.raw, actionState: { ...card.raw?.actionState, playedBy: 'me' } };
    }
}
if (query.has('hand')) {
    for (const player of initial.players) {
        const count = Number(query.get('hand'));
        player.hand = Array.from({ length: count }, (_, index) => ({ ...player.hand[index % player.hand.length], id: `${player.id}-hand-${index}` }));
        player.handCount = count;
    }
}
// ?top=owner or everyone: the viewer, or the opponent, has a library whose top card is shown;
// in the sandbox, any value gives the sample deck a permanent that shows it.
if (query.has('top')) {
    const player = initial.players.find(candidate => Boolean(candidate.local) === (query.get('top') !== 'everyone'));
    const library = player?.zones.find(zone => zone.id === 'library');
    if (library) library.cards = [{ actionable: Boolean(player.local), id: 'demo-top', imageUrl: pixiDemoImageUrl('ponder'), kind: 'zone', knownToViewer: true, name: 'Ponder', typeLine: 'Sorcery' }];
}
// ?sandbox=1: the table plays a sample deck by itself (PixiSandboxTable).
const sandbox = query.get('sandbox') === '1';
const scene = shallowRef(initial);
const demoCard = (key, name, typeLine, quantity, extra = {}) => ({ imageUrl: pixiDemoImageUrl(key), name, quantity, typeLine, ...extra });
// &opponents=1 (20 life) or 3 (Commander's 40): the sample deck faces passive opponents.
const demoOpponents = query.has('opponents') && {
    startingLife: query.get('opponents') === '3' ? 40 : 20,
    opponents: { count: Number(query.get('opponents')), format: `demo-${query.get('opponents')}`, ...(query.get('opponents') === '3' ? { library: 99, commanderDamage: 21 } : { library: 60 }) },
};
const sandboxDeck = {
    name: 'Sample deck',
    cards: [
        demoCard('mountain', 'Mountain', 'Basic Land — Mountain', 10),
        demoCard('forest', 'Forest', 'Basic Land — Forest', 6),
        // Abilities as a host projects them from the engine's rule IR.
        demoCard('foothills', 'Wooded Foothills', 'Land', 4, { abilities: [{ when: 'activated', steps: [
            { op: 'tap' }, { op: 'loseLife', count: 1 }, { op: 'sacrifice' },
            { op: 'search', filter: { subtypes: ['Mountain', 'Forest'] }, to: 'battlefield', tapped: false, shuffle: true },
        ] }] }),
        demoCard('ragavan', 'Ragavan, Nimble Pilferer', 'Legendary Creature — Monkey Pirate', 4, { manaCost: '{R}', power: '2', toughness: '1' }),
        demoCard('drc', 'Dragon’s Rage Channeler', 'Creature — Human Shaman', 4, { manaCost: '{R}', power: '1', toughness: '1' }),
        demoCard('goyf', 'Tarmogoyf', 'Creature — Lhurgoyf', 4, { manaCost: '{1}{G}' }),
        demoCard('bolt', 'Lightning Bolt', 'Instant', 8, { manaCost: '{R}', manaValue: 1, abilities: [{ when: 'resolve', steps: [{ op: 'hit', count: 3 }] }] }),
        demoCard('ponder', 'Ponder', 'Sorcery', 8, { manaCost: '{U}', abilities: [{ when: 'resolve', steps: [{ op: 'reveal', count: 3, who: 'self' }, { op: 'rest', to: 'libraryTop', order: 'player' }, { op: 'shuffle', may: true }, { op: 'draw', count: 1, who: 'self' }] }] }),
        demoCard('bauble', 'Mishra’s Bauble', 'Artifact', 4, { manaCost: '{0}', abilities: [{ when: 'activated', steps: [{ op: 'tap' }, { op: 'sacrifice' }, { op: 'look', count: 1, who: 'target' }, { op: 'later', when: 'upkeep', steps: [{ op: 'draw', count: 1 }] }] }] }),
        demoCard('saga', 'Urza’s Saga', 'Enchantment Land — Urza’s Saga', 4),
        demoCard('plating', 'Cranial Plating', 'Artifact — Equipment', 4, { manaCost: '{2}' }),
        // A permanent that changes costs, and a cost with X (no art: the table draws their names).
        { name: 'Ruby Medallion', quantity: 4, typeLine: 'Artifact', manaCost: '{2}', costChanges: [{ amount: -1, colors: ['R'] }] },
        { name: 'Crackle with Power', quantity: 4, typeLine: 'Sorcery', manaCost: '{X}{X}{X}{R}{R}' },
        { name: 'Fireball', quantity: 4, typeLine: 'Sorcery', manaCost: '{X}{R}' },
        // Storm: one run per copy, a card by chance, and a cast without paying.
        { name: 'Storm of Memories', quantity: 4, typeLine: 'Sorcery', manaCost: '{2}{R}{R}', manaValue: 4, storm: true,
            oracleText: 'Exile an instant or sorcery card with mana value 3 or less from your graveyard at random. You may cast it without paying its mana cost. If that spell would be put into a graveyard, exile it instead.\nStorm',
            abilities: [{ when: 'resolve', steps: [
                { op: 'random', from: 'graveyard', count: 1, to: 'exile', filter: { any: [{ types: ['Instant'] }, { types: ['Sorcery'] }], manaValue: { max: 3 } } },
                { op: 'castFree' },
            ] }] },
        // Lands that enter tapped: always, unless you pay, unless you control something; a land as a second face.
        { name: 'Ziatora’s Proving Ground', quantity: 2, typeLine: 'Land — Swamp Mountain Forest', entersTapped: true, oracleText: 'This land enters tapped.' },
        { name: 'Stomping Ground', quantity: 4, typeLine: 'Land — Mountain Forest', entersTapped: { life: 2 }, mana: ['{R}', '{G}'], oracleText: 'As Stomping Ground enters, you may pay 2 life. If you don’t, it enters tapped.' },
        { name: 'Arena of Glory', quantity: 2, typeLine: 'Land', mana: ['{R}'], entersTapped: { unless: { filter: { subtypes: ['Mountain'] }, count: 1 } }, oracleText: 'This land enters tapped unless you control a Mountain.' },
        { name: 'Sundering Eruption', quantity: 2, typeLine: 'Sorcery', manaCost: '{2}{R}', manaValue: 3, oracleText: 'Destroy target land. Its controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle.',
            abilities: [{ when: 'resolve', steps: [{ op: 'pick', from: 'battlefield', count: 1, filter: 'land', to: 'graveyard', verb: 'destroy', anyone: true, may: true }, { op: 'manual' }] }],
            faces: [{ name: 'Volcanic Fissure', typeLine: 'Land', mana: ['{R}'], entersTapped: { life: 3 }, oracleText: 'As this land enters, you may pay 3 life. If you don’t, it enters tapped.' }] },
        ...(query.has('top') ? [{ name: 'Demo Lookout', quantity: 20, typeLine: 'Artifact', manaCost: '{0}', showsLibraryTop: true, oracleText: 'You may look at the top card of your library any time.' }] : []),
        demoCard('solitude', 'Solitude', 'Creature — Elemental Incarnation', 2, { zone: 'sideboard' }),
    ],
    tokens: [
        { imageUrl: pixiDemoImageUrl('construct'), makers: ['Urza’s Saga'], name: 'Construct', power: '0', toughness: '0', typeLine: 'Token Artifact Creature — Construct' },
    ],
};

// Spectator sample, one host scene per step: Bêta casts Solitude on the
// Construct, Alpha answers with Lightning Bolt on Thalia (the stack grows in
// the centre), both resolve onto their targets, then combat: a Human blocks
// the Channeler (they clash) and the unblocked Tarmogoyf hits Bêta.
function nextScene(change) {
    const next = structuredClone(scene.value);
    change(next);
    scene.value = next;
}
const seat = (next, id) => next.players.find(player => player.id === id);
const byName = (cards, name) => cards.find(card => card.name.includes(name));
function toZone(player, card, zoneId) {
    player.battlefield = player.battlefield.filter(candidate => candidate.id !== card.id);
    player.zones.find(entry => entry.id === zoneId).cards.push(card);
}
if (viewMode === 'spectator' && query.get('script') !== 'off') {
    const steps = [
        [2500, next => {
            // In 4p Bêta's hand is hidden: borrow the printing shown elsewhere on the table.
            const everyCard = next.players.flatMap(player => [...player.hand, ...player.battlefield, ...player.zones.flatMap(entry => entry.cards)]);
            const solitude = byName(everyCard, 'Solitude');
            next.stack.push({
                card: solitude, controllerId: 'mathilde', detail: 'Exile target creature', id: 'stack-solitude',
                imageUrl: solitude.imageUrl, name: 'Solitude', targets: [{ cardId: 'construct-2' }], type: 'spell',
            });
            next.status = 'Bêta lance Solitude';
            next.evaluation = 0.48;
        }],
        [2600, next => {
            const bolt = byName(seat(next, 'me').hand, 'Lightning');
            const thalia = byName(seat(next, 'mathilde').battlefield, 'Thalia');
            next.stack.push({
                card: bolt, controllerId: 'me', detail: 'Lightning Bolt deals 3 damage', id: 'stack-bolt',
                imageUrl: bolt.imageUrl, name: bolt.name, targets: [{ cardId: thalia.id }], type: 'spell',
            });
            next.status = 'Alpha répond avec Lightning Bolt';
        }],
        [3000, next => {
            const thalia = byName(seat(next, 'mathilde').battlefield, 'Thalia');
            toZone(seat(next, 'mathilde'), thalia, 'graveyard');
            next.stack = next.stack.filter(item => item.id !== 'stack-bolt');
        }],
        [2200, next => {
            const construct = seat(next, 'me').battlefield.find(card => card.id === 'construct-2');
            toZone(seat(next, 'me'), construct, 'exile');
            next.combat = next.combat.filter(link => link.sourceCardId !== 'construct-2');
            next.stack = next.stack.filter(item => item.id !== 'stack-solitude');
            next.evaluation = 0.5;
        }],
        [2200, next => {
            const human = byName(seat(next, 'mathilde').battlefield, 'Human');
            const goyf = byName(seat(next, 'me').battlefield, 'Tarmogoyf');
            next.stack = [];
            next.phase = 'blockers';
            next.combat.push(
                { key: `attack:${goyf.id}:mathilde`, kind: 'attack', sourceCardId: goyf.id, targetCardId: '', targetPlayerId: 'mathilde' },
                { key: `block:${human.id}:drc-1`, kind: 'block', sourceCardId: human.id, targetCardId: 'drc-1', targetPlayerId: '' },
            );
        }],
        [2400, next => {
            const human = byName(seat(next, 'mathilde').battlefield, 'Human');
            toZone(seat(next, 'mathilde'), human, 'graveyard');
            const drc = seat(next, 'me').battlefield.find(card => card.id === 'drc-1');
            drc.raw = { ...drc.raw, state: { damageMarked: 1 } };
            seat(next, 'mathilde').life -= 4;
            next.phase = 'combat';
            next.evaluation = 0.6;
        }],
        // Between games: the host reports each player's sideboard swaps.
        [3600, next => {
            const swap = (key, name, count) => ({ count, imageUrl: pixiDemoImageUrl(key), name });
            const others = next.players.filter(player => !['me', 'mathilde'].includes(player.id));
            const order = ['me', 'mathilde', ...others.map(player => player.id)];
            const plans = [
                { out: [swap('bauble', 'Mishra’s Bauble', 2), swap('ponder', 'Ponder', 1)], in: [swap('solitude', 'Solitude', 2), swap('adeline', 'Adeline, Resplendent Cathar', 1)] },
                { out: [swap('thalia', 'Thalia, Guardian of Thraben', 2)], in: [swap('esper', 'Esper Sentinel', 2)] },
                { out: [], in: [] },
                { out: [swap('consider', 'Consider', 1)], in: [swap('bolt', 'Lightning Bolt', 1)] },
            ];
            next.match = {
                ...next.match,
                phase: 'sideboarding',
                sideboardChanges: order.map((playerId, index) => ({ fromGame: 2, playerId, toGame: 3, ...plans[index] })),
            };
        }],
    ];
    let delay = Number(query.get('delay')) || 0;
    for (const [wait, change] of steps) {
        delay += wait;
        setTimeout(() => nextScene(change), delay);
    }
}

// Spectators see the matchup context; `&context=off` hides it.
const matchContext = viewMode === 'spectator' && query.get('context') !== 'off'
    ? (players > 2 ? demoMultiplayerContext() : demoMatchContext())
    : null;

// The Engine's `activity`, read once: `mine` has a pending decision of the viewer.
const activityName = query.get('activity');
const activityPlayer = initial.players.find(player => player.local === (activityName === 'mine'))?.id;
const elapsedMs = Number(query.get('elapsed')) || 0;
const activity = activityName && pixiActivity({
    computing: { elapsedMs, phase: 'computing', startedAtUnixMs: 1 },
    mine: { elapsedMs, phase: 'awaitingDecision', playerId: activityPlayer, startedAtUnixMs: 1 },
    thinking: { elapsedMs, phase: 'awaitingDecision', playerId: activityPlayer, startedAtUnixMs: 1 },
}[activityName], Date.now() - elapsedMs);

const tableProps = () => ({
    activity,
    ...(query.get('labels') === 'en' ? { labels: pixiLabelsEn } : {}),
    autoPassStops: false,
    matchContext,
    brandName: 'DeepDeck',
    mode: viewMode === 'spectator' ? 'replay' : 'play',
    scene: scene.value,
    showDiagnostics: false,
    onPassPriority: () => console.info('pass-priority'),
    onCardClick: payload => console.info('card-click', payload.card?.name, payload.zone),
});
const stage = query.get('stage');
if (query.get('mana') === '1') {
    initial.players.forEach((player, index) => {
        player.mana = index % 2 ? [{ amount: 3, symbol: 'R' }, { amount: 2, symbol: 'C' }] : [{ amount: 1, symbol: 'W' }, { amount: 2, symbol: 'U' }];
        player.manaSources = { ready: 2, total: 5 };
    });
    let paid = false;
    setInterval(() => {
        paid = !paid;
        scene.value = { ...scene.value, players: scene.value.players.map((player, index) => ({ ...player, mana: paid ? [{ amount: 1, symbol: 'G' }] : initial.players[index].mana })) };
    }, 2000);
}

createApp({
    render: () => (sandbox
        ? h(PixiSandboxTable, { brandName: 'DeepDeck', deck: demoOpponents ? { ...sandboxDeck, ...demoOpponents, cards: query.get('opponents') === '3' ? sandboxDeck.cards.map(card => (card.zone === 'sideboard' ? { ...card, power: '3', quantity: 1, toughness: '2', zone: 'command' } : card)) : sandboxDeck.cards } : sandboxDeck, ...(query.get('labels') === 'en' ? { labels: pixiLabelsEn } : {}) })
        : stage
        ? h(PixiBroadcastStage, { ...tableProps(), bufferFrames: 0, settings: stage })
        : h(PixiGame, { ...tableProps(), format: query.get('format') })),
}).mount('#app');
