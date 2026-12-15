/**
 * Small synthetic Pixi scenes for the broadcast tests: a mutable table whose
 * `snap()` records a frame, plus a scripted duel and a four-player table.
 */

const CARDS = {
    'Adeline, Resplendent Cathar': { power: 3, toughness: 4, type: 'Legendary Creature — Human Knight' },
    'Force of Will': { oracle: 'Counter target spell.', type: 'Instant' },
    Island: { type: 'Basic Land — Island' },
    'Lightning Bolt': { oracle: 'Lightning Bolt deals 3 damage to any target.', type: 'Instant' },
    Mountain: { type: 'Basic Land — Mountain' },
    'Murktide Regent': { power: 7, toughness: 7, type: 'Creature — Dragon' },
    Plains: { type: 'Basic Land — Plains' },
    'Ragavan, Nimble Pilferer': { power: 2, toughness: 1, type: 'Legendary Creature — Monkey Pirate' },
    'Swords to Plowshares': { oracle: 'Exile target creature. Its controller gains life equal to its power.', type: 'Instant' },
    'Thalia, Guardian of Thraben': { power: 2, toughness: 1, type: 'Legendary Creature — Human Soldier' },
    'Toxic Deluge': { oracle: 'All creatures get -X/-X until end of turn.', type: 'Sorcery' },
};

export function card(name, id) {
    const definition = CARDS[name] ?? { type: 'Artifact' };
    const creature = /Creature/u.test(definition.type);
    const land = /Land/u.test(definition.type);
    return {
        id,
        imageUrl: `img:${id}`,
        kind: creature ? 'creature' : land ? 'land' : 'other',
        name,
        oracleText: definition.oracle ?? '',
        raw: {
            currentPower: definition.power ?? null,
            currentToughness: definition.toughness ?? null,
            oracleText: definition.oracle ?? '',
            typeLine: definition.type,
        },
        tapped: false,
        typeLine: definition.type,
    };
}

function player(id, name, { hand = [], life = 20 } = {}) {
    return {
        active: false,
        battlefield: [],
        hand,
        handCount: hand.length,
        id,
        life,
        name,
        zones: [
            { cards: [], count: 0, id: 'graveyard' },
            { cards: [], count: 40, id: 'library' },
            { cards: [], count: 0, id: 'exile' },
        ],
    };
}

const zoneOf = (seat, id) => seat.zones.find(zone => zone.id === id);

export function createTable(seats) {
    const state = {
        combat: [],
        outcome: null,
        phase: 'main',
        players: seats.map(seat => player(seat.id, seat.name, seat)),
        stack: [],
        turn: { number: 0, playerName: '' },
        viewMode: 'spectator',
    };
    const frames = [];
    let serial = 0;
    const seat = id => state.players.find(entry => entry.id === id);
    const sync = () => {
        for (const entry of state.players) {
            entry.handCount = entry.hand.length;
            for (const zone of entry.zones) if (zone.id !== 'library') zone.count = zone.cards.length;
        }
    };
    const findPermanent = id => {
        for (const entry of state.players) {
            const index = entry.battlefield.findIndex(item => item.id === id);
            if (index >= 0) return { entry, index };
        }
        return null;
    };
    const table = {
        frames,
        state,
        snap() {
            sync();
            frames.push(structuredClone(state));
            return table;
        },
        startTurn(id, draw = null) {
            state.turn = { number: state.turn.number + 1, playerName: seat(id).name };
            state.combat = [];
            for (const entry of state.players) {
                entry.active = entry.id === id;
                if (entry.id === id) for (const item of entry.battlefield) item.tapped = false;
            }
            if (draw) seat(id).hand.push(card(draw, `${id}-draw-${(serial += 1)}`));
            return table.snap();
        },
        give(id, name) {
            const value = card(name, `${id}-${name.split(/[ ,]/u)[0].toLowerCase()}-${(serial += 1)}`);
            seat(id).hand.push(value);
            return value;
        },
        playLand(id, name) {
            const entry = seat(id);
            const index = entry.hand.findIndex(item => item.name === name);
            const value = index >= 0 ? entry.hand.splice(index, 1)[0] : card(name, `${id}-land-${(serial += 1)}`);
            entry.battlefield.push(value);
            return table.snap();
        },
        cast(id, name, targets = []) {
            const entry = seat(id);
            const index = entry.hand.findIndex(item => item.name === name);
            const value = index >= 0 ? entry.hand.splice(index, 1)[0] : card(name, `${id}-spell-${(serial += 1)}`);
            state.stack.push({
                card: value,
                controllerId: id,
                id: `stack-${(serial += 1)}`,
                imageUrl: value.imageUrl,
                name: value.name,
                targets,
                type: 'spell',
            });
            return table.snap();
        },
        resolve(effect = null) {
            const item = state.stack.pop();
            const entry = seat(item.controllerId);
            if (/Creature|Artifact|Enchantment/u.test(item.card.typeLine)) entry.battlefield.push(item.card);
            else zoneOf(entry, 'graveyard').cards.push(item.card);
            effect?.(table);
            return table.snap();
        },
        counterTop() {
            const counter = state.stack.pop();
            const victim = state.stack.pop();
            zoneOf(seat(counter.controllerId), 'graveyard').cards.push(counter.card);
            zoneOf(seat(victim.controllerId), 'graveyard').cards.push(victim.card);
            return table.snap();
        },
        move(cardId, zoneId) {
            const found = findPermanent(cardId);
            const [value] = found.entry.battlefield.splice(found.index, 1);
            zoneOf(found.entry, zoneId).cards.push(value);
        },
        setLife(id, life) {
            seat(id).life = life;
        },
        setStats(cardId, power, toughness) {
            const found = findPermanent(cardId);
            Object.assign(found.entry.battlefield[found.index].raw, { currentPower: power, currentToughness: toughness });
        },
        attack(id, cardIds, defenderId) {
            state.combat = cardIds.map(cardId => ({
                key: `attack:${cardId}:${defenderId}`,
                kind: 'attack',
                sourceCardId: cardId,
                targetCardId: '',
                targetPlayerId: defenderId,
            }));
            for (const cardId of cardIds) {
                const found = findPermanent(cardId);
                found.entry.battlefield[found.index].tapped = true;
            }
            state.phase = 'attack';
            return table.snap();
        },
        block(blockerId, attackerId) {
            state.combat.push({ key: `block:${blockerId}:${attackerId}`, kind: 'block', sourceCardId: blockerId, targetCardId: attackerId });
            return table.snap();
        },
        damage() {
            const blocks = state.combat.filter(link => link.kind === 'block');
            for (const link of state.combat.filter(entry => entry.kind === 'attack')) {
                const attacker = findPermanent(link.sourceCardId);
                if (!attacker) continue;
                const power = Number(attacker.entry.battlefield[attacker.index].raw.currentPower) || 0;
                const block = blocks.find(entry => entry.targetCardId === link.sourceCardId);
                if (!block) {
                    seat(link.targetPlayerId).life -= power;
                    continue;
                }
                const blocker = findPermanent(block.sourceCardId);
                const blockerCard = blocker.entry.battlefield[blocker.index];
                if (power >= Number(blockerCard.raw.currentToughness)) table.move(blockerCard.id, 'graveyard');
                if (Number(blockerCard.raw.currentPower) >= Number(attacker.entry.battlefield[attacker.index]?.raw.currentToughness)) {
                    table.move(link.sourceCardId, 'graveyard');
                }
            }
            state.combat = [];
            state.phase = 'main';
            return table.snap();
        },
        pass() {
            return table.snap();
        },
        win(winnerId) {
            for (const entry of state.players) if (entry.id !== winnerId && entry.life <= 0) entry.hasLost = true;
            state.outcome = { draw: false, winnerId, winnerName: seat(winnerId).name };
            return table.snap();
        },
        permanent(id, name) {
            return seat(id).battlefield.find(item => item.name === name);
        },
    };
    return table;
}

export const duelContext = Object.freeze({
    event: null,
    favourite: null,
    players: {
        ana: {
            answers: [],
            archetype: 'Aggro',
            colors: ['R', 'W'],
            deckName: 'Boros',
            main: [],
            pilot: { kind: 'ai', label: 'AI v12' },
            plans: [{ id: 'beatdown', kind: 'aggro', label: 'Adeline beatdown', pieces: ['Adeline, Resplendent Cathar', 'Thalia, Guardian of Thraben'], share: 0.68, typicalTurn: 5 }],
            rating: null,
            record: null,
            sideboard: [],
            top: [{ imageUrl: '', name: 'Adeline, Resplendent Cathar', reason: 'carries 68% of the wins before turn 6.' }],
        },
        eli: {
            answers: [{ card: 'Swords to Plowshares', cuts: ['beatdown'], text: 'Exiles Adeline.' }],
            archetype: 'Control',
            colors: ['W', 'U', 'B'],
            deckName: 'Esper',
            main: [{ count: 4, imageUrl: '', name: 'Murktide Regent', rank: 2, tone: 'good' }],
            pilot: { kind: 'ai', label: 'AI v12' },
            plans: [{ id: 'tempo', kind: 'tempo', label: 'Murktide clock', pieces: ['Murktide Regent'], share: 0.5, typicalTurn: 6 }],
            rating: null,
            record: null,
            sideboard: [],
            top: [{ imageUrl: '', name: 'Swords to Plowshares', reason: 'answers Adeline on sight.' }],
        },
    },
    status: 'ready',
});

/**
 * Boros (Ana) against Esper (Eli). Dead early turns, Adeline lands (key
 * card), Swords exiles it (line cut), Boros pushes Esper low, Esper topdecks
 * Murktide, wipes the board and wins.
 */
export function scriptedDuel() {
    const table = createTable([
        { id: 'ana', name: 'Ana' },
        { id: 'eli', name: 'Eli' },
    ]);
    table.give('eli', 'Swords to Plowshares');
    table.give('eli', 'Toxic Deluge');
    table.snap();
    // Turns 1–4: lands and passes.
    table.startTurn('ana').playLand('ana', 'Mountain').pass().pass();
    table.startTurn('eli', 'Island').playLand('eli', 'Island').pass().pass();
    table.startTurn('ana', 'Plains').playLand('ana', 'Plains').pass().pass();
    table.startTurn('eli', 'Island').playLand('eli', 'Island').pass().pass();
    // Turn 5: Thalia then Adeline.
    table.startTurn('ana', 'Plains').playLand('ana', 'Plains');
    table.give('ana', 'Thalia, Guardian of Thraben');
    table.cast('ana', 'Thalia, Guardian of Thraben').resolve();
    table.give('ana', 'Adeline, Resplendent Cathar');
    table.cast('ana', 'Adeline, Resplendent Cathar').resolve().pass();
    // Turn 6: Swords on Adeline.
    table.startTurn('eli', 'Island').playLand('eli', 'Island');
    const adeline = table.permanent('ana', 'Adeline, Resplendent Cathar');
    table.cast('eli', 'Swords to Plowshares', [adeline.id]).resolve(t => {
        t.move(adeline.id, 'exile');
        t.setLife('ana', 23);
    }).pass();
    // Turn 7: Ragavan, Bolt to the face, attack.
    table.startTurn('ana', 'Mountain').playLand('ana', 'Mountain');
    table.give('ana', 'Ragavan, Nimble Pilferer');
    table.cast('ana', 'Ragavan, Nimble Pilferer').resolve();
    table.give('ana', 'Lightning Bolt');
    table.cast('ana', 'Lightning Bolt', ['eli']).resolve(t => t.setLife('eli', 7));
    const thalia = table.permanent('ana', 'Thalia, Guardian of Thraben');
    table.attack('ana', [thalia.id], 'eli').damage().pass();
    // Turn 8: Esper topdecks Murktide.
    table.startTurn('eli', 'Murktide Regent').playLand('eli', 'Island');
    table.cast('eli', 'Murktide Regent').resolve().pass();
    // Turn 9: Boros passes; turn 10: Deluge then Murktide attacks.
    table.startTurn('ana', 'Mountain').playLand('ana', 'Mountain').pass().pass();
    table.startTurn('eli', 'Island');
    table.cast('eli', 'Toxic Deluge').resolve(t => {
        t.move(t.permanent('ana', 'Thalia, Guardian of Thraben').id, 'graveyard');
        t.move(t.permanent('ana', 'Ragavan, Nimble Pilferer').id, 'graveyard');
        t.setLife('eli', 4);
    });
    const murktide = table.permanent('eli', 'Murktide Regent');
    table.attack('eli', [murktide.id], 'ana').damage().pass();
    for (let turn = 0; turn < 2; turn += 1) {
        table.startTurn('ana', 'Mountain').pass().pass();
        table.startTurn('eli', 'Island');
        table.attack('eli', [murktide.id], 'ana').damage();
    }
    table.state.players.find(entry => entry.id === 'ana').life = 0;
    table.win('eli');
    return { context: duelContext, frames: table.frames, table };
}

/** A four-player table: one player is eliminated by an attack. */
export function fourPlayerScenes() {
    const table = createTable([
        { id: 'p1', name: 'One' },
        { id: 'p2', name: 'Two' },
        { id: 'p3', name: 'Three' },
        { id: 'p4', name: 'Four', life: 5 },
    ]);
    table.snap();
    table.startTurn('p1');
    table.give('p1', 'Murktide Regent');
    table.cast('p1', 'Murktide Regent').resolve();
    const murktide = table.permanent('p1', 'Murktide Regent');
    table.attack('p1', [murktide.id], 'p4');
    table.state.players.find(entry => entry.id === 'p4').hasLost = true;
    table.damage();
    return table.frames;
}

/** A long game (`turns` turns of a land, a creature, an attack and passes; about 9 frames a turn), for timing. */
export function longGame(turns = 60) {
    const table = createTable([
        { id: 'a', name: 'A', life: 400 },
        { id: 'b', name: 'B', life: 400 },
    ]);
    table.snap();
    for (let turn = 0; turn < turns; turn += 1) {
        const id = turn % 2 ? 'b' : 'a';
        const other = id === 'a' ? 'b' : 'a';
        table.startTurn(id, 'Mountain').playLand(id, 'Mountain');
        table.give(id, 'Ragavan, Nimble Pilferer');
        table.cast(id, 'Ragavan, Nimble Pilferer').resolve();
        // Keep boards at a realistic size: the oldest creature dies.
        const board = table.state.players.find(entry => entry.id === id).battlefield.filter(item => item.kind === 'creature');
        if (board.length > 5) table.move(board[0].id, 'graveyard');
        const attackers = table.state.players.find(entry => entry.id === id).battlefield
            .filter(item => item.kind === 'creature').slice(0, 3).map(item => item.id);
        table.attack(id, attackers, other).damage();
        table.pass().pass().pass();
    }
    return table.frames;
}
