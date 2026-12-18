# DeepDeckPixi

DeepDeckPixi is the independent public rendering package for DeepDeckEngine.
It contains the PixiJS game table, the pure session-to-scene projection, live
replay merging, and the `ddl-pixi-replay-v2` Web Component used by non-Vue
hosts.

Deep Deck League navigation, accounts, matchmaking and statistics are not part
of this repository. Game rules and state mutation remain authoritative in the
Rust [`DeepDeckEngine`](https://github.com/dd-the-dd/DeepDeckEngine) repository.

## Develop

Use Node.js 22 or newer:

```powershell
npm ci
npm test
npm run lint
npm run build
```

## Use from Vue

```js
import { PixiGame, projectGameSessionView } from '@deepdeck/pixi';
import '@deepdeck/pixi/style.css';
```

`PixiGame` accepts a versioned scene and emits action identifiers; it does not
decide whether an action is legal. Hosts may inject `brandName` and
`brandLogoUrl`, which keeps DeepDeck Local visually distinct from Deep Deck
League without forking the renderer. `labels` replaces any visible text
(see `defaultPixiLabels`; an empty hint hides it) so the table reads in the
host's language, and `showDiagnostics: false` hides the renderer name and the
frame-rate counter from players. A scene may carry `subtitle` (for example the
matchup), shown beside the brand, and `turn` / `log` for the turn track and
the game log.

## Sound

The table plays original procedural music and effects (WebAudio, no samples, no network) when it gets a `sound` prop; without it, it stays silent. `PixiBroadcastStage` takes the same prop and adds its director's tension and stingers.

```js
h(PixiGame, {
    scene,
    sound: {
        settings: { enabled: true, volume: 25, music: 20, effects: 100, chimes: false, theme: 'auto' },
        decks,          // decklists' cards ({ typeLine, manaCost, quantity }) for the automatic theme
        gameKey,        // one game: 'shuffle' keeps one theme per game
        signal,         // { id, cue, amount }: one effect per new id (see matchCue)
        layer,          // optional: the host's music layer; otherwise the scene's
        resetKey,       // a new value cuts the sounding effects (a seek, a new game)
    },
    onSoundState: ({ running, needsGesture, error, theme }) => {},
});
```

`theme` is `auto` (from the decks' colours, creature types and artifacts), `shuffle` (a new theme each game), or one of `MUSIC_THEMES`: Arena, Sylvan Grove (elves), Artifice Foundry (artifacts), Savanna Pride (cats), Crypt & Bog (undead), Dragonfire, Tides & Stars (sea and cosmos), Goblin Ruckus and Celestial Plains (angels). Each theme has calm, tension and climax layers. The music is original and only evokes the planes in general terms. `PixiMatchAudio` is the same controller without Vue, and `currentSoundGraph()` gives a video recorder the live mix.

## Use the replay host

```js
import {
  registerPixiReplayV2Element,
} from '@deepdeck/pixi/replay-element';

registerPixiReplayV2Element();
```

Set the element's `clientUrl` and `trace` properties. Live updates preserve the
iframe when the game identity is unchanged, while `replay-close` only asks the
host to close it.

See [compatibility.json](compatibility.json) before updating either public
repository. Consumers must pin a release or commit SHA rather than `main`.
