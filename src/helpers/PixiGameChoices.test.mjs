import { describe, expect, test } from 'vitest';
import { projectGameSessionView } from './GameSessionClient.mjs';
import { pixiCardChoiceText, pixiChoiceNarrator, pixiChosenValues, pixiSceneChoices } from './PixiGameChoices.mjs';
import { pixiLabelsEn } from './PixiLabelsEn.mjs';
import { pixiTargetRefs } from './PixiTargetRefs.mjs';
import { pixiSpectatorEvents } from './PixiTableModes.mjs';
import { pixiStoryEntriesFromEvents } from './PixiStoryRail.mjs';
import { narrateTransition } from './broadcast/narration.mjs';

const BEAR = 'b:11111111-aaaa:4';
const SECRET = 'b:22222222-bbbb:9';
const NEEDLE = 'a:33333333-cccc:1';
const playerNames = new Map([['a', 'Mill'], ['b', 'Reanimator']]);
const tell = (events, options = {}) => {
    const narrator = pixiChoiceNarrator({ labels: pixiLabelsEn, playerNames, ...options });
    return events.map((event, index) => {
        narrator.observe(event);
        return event.kind === 'spellCast' ? `cast${narrator.castDetails(event, events.slice(index + 1))}` : narrator.sentence(event);
    });
};
const resolved = (selected, extra = {}) => ({
    detail: { decisionId: 'cardsForHand', selected, stackId: 's1' }, kind: 'resolutionChoiceMade', playerId: 'b', ...extra,
});

describe('what players choose', () => {
    test('values taken on entering: the view, else the permanent; colours and players in words', () => {
        const instance = { definition: { rules: [{ decisionId: 'chosenCreatureType', kind: 'storedDecisionValue', value: 'Elf' }] }, instanceId: NEEDLE };
        expect(pixiChosenValues(instance)).toEqual([{ decisionId: 'chosenCreatureType', value: 'Elf' }]);
        expect(pixiChosenValues(instance, { [NEEDLE]: { chosenColor: 'U' } })).toEqual([{ decisionId: 'chosenColor', value: 'U' }]);
        const text = (decisionId, value) => pixiCardChoiceText({ chosenValues: [{ decisionId, value }] }, {
            labels: pixiLabelsEn, playerName: id => playerNames.get(id) ?? '',
        });
        expect([text('chosenColor', 'Blue'), text('chosenColor', 'U'), text('chosenPlayer', 'b'), text('chosenCardName', 'Red')])
            .toEqual(['blue', 'blue', 'Reanimator', 'Red']);
        expect(pixiCardChoiceText({ chosenValues: [{ decisionId: 'chosenColor', value: 'U' }] })).toBe('bleu');
    });

    test('targets in every shape the engine or a host sends', () => {
        expect(pixiTargetRefs({
            mode1: { permanent: { instanceId: BEAR } }, mode2: { player: { playerId: 'b' } }, spell: [{ stackObject: { stackId: 's1' } }], x: { card: { instanceId: BEAR } },
        })).toEqual([{ id: BEAR, kind: 'card' }, { id: 'b', kind: 'player' }, { id: 's1', kind: 'stack' }]);
        expect(pixiTargetRefs(['a', { cardId: 'c' }, { id: 'd' }]).map(ref => ref.id)).toEqual(['a', 'c', 'd']);
        expect(pixiTargetRefs(undefined)).toEqual([]);
    });

    test('casts say their targets, modes and X', () => {
        const cardNames = new Map([[BEAR, 'Grizzly Bears']]);
        const cardText = () => 'Choose two —\n• Counter target spell. (Reminder.)\n• Draw a card.';
        expect(tell([
            { cardInstanceId: 'b:4-4:2', detail: { cardName: 'Reanimate', stackId: 's1', targets: {} }, kind: 'spellCast', playerId: 'b' },
            {
                detail: { cardName: 'Command', decisions: { chosenModes: ['mode1', 'mode2'], xValue: 2 }, stackId: 's2', targets: { a: { stackObject: { stackId: 's1' } }, b: { permanent: { instanceId: BEAR } } } },
                kind: 'spellCast', playerId: 'a',
            },
        ], { cardNames, cardText })).toEqual(['cast', 'cast targeting Reanimate and Grizzly Bears, choosing “Counter target spell” and “Draw a card” (X = 2)']);
        expect(tell([
            { detail: { cardName: 'Confluence', decisions: { chosenModes: ['mode3', 'mode3'] } }, kind: 'spellCast', playerId: 'a' },
        ])).toEqual(['cast, choosing mode 3 ×2']);
    });

    test('entering choices, triggers and options, speaking to the local player', () => {
        const source = { stackId: 's1' };
        expect(tell([
            { detail: { cardName: 'Ponder', stackId: 's1' }, kind: 'triggeredAbilityPutOnStack' },
            { detail: { decisionId: 'chosenCardName', name: 'Lightning Bolt', sourceName: 'Pithing Needle' }, kind: 'cardNameChosen', playerId: 'a' },
            { detail: { decisionId: 'chosenColor', sourceName: 'Caged Sun', value: 'R' }, kind: 'entryChoiceMade', playerId: 'a' },
            { detail: { ...source, targets: { t: { player: { playerId: 'a' } } } }, kind: 'triggeredAbilityTargetsChosen', playerId: 'b' },
            { detail: { ...source, decisionId: 'chooseOption:1', selected: ['Shuffle the library'] }, kind: 'resolutionChoiceMade', playerId: 'b' },
            { detail: { ...source, decisionId: 'chooseOption:2', selected: ['Decline'] }, kind: 'resolutionChoiceMade', playerId: 'b' },
            { detail: { ...source, decisionId: 'number', selected: 3 }, kind: 'resolutionChoiceMade', playerId: 'a' },
        ], { localPlayerId: 'a' })).toEqual([
            null,
            'Pithing Needle names Lightning Bolt.',
            'You choose red for Caged Sun.',
            'Ponder targets you.',
            'Reanimator chooses Shuffle the library for Ponder.',
            'Reanimator declines the optional effect of Ponder.',
            'You choose 3 for Ponder.',
        ]);
    });

    test('a card chosen in secret is never named, even once it is seen later', () => {
        // The viewer sees the card now (it was cast since): the earlier choice still stays secret.
        const cardNames = new Map([[SECRET, 'Griselbrand'], [BEAR, 'Grizzly Bears']]);
        const events = [
            { cardInstanceId: BEAR, detail: { cardName: 'Grizzly Bears' }, kind: 'cardMilled' },
            resolved([SECRET]),
            resolved([BEAR, SECRET, 'b:9-9:1']),
            { cardInstanceId: SECRET, detail: { cardName: 'Griselbrand' }, kind: 'spellCast', playerId: 'b' },
            resolved([SECRET], { detail: { decisionId: 'scryTopOrder', selected: [SECRET], stackId: 's1' } }),
        ];
        const lines = tell(events, { cardNames, localPlayerId: 'a' });
        expect(lines[1]).toBe('Reanimator chooses a card for a card.');
        expect(lines[2]).toBe('Reanimator chooses Grizzly Bears and 2 other cards for a card.');
        expect(lines[4]).toBeNull();
        // The chooser reads their own choice; so does a spectator of every hand.
        expect(tell(events, { cardNames, localPlayerId: 'b' })[1]).toBe('You choose Griselbrand for a card.');
        expect(tell(events, { cardNames, omniscient: true })[1]).toBe('Reanimator chooses Griselbrand for a card.');
        // Back in the library, a milled card is secret again.
        expect(tell([events[0], { cardInstanceId: BEAR, kind: 'cardDrawn' }, resolved([BEAR])], { cardNames, localPlayerId: 'a' })[2])
            .toBe('Reanimator chooses a card for a card.');
    });

    test('the session view gives the table a permanent\'s choices and the stack\'s targets', () => {
        const card = (instanceId, name, rules = []) => ({ definition: { id: name, name, rules, typeLine: 'Artifact' }, instanceId });
        const player = (id, battlefield) => ({ battlefield, exile: [], graveyard: [], hand: [], id, library: [], life: 20, name: id });
        const needle = card(NEEDLE, 'Pithing Needle', [{ decisionId: 'chosenCardName', kind: 'storedDecisionValue', value: 'Wasteland' }]);
        const view = {
            decision: null, revision: 1, schemaVersion: 'mtg-game-session/v1', sessionId: 'x',
            state: {
                activePlayer: 0, players: [player('a', [needle]), player('b', [])], priorityPlayer: 0,
                stack: [{ abilityKind: 'activatedAbility', card: card('b:5-5:1', 'Vindicate'), controller: 'b', id: 's1', targets: { t: { permanent: { instanceId: NEEDLE } } } }],
                status: 'active', step: 'precombatMain', turnNumber: 1,
            },
        };
        const projected = projectGameSessionView(view);
        expect(projected.players[0].zones.battlefield.nonCreaturePermanents[0].chosenValues).toEqual([{ decisionId: 'chosenCardName', value: 'Wasteland' }]);
        expect(projected.stack[0].targets).toEqual([{ id: NEEDLE, kind: 'card' }]);
    });

    test('spectators read every target and the choices between two scenes', () => {
        const scene = (stack, events) => ({
            events,
            players: [
                { battlefield: [{ id: NEEDLE, name: 'Pithing Needle' }, { id: BEAR, name: 'Grizzly Bears' }], hand: [], id: 'a', life: 20, name: 'Mill', zones: [] },
                { battlefield: [], hand: [{ faceDown: true, id: SECRET, name: 'Hidden card' }], id: 'b', life: 20, name: 'Reanimator', zones: [] },
            ],
            stack, turn: { number: 2 },
        });
        const bolt = { card: { id: 'b:6-6:1', name: 'Forked Bolt' }, id: 's1', name: 'Forked Bolt', raw: { controllerKey: 'b', targets: [{ id: BEAR, kind: 'card' }, { id: 'a', kind: 'player' }] }, type: 'spell' };
        const before = scene([], [{ kind: 'turnStarted', sequence: 1 }]);
        const after = scene([bolt], [
            { kind: 'turnStarted', sequence: 1 },
            { cardInstanceId: NEEDLE, detail: { decisionId: 'chosenCardName', name: 'Wasteland' }, kind: 'cardNameChosen', playerId: 'a', sequence: 2 },
            { detail: { decisionId: 'cardsForHand', selected: [SECRET], stackId: 's1' }, kind: 'resolutionChoiceMade', playerId: 'b', sequence: 3 },
        ]);
        const choices = pixiSceneChoices(before, after, { labels: pixiLabelsEn });
        expect(choices.map(choice => choice.text)).toEqual(['Pithing Needle names Wasteland.', 'Reanimator chooses a card for Forked Bolt.']);
        const events = pixiSpectatorEvents(before, after, { labels: pixiLabelsEn.captions });
        expect(events.caption.text).toBe('Reanimator casts Forked Bolt on Grizzly Bears, Mill');
        expect(pixiStoryEntriesFromEvents(events, { choices, labels: pixiLabelsEn.story, next: after }).map(entry => entry.text)).toEqual([
            'Reanimator casts Forked Bolt on Grizzly Bears, Mill', 'Pithing Needle names Wasteland.', 'Reanimator chooses a card for Forked Bolt.',
        ]);
        expect(narrateTransition(before, after, { labels: pixiLabelsEn }).map(entry => entry.text)).toEqual([
            'Reanimator casts Forked Bolt targeting Grizzly Bears, Mill.', 'Pithing Needle names Wasteland.', 'Reanimator chooses a card for Forked Bolt.',
        ]);
        expect(pixiSceneChoices(after, before)).toEqual([]);
    });
});
