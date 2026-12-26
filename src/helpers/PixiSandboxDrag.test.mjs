import { describe, expect, test, vi } from 'vitest';
import { pixiSandboxDropAt, pixiSandboxGesture } from './PixiSandboxDrag.mjs';
import { createPixiSandboxGame, pixiSandboxGameAction, pixiSandboxGameReduce, pixiSandboxGameScene } from './PixiSandboxGame.mjs';
import { pixiSandboxCardDrops } from './PixiSandbox.mjs';

const at = (x, y) => ({ x, y });
function gesture() {
    const calls = [];
    const timers = { clearTimeout: vi.fn(), run: null, setTimeout: callback => { timers.run = callback; return 1; } };
    const spy = name => subject => calls.push(subject === undefined ? name : `${name}:${subject}`);
    const it = pixiSandboxGesture({ onDrop: spy('drop'), onEnd: spy('end'), onLongPress: spy('long'), onStart: spy('start'), timers });
    return { calls, it, timers };
}

describe('sandbox gesture', () => {
    test('a small move stays a tap', () => {
        const { calls, it } = gesture();
        it.press(1, at(0, 0), 'a');
        it.move(1, at(4, 4));
        it.release(1, at(4, 4));
        expect(calls).toEqual([]);
        expect(it.consumed).toBe(false);
    });
    test('past the distance it is a drag, dropped before it ends, and its tap is ignored until the next press', () => {
        const { calls, it, timers } = gesture();
        it.press(1, at(0, 0), 'a', { longPress: true });
        it.move(1, at(20, 0));
        expect(timers.clearTimeout).toHaveBeenCalled();
        it.release(1, at(50, 0));
        expect(calls).toEqual(['start:a', 'drop:a', 'end']);
        expect(it.consumed).toBe(true);
        it.press(1, at(0, 0), 'b');
        expect(it.consumed).toBe(false);
    });
    test('a long press opens the menu once and never drags after', () => {
        const { calls, it, timers } = gesture();
        it.press(1, at(0, 0), 'a', { longPress: true });
        timers.run();
        it.move(1, at(80, 0));
        it.release(1, at(80, 0));
        expect(calls).toEqual(['long:a']);
        expect(it.consumed).toBe(true);
    });
    test('a second finger or a cancel drops nothing', () => {
        const { calls, it } = gesture();
        it.press(1, at(0, 0), 'a');
        it.move(1, at(20, 0));
        it.press(2, at(5, 5), 'b');
        it.release(1, at(20, 0));
        expect(calls).toEqual(['start:a', 'end']);
    });
    test('the smallest box under the pointer wins', () => {
        const boxes = [{ id: 'battlefield', box: { left: 0, right: 100, top: 0, bottom: 100 } }, { id: 'attach:x', box: { left: 10, right: 20, top: 10, bottom: 20 } }];
        expect(pixiSandboxDropAt(at(15, 15), boxes)).toBe('attach:x');
        expect(pixiSandboxDropAt(at(50, 50), boxes)).toBe('battlefield');
        expect(pixiSandboxDropAt(at(150, 50), boxes)).toBe(null);
    });
});

describe('dropping a sandbox card', () => {
    const start = cards => pixiSandboxGameReduce(createPixiSandboxGame({ name: 'D', cards }, 3), { type: 'keep' });
    const drop = (state, cardId, to) => {
        const action = pixiSandboxGameAction(state, { kind: 'card-drop', cardId, to });
        return action ? pixiSandboxGameReduce(state, action) : null;
    };
    test('a permanent on the battlefield is played, a spell is cast, another zone moves it', () => {
        const land = start([{ name: 'Island', quantity: 20, typeLine: 'Basic Land — Island' }]);
        const id = land.zones.hand[0];
        const played = drop(land, id, 'battlefield');
        expect(played.zones.battlefield).toEqual([id]);
        expect(drop(played, id, 'battlefield'), 'where it already is').toBe(null);
        expect(drop(played, id, 'graveyard').zones.graveyard).toEqual([id]);
        expect(drop(played, id, 'hand').zones.hand).toContain(id);
        const spell = start([{ name: 'Ponder', quantity: 20, typeLine: 'Sorcery' }]);
        expect(drop(spell, spell.zones.hand[0], 'battlefield').zones.stack).toEqual([spell.zones.hand[0]]);
        expect(drop(spell, spell.zones.hand[0], 'nowhere')).toBe(null);
    });
    test('an Equipment goes on a permanent; a mulligan only takes the bottom', () => {
        let state = start([{ name: 'Sword', quantity: 20, typeLine: 'Artifact — Equipment' }]);
        const [one, two] = state.zones.hand;
        state = drop(drop(state, one, 'battlefield'), two, 'battlefield');
        const card = pixiSandboxGameScene(state).players[0].battlefield.find(entry => entry.id === one);
        expect(pixiSandboxCardDrops(pixiSandboxGameScene(state), card)).toContainEqual({ id: `attach:${two}`, label: 'Attach to Sword', target: two });
        expect(drop(state, one, `attach:${two}`).cards[one].attachedTo).toBe(two);

        const dealt = createPixiSandboxGame({ name: 'D', cards: [{ name: 'Sword', quantity: 20, typeLine: 'Artifact — Equipment' }] }, 3);
        const mulligan = pixiSandboxGameReduce(pixiSandboxGameReduce(dealt, { type: 'mulligan' }), { type: 'keep' });
        const first = mulligan.zones.hand[0];
        expect(pixiSandboxGameScene(mulligan).players[0].hand[0].drops.map(entry => entry.id)).toEqual(['libraryBottom']);
        expect(drop(mulligan, first, 'battlefield')).toBe(null);
        expect(drop(mulligan, first, 'libraryBottom').toBottom).toBe(0);
    });
    test('one tap taps a permanent, unless it has a choice of mana', () => {
        const only = typeLine => start([{ name: 'Land', quantity: 20, typeLine }]);
        const acts = state => pixiSandboxGameScene(drop(state, state.zones.hand[0], 'battlefield')).players[0].battlefield[0].tapActs;
        expect(acts(only('Basic Land — Island'))).toBe(true);
        expect(acts(only('Land — Island Swamp'))).toBe(false);
    });
});
