// Static demo of the match table with the sample scene of the approved mockup.
// Run `npm run demo`, then open http://localhost:5180/?players=2 or ?players=4.
import { createApp, h, shallowRef } from 'vue';
import { PixiGame, pixiDemoScene } from '../src/index.mjs';

const players = Number(new URLSearchParams(window.location.search).get('players')) === 4 ? 4 : 2;
const scene = shallowRef(pixiDemoScene({ players }));

createApp({
    render: () => h(PixiGame, {
        autoPassStops: false,
        brandName: 'DeepDeck',
        scene: scene.value,
        showDiagnostics: false,
        onPassPriority: () => console.info('pass-priority'),
        onCardClick: payload => console.info('card-click', payload.card?.name),
    }),
}).mount('#app');
