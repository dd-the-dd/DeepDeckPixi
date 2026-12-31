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
host's language; an English host passes `pixiLabelsEn`, every label in English,
whole or spread with its own overrides, and `showDiagnostics: false` hides the renderer name and the
frame-rate counter from players. A scene may carry `subtitle` (for example the
matchup), shown beside the brand, and `turn` / `log` for the turn track and
the game log.

## Sandbox table (playtest)

`PixiSandboxTable` is the same table in sandbox mode: a one-player playtest
with no engine, no rules and no request. Give it a deck and it runs by itself:
shuffle, opening hand and London mulligan, draw, next turn and extra turns,
play a card (a land or a permanent takes its row, an instant or a sorcery goes
on the stack), move a card to any zone (hand, battlefield, graveyard, exile,
library top or bottom, command zone, sideboard), tap and untap, +1/+1 and other
counters, the deck's tokens and token copies, life, and restart.

A click on a pile (the library, the graveyard, exile and so on) opens its
viewer: at the top, how many cards and what to do with the pile; then the card
filter, a name to search for, and the cards. From the library, draw, mill, exile, look at or
bottom the top N, or shuffle; from the graveyard, exile, the
sideboard or the command zone, move every card to another zone or shuffle them
into the library. It is one generic operation, `zone:<from>:<to>`
(`pixiSandboxGameZoneMenu`), not one button per card.

The top card of a library lies face up beside the seat, with the number of cards, when the
viewer may see it: a match gives that card alone (`knownToViewer`), from the Engine's
`libraryTops`; a playtest shows it (`topShown`) while a card with `showsLibraryTop` is on the
battlefield. Hovered or tapped it is read large; it offers what can be done with it.

A click on the library shows no card (`closed: true` on the scene's zone): its window
has How many and the operations, no name, no picture. "Look at the top N" turns up those
cards only, with their menus. Search opens the whole window, filters included, with the
cards in their real order, numbered from the top. Nothing is shuffled by closing it:
Shuffle is one click away there, and "Take it (then shuffle)" does both. The window is
face down again the next time. In a match the library stays hidden.

**Passive opponents** (`deck.opponents`): zero to three seats that never act, so the player sees
what the deck does. They use the table's own opponent seats. An attack taps the creatures and
deals their power at once, to one opponent or split between several; a step that says who
(`opponent`, `target`, `targetOpponent`, `each`) makes them lose life, draw, discard or mill, and
the table asks which one only when there is a choice. Their cards are counts, never names: the
library starts at the deck's size less the opening hand and loses one card each round, their own
draw (they discard down to seven). One dies at no life, ten poison, the format's commander damage,
or when it must draw from an empty library; the seat says on which turn and why, and the game goes
on. Arrows correct every count. The Opponents window changes their number and life, and lists this
game's damage, mill, cards drawn and mana paid from the pool, turn by turn. They have no blockers
and no answers. Without `deck.opponents` the table is the one-player playtest, unchanged.

**The card filter** (`PixiCardFilter`, over the pure `PixiSandboxFilter`) is the same in
every pile's window, the library's Search and the random pick. A box per card type and
colour, a number (mana value, power, toughness) and a typed creature type; each click on a
box goes to the next state: + OR, & AND, ⊘ NOT, then off. A card fits when it has every
AND, no NOT, and one OR at least when there are some. The filter is written as a sentence
under the boxes, with Clear. A creature type is matched as a whole word, and a changeling
has them all.

**Random** (the dock, or a pile's window) picks N cards by chance from the hand, the
graveyard, the library, exile or the sideboard, among those that fit the filter, shows them, then moves
them where the player says or leaves them. "Discard at random" is one click. The library never says how many of its
cards fit, and the others keep their order. Cards set aside in the free area are in none
of these zones.

**Entering tapped**: a deck card with `entersTapped: true` enters tapped, however it arrives.
With a condition the table asks, the price on the button ("Pay 2 life: untapped"), and never
answers by itself: `{ life: 2 }`, `{ unless: { filter, count } }`, or `{}` for any other one. An effect that
says tapped wins; a card put back from the free area is not asked about. A card's other `faces` (a modal or a split card)
are in its menu, each with its own type, cost, abilities and `entersTapped`.

A card may carry `abilities`, as the host projected them from the engine's
rule IR: each ability is its steps in order, costs first (tap, sacrifice, lose
life, discard), then effects (draw, mill, exile the top N, look, create a named
token, search the library). A card's menu starts with them: one entry runs a
whole ability ("Tap, Lose 1, Sacrifice, Search"), then each step stays on its
own, then the generic moves; from the hand, "Play: Mill 3" plays the card and
runs it. Every step goes through one table of steps over the generic
operations, with one log line each; no code per card. A search opens the
library to pick a card that fits its filter (where it goes and the shuffle come
from the ability, or the player picks the destination); a discard waits for
cards picked in hand. A step the projection could not express (`manual`) pauses
the run until the player says Done.

The steps that order cards are few, and shared by every card:

- `pick`: N cards of any zone but the library (hand, graveyard, battlefield, exile,
  sideboard, revealed cards), one tap each, go to a destination: discard, reanimate,
  sacrifice, imprint, a wish. With `act`, permanents are tapped, untapped or given
  counters where they are. `choose` is the same among revealed cards; with
  `filters` it takes one card of each ("a card of each type").
  The step's `verb` (`destroy`, `exile`, `sacrifice`, `return`) is the word on the buttons and
  in the log; without it they name the destination. With `anyone`, a removal aimed at any
  permanent: "An opponent's permanent" is the main button, "Destroy one of mine" the second, and
  nothing is asked when the player has no legal target.
- `rest`: what is still revealed goes away, in the order the player picks
  (`order: 'player'`, one click to leave it as it lies), at random or as it lies.
- `sort`: scry and surveil; each card shows a button per place, one tap each.
- `shuffle`, and `may` on any step: yes or no first ("you may shuffle"); `skip`
  leaves out the steps that go with it when the answer is no.

A card a permanent's ability exiles (`pick`, `choose`, `exileTop`, not as a `cost`)
stays with it: the table shows it under the permanent, tapped, its art beside it, until
either one leaves. A deck card with `linkedMana` taps for that many mana of a colour of
the cards exiled with it (Chrome Mox). A match shows the engine's linked exiles the same way
(`linkedTo` on the exiled card).

The others need no choice, or one click:

- `moveAll` (discard the hand, return all creature cards) and `revealUntil` (then
  `rest` or `choose` moves what was revealed).
- `gainLife`, `loseLife` and `draw`: a number, or `per: 'manaValue'` (power,
  toughness) of the cards the ability just picked.
- `addMana`: fixed mana, or a colour chosen once per mana; it goes to the pool.
- `counter`, `untap`, `move` (the card itself) and `loyalty`.
- `exileTop` with `play`: those cards are marked in exile and offered as "Play … from
  exile" this turn, or until the end of the next one.
- `later`: steps offered at the next upkeep.
- `random`: cards of a zone that fit a filter, picked by chance, go to another one.
- `castFree`: "Cast it for free", for the cards just taken; X is 0, and they go to exile.
- `hit`: damage or life loss for a player who is not there: a log line.

A step with `ask` in place of `count` ("create X tokens", "draw a card for each artifact") asks
for the number first; steps with the same `ask` share the answer, and `x` is the X the card was
cast with. An ability with a `zone` (`hand` for cycling, `graveyard`, `exile`, `stack`) is on the
card's menu there, and only there; run from the hand, it does not play the card.

`either` asks one question: which mode (`ask: 'mode'`), or whether the card's condition is met
(`ask: 'condition'`); only the steps of the answer run. A spell with storm runs its ability once per copy,
then for itself: a copy that asks nothing goes by itself, and "Stop the copies" ends them.

One rule for the order: cards put in a library one by one read from the top
down, so the first one picked is the highest; the prompt lists them as they go.

Triggers are not rules: a
spell put on the stack, or a permanent with an "enters" ability, only gets it
offered in one click, never run; a new turn clears the offers. The same goes for
the upkeep, the draw step, a spell cast, a permanent that enters (landfall), and
the card's own death or departure; a trigger that happened twice says "×2".
Triggers the table does not see happen (the main phase, combat, the end step, an
attack, damage dealt, a Saga's chapter, anything else) are on the menu of the
permanent, first, with when they trigger: "End step: You may: All Land cards from
Hand to Battlefield, Discard your hand".

A draw can be replaced by dredge. When the turn is passed (or any other draw is
made: the Draw command, Draw N, an ability) and the graveyard holds a card whose rules
text (`oracleText`) says "Dredge N", with N cards or more in the library, the draw waits: the
dock asks to draw or to dredge, one button per different card. Dredging mills N and
returns that card to the hand. Each card of a larger draw is asked on its own. The turn
cannot be passed until the draw is answered. Without such a card nothing is asked.

A spell without any projected step is offered "By hand": its rules text and Done. Only the
buttons its own text gives are shown there.

Tapping a permanent that makes mana fills the seat's mana pool. The playtest shows it as
six counters, always there and in the same order (`player.manaCounters`: W, U, B, R, G,
colourless), each with an up and a down arrow to correct it by hand, never under 0; the log
groups the clicks made in a row. A match keeps its row of symbols (`player.mana`), without
arrows: the Engine owns that pool. A card's `mana` gives what it taps for (`["{G}"]`, `["{C}{C}"]`, one
entry per colour of a choice), and a land without it taps for its basic land
types. One kind of mana: Tap (T, a double-click) makes it; several: the menu
has "Tap for {U}", "Tap for {R}". A deck with a `storm` card shows a Storm
counter by the seat's zones, one more for each card cast (never a land). A new
turn empties the pool and starts storm at 0; the seat's menu also empties the
pool.

Casting a card pays for it from the pool: from the hand, the command zone, or exile when
an ability lets the player play it (a land, a card moved by hand or put into play by an
ability pays nothing). The deck card's `manaCost` is read symbol by symbol. The payment
keeps, when it can, the colours the rest of the hand needs. Hybrid takes any of its
colours, Phyrexian mana is paid with mana when the pool has it (else the log leaves the
life to the player), snow takes any mana. Nothing is ever blocked: when the pool is
short, the card is played, the pool is left alone and the log says what is missing, as
does the line by the turn until the next action. A
cost with X asks for X first, up to what the pool can pay. There is no commander tax.

A permanent can change what spells cost while it is on the battlefield, with
`costChanges` on its deck card: `[{ amount: -1, colors: ['R'] }]` for Ruby Medallion.
`amount` is generic mana, less when negative; the conditions are `colors` (one of
them), `colorless`, `filter` (types, as in an ability), `from` and `notFrom` (`hand`,
`command`, `exile`). Changes add up, and only the generic part of a cost goes down,
never below none. The card's menu shows the cost now: "Play for {1}{R}".

A card named among the `makers` of a token of the deck has "Create Treasure (free)" in its
menu in every zone, one entry per token, with a number beside it (first the count its own
steps give, else 1). It costs nothing and does not depend on a known ability.

A permanent gives abilities to others with `grants`: `[{ attached: true, abilities, mana }]`
for the permanent it is attached to, or `filter` (and `other`: not itself) for yours that
fit. They are on the menu of the card that has them, which pays their costs.

A Saga enters with one lore counter and gets one more each turn after the draw; the chapters
it reaches are offered. An `activated` ability with `chapters` is on its menu from the first
of them on, or always when the Saga has no counter left.

There is no options bar. The game commands (keep, mulligan, pass turn, extra
turn, draw, untap all, resolve, restart) sit in the bottom-right dock a match
uses, the primary one where the pass button sits. The opening hand is the same as
in a match (`pixiMulliganActions`): Keep or Mulligan, then the cards for the
bottom, then turn 1. Until then the state refuses every other action but Restart, and no
card, pile or seat has a menu; `deck.freeMulligans` is 1 in Commander, and a host sends an
Engine decision's commands with `scene.controls.actions:
pixiMulliganDecisionActions(decision, { events, freeMulligans })` and receives
`dock-action`. The primary one is Resolve while a spell is on
the stack, Pass turn (untap, draw, the next turn) otherwise. Offers and the pick
in progress sit above them. Life and the deck's tokens are in the seat's menu (click the
portrait); pile operations in the pile's viewer. Menus are one floating layer
(`PixiFloatingMenu`) over the whole page: they flip above or left when the page
lacks room and scroll past its height, so no parent box clips them.

```js
import { PixiSandboxTable } from '@deepdeck/pixi';

h(PixiSandboxTable, {
    deck: {
        name: 'Mono-Red',
        cards: [{ name: 'Mountain', quantity: 20, typeLine: 'Basic Land — Mountain', imageUrl }, ...],
        // zone: 'sideboard' or 'command' (a commander or a companion) keeps a card out of the library
        tokens: [{ name: 'Goblin', typeLine: 'Token Creature — Goblin', power: '1', toughness: '1', imageUrl, makers: ['Goblin Instigator'] }],
        startingLife: 20,
        opponents: { count: 1, library: 60, format: 'legacy' },  // Commander: { count: 3, library: 99, commanderDamage: 21 }
    },
    labels,         // the table's text (defaultPixiLabels)
    sandboxLabels,  // the actions, menus and log (defaultPixiSandboxGameLabels)
    onChange: state => {},
});
```

Each card opens a menu of what it can do where it stands; a double-click
plays it (taps it on the battlefield). A card can also be dragged: while it is
held, the zones it may go to appear where they are (the piles that are only a
number, over the seat), and an Equipment or an Aura can be dropped on a permanent.
Everything else outside the battlefield is the **free area**: a card dropped there,
from any zone, stays exactly there, set aside from the game (zone `free`, each card
with its `place` in fractions of the table). It is not in play, costs nothing, triggers
nothing and stays over the turns; it can be moved again or dragged to any zone (a
permanent is put back, not cast). Restart clears it. On a touch screen one tap taps a permanent (or opens the menu of
any other card) and a long press opens the menu. The command and menu letters work from the
keyboard: a card's letters act on the card under the pointer, wherever it is shown (hand,
battlefield, stack, unrolled zones, free area, zone windows), found again at each press, so a still pointer
acts on the card that slid under it. They do what its menu offers, nothing else. The pure pieces (`createPixiSandboxGame`, `pixiSandboxGameReduce`,
`pixiSandboxGameScene`, `pixiSandboxGameAction`) are exported for hosts that
keep the state themselves. A scene with `sandbox` drawn by `PixiGame` shows its
commands in the dock, its offers, its pick, the seat's menu and the cards' menus.
`npm run demo`, then `/?sandbox=1`, plays a sample deck; `&opponents=1` or `3` adds passive opponents.

## Who controls the stack

Each stack object (a spell, an ability or a trigger) shows its controller: a
ring of the seat's colour around its card on the table, a band of that colour
on its entry in the stack drawer with a dot and the seat's name, and "Controlled
by …" on hover. The controller is the engine's, never guessed: the scene's stack
item carries it as `controllerId`, `controllerKey` or `raw.controller` (the
projection of a game session keeps the engine's `controller` as
`controllerKey`), matched to a seat's `id` (`pixiStackController`). An object
without one shows no mark.

## Player markers

A player's dungeon, the initiative, the monarch, the city's blessing and the Ring
show as cards after their permanents. A dungeon outlines the room the player is
in and names it. `projectGameSessionView` reads them from the engine's
`ruleModifiers` into `player.markers`; the table takes a scene player's `markers`,
else those of its `raw` player. A host that trims its frames keeps the modifiers
listed in `PIXI_MARKER_MODIFIERS`.

## Summoning sickness

A creature with summoning sickness wears a small "Zz" disc in its top-right
corner on the battlefield, and the preview of a hovered card says what it means
(label `summoningSick`). The flag is the host's, never worked out by the table
(`pixiSummoningSick`): the engine's `summoningSick` on the permanent (the
projection keeps it as `state.summoningSick`), except for a creature whose
effective keywords include `haste`, which can attack. Without an engine, the
sandbox marks a creature that arrived this turn, until the next turn.

## Cards of other zones, with the hand

Playing or watching, with two players or more, the hand also shows the cards its player may play from
elsewhere, framed and named by zone: yellow, the commander while it is in the command zone; violet, a
graveyard card; red, an exiled one. They stay in their pile, are not in the hand's count, and a click on
one is a click on the card in its pile.

A graveyard or exile card appears only when the Engine says it can be cast or played now. Playing: its
actions (`actionState.options`) or its playable cards (`actionState.plays`). Watching: `actionState.playedBy`, a
player id, which `projectGameSessionView` sets from the frame's `selectedAction`, never for a face-down
card. A frame names only the action chosen, so a watched card appears on the frame that plays it; a host
that knows every playable card may set `playedBy` itself. `scene.layers.handCastables: false` hides them.

## Visual preferences

The settings menu (⚙, bottom right: among a live seat's buttons, in the dock
everywhere else) has a "Visual preferences" section. Each preference is
declared once in `PIXI_VISUAL_PREFERENCES` (key, label, kind, default, and
optionally the view modes that show it); the section draws a checkbox or a
choice for each entry, so a new preference needs no menu code. The choices are
saved on the device (`deepdeck-pixi:visual-preferences`) and are the same in a
sandbox, a match and a spectated game. The `visualPreferences` prop gives the
host's defaults; the viewer's choice wins.

- **Unrolled zones** (`zoneListGraveyard`, `zoneListExile`, `zoneListSideboard`,
  `zoneListOpponents`, `zoneListPinned`): the local player's graveyard and exile,
  and in a sandbox their sideboard, lie around the board as real cards, like on a
  real table: the graveyard in a column on the left, its titles showing and the
  newest card whole; exile in a row at the bottom beside the hand; the sideboard
  in a row along the top. They are the cards themselves: preview, click (the menu
  in a sandbox, the host's action in a match), letters, drag. `pixiBoardZones`
  places them in the room the seat, the hand, the dock and the cards set aside
  leave: many cards tighten, then scroll; a full hand sends exile to its other
  side, or over the graveyard; a zone without room keeps its chip. An empty pile takes
  no room, and a pile's chip always opens the viewer. `zoneListPinned` off rolls
  them all up. `zoneListOpponents` (off by default) adds the opponents' piles, as
  lists of names under their seats: their half of the table has no room for the
  cards. A face-down card only shows its back. A match on a table under 700px wide
  has no margin for them. Players' seats only (and the Standard spectator view).
- **Spectator presentation** (`spectatorPresentation`, spectators only):
  `artistic`, the default, is the broadcast view (scoreboard, story rail,
  cinematics); `standard` shows the table as a player sees it, without any
  action. Same table, other layers (`pixiTableLayers(mode, { presentation })`).
- **Animate card moves** (`animateCardMoves`, on by default): a card drawn,
  milled, discarded, exiled from the top or shuffled back flies from one zone
  to the other, face up when the scene shows it, face down otherwise. The
  moves are read from two consecutive scenes (`zoneMoveEvents`, also the
  `move` events of the broadcast's `transitionEvents`), so a match, a
  spectated game and a sandbox show the same flights with nothing more from
  the engine. Hidden zones only change size: when two of them lose cards in
  one step (an opponent's discard and a mill), which card came from where is a
  guess, marked `ambiguous`. `prefers-reduced-motion` turns the flights off.

## Who the table waits for

A live table takes an `activity` prop: the Engine's `activity`, sent beside the
frames of `GET /game/sessions/<id>/spectator`. Once a wait passes one second,
the table says "Robo is thinking" or "Engine is computing" with the seconds.

```js
h(PixiGame, { activity: pixiActivity(packet.activity, lastFrameAt), scene });
```

- An Engine without the field gives a neutral "Waiting…", counted from
  `lastFrameAt` (`Date.now()` when the newest frame arrived).
- A replay or a paused table waits for no one: pass null. A player's table takes
  it only once it shows the newest frame.
- A watched game always keeps the notice, at one place: it names a wait after
  0.3 s, keeps the last one named through quicker steps, and lights the thinking
  player's plate. `activity.behind` counts the actions received and not shown yet, told from three
  ("+3 to show"); `PixiBroadcastStage` adds its own delayed frames to it.
- The viewer's own turn shows nothing. The texts are the `activity` labels.
- `activity.forPlayerId`, sent while a player makes another's decisions, turns the
  notice into "Ann decides for Robo".

Beside the name of each watched board, the table writes that player's mana: the
sources still untapped (`players[].manaSources`, from `pixiManaSources`: printed
abilities only), the pool by colour, and what was just paid, for three seconds. The
Engine pays in the step that casts the spell, so the pool is most often empty in
every frame: the amount paid is read from the `manaAbilityActivated` events
(`pixiManaPaid`). A recording without the events' `detail` shows less.

## A player who controls another

The Engine's `decision.playerId` is the player a decision is made for, and
`decision.decidedByPlayerId`, present only under such a control, the one who
answers. `decidingPlayerId(decision)` reads both; the projection carries
`decisionPlayer`, `decidingPlayer` and, on each player, `controllerKey`. The
controlled hand is `knownToViewer` for a controller whose role is `human`, and
stays face down for everyone else.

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
