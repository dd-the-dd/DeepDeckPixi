import { describe, expect, test } from 'vitest';
import { projectGameSessionView } from './GameSessionClient.mjs';
import { pixiSpellsCastThisTurn, pixiStormCounter } from './PixiStorm.mjs';

const STORM = [{ ability: { kind: 'storm' }, kind: 'keywordAbility', source: { kind: 'self' } }];
const GRAVESTORM = [{ ability: { kind: 'gravestorm' }, kind: 'keywordAbility', source: { kind: 'self' } }];
const GIVES_STORM = [{ effects: [{ keyword: 'storm', kind: 'grantKeyword' }], kind: 'staticAbility' }];
let serial = 0;
const card = (rules = [], flags = {}) => {
    serial += 1;
    return { controller: 'p', definition: { id: `d${serial}`, name: `Card ${serial}`, rules, typeLine: 'Sorcery' }, flags, instanceId: `c${serial}`, owner: 'p' };
};
const cast = (turnNumber, playerId, kind = 'spellCast') => ({ kind, playerId, turnNumber });
const EVENTS = [cast(2, 'me'), cast(3, 'me'), cast(3, 'foe'), cast(3, 'me', 'spellCopied'), cast(3, 'me', 'stormTriggered'), cast(3, 'me')];

function counter({ events = EVENTS, foe = {}, me = {}, modifiers = [], stack = [], viewMode = 'player' } = {}) {
    const zones = { battlefield: [], commandZone: [], exile: [], graveyard: [], hand: [], library: [] };
    const projection = projectGameSessionView({
        decision: null,
        schemaVersion: 'mtg-game-session/v1',
        sessionId: 's',
        state: {
            activePlayer: 0, events, players: [{ ...zones, id: 'me', life: 20, name: 'Me', ...me }, { ...zones, id: 'foe', life: 20, name: 'Foe', ...foe }],
            ruleModifiers: modifiers, stack, step: 'precombatMain', turnNumber: 3,
        },
    }, { playerRoleById: { me: 'human', foe: 'ai' } });
    // As the hosts build their scene: the projected player travels as `raw`.
    const players = projection.players.map(player => ({ id: player.key, local: player.key === 'me', raw: player }));
    return pixiStormCounter({ players }, viewMode, 'Storm');
}

describe('the storm count', () => {
    test('is the Engine\'s: its spellCast events of this turn, all players, copies aside', () => {
        expect(counter({ me: { hand: [card(STORM)] } })).toEqual({ count: 3, id: 'storm', label: 'Storm' });
        expect(pixiSpellsCastThisTurn({ events: EVENTS, turnNumber: 4 }), 'a new turn starts over').toBe(0);
        expect(pixiSpellsCastThisTurn({ turnNumber: 4 }), 'no events, no number').toBeNull();
        expect(counter({ events: null, me: { hand: [card(STORM)] } })).toBeNull();
    });

    test('shows only when a storm card is known, in my hand, deck or any visible zone', () => {
        expect(counter()).toBeNull();
        expect(counter({ me: { hand: [card(GRAVESTORM)] } })).toBeNull();
        expect(counter({ me: { library: [card(STORM), card()] } })).not.toBeNull();
        expect(counter({ foe: { graveyard: [card(STORM)] } })).not.toBeNull();
        expect(counter({ foe: { battlefield: [card(GIVES_STORM)] } })).not.toBeNull();
        expect(counter({ stack: [{ card: card(STORM), controller: 'foe', id: 's1' }] })).not.toBeNull();
    });

    test('gives away nothing of the opponent\'s hidden cards', () => {
        expect(counter({ foe: { hand: [card(STORM)] } })).toBeNull();
        expect(counter({ foe: { library: [card(STORM), card()] } })).toBeNull();
        expect(counter({ foe: { library: [card(STORM)] } })).toBeNull();
        expect(counter({ foe: { exile: [card(STORM, { faceDown: true })] } })).toBeNull();
        expect(counter({ foe: { battlefield: [card(STORM, { faceDown: true })] } })).toBeNull();
        expect(counter({ foe: { sideboard: [card(STORM)] } })).toBeNull();
        const known = card(STORM);
        expect(counter({ foe: { hand: [known] }, modifiers: [{ cardInstanceIds: [known.instanceId], kind: 'knownHandCards', playerId: 'foe' }] }), 'a revealed one is known').not.toBeNull();
    });

    test('a spectator sees both decks, even where the cards are not sent', () => {
        expect(counter({ foe: { library: [card(STORM), card()] }, viewMode: 'spectator' })).not.toBeNull();
        expect(counter({ foe: { library: [null, null] }, viewMode: 'spectator' })).toBeNull();
    });
});
