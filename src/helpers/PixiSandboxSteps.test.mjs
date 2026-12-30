import { describe, expect, test } from 'vitest';
import {
    createPixiSandboxGame, defaultPixiSandboxGameLabels, pixiSandboxGameAction, pixiSandboxGameCardMenu, pixiSandboxGameOffers, pixiSandboxGameReduce, pixiSandboxGameScene, pixiSandboxZoneOf,
} from './PixiSandboxGame.mjs';
import { pixiSandboxAbilities, pixiSandboxSearchMatches } from './PixiSandboxAbilities.mjs';
import { pixiSandboxBar } from './PixiSandbox.mjs';
import { pixiSandboxVerbLabels, pixiSandboxVerbLabelsFr } from './PixiSandboxVerbs.mjs';

/** A kept game of 40 Plains and `cards` (`{ name: { at, ...card } }`), each in its zone. */
function game(cards, extra = {}) {
    const deck = { cards: [{ name: 'Plains', quantity: 40, typeLine: 'Basic Land — Plains' }, ...Object.entries(cards).map(([name, { at: _, ...card }]) => ({ name, quantity: 1, ...card }))] };
    let state = pixiSandboxGameReduce(createPixiSandboxGame(deck, 5), { type: 'keep' });
    for (const [name, { at = 'hand' }] of Object.entries(cards)) {
        const id = Object.keys(state.cards).find(key => state.cards[key].name === name);
        const zones = Object.fromEntries(Object.entries(state.zones).map(([zone, ids]) => [zone, ids.filter(entry => entry !== id)]));
        state = { ...state, zones: { ...zones, [at]: [...zones[at], id] } };
    }
    return { ...state, ...extra };
}
const idOf = (state, name) => Object.keys(state.cards).find(id => state.cards[id].name === name);
const play = (state, ...actions) => actions.reduce((current, action) => pixiSandboxGameReduce(current, action), state);
const click = (state, actionId) => {
    const action = pixiSandboxGameAction(state, { kind: 'action', actionId });
    expect(action, actionId).not.toBeNull();
    return pixiSandboxGameReduce(state, action);
};
const offer = (state, name) => click(state, pixiSandboxGameOffers(state).find(entry => entry.label.startsWith(name)).id);
const pickOf = state => pixiSandboxBar(pixiSandboxGameScene(state)).pick;
const hints = state => pickOf(state).hints.map(hint => hint.label);
const zone = (state, name) => pixiSandboxZoneOf(state, idOf(state, name));
const spell = (steps, rest = {}) => ({ typeLine: 'Sorcery', abilities: [{ when: 'resolve', steps }], ...rest });

describe('the verb of the card, and whose permanent it takes', () => {
    const removal = (rest = {}) => spell([{ op: 'pick', from: 'battlefield', count: 1, to: 'graveyard', filter: { types: ['Creature'] }, may: true, anyone: true, verb: 'destroy', ...rest }, { op: 'gainLife', per: 'manaValue' }, { op: 'draw', count: 1 }]);
    const bear = { typeLine: 'Creature — Bear', manaValue: 2, at: 'battlefield' };
    const cast = (state, name = 'Doom') => offer(play(state, { type: 'play', id: idOf(state, name) }), name);

    test('an opponent\'s permanent is the main answer; the rest of the spell goes on', () => {
        const start = game({ Doom: removal(), Bear: bear });
        const played = play(start, { type: 'play', id: idOf(start, 'Doom') });
        expect(pixiSandboxGameOffers(played)[0].label).toBe('Doom: Destroy 1, Gain life equal to its mana value, Draw 1');
        let state = cast(start);
        expect(pickOf(state)).toEqual(expect.objectContaining({ title: 'Doom: Destroy 1', stop: '', pickable: [idOf(state, 'Bear')] }));
        expect(pickOf(state).hints.map(({ label, quiet }) => [label, quiet])).toEqual([['An opponent\'s permanent', undefined], ['Destroy one of mine', true]]);
        expect(click(state, 'pick-stop'), 'no third way out').toEqual(state);
        state = click(state, 'pick-theirs');
        expect([state.pending, zone(state, 'Bear'), zone(state, 'Doom'), state.life]).toEqual([null, 'battlefield', 'graveyard', 20]);
        expect(state.log).toEqual(expect.arrayContaining([
            'Doom: Destroy 1 (an opponent\'s permanent).', 'Doom: Gain life equal to its mana value: by hand, that card is an opponent\'s.',
        ]));
        expect(state.zones.hand).toHaveLength(start.zones.hand.length);
    });

    test('one of mine: the second button, then the card, or the card at once', () => {
        const start = cast(game({ Doom: removal(), Bear: bear }));
        const asked = click(start, 'pick-mine');
        expect([pickOf(asked).text, hints(asked)]).toEqual(['Choose it on the battlefield.', ['An opponent\'s permanent']]);
        for (const state of [start, asked]) {
            const done = play(state, pixiSandboxGameAction(state, { kind: 'pick', cardId: idOf(state, 'Bear') }));
            expect([zone(done, 'Bear'), done.life]).toEqual(['graveyard', 22]);
            expect(done.log).toContain('Bear: destroyed.');
        }
    });

    test('no legal target of mine: a log line, no question', () => {
        const state = cast(game({ Doom: removal() }));
        expect([state.pending, zone(state, 'Doom')]).toEqual([null, 'graveyard']);
        expect(state.log).toContain('Doom: Destroy 1, no target of mine.');
    });

    test('each verb has its words; without one, the destination, never a sacrifice', () => {
        const words = { destroy: ['Destroy 1', 'Bear: destroyed.'], sacrifice: ['Sacrifice 1', 'Bear: sacrificed.'], exile: ['Exile 1', 'Bear: exiled.'], return: ['Return 1 to hand', 'Bear: returned to hand.'], odd: ['1 to Graveyard', 'Chose Bear: to Graveyard.'] };
        for (const [verb, [label, said]] of Object.entries(words)) {
            const start = game({ Doom: spell([{ op: 'pick', from: 'battlefield', count: 1, to: 'graveyard', verb }]), Bear: bear });
            const played = play(start, { type: 'play', id: idOf(start, 'Doom') });
            expect(pixiSandboxGameOffers(played)[0].label).toBe(`Doom: ${label}`);
            expect(play(cast(start), { type: 'pick', id: idOf(start, 'Bear') }).log).toContain(said);
        }
        const own = { typeLine: 'Creature', at: 'battlefield', abilities: [{ when: 'activated', steps: [{ op: 'sacrifice', verb: 'destroy' }, { op: 'draw', count: 1 }] }] };
        const state = game({ Wall: own });
        expect(play(state, { type: 'ability', id: idOf(state, 'Wall'), ability: 0 }).log).toContain('Wall: destroyed.');
    });

    test('something that goes with it can still be declined, and French has every word', () => {
        const state = cast(game({ Doom: removal({ skip: 2 }), Bear: bear }));
        expect(pickOf(state).stop).toBe('Choose none');
        expect(click(state, 'pick-stop').log).not.toContain('Drew 1.');
        expect(Object.keys(pixiSandboxVerbLabels).filter(key => !pixiSandboxVerbLabelsFr[key])).toEqual([]);
        const french = { ...defaultPixiSandboxGameLabels, ...pixiSandboxVerbLabelsFr };
        expect(pixiSandboxGameScene(state, french).sandbox.pick.hints.map(hint => hint.label)).toEqual(['Un permanent adverse', 'Détruire un des miens']);
    });
});

describe('random pick', () => {
    const bear = { typeLine: 'Creature — Bear', manaValue: 2, power: '2', toughness: '2' };
    const pile = { Bear: { ...bear, at: 'graveyard' }, Ox: { ...bear, typeLine: 'Creature — Ox', manaValue: 4, at: 'graveyard' }, Bolt: { typeLine: 'Instant', manaValue: 1, at: 'graveyard' } };
    const ask = (state, event) => {
        const action = pixiSandboxGameAction(state, { kind: 'random', ...event });
        return action ? pixiSandboxGameReduce(state, action) : state;
    };

    test('picks among the cards that fit, shows them where they lie, then sends the chosen ones', () => {
        let state = click(game(pile), 'random:graveyard');
        expect(pixiSandboxBar(pixiSandboxGameScene(state)).random).toEqual(expect.objectContaining({
            zone: 'graveyard', picked: null, types: [{ type: 'creature', count: 2 }, { type: 'instant', count: 1 }], numbers: ['manaValue', 'power', 'toughness'], creatureTypes: ['Bear', 'Ox'],
        }));
        state = ask(state, { verb: 'pick', count: 3, words: 'Creature', filter: [{ kind: 'type', value: 'creature', state: 'and' }] });
        expect(state.random.ids).toHaveLength(2);
        expect(state.log.at(-1)).toMatch(/^Picked at random from Graveyard \(Creature\): .*\. Only 2 of 3 fit\.$/u);
        expect(state.zones.graveyard).toHaveLength(3);
        state = ask(state, { verb: 'move', ids: [idOf(state, 'Ox')], to: 'battlefield' });
        expect(zone(state, 'Ox')).toBe('battlefield');
        expect(state.random.ids, 'the other one waits').toEqual([idOf(state, 'Bear')]);
        expect(ask(state, { verb: 'move', ids: [idOf(state, 'Bolt')], to: 'hand' }), 'not a picked card').toEqual(state);
        state = ask(state, { verb: 'leave' });
        expect(state.random).toBeNull();
        expect(zone(state, 'Bear')).toBe('graveyard');
    });

    test('from the library: the order is kept, the decklist is all it tells', () => {
        const start = game({ ...pile, Elk: { ...bear, at: 'library' } });
        let state = pixiSandboxGameReduce(start, pixiSandboxGameAction(start, { kind: 'zone-action', actionId: 'zone:library:random' }));
        const panel = pixiSandboxBar(pixiSandboxGameScene(state)).random;
        expect(panel.cards, 'never how many fit').toBeNull();
        expect(panel.types).toEqual([{ type: 'land' }, { type: 'creature' }, { type: 'instant' }]);
        const before = state.zones.library;
        state = ask(state, { verb: 'pick', count: 2, filter: [] });
        expect(new Set(state.random.ids).size).toBe(2);
        expect(state.zones.library).toEqual(before);
        const [first, second] = state.random.ids;
        state = ask(state, { verb: 'move', ids: [first, second], to: 'exile' });
        expect(state.random, 'nothing left to place').toBeNull();
        expect(state.zones.library).toEqual(before.filter(id => ![first, second].includes(id)));
        expect(ask(click(game(pile), 'random:library'), { verb: 'pick', count: 1, filter: [{ kind: 'subtype', value: 'Elf', state: 'or' }] }).log.at(-1)).toContain('no card fits');
    });

    test('discards at random in one click; a seed replays it; nothing before the hand is kept', () => {
        const state = game({});
        const next = click(state, 'random-discard');
        expect(next.zones.graveyard).toHaveLength(1);
        expect(next.log.at(-1)).toBe('Discarded at random: Plains.');
        expect(click(state, 'random-discard').zones).toEqual(next.zones);
        const dealt = createPixiSandboxGame({ cards: [{ name: 'Plains', quantity: 40, typeLine: 'Land' }] }, 1);
        for (const actionId of ['random:hand', 'random-discard']) expect(pixiSandboxGameAction(dealt, { kind: 'action', actionId })).toBeNull();
        expect(pixiSandboxGameReduce(dealt, { type: 'randomPick', zone: 'hand', count: 1 })).toBe(dealt);
        expect(play(click(state, 'random:hand'), { type: 'nextTurn' }).random, 'a new turn closes it').toBeNull();
    });
});

describe('random, free cast and storm steps', () => {
    const memories = [
        { op: 'random', from: 'graveyard', count: 1, to: 'exile', filter: { any: [{ types: ['Instant'] }, { types: ['Sorcery'] }], manaValue: { max: 3 } } },
        { op: 'castFree' },
    ];
    const cards = {
        Memories: { ...spell(memories), storm: true },
        Bolt: { ...spell([{ op: 'hit', count: 3 }]), typeLine: 'Instant', manaValue: 1, manaCost: '{R}', at: 'graveyard' },
        Blaze: { ...spell([{ op: 'gainLife', count: 1 }]), manaValue: 1, manaCost: '{X}{R}', at: 'graveyard' },
        Huge: { typeLine: 'Sorcery', manaValue: 8, at: 'graveyard' },
        Bear: { typeLine: 'Creature — Bear', manaValue: 2, at: 'graveyard' },
    };

    test('a card taken at random by its filter, cast for free with X at 0, then exiled when it resolves', () => {
        let state = play(game(cards), { type: 'play', id: idOf(game(cards), 'Memories') });
        state = offer(state, 'Memories');
        const [id] = state.pending.ids;
        const name = state.cards[id].name;
        expect(['Bolt', 'Blaze']).toContain(name);
        expect(zone(state, name)).toBe('exile');
        expect(hints(state)).toEqual([`Cast ${name} for free`]);
        expect(pickOf(state).stop).toBe('Leave it in exile');
        const left = click(state, 'pick-stop');
        expect([zone(left, name), zone(left, 'Memories')]).toEqual(['exile', 'graveyard']);
        state = click(state, `cast-free:${id}`);
        expect(state.pending, 'no X to choose').toBeNull();
        expect(state.spellsThisTurn).toBe(2);
        expect([zone(state, name), zone(state, 'Memories')]).toEqual(['stack', 'graveyard']);
        state = offer(state, name);
        expect(zone(state, name)).toBe('exile');
        expect(zone(play(click(play(game(cards), { type: 'play', id: idOf(state, 'Memories') }), `offer:${idOf(state, 'Memories')}:0`), { type: 'nextTurn' }), 'Huge')).toBe('graveyard');
    });

    test('a turn passed over it exiles it too', () => {
        let state = play(game(cards), { type: 'play', id: idOf(game(cards), 'Memories') });
        state = offer(state, 'Memories');
        const [id] = state.pending.ids;
        state = play(click(state, `cast-free:${id}`), { type: 'nextTurn' });
        expect(state.zones.exile).toContain(id);
    });

    test('storm: one run per copy, then the spell; a cast one waits for its turn; the copies can stop', () => {
        const start = game(cards, { spellsThisTurn: 3 });
        let state = offer(play(start, { type: 'play', id: idOf(start, 'Memories') }), 'Memories');
        expect(pickOf(state).title).toBe('Memories: cast without paying? (copy 1 of 3)');
        expect(hints(state).at(-1)).toBe('Stop the copies');
        // Nothing cast: the next copy goes on by itself.
        const second = click(state, 'pick-stop');
        expect(pickOf(second).title).toContain('(copy 2 of 3)');
        const [id] = state.pending.ids;
        state = click(state, `cast-free:${id}`);
        expect(state.pending).toBeNull();
        expect(zone(state, 'Memories'), 'still resolving').toBe('stack');
        expect(pixiSandboxGameOffers(state).map(entry => entry.label)).toContain('Memories: next, copy 2 of 3');
        state = click(state, `offer-copy:${idOf(state, 'Memories')}`);
        expect(pickOf(state).title).toContain('(copy 2 of 3)');
        const stopped = click(state, 'stop-copies');
        expect([stopped.pending, zone(stopped, 'Memories')]).toEqual([null, 'graveyard']);
        // Only two cards fit: the third copy and the spell itself find nothing and end by themselves.
        state = click(state, 'pick-stop');
        expect([state.pending, zone(state, 'Memories')]).toEqual([null, 'graveyard']);
    });

    test('storm with nothing to choose never asks: one click for every copy', () => {
        const start = game({ Tendrils: { ...spell([{ op: 'hit', count: 2, by: 'life' }, { op: 'gainLife', count: 2 }]), storm: true } }, { spellsThisTurn: 9 });
        const state = offer(play(start, { type: 'play', id: idOf(start, 'Tendrils') }), 'Tendrils');
        expect(state.life).toBe(start.life + 20);
        expect(state.log.filter(line => line === 'Tendrils: an opponent loses 2 life.')).toHaveLength(10);
        expect(zone(state, 'Tendrils')).toBe('graveyard');
        const byHand = game({ Grapeshot: { typeLine: 'Sorcery', oracleText: 'Deal 1 damage.\nStorm', storm: true } }, { spellsThisTurn: 4 });
        const asked = offer(play(byHand, { type: 'play', id: idOf(byHand, 'Grapeshot') }), 'Grapeshot');
        expect(pickOf(asked)).toEqual(expect.objectContaining({ text: 'Storm: by hand once for the spell and its 4 copies.', hints: [], stop: 'Done' }));
        expect(zone(click(asked, 'pick-stop'), 'Grapeshot')).toBe('graveyard');
    });

    test('a choice of modes, and a condition the player reads', () => {
        const charm = spell([
            { op: 'either', ask: 'mode', max: 2, min: 1, options: [{ steps: [{ op: 'draw', count: 1 }] }, { text: 'Gain 3', steps: [{ op: 'gainLife', count: 3 }] }, { steps: [{ op: 'manual', text: 'Destroy.' }] }] },
            { op: 'loseLife', count: 1 },
        ]);
        const start = game({ Charm: { ...charm, oracleText: 'Choose one or two —' } });
        let state = offer(play(start, { type: 'play', id: idOf(start, 'Charm') }), 'Charm: Draw 1 / Gain 3 / …, Lose 1');
        expect(hints(state)).toEqual(['Draw 1', 'Gain 3', '…']);
        expect(pickOf(state)).toEqual(expect.objectContaining({ stop: '', detail: 'Choose one or two —' }));
        state = click(state, 'pick-option:1');
        expect(state.life).toBe(23);
        expect(pickOf(state).stop).toBe('That is all');
        expect(pickOf(state).hints[1].disabled).toBe(true);
        expect(click(state, 'pick-stop').life).toBe(22);
        const both = click(state, 'pick-option:0');
        expect([both.life, both.zones.hand.length, zone(both, 'Charm')]).toEqual([22, state.zones.hand.length + 1, 'graveyard']);

        const ritual = game({ Ritual: spell([{ op: 'either', options: [{ steps: [{ op: 'addMana', mana: '{B}{B}' }] }, { steps: [] }] }]) });
        const asked = offer(play(ritual, { type: 'play', id: idOf(ritual, 'Ritual') }), 'Ritual');
        expect(hints(asked)).toEqual(['Yes: Add {B}{B}', 'No: nothing']);
        expect(click(asked, 'pick-option:0').mana).toEqual({ B: 2 });
        expect(click(asked, 'pick-option:1').mana).toEqual({});
    });

    test('the new steps are cleaned; what cannot be read stays by hand', () => {
        const [ability] = pixiSandboxAbilities({ abilities: [{ when: 'resolve', steps: [
            { op: 'random', from: 'battlefield', count: 1, to: 'hand' },
            { op: 'either', options: [{ steps: [{ op: 'manual' }] }, { steps: [] }] },
            { op: 'hit', count: 0 },
            { op: 'loseLife', count: 1, may: true, skip: 1 },
            { op: 'either', options: [{ steps: [{ op: 'draw', count: 1 }] }, { steps: [] }] },
            { op: 'hit', per: 'manaValue' },
        ] }] });
        expect(ability.steps.map(step => step.op)).toEqual(['manual', 'loseLife', 'either', 'draw', 'goto', 'goto', 'hit']);
        expect(ability.steps[1].skip, 'the choice counts whole').toBe(4);
        const cheap = { types: ['Creature'], manaValue: { max: 2 } };
        expect(pixiSandboxSearchMatches(cheap, { typeLine: 'Creature', manaValue: 2 })).toBe(true);
        expect(pixiSandboxSearchMatches(cheap, { typeLine: 'Creature', manaValue: 3 })).toBe(false);
        expect(pixiSandboxSearchMatches(cheap, 'Creature'), 'a number nobody knows does not fit').toBe(false);
    });
});

describe('enters tapped', () => {
    const shock = { typeLine: 'Land — Swamp Mountain', entersTapped: { life: 2 }, oracleText: 'Pay 2 life or tapped.' };
    const fetch = { typeLine: 'Land', at: 'battlefield', abilities: [{ when: 'activated', steps: [{ op: 'sacrifice' }, { op: 'search', filter: { subtypes: ['Swamp'] }, to: 'battlefield' }, { op: 'gainLife', count: 1 }] }] };
    const tapped = (state, name) => state.cards[idOf(state, name)].tapped;
    const drop = (state, name) => play(state, { type: 'play', id: idOf(state, name) });

    test('always tapped: by itself, and the log says so', () => {
        const state = drop(game({ Triome: { typeLine: 'Land', entersTapped: true } }), 'Triome');
        expect([tapped(state, 'Triome'), state.pending, state.log.at(-1)]).toEqual([true, null, 'Triome enters tapped.']);
        const back = play(state, { type: 'move', id: idOf(state, 'Triome'), to: 'hand' });
        expect(tapped(back, 'Triome')).toBe(false);
        expect(tapped(drop(game({ Triome: { typeLine: 'Land' } }), 'Triome'), 'Triome'), 'an older host says nothing').toBe(false);
    });

    test('a shock land asks: tapped, or two life', () => {
        const state = drop(game({ Crypt: shock }), 'Crypt');
        expect(pickOf(state)).toEqual(expect.objectContaining({ title: 'Crypt: tapped or untapped?', stop: '', detail: 'Pay 2 life or tapped.' }));
        expect(hints(state)).toEqual(['Enter tapped', 'Pay 2 life: untapped']);
        expect(play(state, { type: 'nextTurn' }), 'the turn waits').toBe(state);
        const yes = click(state, 'enter:0');
        expect([tapped(yes, 'Crypt'), yes.life, yes.pending]).toEqual([true, 20, null]);
        const no = click(state, 'enter:1');
        expect([tapped(no, 'Crypt'), no.life, no.log.at(-1)]).toEqual([false, 18, 'Crypt: paid 2 life, it enters untapped.']);
        const gone = play(state, { type: 'move', id: idOf(state, 'Crypt'), to: 'graveyard' });
        expect(gone.pending, 'it left').toBeNull();
        expect(play(state, { type: 'copyToken', id: idOf(state, 'Crypt') }).pending.ids).toHaveLength(1);
    });

    test('a fetched shock land asks as well; an effect that says tapped has settled it', () => {
        const run = (state, tappedToo) => {
            const card = state.cards[idOf(state, 'Mire')];
            const steps = card.abilities[0].steps.map(step => (step.op === 'search' && tappedToo ? { ...step, tapped: true } : step));
            const ready = { ...state, cards: { ...state.cards, [card.id]: { ...card, abilities: [{ when: 'activated', steps }] } } };
            const searching = play(ready, { type: 'ability', id: card.id, ability: 0 });
            return pixiSandboxGameReduce(searching, pixiSandboxGameAction(searching, { kind: 'pick', cardId: idOf(state, 'Crypt') }));
        };
        const start = game({ Mire: fetch, Crypt: { ...shock, at: 'library' } });
        const asked = run(start, false);
        expect(asked.pending.op).toBe('enterTapped');
        expect(asked.life, 'the rest of the ability ran').toBe(21);
        expect(tapped(click(asked, 'enter:0'), 'Crypt')).toBe(true);
        const settled = run(start, true);
        expect([settled.pending, tapped(settled, 'Crypt')]).toEqual([null, true]);
    });

    test('what the table was waiting for comes back after the answer', () => {
        const start = game({ Crypt: shock, Loot: spell([{ op: 'draw', count: 1 }, { op: 'discard', count: 1 }]) });
        const discarding = offer(drop(start, 'Loot'), 'Loot');
        const asked = drop(discarding, 'Crypt');
        expect(asked.pending.op).toBe('enterTapped');
        expect(click(asked, 'enter:0').pending.op).toBe('discard');
    });

    test('a condition the table can count only puts the likely answer first', () => {
        const village = { typeLine: 'Land', entersTapped: { unless: { filter: { subtypes: ['Mountain', 'Forest'] }, count: 1 } } };
        const alone = drop(game({ Village: village }), 'Village');
        expect(hints(alone)).toEqual(['Enter tapped', 'Enter untapped']);
        const helped = drop(game({ Village: village, Forest: { typeLine: 'Basic Land — Forest', at: 'battlefield' } }), 'Village');
        expect(hints(helped)).toEqual(['Enter untapped', 'Enter tapped']);
        expect(tapped(click(helped, 'enter:0'), 'Village')).toBe(false);
        expect(tapped(click(helped, 'enter:1'), 'Village'), 'the player decides').toBe(true);
    });

    test('a modal land face: played by its own rules, and the card is its front again elsewhere', () => {
        const modal = { typeLine: 'Instant', manaCost: '{1}{U}', manaValue: 2, abilities: [{ when: 'resolve', steps: [{ op: 'draw', count: 1 }] }],
            faces: [{ name: 'Slab', typeLine: 'Land', oracleText: 'Pay 3 life or tapped.', mana: ['{U}'], entersTapped: { life: 3 } }] };
        const start = game({ Slip: modal });
        const id = idOf(start, 'Slip');
        expect(pixiSandboxGameCardMenu(start, start.cards[id], 'hand').filter(item => item.primary).map(item => item.label))
            .toEqual(['Play: Draw 1', 'Play for {1}{U}', 'Play Slab']);
        let state = play(start, pixiSandboxGameAction(start, { kind: 'card-action', cardId: id, actionId: 'face:0' }));
        expect([state.cards[id].name, state.zones.battlefield.at(-1), state.spellsThisTurn]).toEqual(['Slab', id, 0]);
        expect(hints(state)).toEqual(['Enter tapped', 'Pay 3 life: untapped']);
        state = play(click(state, 'enter:1'), { type: 'tap', id });
        expect([state.life, state.mana]).toEqual([17, { U: 1 }]);
        state = play(state, { type: 'move', id, to: 'hand' });
        expect([state.cards[id].name, state.cards[id].typeLine, state.cards[id].front]).toEqual(['Slip', 'Instant', undefined]);
        const again = play(start, { type: 'play', id });
        expect(again.zones.stack).toEqual([id]);
        const fresh = play(play(start, { type: 'play', id, face: 0 }), { type: 'restart', seed: 2 });
        expect(fresh.cards[id].name).toBe('Slip');
    });

    test('a card set aside comes back as it was: no question, its face kept, and no zone counts it', () => {
        const start = game({ Crypt: { ...shock, at: 'battlefield' }, Triome: { typeLine: 'Land', entersTapped: true }, Slip: { typeLine: 'Instant', faces: [{ name: 'Slab', typeLine: 'Land' }] } });
        const drag = (state, name, to, place = {}) => pixiSandboxGameReduce(state, pixiSandboxGameAction(state, { kind: 'card-drop', cardId: idOf(state, name), to, ...place }));
        let state = drag(drag(start, 'Crypt', 'free', { x: 0.1, y: 0.1 }), 'Triome', 'free', { x: 0.2, y: 0.1 });
        expect(state.zones.free).toHaveLength(2);
        const back = pixiSandboxGameAction(state, { kind: 'card-drop', cardId: idOf(state, 'Crypt'), to: 'battlefield' });
        expect(back).toEqual({ type: 'move', id: idOf(state, 'Crypt'), to: 'battlefield' });
        // Neither the random pick nor the filter reads the free area.
        const panel = pixiSandboxBar(pixiSandboxGameScene(click(state, 'random:hand'))).random;
        expect(panel.zones.map(entry => entry.id)).toEqual(['hand', 'graveyard', 'library', 'exile', 'sideboard']);
        expect(panel.cards).toHaveLength(state.zones.hand.length);
        expect(pixiSandboxGameAction(state, { kind: 'action', actionId: 'random:free' })).toBeNull();
        state = drag(drag(state, 'Crypt', 'battlefield'), 'Triome', 'battlefield');
        expect([state.pending, tapped(state, 'Crypt'), tapped(state, 'Triome'), state.life]).toEqual([null, false, false, 20]);
        const id = idOf(state, 'Slip');
        state = drag(play(state, { type: 'play', id, face: 0 }), 'Slab', 'free', { x: 0.5, y: 0.1 });
        state = drag(state, 'Slab', 'battlefield');
        expect(state.cards[id].name).toBe('Slab');
        expect(drag(state, 'Slab', 'hand').cards[id].name).toBe('Slip');
    });
});

describe('triggers the table does not see happen are on the card\'s menu', () => {
    const land = { types: ['Land'] };
    const manabond = { typeLine: 'Enchantment', at: 'battlefield', abilities: [{ when: 'endStep', steps: [
        { op: 'moveAll', from: 'hand', to: 'battlefield', filter: land, may: true, skip: 1 },
        { op: 'moveAll', from: 'hand', to: 'graveyard' },
    ] }] };
    const cards = { Manabond: manabond, Maze: { typeLine: 'Land' }, Bear: { typeLine: 'Creature — Bear' } };
    const menu = (state, name) => pixiSandboxGameCardMenu(state, state.cards[idOf(state, name)], pixiSandboxZoneOf(state, idOf(state, name)));
    const run = state => play(state, { type: 'ability', id: idOf(state, 'Manabond'), ability: 0 });

    test('an end step trigger puts the lands into play, then discards the rest', () => {
        const start = game(cards);
        expect(menu(start, 'Manabond')[0]).toEqual(expect.objectContaining({
            label: 'End step: You may: All Land cards from Hand to Battlefield, Discard your hand', primary: true,
        }));
        expect(pixiSandboxGameOffers(start)).toEqual([]);
        const asked = run(start);
        expect(hints(asked)).toEqual(['Yes: All Land cards from Hand to Battlefield']);
        const done = click(asked, 'pick-yes');
        expect([zone(done, 'Maze'), zone(done, 'Bear'), done.zones.hand.length, done.pending]).toEqual(['battlefield', 'graveyard', 0, null]);
        expect(done.zones.battlefield).toHaveLength(9);
    });

    test('declined, nothing moves and the hand is kept', () => {
        const start = game(cards);
        const no = click(run(start), 'pick-stop');
        expect([no.zones.hand, no.zones.battlefield, no.pending]).toEqual([start.zones.hand, start.zones.battlefield, null]);
    });

    test('every timing says when, on the battlefield only', () => {
        const draw = [{ op: 'draw', count: 1 }];
        const label = (when, rest = {}) => {
            const state = game({ Card: { typeLine: 'Enchantment', at: 'battlefield', abilities: [{ when, steps: draw, ...rest }] } });
            const elsewhere = { ...state, zones: { ...state.zones, battlefield: [], graveyard: [idOf(state, 'Card')] } };
            expect(menu(elsewhere, 'Card').map(entry => entry.id)).not.toContain('ability:0');
            return menu(state, 'Card')[0].label;
        };
        expect(['mainPhase', 'combat', 'endStep', 'attacks', 'damage', 'trigger'].map(when => label(when))).toEqual([
            'Main phase: Draw 1', 'Combat: Draw 1', 'End step: Draw 1', 'It attacks: Draw 1', 'It deals damage: Draw 1', 'When it triggers: Draw 1',
        ]);
        expect(label('chapter', { chapters: [1, 2] })).toBe('Chapter 1, 2: Draw 1');
        expect(pixiSandboxAbilities({ abilities: [{ when: 'chapter', steps: draw }] })).toEqual([]);
    });
});

describe('an amount only the player knows, and abilities outside the battlefield', () => {
    const menu = (state, name) => pixiSandboxGameCardMenu(state, state.cards[idOf(state, name)], pixiSandboxZoneOf(state, idOf(state, name)));
    const run = (state, name, ability = 0) => play(state, { type: 'ability', id: idOf(state, name), ability });

    test('the number is asked once, for every step that shares it', () => {
        const ring = { typeLine: 'Artifact', at: 'battlefield', abilities: [{ when: 'activated', steps: [
            { op: 'draw', ask: 'burden', count: 0 }, { op: 'loseLife', ask: 'burden', count: 0 }, { op: 'gainLife', ask: 'other', count: 0 },
        ] }] };
        const start = game({ Ring: ring });
        expect(menu(start, 'Ring')[0].label).toBe('Draw X, Lose X, Gain X');
        const asked = run(start, 'Ring');
        const pick = pickOf(asked);
        expect(pick.number).toEqual(expect.objectContaining({ action: 'OK', id: 'pick-amount', minimum: 0, maximum: start.zones.library.length, start: 1 }));
        expect(pick.title).toBe('Ring: Draw X. How many?');
        const two = click(asked, 'pick-amount:2');
        expect([two.zones.hand.length - start.zones.hand.length, two.life - start.life, two.pending.op]).toEqual([2, -2, 'amount']);
        const done = click(two, 'pick-amount:0');
        expect([done.life, done.pending]).toEqual([two.life, null]);
        expect(click(asked, 'pick-amount:9999')).toBe(asked);
    });

    test('a "you may" is asked before its number', () => {
        const card = { typeLine: 'Artifact', at: 'battlefield', abilities: [{ when: 'trigger', steps: [{ op: 'mill', ask: 'damage', count: 0, may: true }] }] };
        const asked = run(game({ Card: card }), 'Card');
        expect(asked.pending.op).toBe('confirm');
        const done = click(click(asked, 'pick-yes'), 'pick-amount:3');
        expect([done.zones.graveyard.length, done.pending]).toEqual([3, null]);
    });

    test('the X a spell was cast with answers its steps', () => {
        const spell = { typeLine: 'Sorcery', manaCost: '{X}{R}', at: 'hand', abilities: [{ when: 'resolve', steps: [{ op: 'token', token: 'Knight', ask: 'x', count: 0 }] }] };
        const start = { ...game({ Spell: spell }), mana: { R: 4 } };
        const asked = play(start, { type: 'play', id: idOf(start, 'Spell') });
        const cast = click(asked, 'pick-x:3');
        const done = run(cast, 'Spell');
        expect(done.zones.battlefield).toHaveLength(3);
        // Cast without its cost known, the number is asked.
        const poor = play({ ...start, mana: {} }, { type: 'play', id: idOf(start, 'Spell') });
        expect(run(poor, 'Spell').pending.op).toBe('amount');
    });

    test('cycling is on the menu in hand, and does not play the card', () => {
        const wraith = { typeLine: 'Creature — Wraith', at: 'hand', abilities: [
            { when: 'activated', zone: 'hand', steps: [{ op: 'loseLife', count: 2 }, { op: 'move', to: 'graveyard' }, { op: 'draw', count: 1 }] },
        ] };
        const start = game({ Wraith: wraith });
        expect(menu(start, 'Wraith')[0]).toEqual(expect.objectContaining({ id: 'ability:0', primary: true }));
        const done = run(start, 'Wraith');
        expect([zone(done, 'Wraith'), done.life - start.life, done.zones.hand.length, done.spellsThisTurn]).toEqual(['graveyard', -2, start.zones.hand.length, start.spellsThisTurn]);
        expect(menu(done, 'Wraith').map(entry => entry.id)).not.toContain('ability:0');
    });

    test('an ability of the graveyard is there, never offered from the battlefield', () => {
        const ghast = at => ({ typeLine: 'Creature — Vampire', at, abilities: [{ when: 'trigger', zone: 'graveyard', steps: [{ op: 'move', to: 'battlefield', may: true }] }] });
        expect(menu(game({ Ghast: ghast('battlefield') }), 'Ghast').map(entry => entry.id)).not.toContain('ability:0');
        const start = game({ Ghast: ghast('graveyard') });
        expect(menu(start, 'Ghast')[0].label).toMatch(/^When it triggers: You may: /u);
        expect(zone(click(run(start, 'Ghast'), 'pick-yes'), 'Ghast')).toBe('battlefield');
    });

    test('an upkeep that only makes you lose life, and a trigger that only sacrifices, are offered', () => {
        const start = game({ Ring: { typeLine: 'Artifact', at: 'battlefield', abilities: [
            { when: 'upkeep', steps: [{ op: 'loseLife', ask: 'burden', count: 0 }] },
            { when: 'trigger', steps: [{ op: 'sacrifice' }] },
            { when: 'activated', steps: [{ op: 'manual', text: 'Grant haste.' }] },
        ] } });
        expect(start.cards[idOf(start, 'Ring')].abilities.map(ability => ability.when)).toEqual(['upkeep', 'trigger']);
        const next = play(start, { type: 'nextTurn' });
        expect(next.offers).toEqual([expect.objectContaining({ cardId: idOf(start, 'Ring'), ability: 0 })]);
    });
});

describe('tokens by hand, Sagas and given abilities', () => {
    const treasure = { name: 'Treasure', typeLine: 'Token Artifact — Treasure', makers: ['Maker // Back', 'Both'] };
    const construct = { name: 'Construct', typeLine: 'Token Artifact Creature — Construct', power: '0', toughness: '0', makers: ['Saga', 'Both'] };
    const withTokens = (state, tokens = [treasure, construct]) => ({
        ...state,
        tokenChoices: createPixiSandboxGame({ cards: [], tokens }, 1).tokenChoices,
    });
    const menu = (state, name) => pixiSandboxGameCardMenu(state, state.cards[idOf(state, name)], zone(state, name));
    const entry = (state, name, label) => menu(state, name).find(item => item.label === label);
    const press = (state, name, label, more = {}) => play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: idOf(state, name), actionId: entry(state, name, label).id, ...more }));
    const tokens = (state, name) => state.zones.battlefield.filter(id => state.cards[id].token && state.cards[id].name === name).length;

    test('a card with tokens offers each of them in every zone, one entry a token', () => {
        for (const at of ['hand', 'battlefield', 'graveyard', 'exile', 'command', 'stack', 'library', 'sideboard', 'revealed']) {
            const state = withTokens(game({ Both: { typeLine: 'Artifact', at }, Other: { typeLine: 'Artifact', at } }));
            const free = name => menu(state, name).filter(item => item.id.startsWith('make-token:')).map(item => [item.label, item.counted, item.count]);
            expect(free('Both'), at).toEqual([['Create Construct 0/0 (free)', true, 1], ['Create Treasure (free)', true, 1]]);
            expect(free('Other'), at).toEqual([]);
        }
    });

    test('several at once: the number asked for, else the one the card says', () => {
        const maker = { typeLine: 'Artifact', at: 'graveyard', abilities: [{ when: 'enters', steps: [{ op: 'token', token: 'Treasure', count: 3 }] }] };
        const state = withTokens(game({ 'Maker // Back': maker }));
        expect(entry(state, 'Maker // Back', 'Create Treasure (free)').count).toBe(3);
        expect(tokens(press(state, 'Maker // Back', 'Create Treasure (free)'), 'Treasure')).toBe(3);
        const five = press(state, 'Maker // Back', 'Create Treasure (free)', { count: 5 });
        expect([tokens(five, 'Treasure'), zone(five, 'Maker // Back'), five.log.at(-1) ?? five.log[0]]).toEqual([5, 'graveyard', expect.any(String)]);
        expect(five.log).toContain('Created a token: 5 × Treasure.');
        expect(tokens(press(state, 'Maker // Back', 'Create Treasure (free)', { count: 9999 }), 'Treasure')).toBeLessThanOrEqual(100);
    });

    test('the ability comes first and pays; the free one stays, and the step alone is not listed twice', () => {
        const state = withTokens(game({ Both: { typeLine: 'Artifact', at: 'battlefield', abilities: [{ when: 'activated', steps: [{ op: 'tap' }, { op: 'token', token: 'Construct', count: 1 }] }] } }));
        const labels = menu(state, 'Both').map(item => item.label).filter(label => /Construct/u.test(label));
        expect(labels).toEqual(['Tap, Create Construct', 'Create Construct 0/0 (free)']);
        expect(state.cards[idOf(press(state, 'Both', 'Create Construct 0/0 (free)'), 'Both')].tapped).toBe(false);
    });

    // Urza's Saga, as the site's projection gives it.
    const saga = {
        typeLine: 'Enchantment Land — Urza\'s Saga',
        mana: ['{C}'],
        abilities: [
            { when: 'activated', chapters: [2], steps: [{ op: 'tap' }, { op: 'token', token: 'Construct', power: 0, toughness: 0, count: 1 }] },
            { when: 'chapter', chapters: [3], steps: [{ op: 'search', filter: { types: ['Artifact'] }, to: 'battlefield' }] },
            { when: 'chapter', chapters: [3], steps: [{ op: 'sacrifice' }] },
        ],
    };
    const lore = state => state.cards[idOf(state, 'Saga')].counters;

    test('a Saga counts its lore, offers what each chapter gives and its last chapters', () => {
        let state = withTokens(game({ Saga: saga }));
        state = play(state, { type: 'play', id: idOf(state, 'Saga') });
        const made = 'Chapter 2: Tap, Create Construct 0/0';
        expect(state.cards[idOf(state, 'Saga')].counters).toBe(1);
        expect(entry(state, 'Saga', made), 'chapter II is not reached').toBeUndefined();
        expect(entry(state, 'Saga', 'Create Construct 0/0 (free)')).toBeDefined();
        state = play(state, { type: 'nextTurn' });
        expect(state.log).toContain('Saga: lore counter 2.');
        const after = press(state, 'Saga', made);
        expect([tokens(after, 'Construct'), after.cards[idOf(after, 'Saga')].tapped]).toEqual([1, true]);
        const token = Object.values(after.cards).find(card => card.token);
        expect([token.power, token.toughness, token.typeLine]).toEqual(['0', '0', construct.typeLine]);
        state = play(after, { type: 'nextTurn' });
        expect(pixiSandboxGameOffers(state).map(offered => offered.label)).toEqual(expect.arrayContaining([expect.stringMatching(/^Saga: Search/u), 'Saga: Sacrifice']));
        expect(entry(state, 'Saga', made), 'still there in response to chapter III').toBeDefined();
        const gone = click(state, pixiSandboxGameOffers(state).find(offered => offered.label === 'Saga: Sacrifice').id);
        expect(zone(gone, 'Saga')).toBe('graveyard');
        expect(lore(state)).toBe(3);
    });

    test('a lore counter added by hand reaches the chapter; with none left, every chapter is offered', () => {
        let state = withTokens(game({ Saga: saga }));
        state = play(state, { type: 'play', id: idOf(state, 'Saga') });
        state = press(press(state, 'Saga', 'Add a counter'), 'Saga', 'Add a counter');
        expect(pixiSandboxGameOffers(state).map(offered => offered.label)).toContain('Saga: Sacrifice');
        for (let left = 3; left > 0; left -= 1) state = press(state, 'Saga', 'Remove a counter');
        expect(entry(state, 'Saga', 'Chapter 2: Tap, Create Construct 0/0')).toBeDefined();
    });

    const draw = { when: 'activated', steps: [{ op: 'tap' }, { op: 'draw', count: 1 }] };
    const bear = { typeLine: 'Creature — Bear', at: 'battlefield' };

    test('an Equipment gives its ability to the creature it is on, which pays it', () => {
        const start = game({ Fists: { typeLine: 'Artifact — Equipment', at: 'battlefield', grants: [{ attached: true, abilities: [draw], mana: [] }] }, Bear: bear, Wolf: bear });
        expect(entry(start, 'Bear', 'Fists: Tap, Draw 1')).toBeUndefined();
        const worn = play(start, { type: 'attach', id: idOf(start, 'Fists'), target: idOf(start, 'Bear') });
        expect([entry(worn, 'Wolf', 'Fists: Tap, Draw 1'), entry(worn, 'Fists', 'Fists: Tap, Draw 1')]).toEqual([undefined, undefined]);
        const used = press(worn, 'Bear', 'Fists: Tap, Draw 1');
        expect([used.cards[idOf(used, 'Bear')].tapped, used.cards[idOf(used, 'Fists')].tapped, used.zones.hand.length]).toEqual([true, false, start.zones.hand.length + 1]);
    });

    test('mana and abilities for your creatures, not for the rest; a filter not read gives nothing', () => {
        const rite = rest => ({ typeLine: 'Enchantment', at: 'battlefield', grants: [{ filter: { types: ['Creature'] }, abilities: [draw], mana: ['{G}'], ...rest }] });
        const state = game({ Rite: rite(), Bear: bear, Rock: { typeLine: 'Artifact', at: 'battlefield' } });
        const tapped = press(state, 'Bear', 'Tap for {G}');
        expect([tapped.mana, entry(state, 'Rock', 'Tap').label, entry(state, 'Rock', 'Rite: Tap, Draw 1')]).toEqual([{ G: 1 }, 'Tap', undefined]);
        const unread = game({ Rite: rite({ filter: { colour: 'odd' } }), Bear: bear });
        expect(entry(unread, 'Bear', 'Rite: Tap, Draw 1')).toBeUndefined();
        const lord = game({ Lord: { ...bear, grants: rite({ other: true }).grants }, Bear: bear });
        expect([Boolean(entry(lord, 'Bear', 'Lord: Tap, Draw 1')), Boolean(entry(lord, 'Lord', 'Lord: Tap, Draw 1'))]).toEqual([true, false]);
    });
});
