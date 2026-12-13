// Static demo of the match table with the sample scene of the approved mockups.
// Run `npm run demo`, then open http://localhost:5180/?players=2 (or 4), and
// add &view=spectator for the broadcast view, which plays a short sequence.
import { createApp, h, shallowRef } from 'vue';
import { PixiGame, pixiDemoScene } from '../src/index.mjs';

const query = new URLSearchParams(window.location.search);
const players = Number(query.get('players')) === 4 ? 4 : 2;
const viewMode = query.get('view') === 'spectator' ? 'spectator' : 'player';
const scene = shallowRef(pixiDemoScene({ players, viewMode }));

// Spectator sample: Bêta answers with Solitude's evoke trigger on the
// Construct, then the Channeler connects. Each step is a new host scene.
function nextScene(change) {
    const next = structuredClone(scene.value);
    change(next);
    scene.value = next;
}
if (viewMode === 'spectator' && query.get('script') !== 'off') {
    const steps = [
        [2500, next => {
            const beta = next.players.find(player => player.id === 'mathilde');
            const solitude = beta.hand.find(card => card.name === 'Solitude');
            next.stack.push({
                card: solitude, controllerId: 'mathilde', detail: 'Exile target creature', id: 'stack-solitude',
                imageUrl: solitude.imageUrl, name: 'Solitude', targets: [{ cardId: 'construct-2' }], type: 'spell',
            });
            next.status = 'Bêta lance Solitude';
            next.evaluation = 0.48;
        }],
        [2600, next => {
            const alpha = next.players.find(player => player.id === 'me');
            const construct = alpha.battlefield.find(card => card.id === 'construct-2');
            alpha.battlefield = alpha.battlefield.filter(card => card !== construct);
            alpha.zones.find(zone => zone.id === 'exile').cards.push(construct);
            next.combat = next.combat.filter(link => link.sourceCardId !== 'construct-2');
            next.stack = next.stack.filter(item => item.id !== 'stack-solitude');
        }],
        [2400, next => {
            next.players.find(player => player.id === 'mathilde').life -= 3;
            next.phase = 'combat';
            next.evaluation = 0.58;
        }],
    ];
    let delay = 0;
    for (const [wait, change] of steps) {
        delay += wait;
        setTimeout(() => nextScene(change), delay);
    }
}

createApp({
    render: () => h(PixiGame, {
        autoPassStops: false,
        brandName: 'DeepDeck',
        mode: viewMode === 'spectator' ? 'replay' : 'play',
        scene: scene.value,
        showDiagnostics: false,
        onPassPriority: () => console.info('pass-priority'),
        onCardClick: payload => console.info('card-click', payload.card?.name, payload.zone),
    }),
}).mount('#app');
