// Static demo of the match table with the sample scene of the approved mockups.
// Run `npm run demo`, then open http://localhost:5180/?players=2 (or 3, 4), and
// add &view=spectator for the broadcast view, which plays a short sequence.
// &format=9:16 lays the spectator table out for a Short; &stage=short mounts
// it in the broadcast stage with the Short preset (a letterboxed 9:16 frame
// whatever the window's shape).
// ?sandbox=1 shows a sandbox table: one player, no priority, an action bar
// and card menus; the demo host taps cards and puts them in the graveyard.
import { createApp, h, shallowRef } from 'vue';
import { PixiBroadcastStage, PixiGame, pixiDemoScene } from '../src/index.mjs';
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
const sandbox = query.get('sandbox') === '1';
const scene = shallowRef(sandbox ? sandboxScene() : initial);

function sandboxScene() {
    const sample = pixiDemoScene({ players: 2, viewMode: 'player' });
    const me = sample.players.find(player => player.local);
    const menu = [
        { id: 'tap', label: 'Tap / untap', shortcut: 'T' },
        { id: 'graveyard', label: 'Graveyard', shortcut: 'G' },
    ];
    return {
        ...sample,
        combat: [],
        controls: { canAdvance: false, canPassPriority: false, canPassStack: false, showPassPriority: false, showPassStack: false },
        players: [{
            ...me,
            active: true,
            battlefield: me.battlefield.map(card => ({ ...card, menu })),
            hand: me.hand.map(card => ({ ...card, menu: [{ id: 'play', label: 'Play', primary: true }, ...menu.slice(1)] })),
            priority: false,
        }],
        sandbox: {
            actions: [
                { id: 'draw', label: 'Draw', shortcut: 'D' },
                { id: 'untap-all', label: 'Untap all', shortcut: 'U' },
                { id: 'next-turn', label: 'Next turn', primary: true, shortcut: 'N' },
            ],
            notice: 'Sandbox: no rules are enforced.',
        },
        stack: [],
        status: 'Sandbox',
    };
}

// The demo host of the sandbox: the table emits, the host changes the scene.
function sandboxCardAction({ actionId, cardId }) {
    const next = structuredClone(scene.value);
    const me = next.players[0];
    const all = [...me.battlefield, ...me.hand];
    const card = all.find(candidate => candidate.id === cardId);
    if (!card) return;
    if (actionId === 'tap') card.tapped = !card.tapped;
    if (actionId === 'graveyard' || actionId === 'play') {
        me.battlefield = me.battlefield.filter(candidate => candidate.id !== cardId);
        me.hand = me.hand.filter(candidate => candidate.id !== cardId);
        if (actionId === 'play') me.battlefield.push({ ...card, menu: scene.value.players[0].battlefield[0]?.menu ?? [] });
        else me.zones.find(zone => zone.id === 'graveyard')?.cards.push({ ...card, tapped: false });
    }
    me.handCount = me.hand.length;
    scene.value = next;
}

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

const tableProps = () => ({
    autoPassStops: false,
    matchContext,
    brandName: 'DeepDeck',
    mode: viewMode === 'spectator' ? 'replay' : 'play',
    scene: scene.value,
    showDiagnostics: false,
    onPassPriority: () => console.info('pass-priority'),
    onCardClick: payload => console.info('card-click', payload.card?.name, payload.zone),
    onSandboxAction: payload => console.info('sandbox-action', payload.id),
    onSandboxCardAction: sandboxCardAction,
});
const stage = query.get('stage');

createApp({
    render: () => (stage
        ? h(PixiBroadcastStage, { ...tableProps(), bufferFrames: 0, settings: stage })
        : h(PixiGame, { ...tableProps(), format: query.get('format') })),
}).mount('#app');
