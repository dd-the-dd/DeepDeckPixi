import { beforeEach, describe, expect, test } from 'vitest';
import { createPixiSandboxGame, defaultPixiSandboxGameLabels, pixiSandboxGameAction, pixiSandboxGameCardMenu, pixiSandboxGameReduce, pixiSandboxGameScene } from './PixiSandboxGame.mjs';
import { loadPixiSandboxOpponents, pixiSandboxOpponentSetting, savePixiSandboxOpponents } from './PixiSandboxOpponents.mjs';
import { pixiLabelsEn } from './PixiLabelsEn.mjs';
import { defaultPixiLabels } from './PixiLabels.mjs';

const LEGACY = { count: 1, library: 60 };
const COMMANDER = { count: 3, library: 99, commanderDamage: 21 };

/** A kept game with `cards` in play (or in their `at` zone) and a library of Wastes. */
function game(cards, { deck = {}, opponents = LEGACY } = {}) {
    const entries = Object.entries(cards);
    const made = createPixiSandboxGame({
        cards: [...entries.map(([name, { at: _at, ...card }]) => ({ name, quantity: 1, ...card })), { name: 'Wastes', quantity: 40, typeLine: 'Basic Land' }],
        opponents,
        ...deck,
    }, 3);
    let state = pixiSandboxGameReduce(made, { type: 'keep' });
    for (const [name, { at = 'battlefield' }] of entries) {
        const id = idOf(state, name);
        const zones = Object.fromEntries(Object.entries(state.zones).map(([zone, ids]) => [zone, ids.filter(entry => entry !== id)]));
        state = { ...state, zones: { ...zones, [at]: [...zones[at], id] } };
    }
    return state;
}
const idOf = (state, name) => Object.values(state.cards).find(card => card.name === name).id;
const play = (state, ...actions) => actions.reduce((current, action) => pixiSandboxGameReduce(current, action), state);
const click = (state, actionId) => play(state, pixiSandboxGameAction(state, { kind: 'action', actionId }));
const act = (state, event) => play(state, pixiSandboxGameAction(state, { kind: 'opponents', ...event }));
const cast = (state, name) => play(state, { type: 'ability', id: idOf(state, name), ability: 0 });
const lives = state => state.opponents.map(foe => foe.life);
const seen = state => pixiSandboxGameScene(state).sandbox.opponents;
const spell = (steps, rest = {}) => ({ typeLine: 'Sorcery', at: 'stack', abilities: [{ when: 'resolve', steps }], ...rest });
const creature = (power, oracleText = '', rest = {}) => ({ typeLine: 'Creature — Beast', power: String(power), toughness: '1', oracleText, ...rest });

describe('the setting', () => {
    test('without any asked for, or with none, the table is the plain playtest', () => {
        const cards = [{ name: 'Forest', quantity: 20, typeLine: 'Basic Land — Forest' }];
        const plain = pixiSandboxGameScene(play(createPixiSandboxGame({ cards }, 1), { type: 'keep' }));
        expect([plain.players.length, plain.sandbox.opponents]).toEqual([1, null]);
        const none = pixiSandboxGameScene(play(createPixiSandboxGame({ cards, opponents: { count: 0 } }, 1), { type: 'keep' }));
        expect(none.players).toEqual(plain.players);
        expect(none.sandbox.actions.map(action => action.id).filter(id => !plain.sandbox.actions.some(other => other.id === id))).toEqual(['opponents:game']);
    });

    test('the format gives the number, the life and the library; the life is the player\'s too', () => {
        expect(pixiSandboxOpponentSetting({ count: 9, life: -3, library: 'x' }, 20)).toEqual({ count: 3, life: 20, library: 60, commanderDamage: 0 });
        const legacy = game({});
        expect([legacy.life, legacy.opponents.map(({ life, library, hand }) => [life, library, hand])]).toEqual([20, [[20, 53, 7]]]);
        const commander = game({}, { deck: { startingLife: 40 }, opponents: COMMANDER });
        expect([commander.life, lives(commander), commander.opponents[2].library]).toEqual([40, [40, 40, 40], 92]);
        expect(pixiSandboxGameScene(commander).players.map(player => player.name)).toEqual(['Playtest', 'Opponent 1', 'Opponent 2', 'Opponent 3']);
        expect(game({}, { opponents: { count: 1, library: 40 } }).opponents[0].library).toBe(33);
    });

    test('changed during the game: what a seat took stays taken; a restart keeps the setting, not the damage', () => {
        let state = act(game({}), { verb: 'act', id: 'foe-1', act: 'damage', count: 5 });
        state = act(state, { verb: 'setting', count: 2, life: 30 });
        expect(lives(state)).toEqual([25, 30]);
        state = play(state, { type: 'restart', seed: 8 });
        expect([lives(state), state.tally, state.life]).toEqual([[30, 30], {}, 20]);
        expect(lives(act(state, { verb: 'setting', count: 0 })), 'also before the hand is kept').toEqual([]);
    });

    describe('kept on this device, one per format', () => {
        beforeEach(() => globalThis.localStorage.clear());
        test('read back over the format\'s default', () => {
            savePixiSandboxOpponents('commander', { count: 1, life: 30, library: 99 });
            expect(loadPixiSandboxOpponents({ ...COMMANDER, format: 'commander' })).toEqual({ ...COMMANDER, format: 'commander', count: 1, life: 30 });
            expect(loadPixiSandboxOpponents({ ...LEGACY, format: 'legacy' })).toEqual({ ...LEGACY, format: 'legacy' });
            expect(loadPixiSandboxOpponents(undefined)).toBeUndefined();
            globalThis.localStorage.setItem('deepdeck-pixi.playtest-opponents', 'broken');
            expect(loadPixiSandboxOpponents(LEGACY)).toEqual(LEGACY);
        });
    });
});

describe('attacking', () => {
    test('one opponent: from the creature\'s menu, its power at once, tapped; not offered twice', () => {
        const state = game({ Beast: creature(4) });
        const id = idOf(state, 'Beast');
        const menu = current => pixiSandboxGameCardMenu(current, current.cards[id], 'battlefield').filter(item => item.id.startsWith('attack'));
        expect(menu(state).map(item => item.label)).toEqual(['Attack for 4']);
        const hit = play(state, pixiSandboxGameAction(state, { kind: 'card-action', cardId: id, actionId: 'attack:foe-1' }));
        expect([lives(hit), hit.cards[id].tapped, menu(hit)]).toEqual([[16], true, []]);
        expect(hit.log.at(-1)).toBe('Attacked Opponent with Beast: 4 damage, 16 life left.');
    });

    test('split between opponents, with the damage the player set', () => {
        const state = game({ One: creature(2), Two: creature(3), Goyf: creature('*') }, { opponents: COMMANDER });
        expect(seen(state).attackers.map(({ damage, name }) => [name, damage])).toEqual([['One', 2], ['Two', 3], ['Goyf', null]]);
        const next = act(state, { verb: 'attack', attacks: [
            { id: idOf(state, 'One'), foe: 'foe-1' }, { id: idOf(state, 'Two'), foe: 'foe-3', damage: 7 }, { id: idOf(state, 'Goyf'), foe: 'foe-3', damage: 5 }, { id: 'nope', foe: 'foe-1' },
        ] });
        expect(lives(next)).toEqual([18, 20, 8]);
        expect(seen(next).totals.damage).toBe(14);
    });

    test('summoning sickness is shown, never forced; keywords count', () => {
        const state = game({
            Fresh: creature(1, '', { }), Hasty: creature(1, 'Trample, haste'), Wall: creature(0, 'Defender'),
            Twice: creature(2, 'Flying, double strike'), Link: creature(3, 'Vigilance, lifelink'), Bite: creature(1, 'Infect'), Toxic: creature(2, 'Toxic 1'),
        });
        const cards = Object.fromEntries(Object.entries(state.cards).map(([id, card]) => [id, { ...card, arrivedTurn: 1 }]));
        const now = { ...state, cards };
        const attackers = Object.fromEntries(seen(now).attackers.map(entry => [entry.name, entry]));
        expect([attackers.Fresh.ready, attackers.Hasty.ready, attackers.Wall.ready, attackers.Twice.damage]).toEqual([false, true, false, 4]);
        const next = act(now, { verb: 'attack', attacks: ['Fresh', 'Link', 'Bite', 'Toxic'].map(name => ({ id: idOf(now, name), foe: 'foe-1' })) });
        expect([lives(next), next.opponents[0].poison, next.life]).toEqual([[14], 2, 23]);
        expect([next.cards[idOf(next, 'Link')].tapped, next.cards[idOf(next, 'Fresh')].tapped]).toEqual([false, true]);
    });

    test('21 damage from one commander kills; a format without that rule does not', () => {
        const cards = { Boss: creature(21, '', { zone: 'command' }) };
        const attack = opponents => {
            const state = game(cards, { deck: { startingLife: 40 }, opponents });
            return act(state, { verb: 'attack', attacks: [{ id: idOf(state, 'Boss'), foe: 'foe-1' }] });
        };
        const dead = attack(COMMANDER);
        expect([lives(dead)[0], dead.opponents[0].lost]).toEqual([19, { reason: 'commander', turn: 1 }]);
        expect(pixiSandboxGameScene(dead).players[1].commanderDamage).toEqual([expect.objectContaining({ amount: 21, commanderName: 'Boss' })]);
        expect(attack({ ...COMMANDER, commanderDamage: 0 }).opponents[0].lost).toBeNull();
    });
});

describe('what the cards do to them', () => {
    const drain = [{ op: 'hit', count: 2, by: 'life' }, { op: 'gainLife', count: 2 }];

    test('one opponent takes it without a question, storm copies included', () => {
        const start = { ...game({ Tendrils: spell(drain, { storm: true }) }) };
        const id = idOf(start, 'Tendrils');
        const state = cast({ ...start, cards: { ...start.cards, [id]: { ...start.cards[id], copies: 9 } } }, 'Tendrils');
        expect([lives(state), state.life, state.pending]).toEqual([[0], 40, null]);
        expect(state.opponents[0].lost).toEqual({ reason: 'life', turn: 1 });
        expect(pixiSandboxGameScene(state).players[1]).toEqual(expect.objectContaining({ eliminated: true, eliminatedTurn: 1, note: 'Dead on turn 1: life' }));
    });

    test('several: a target is asked once, "each opponent" is all of them', () => {
        const start = game({ Drain: spell(drain), Each: spell([{ op: 'hit', who: 'opponent', count: 3, by: 'life' }]) }, { opponents: COMMANDER });
        const asked = cast(start, 'Drain');
        const pick = pixiSandboxGameScene(asked).sandbox.pick;
        expect([pick.title, pick.hints.map(hint => hint.label)]).toEqual(['Drain: which player? (An opponent loses 2)', ['Opponent 1', 'Opponent 2', 'Opponent 3']]);
        expect(pixiSandboxGameScene(asked).players.map(player => player.targetable)).toEqual([false, true, true, true]);
        const done = click(asked, 'pick-foe:foe-2');
        expect([lives(done), done.life, done.pending]).toEqual([[20, 18, 20], 22, null]);
        expect(lives(cast(done, 'Each'))).toEqual([17, 15, 17]);
    });

    test('mill lowers the library and fills the graveyard; aimed at oneself, it is one\'s own', () => {
        const start = game({ Trap: spell([{ op: 'mill', who: 'targetOpponent', count: 13 }]), Scour: spell([{ op: 'mill', who: 'target', count: 2 }]) });
        const milled = cast(start, 'Trap');
        expect([milled.opponents[0].library, milled.opponents[0].graveyard, seen(milled).totals.milled]).toEqual([40, 13, 13]);
        const asked = cast(milled, 'Scour');
        expect(pixiSandboxGameScene(asked).sandbox.pick.hints.map(hint => hint.label)).toEqual(['Opponent', 'You']);
        const own = click(asked, 'pick-foe:self');
        expect([own.opponents[0].library, own.zones.graveyard.length]).toEqual([40, start.zones.graveyard.length + 4]);
    });

    test('each player discards, draws; "target player draws and loses life" follows the choice', () => {
        const start = game({
            Wheel: spell([{ op: 'draw', who: 'each', count: 7 }]),
            Mind: spell([{ op: 'discard', who: 'targetOpponent', count: 2 }]),
            Blood: spell([{ op: 'draw', who: 'target', count: 2 }, { op: 'hit', count: 2, by: 'life' }]),
        });
        const wheel = cast(start, 'Wheel');
        expect([wheel.opponents[0].library, wheel.opponents[0].hand, wheel.zones.hand.length - start.zones.hand.length]).toEqual([46, 14, 7]);
        const mind = cast(wheel, 'Mind');
        expect([mind.opponents[0].hand, mind.opponents[0].graveyard, mind.pending]).toEqual([12, 2, null]);
        const mine = click(cast(mind, 'Blood'), 'pick-foe:self');
        expect([mine.life, lives(mine), mine.zones.hand.length]).toEqual([18, [20], mind.zones.hand.length + 2]);
        const theirs = click(cast(mind, 'Blood'), 'pick-foe:foe-1');
        expect([theirs.life, lives(theirs), theirs.opponents[0].library]).toEqual([20, [18], 44]);
    });

    test('an amount the table cannot count is asked first, up to more than one\'s own library, then who', () => {
        const start = game({ Grind: spell([{ op: 'mill', who: 'targetOpponent', ask: 'that' }]) }, { opponents: COMMANDER });
        const few = { ...start, zones: { ...start.zones, library: start.zones.library.slice(0, 3) } };
        const asked = click(cast(few, 'Grind'), 'pick-amount:10');
        expect(asked.pending.op).toBe('foe');
        expect(click(asked, 'pick-foe:foe-3').opponents.map(foe => foe.graveyard)).toEqual([0, 0, 10]);
    });

    test('the menu says when each opponent takes it', () => {
        const state = game({ Each: spell([{ op: 'hit', who: 'opponent', count: 3, by: 'life' }, { op: 'mill', who: 'opponent', count: 2 }]) }, { opponents: COMMANDER });
        const id = idOf(state, 'Each');
        expect(pixiSandboxGameCardMenu(state, state.cards[id], 'stack')[0].label).toContain('Each opponent loses 3, Each opponent: Mill 2');
    });

    test('without an opponent, a step for one is only said', () => {
        const state = cast(game({ Trap: spell([{ op: 'mill', who: 'opponent', count: 13 }]) }, { opponents: { count: 0 } }), 'Trap');
        expect(state.log).toContain('Trap: an opponent, Mill 13.');
        expect(state.zones.library).toHaveLength(33);
    });
});

describe('the library of a passive opponent', () => {
    test('one card a round, none on an extra turn, never more than seven in hand', () => {
        let state = game({});
        state = play(state, { type: 'nextTurn' });
        expect(state.opponents[0]).toEqual(expect.objectContaining({ library: 52, hand: 7, graveyard: 1 }));
        expect(play(state, { type: 'extraTurn' }).opponents[0].library).toBe(52);
        expect(play(act(state, { verb: 'act', id: 'foe-1', act: 'discard', count: 3 }), { type: 'nextTurn' }).opponents[0]).toEqual(expect.objectContaining({ library: 51, hand: 5, graveyard: 4 }));
    });

    test('empty, it dies at its next draw, not before; a corrected count brings it back', () => {
        const empty = act(game({}), { verb: 'act', id: 'foe-1', act: 'mill', count: 80 });
        expect([empty.opponents[0].library, empty.opponents[0].graveyard, empty.opponents[0].lost]).toEqual([0, 53, null]);
        expect(pixiSandboxGameScene(empty).players[1].note).toBe('Library empty: dies on its next draw');
        const dead = play(empty, { type: 'nextTurn' });
        expect([dead.turn, dead.opponents[0].lost]).toEqual([2, { reason: 'library', turn: 1 }]);
        expect(dead.log).toContain('Opponent dies on turn 1: milled out.');
        // The game goes on, and a dead opponent draws no more.
        expect(play(dead, { type: 'nextTurn' }).turn).toBe(3);
        expect(act(dead, { verb: 'change', id: 'foe-1', key: 'library', delta: 1 }).opponents[0]).toEqual(expect.objectContaining({ library: 1, lost: null }));
    });

    test('the arrows: a life down is damage, up takes it back; a library count is no mill', () => {
        let state = game({ Boss: creature(3, '', { zone: 'command' }) }, { opponents: COMMANDER });
        for (const [key, delta] of [['life', -1], ['life', -1], ['life', 1], ['poison', 1], ['library', -1], ['hand', -1]]) state = act(state, { verb: 'change', id: 'foe-1', key, delta });
        state = act(state, { verb: 'change', id: 'foe-1', key: 'commander', card: idOf(state, 'Boss'), delta: 1 });
        expect(state.opponents[0]).toEqual(expect.objectContaining({ life: 18, poison: 1, library: 91, hand: 6 }));
        expect(seen(state).totals).toEqual({ damage: 2, milled: 0, drawn: 0, mana: 0 });
        expect(act(state, { verb: 'change', id: 'foe-2', key: 'poison', delta: -1 }), 'never under none').toBe(state);
    });
});

test('the figures of a game, turn by turn: damage, mill, cards drawn, mana paid from the pool', () => {
    let state = game({ Bolt: { ...spell([{ op: 'hit', count: 3, by: 'damage' }]), at: 'hand', manaCost: '{R}' } });
    state = play(state, { type: 'changeMana', symbol: 'R', delta: 1 }, { type: 'ability', id: idOf(state, 'Bolt'), ability: 0 }, { type: 'nextTurn' }, { type: 'draw' });
    state = act(state, { verb: 'act', id: 'foe-1', act: 'mill', count: 4 });
    expect(seen(state).turns).toEqual([{ turn: 1, damage: 3, milled: 0, drawn: 0, mana: 1 }, { turn: 2, damage: 0, milled: 4, drawn: 2, mana: 0 }]);
    expect(seen(state).totals).toEqual({ damage: 3, milled: 4, drawn: 2, mana: 1 });
});

test('everything has its words, in both languages', () => {
    expect(Object.keys(pixiLabelsEn.opponents)).toEqual(Object.keys(defaultPixiLabels.opponents));
    const state = act(game({}), { verb: 'act', id: 'foe-1', act: 'damage', count: 20 });
    expect(state.log.join('\n')).not.toMatch(/undefined|\{\w+\}/u);
    expect(defaultPixiSandboxGameLabels.lostLibrary).toBe('milled out');
});
