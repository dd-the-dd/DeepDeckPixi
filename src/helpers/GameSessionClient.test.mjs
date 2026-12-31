import { describe, expect, test, vi } from 'vitest';

import {
    createGameSessionClient,
    gameSessionActionCardId,
    gameSessionActionPresentations,
    gameSessionCardCatalogFromDeckSelections,
    gameSessionRequestFromDeckSelections,
    gameSessionRequestFromLocalDecks,
    projectGameSessionView,
} from './GameSessionClient.mjs';
import { pixiStackController, pixiSummoningSick } from './PixiTableModes.mjs';

test('groups one declaration whose targets the Oracle Engine mirrors into decisions', () => {
    // Shape sent by the Oracle Engine for Thespian's Stage: one exact action per
    // copy target, each echoing its target and the target's identity in decisions.
    const stage = (id, permanent) => ({
        id,
        kind: 'activateAbility',
        playerId: 'p2',
        label: "Activate Thespian's Stage ({2})",
        cardInstanceId: 'stage',
        paymentSources: ['land-a', 'land-b'],
        decisions: {
            __deepdeckTargetBattlefieldIdentitiesV1: {
                copyTarget: { instanceId: permanent, present: true, zoneIdentity: `object:${permanent}` },
            },
            copyTarget: permanent,
        },
        targetOrder: ['copyTarget'],
        targets: { copyTarget: { permanent: { instanceId: permanent } } },
    });
    const presentations = gameSessionActionPresentations([
        stage('activate:0', 'urza-tower'),
        stage('activate:1', 'dark-depths'),
        { ...stage('activate:2', 'dark-depths'), decisions: { ...stage('', 'dark-depths').decisions, xValue: 1 } },
    ]);

    expect(presentations).toHaveLength(2);
    expect(presentations[0].engineTargetActions.map(action => action.id))
        .toEqual(['activate:0', 'activate:1']);
    expect(presentations[0].engineTargetKeys).toEqual(['copyTarget']);
    expect(presentations[1].engineTargetActions.map(action => action.id)).toEqual(['activate:2']);
});

test('UI action identity tolerates combat and transport-compatible source fields', () => {
    expect(gameSessionActionCardId({ cardInstanceId: 'spell' })).toBe('spell');
    expect(gameSessionActionCardId({ attackerId: 'attacker' })).toBe('attacker');
    expect(gameSessionActionCardId({ blocker_id: 'blocker' })).toBe('blocker');
    expect(gameSessionActionCardId({
        attackerId: 'attacker',
        blockerId: 'blocker',
    })).toBe('blocker');
    expect(gameSessionActionCardId({ source_card_instance_id: 'source' })).toBe('source');
});

test('empty preferred image fields do not hide other usable artwork URLs', () => {
    const catalog = gameSessionCardCatalogFromDeckSelections([{cards:[
        {id:'front',name:'Front',imageUrl:'',urlFront:'front.jpg'},
        {id:'transport',name:'Transport',imageUrl:'',imageUri:'transport.jpg'},
    ]}]);
    expect(catalog.front.imageUrl).toBe('front.jpg');
    expect(catalog.transport.imageUrl).toBe('transport.jpg');
});

function sessionView(overrides = {}) {
    return {
        decision: {
            id: 'priority:1:0:0',
            kind: 'priority',
            options: [
                {
                    cardInstanceId: 'player-1:card:0',
                    id: 'cast:hand:player-1:card:0:0',
                    kind: 'castSpell',
                    label: 'Cast Opt from hand',
                    playerId: 'player-1',
                },
                {
                    id: 'pass:player-1:0',
                    kind: 'passPriority',
                    label: 'Pass priority',
                    playerId: 'player-1',
                },
            ],
            playerId: 'player-1',
        },
        revision: 3,
        schemaVersion: 'mtg-game-session/v1',
        sessionId: 'game-session:1',
        state: {
            activePlayer: 0,
            events: [],
            outcome: null,
            players: [
                {
                    battlefield: [],
                    exile: [],
                    graveyard: [],
                    hand: [
                        {
                            controller: 'player-1',
                            definition: {
                                id: 'opt',
                                manaCost: '{U}',
                                name: 'Opt',
                                rules: [{ effects: [{ kind: 'drawCards' }], kind: 'spellAbility' }],
                                typeLine: 'Instant',
                            },
                            instanceId: 'player-1:card:0',
                            owner: 'player-1',
                            tapped: false,
                        },
                    ],
                    hasLost: false,
                    id: 'player-1',
                    landPlaysRemaining: 1,
                    library: [],
                    life: 20,
                    maxHandSize: 7,
                    name: 'You',
                    sideboard: [],
                },
            ],
            priorityPlayer: 0,
            schemaVersion: 'mtg-game/v1',
            stack: [],
            status: 'inProgress',
            step: 'precombatMain',
            turnNumber: 1,
            unsupportedRules: [],
        },
        ...overrides,
    };
}

test('spectator null sideboard slots keep their count without exposing cards or crashing', () => {
    const view = sessionView({decision: null});
    view.state.players[0].library = [null, null];
    view.state.players[0].sideboard = Array(15).fill(null);
    const projection = projectGameSessionView(view, {
        cardCatalog: {undefined: {name: 'Must never resolve a hidden identity', imageUrl: 'private.jpg'}},
    });
    expect(projection.players[0].zones.sideboard).toMatchObject({
        count: 15, cards: [], top: null, actionable: false,
    });
    expect(projection.players[0].zones.libraryCount).toBe(2);
    expect(projection.players[0].zones.libraryTop).toBeNull();
    expect(projection.players[0].zones.hand[0].name).toBe('Opt');
    expect(JSON.stringify(projection)).not.toContain('private.jpg');
});

test('projects the engine best-of-three score and hides it for a single game', () => {
    const view = sessionView({
        matchState: {
            gameNumber: 2,
            gamesToWin: 2,
            phase: 'game',
            winsByPlayerId: {'player-1': 1, 'player-2': 0},
        },
    });
    const projection = projectGameSessionView(view);
    expect(projection.match).toEqual({
        gameNumber: 2,
        phase: 'game',
        winnerPlayerKey: null,
        winsByPlayerKey: {'player-1': 1, 'player-2': 0},
        winsNeeded: 2,
    });
    expect(projection.players[0].matchWins).toBe(1);

    const single = projectGameSessionView(sessionView({
        matchState: {gameNumber: 1, gamesToWin: 1, phase: 'game', winsByPlayerId: {'player-1': 0}},
    }));
    expect(single.match).toBeNull();
    expect(single.players[0].matchWins).toBe(0);
    expect(projectGameSessionView(sessionView()).match).toBeNull();
});

test('projects the host sideboard swaps between games, art from the catalog', () => {
    const view = sessionView({
        matchState: {
            gameNumber: 1,
            gamesToWin: 2,
            phase: 'sideboarding',
            winsByPlayerId: {'player-1': 1, 'player-2': 0},
            sideboardChanges: [
                {
                    fromGame: 1, playerId: 'player-2', toGame: 2,
                    out: [{cardId: 'push', count: 2, name: 'Fatal Push'}],
                    in: [{count: 2, imageUrl: 'heat.jpg', name: 'Unholy Heat'}, {name: ''}],
                },
                {fromGame: 1, playerId: 'player-1', toGame: 2, out: [], in: []},
                {playerId: 'player-1', out: [], in: []},
            ],
        },
    });
    const projection = projectGameSessionView(view, {cardCatalog: {push: {imageUrl: 'push.jpg'}}});
    expect(projection.match.sideboardChanges).toEqual([
        {
            fromGame: 1, playerId: 'player-2', toGame: 2,
            out: [{count: 2, imageUrl: 'push.jpg', name: 'Fatal Push'}],
            in: [{count: 2, imageUrl: 'heat.jpg', name: 'Unholy Heat'}],
        },
        {fromGame: 1, in: [], out: [], playerId: 'player-1', toGame: 2},
    ]);
    expect(projectGameSessionView(sessionView({
        matchState: {gameNumber: 1, gamesToWin: 2, phase: 'game', winsByPlayerId: {}},
    })).match).not.toHaveProperty('sideboardChanges');
});

test('a hidden final zone slot does not present an earlier visible card as its top', () => {
    const view = sessionView({decision: null});
    view.state.players[0].sideboard = [view.state.players[0].hand[0], null];
    const zone = projectGameSessionView(view).players[0].zones.sideboard;
    expect(zone.count).toBe(2);
    expect(zone.cards).toHaveLength(1);
    expect(zone.top).toBeNull();
});

describe('GameSessionClient', () => {
    test('projects card-name choices as a structured free-text decision', () => {
        const action = {
            decisions: { namedCard: ['Cabal Therapy'] },
            id: 'resolve:stack:1:namedCard:name:0',
            kind: 'chooseResolution',
            label: 'Choose Cabal Therapy',
            playerId: 'player-1',
        };
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    decisionId: 'namedCard',
                    kind: 'cardNameSelection',
                    prompt: 'Choose a nonland card name.',
                    suggestions: ['Cabal Therapy'],
                },
                id: 'resolution:stack:1:namedCard',
                kind: 'resolutionChoice',
                options: [action],
                playerId: 'player-1',
            },
        }));

        expect(projected.cardNameChoice).toEqual({
            actionId: action.id,
            decisionId: 'namedCard',
            prompt: 'Choose a nonland card name.',
            suggestions: ['Cabal Therapy'],
        });
    });

    test('Feature: Linked exile stays associated with its generic Rust source', () => {
        const base = sessionView();
        const source = {
            ...base.state.players[0].hand[0],
            definition: {
                ...base.state.players[0].hand[0].definition,
                name: 'Temporary Lockdown',
                typeLine: 'Enchantment',
            },
            instanceId: 'source-enchantment',
        };
        const exiled = {
            ...base.state.players[0].hand[0],
            definition: {
                ...base.state.players[0].hand[0].definition,
                name: 'Exiled permanent',
            },
            instanceId: 'exiled-permanent',
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [source],
                    exile: [exiled],
                }],
                ruleModifiers: [{
                    cardInstanceId: exiled.instanceId,
                    kind: 'exiledWithSource',
                    returnWhenSourceLeaves: true,
                    sourceCardInstanceId: source.instanceId,
                }],
            },
        }));

        expect(projected.players[0].zones.exile.cards[0].state.linkedExileSourceId)
            .toBe(source.instanceId);
        expect(projected.players[0].zones.exile.top.state.linkedExileSourceId)
            .toBe(source.instanceId);
    });

    test('Bug: Replay projection tolerates hidden library placeholders.', () => {
        const base = sessionView();
        const view = sessionView({
            decision: {
                ...base.decision,
                sourceCardInstanceId: 'hidden-or-missing-source',
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    library: [null, null],
                }],
            },
        });

        expect(() => projectGameSessionView(view)).not.toThrow();
        expect(projectGameSessionView(view).decisionSourceCard).toBeNull();
    });

    test('Feature: Network player roles follow player IDs after seat order is randomized.', () => {
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [
                    {
                        ...base.state.players[0],
                        id: 'player-2',
                        name: 'Guest',
                    },
                    {
                        ...base.state.players[0],
                        id: 'player-1',
                        name: 'Host',
                    },
                ],
            },
        }), {
            playerRoleById: {
                'player-1': 'network-human',
                'player-2': 'human',
            },
            playerRoles: ['human', 'human'],
        });

        expect(projected.players.map(player => [player.key, player.role])).toEqual([
            ['player-2', 'human'],
            ['player-1', 'network-human'],
        ]);
    });

    test('Bug: A temporary Rust hand reveal is exposed to the play UI.', () => {
        const base = sessionView();
        const opponentCard = {
            ...base.state.players[0].hand[0],
            controller: 'player-2',
            instanceId: 'player-2:card:0',
            owner: 'player-2',
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [
                    base.state.players[0],
                    {
                        ...base.state.players[0],
                        hand: [opponentCard],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
                ruleModifiers: [{
                    expiresAfterTurn: 1,
                    kind: 'revealedHand',
                    playerId: 'player-2',
                    sourceCardInstanceId: 'targeted-hand-source',
                }],
            },
        }), {
            playerRoles: ['human', 'ai-random'],
        });

        expect(projected.players[0].zones.handRevealed).toBe(false);
        expect(projected.players[1].zones.handRevealed).toBe(true);
        expect(projected.players[1].zones.hand[0].id).toBe('player-2:card:0');
    });

    test('Feature: individually known opponent hand cards remain marked for the viewer.', () => {
        const base = sessionView();
        const knownCard = {
            ...base.state.players[0].hand[0],
            controller: 'player-2',
            instanceId: 'player-2:known-card',
            owner: 'player-2',
        };
        const unknownCard = {
            ...base.state.players[0].hand[0],
            controller: 'player-2',
            instanceId: 'hidden:hand:player-2:1',
            owner: 'player-2',
            definition: {
                id: 'hidden-card',
                manaCost: '',
                name: 'Hidden card',
                rules: [],
                typeLine: '',
            },
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [
                    base.state.players[0],
                    {
                        ...base.state.players[0],
                        hand: [knownCard, unknownCard],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
                ruleModifiers: [{
                    cardInstanceIds: ['player-2:known-card'],
                    kind: 'knownHandCards',
                    playerId: 'player-2',
                }],
            },
        }), {
            playerRoles: ['human', 'ai-random'],
        });

        expect(projected.players[1].zones.hand[0].knownToViewer).toBe(true);
        expect(projected.players[1].zones.hand[1].knownToViewer).toBe(false);
        expect(projected.players[1].zones.handRevealed).toBe(false);
    });

    test('Feature: a castable card in hand carries the engine total cost when it differs.', () => {
        const base = sessionView();
        const projected = projectGameSessionView({
            ...base,
            castCosts: { 'cast:hand:player-1:card:0:0': '{5}{U}' },
        });
        const hand = projected.players[0].zones.hand;
        expect(hand[0].castCost).toEqual(expect.objectContaining({ direction: 'higher', text: '5U' }));
        expect(projectGameSessionView(base).players[0].zones.hand[0].castCost).toBeUndefined();
        const unchanged = projectGameSessionView({
            ...base,
            castCosts: { 'cast:hand:player-1:card:0:0': hand[0].manaCost },
        });
        expect(unchanged.players[0].zones.hand[0].castCost).toBeUndefined();
    });

    test('Feature: a seat told only its playable cards sees which, and what the opened one asks.', () => {
        const base = sessionView();
        const [card] = base.state.players[0].hand;
        const [action] = base.decision.options.filter(option => option.cardInstanceId === card.instanceId);
        const pass = { id: 'pass', kind: 'passPriority', playerId: 'player-1' };
        const told = (playableCards, options) => projectGameSessionView({
            ...base, decision: { ...base.decision, options }, playableCards,
        });
        const cards = [{ cardInstanceId: card.instanceId, castCost: '{5}{U}' }];
        const closed = told({ cards }, [pass]);
        const [shown] = closed.players[0].zones.hand;
        expect(shown.actionState).toEqual({ actionable: true, actions: [], opens: true, options: [] });
        expect(shown.castCost.text).toBe('5U');
        expect([closed.opened, closed.directActions.map(option => option.id)]).toEqual([null, ['pass']]);

        const numbers = [{ actionIds: [action.id], decisionId: 'xValue', minimum: 0 }];
        const { opened, players } = told({ cards, opened: { cardInstanceId: card.instanceId, numbers }, refusal: 'illegalNumber' }, [action, pass]);
        expect(opened).toEqual({ actions: [action], cardInstanceId: card.instanceId, choices: {}, numbers, payment: null, refusal: 'illegalNumber' });

        const payment = { actionId: action.id, cost: '{G}', paid: [], sources: [], steps: [] };
        expect(told({ cards, opened: { cardInstanceId: card.instanceId, payment } }, [action, pass]).opened.payment).toEqual(payment);
        expect(players[0].zones.hand[0].actionState).toMatchObject({ actionable: true, options: [expect.objectContaining({ id: action.id })] });
        expect(projectGameSessionView(base).opened).toBeNull();
    });

    test('Feature: a privately known top library card is projected face up.', () => {
        const base = sessionView();
        const knownTop = {
            ...base.state.players[0].hand[0],
            flags: { knownToViewer: true },
            instanceId: 'player-2:known-library-top',
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    library: [knownTop],
                }],
            },
        }));

        expect(projected.players[0].zones.libraryTop).toEqual(expect.objectContaining({
            id: 'player-2:known-library-top',
            knownToViewer: true,
        }));
    });

    test('Feature: a local view shows the library tops the Engine names, to whom it says.', () => {
        const base = sessionView();
        const [first] = base.state.players;
        const card = { ...first.hand[0], instanceId: 'library-top' };
        const under = { ...first.hand[0], instanceId: 'library-under' };
        const top = (extra, role = 'human', state = {}) => projectGameSessionView(sessionView({
            state: { ...base.state, ...state, players: [{ ...first, library: [under, card] }] }, ...extra,
        }), { playerRoleById: { [first.id]: role } }).players[0].zones.libraryTop;
        expect(top({})).toBeNull();
        expect(top({ libraryTops: { [first.id]: 'owner' } })).toMatchObject({ id: 'library-top', knownToViewer: true });
        expect(top({ libraryTops: { [first.id]: 'owner' } }, 'ai'), 'the opponent’s own look').toBeNull();
        expect(top({ libraryTops: { [first.id]: 'everyone' } }, 'ai')).toMatchObject({ id: 'library-top' });
        // Looked at and still there: known to the player who looked.
        const looked = cardInstanceIds => ({ ruleModifiers: [{ cardInstanceIds, kind: 'knownLibraryCards', playerId: first.id, viewerId: first.id }] });
        expect(top({}, 'human', looked(['library-top']))).toMatchObject({ id: 'library-top' });
        expect(top({}, 'human', looked(['library-under']))).toBeNull();
        expect(top({}, 'ai', looked(['library-top']))).toBeNull();
        // A view that hides the card has nothing to show.
        card.definition = { id: 'hidden-card', name: 'Hidden card', rules: [] };
        expect(top({ libraryTops: { [first.id]: 'owner' } })).toBeNull();
    });

    test('Feature: a top library card that can be played is playable where it lies.', () => {
        const base = sessionView();
        const [first] = base.state.players;
        const card = { ...first.hand[0], instanceId: 'library-top' };
        const { zones } = projectGameSessionView(sessionView({
            libraryTops: { [first.id]: 'owner' },
            playableCards: { cards: [{ cardInstanceId: 'library-top' }] },
            state: { ...base.state, players: [{ ...first, library: [card] }] },
        }), { playerRoleById: { [first.id]: 'human' } }).players[0];
        expect(zones.libraryTop.actionState).toMatchObject({ actionable: true });
        expect(zones.playableHand.map(entry => entry.id)).toContain('library-top');
    });

    test('Feature: Rust option choices that name board objects become visual targets.', () => {
        const base = sessionView();
        const permanent = {
            controller: 'player-2',
            definition: {
                id: 'target-creature',
                manaCost: '',
                name: 'Target Creature',
                rules: [],
                typeLine: 'Creature',
            },
            instanceId: 'player-2:target-creature',
            owner: 'player-2',
            tapped: false,
        };
        const decisionId = 'chooseOption:stack:bowmasters:0';
        const action = (id, selectedId) => ({
            decisions: { [decisionId]: [selectedId] },
            id,
            kind: 'chooseResolution',
            label: `Choose ${selectedId}`,
            playerId: 'player-1',
        });
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    decisionId,
                    kind: 'optionSelection',
                    options: ['player-2', permanent.instanceId],
                    prompt: 'Choose any target.',
                },
                id: `resolution:stack:bowmasters:${decisionId}`,
                kind: 'resolutionChoice',
                options: [
                    action('resolve:bowmasters:player', 'player-2'),
                    action('resolve:bowmasters:permanent', permanent.instanceId),
                ],
                playerId: 'player-1',
            },
            state: {
                ...base.state,
                players: [
                    base.state.players[0],
                    {
                        ...base.state.players[0],
                        battlefield: [permanent],
                        hand: [],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
            },
        }));

        expect(projected.resolutionTargetChoice.prompt).toBe('Choose any target.');
        expect(projected.resolutionTargetChoice.actions).toEqual([
            expect.objectContaining({
                id: 'resolve:bowmasters:player',
                targets: {
                    resolutionBoardTarget: { player: { playerId: 'player-2' } },
                },
            }),
            expect.objectContaining({
                id: 'resolve:bowmasters:permanent',
                targets: {
                    resolutionBoardTarget: {
                        permanent: { instanceId: permanent.instanceId },
                    },
                },
            }),
        ]);
    });

    test('Bug: Copied Lightning Bolt selects typed player/permanent targets directly without changing Engine action IDs.', () => {
        const base = sessionView();
        const creature = { ...base.state.players[0].hand[0], instanceId: 'player-2:creature:42', definition: { id: 'bear', name: 'Bear', typeLine: 'Creature', rules: [] } };
        const decisionId = 'chooseOption:stack:bolt:copy:0';
        const options = ['player:player-1', 'player:player-2', `permanent:${creature.instanceId}`].map((selected, index) => ({
            id: `resolve:copy:${index}`, kind: 'chooseResolution', playerId: 'player-1',
            label: selected, decisions: { [decisionId]: [selected] },
        }));
        const state = {...base.state, players: [base.state.players[0], {...base.state.players[0], id: 'player-2', name: 'Opponent', hand: [], battlefield: [creature]}]};
        const decision = { id: 'resolution:bolt-copy', kind: 'resolutionChoice', playerId: 'player-1', choice: {kind: 'optionSelection', decisionId, prompt: 'Choose a legal target.'}, options };
        const projected = projectGameSessionView(sessionView({state, decision}));
        expect(projected.resolutionTargetChoice.actions.map(action => action.id)).toEqual(options.map(action => action.id));
        expect(projected.resolutionTargetChoice.actions.map(action => action.targets.resolutionBoardTarget)).toEqual([
            {player: {playerId: 'player-1'}}, {player: {playerId: 'player-2'}}, {permanent: {instanceId: creature.instanceId}},
        ]);
        expect(projected.directActions.map(action => action.id)).toEqual(options.map(action => action.id));
        expect(options[2].decisions[decisionId]).toEqual([`permanent:${creature.instanceId}`]);
        expect(options[2].targets).toBeUndefined();
        // Never invent a target, change its type, or discard a nonvisual choice.
        for (const invalid of ['permanent:missing', `player:${creature.instanceId}`, 'Keep existing targets']) {
            const bad = {...options[2], decisions: {[decisionId]: [invalid]}};
            const fallback = projectGameSessionView(sessionView({state, decision: {...decision, options: [...options, bad]}}));
            expect(fallback.resolutionTargetChoice).toBeNull();
            expect(fallback.directActions.map(action => action.id)).toHaveLength(4);
        }
    });

    test('Bug: Copy retargeting of stack objects uses the visible stack ID, not a parsed card name.', () => {
        const base = sessionView();
        const decisionId = 'retarget';
        const action = {id: 'resolve:counter-copy', kind: 'chooseResolution', playerId: 'player-1', decisions: {[decisionId]: ['stack:stack:spell:9']}};
        const projected = projectGameSessionView(sessionView({
            state: {...base.state, stack: [{id: 'stack:spell:9', controller: 'player-1', card: base.state.players[0].hand[0]}]},
            decision: {id: 'resolution:copy', kind: 'resolutionChoice', playerId: 'player-1', choice: {kind: 'optionSelection', decisionId}, options: [action]},
        }));
        expect(projected.resolutionTargetChoice.actions[0]).toMatchObject({id: action.id, targets: {resolutionBoardTarget: {stackObject: {stackId: 'stack:spell:9'}}}});
    });

    test('Feature: Abstract resolution options remain directly actionable when the source is on the stack.', () => {
        const base = sessionView();
        const sourceCard = {
            ...base.state.players[0].hand[0],
            definition: {
                ...base.state.players[0].hand[0].definition,
                id: 'ponder',
                name: 'Ponder',
            },
            instanceId: 'player-1:ponder',
        };
        const decisionId = 'chooseOption:stack:ponder:1';
        const action = (id, selected) => ({
            cardInstanceId: sourceCard.instanceId,
            decisions: { [decisionId]: [selected] },
            id,
            kind: 'chooseResolution',
            label: `Choose ${selected}`,
            playerId: 'player-1',
        });
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    decisionId,
                    kind: 'optionSelection',
                    options: ['Keep the current order', 'Shuffle the library'],
                    prompt: 'Shuffle the library?',
                },
                id: `resolution:stack:ponder:${decisionId}`,
                kind: 'resolutionChoice',
                options: [
                    action('resolve:ponder:keep', 'Keep the current order'),
                    action('resolve:ponder:shuffle', 'Shuffle the library'),
                ],
                playerId: 'player-1',
                sourceCard,
                sourceCardInstanceId: sourceCard.instanceId,
            },
            state: {
                ...base.state,
                stack: [{ card: sourceCard, controller: 'player-1', id: 'stack:ponder' }],
            },
        }));

        expect(projected.resolutionCardChoice).toBeNull();
        expect(projected.resolutionTargetChoice).toBeNull();
        expect(projected.directActions.map(action => action.id)).toEqual([
            'resolve:ponder:keep',
            'resolve:ponder:shuffle',
        ]);
    });

    test('Bug: Normal cards keep their canonical name instead of the printing label.', () => {
        const request = gameSessionRequestFromDeckSelections([
            {
                cards: [{
                    canonicalRules: [{ kind: 'manaAbility' }],
                    name: 'command tower',
                    selectedOption: {
                        name: 'Commander 2011 (269)',
                        typeLine: 'Land',
                    },
                }],
                name: 'You',
            },
            { cards: [], name: 'Opponent' },
        ]);

        expect(request.setup.players[0].cards[0].name).toBe('command tower');
    });

    test('Feature: Play sends the selected printings related token Oracle to Rust.', () => {
        const blood = {
            manaCost: '',
            name: 'blood',
            oracleText: '{1}, {T}, Discard a card, Sacrifice this token: Draw a card.',
            typeLine: 'Token Artifact - Blood',
        };
        const request = gameSessionRequestFromDeckSelections([
            {
                cards: [{
                    canonicalRules: [{
                        effects: [{
                            kind: 'createTokens',
                            quantity: { kind: 'integer', value: 1 },
                            token: { kind: 'namedToken', name: 'Blood' },
                        }],
                        kind: 'spellAbility',
                    }],
                    name: 'blood maker',
                    selectedOption: {
                        id: 'blood-maker',
                        manaCost: '{1}{B}',
                        relatedTokens: [blood],
                        typeLine: 'Sorcery',
                    },
                }],
                name: 'You',
            },
            { cards: [], name: 'Opponent' },
        ]);

        expect(request.setup.players[0].cards[0].rules).toContainEqual({
            kind: 'rulesMarker',
            relatedTokenOracle: [blood],
            text: 'Source-linked token definitions',
        });
    });

    test('Feature: Commander deck metadata reaches the authoritative Rust definition.', () => {
        const request = gameSessionRequestFromDeckSelections([
            {
                cards: [{
                    canonicalRules: [],
                    isCommander: true,
                    name: 'zurgo stormrender',
                    selectedOption: {
                        id: 'zurgo',
                        manaCost: '{R}{W}{B}',
                        typeLine: 'Legendary Creature - Orc Warrior',
                    },
                }],
                name: 'You',
            },
            { cards: [], name: 'Opponent' },
        ]);

        expect(request.setup.players[0].cards[0].rules).toContainEqual({
            kind: 'rulesMarker',
            source: { kind: 'self' },
            text: 'Commander',
        });
        expect(request.setup.players[0].cards[0].rules).toContainEqual({
            colorIdentity: ['W', 'B', 'R'],
            kind: 'rulesMarker',
            text: 'Color identity',
        });
        expect(request.setup.players[0].cards[0].isCommander).toBe(true);
    });

    test('Bug: Commander color identity includes mana symbols from every card face.', () => {
        const request = gameSessionRequestFromDeckSelections([
            {
                cards: [{
                    canonicalRules: [],
                    isCommander: true,
                    name: 'avatar aang',
                    selectedOption: {
                        faces: [
                            {
                                manaCost: '{R}{G}{W}{U}',
                                name: 'Avatar Aang',
                                oracleText: 'Flying',
                                typeLine: 'Legendary Creature - Human Avatar',
                            },
                            {
                                manaCost: '',
                                name: 'Aang, Master of Elements',
                                oracleText: 'Spells you cast cost {W}{U}{B}{R}{G} less to cast.',
                                typeLine: 'Legendary Creature - Avatar',
                            },
                        ],
                        layout: 'transform',
                    },
                }],
                name: 'You',
            },
            { cards: [], name: 'Opponent' },
        ]);

        expect(request.setup.players[0].cards[0].rules).toContainEqual({
            colorIdentity: ['W', 'U', 'B', 'R', 'G'],
            kind: 'rulesMarker',
            text: 'Color identity',
        });
    });

    test('Feature: Play expands deck quantities into an authoritative Rust GameSetup.', () => {
        const request = gameSessionRequestFromDeckSelections([
            {
                cards: [
                    {
                        id: 'mountain',
                        name: 'mountain',
                        quantity: 2,
                        selectedOption: {
                            manaCost: '',
                            oracleText: '({T}: Add {R}.)',
                            typeLine: 'Basic Land - Mountain',
                        },
                        canonicalRules: [{ kind: 'manaAbility' }],
                    },
                    {
                        isSideboard: true,
                        name: 'abrade',
                        quantity: 1,
                        selectedOption: {
                            id: 'abrade',
                            manaCost: '{1}{R}',
                            typeLine: 'Instant',
                        },
                    },
                    {
                        name: 'treasure',
                        quantity: 1,
                        selectedOption: {
                            id: 'treasure',
                            isGamePiece: true,
                            isToken: true,
                            typeLine: 'Token Artifact - Treasure',
                        },
                    },
                ],
                id: 'deck-one',
                name: 'You',
            },
            {
                cards: Array.from({ length: 7 }, (_, index) => ({
                    id: `forest-${index}`,
                    name: 'forest',
                    selectedOption: { typeLine: 'Basic Land - Forest' },
                })),
                id: 'deck-two',
                name: 'Opponent',
            },
        ], {
            freeMulligans: 1,
            gameMode: 'commander',
            holdPriority: true,
            mulliganEnabled: true,
            playerRoles: ['human', 'ai'],
            seed: 42,
        });

        expect(request).toEqual(expect.objectContaining({
            aiControllerByPlayerId: {},
            freeMulligans: 1,
            gameMode: 'commander',
            holdPriorityPlayerIds: ['player-1'],
            humanPlayerIds: ['player-1'],
            maxTurns: 200,
            mulliganEnabled: true,
            seed: 42,
            setup: expect.objectContaining({
                openingHandSize: 7,
                players: [
                    expect.objectContaining({
                        cards: [
                            expect.objectContaining({
                                id: 'mountain',
                                rules: expect.arrayContaining([
                                    expect.objectContaining({ kind: 'manaAbility' }),
                                ]),
                            }),
                            expect.objectContaining({ id: 'mountain' }),
                            expect.objectContaining({
                                id: 'abrade',
                                isSideboard: true,
                            }),
                            expect.objectContaining({
                                id: 'treasure',
                                isGamePiece: true,
                                isToken: true,
                            }),
                        ],
                        id: 'player-1',
                    }),
                    expect.objectContaining({ id: 'player-2' }),
                ],
                startingPlayer: 0,
            }),
        }));
    });

    test('Feature: Play routes versioned and training AI seats explicitly.', () => {
        const request = gameSessionRequestFromDeckSelections(
            [
                { cards: [], name: 'Ground truth' },
                { cards: [], name: 'Training' },
                { cards: [], name: 'V9 Training' },
                { cards: [], name: 'Random' },
            ],
            {
                playerRoles: ['ia-gt-3', 'ia-in-training', 'ia-v9-in-training', 'ai-random'],
            },
        );

        expect(request).toEqual(expect.objectContaining({
            aiControllerByPlayerId: {
                'player-1': 'ia-gt-3',
                'player-2': 'ia-in-training',
                'player-3': 'ia-v9-in-training',
            },
            analyticsPilotByPlayerId: {
                'player-1': 'ia-gt-3',
                'player-2': 'ia-v6-in-training',
                'player-3': 'ia-v9-in-training',
                'player-4': 'ai-random',
            },
            humanPlayerIds: [],
        }));
    });

    test('Feature: Preparation cards submit only their permanent face as the deck card.', () => {
        const canonicalRules = [
            {
                effects: [{ keyword: 'flying', kind: 'keyword' }],
                kind: 'staticAbility',
            },
            {
                kind: 'prepareSpell',
                spell: {
                    id: 'emeritus:face:2',
                    manaCost: '{U}',
                    name: 'Ancestral Recall',
                    rules: [{
                        kind: 'spellAbility',
                        target: { kind: 'player' },
                    }],
                    typeLine: 'Instant',
                },
            },
            {
                declaration: {
                    decisions: [{
                        candidates: { kind: 'players' },
                        id: 'targetPlayer',
                        kind: 'chooseTargets',
                        maximum: 1,
                        minimum: 1,
                    }],
                    kind: 'castingDeclaration',
                },
                effects: [{ kind: 'drawCards' }],
                kind: 'spellAbility',
                source: { kind: 'self' },
            },
        ];
        const permanentRules = canonicalRules.filter(rule => rule.kind !== 'spellAbility');
        const card = {
            canonicalRules,
            name: 'emeritus of ideation // ancestral recall',
            quantity: 1,
            selectedOption: {
                faces: [
                    {
                        id: 'emeritus:face:1',
                        manaCost: '{3}{U}{U}',
                        name: 'Emeritus of Ideation',
                        oracleText: 'Flying, ward {2}',
                        power: '5',
                        toughness: '5',
                        typeLine: 'Creature - Human Wizard',
                    },
                    {
                        id: 'emeritus:face:2',
                        manaCost: '{U}',
                        name: 'Ancestral Recall',
                        oracleText: 'Target player draws three cards.',
                        typeLine: 'Instant',
                    },
                ],
                id: 'emeritus',
                layout: 'prepare',
                manaCost: '{3}{U}{U} // {U}',
                power: '5',
                toughness: '5',
                typeLine: 'Creature - Human Wizard // Instant',
                urlFront: 'https://cards.test/emeritus.jpg',
            },
        };

        const request = gameSessionRequestFromDeckSelections([
            { cards: [card], name: 'You' },
            { cards: [], name: 'Opponent' },
        ]);
        const definition = request.setup.players[0].cards[0];
        const catalog = gameSessionCardCatalogFromDeckSelections([
            { cards: [card], name: 'You' },
        ]);

        expect(definition).toEqual(expect.objectContaining({
            id: 'emeritus',
            manaCost: '{3}{U}{U}',
            name: 'Emeritus of Ideation',
            power: '5',
            rules: expect.arrayContaining(permanentRules),
            toughness: '5',
            typeLine: 'Creature - Human Wizard',
        }));
        expect(definition.rules).not.toContainEqual(
            expect.objectContaining({ kind: 'spellAbility' }),
        );
        expect(definition.rules).toContainEqual(
            expect.objectContaining({ kind: 'prepareSpell' }),
        );
        expect(catalog['emeritus:face:2']).toEqual(expect.objectContaining({
            imageUrl: 'https://cards.test/emeritus.jpg',
            manaCost: '{U}',
            name: 'Ancestral Recall',
            typeLine: 'Instant',
        }));
    });

    test('Feature: Transform cards use their front definition and display their back image after transforming.', () => {
        const card = {
            canonicalRules: [
                {
                    activeFaceIndex: 0,
                    kind: 'triggeredAbility',
                },
                {
                    activeFaceIndex: 1,
                    ability: { kind: 'flying' },
                    kind: 'keywordAbility',
                },
                {
                    kind: 'rulesMarker',
                    text: 'Transformable card faces.',
                    transformFaces: [],
                },
            ],
            name: 'sephiroth, fabled soldier',
            selectedOption: {
                faces: [
                    {
                        id: 'sephiroth:front',
                        manaCost: '{2}{B}',
                        name: 'Sephiroth, Fabled SOLDIER',
                        oracleText: 'Whenever another creature dies, transform Sephiroth.',
                        power: '3',
                        toughness: '3',
                        typeLine: 'Legendary Creature - Human Soldier',
                    },
                    {
                        id: 'sephiroth:back',
                        manaCost: '',
                        name: 'Sephiroth, One-Winged Angel',
                        oracleText: 'Flying',
                        power: '5',
                        toughness: '5',
                        typeLine: 'Legendary Creature - Angel Nightmare',
                    },
                ],
                id: 'sephiroth',
                layout: 'transform',
                urlBack: 'sephiroth-back.jpg',
                urlFront: 'sephiroth-front.jpg',
            },
        };
        const request = gameSessionRequestFromDeckSelections([
            { cards: [card], name: 'You' },
            { cards: [], name: 'Opponent' },
        ]);
        const definition = request.setup.players[0].cards[0];
        expect(definition).toEqual(expect.objectContaining({
            manaCost: '{2}{B}',
            name: 'Sephiroth, Fabled SOLDIER',
            power: '3',
            toughness: '3',
            typeLine: 'Legendary Creature - Human Soldier',
        }));

        const view = sessionView();
        view.state.players[0].hand = [];
        view.state.players[0].battlefield = [{
            controller: 'player-1',
            definition: {
                ...definition,
                manaCost: '',
                name: 'Sephiroth, One-Winged Angel',
                power: '5',
                toughness: '5',
                typeLine: 'Legendary Creature - Angel Nightmare',
            },
            flags: { transformed: true },
            instanceId: 'sephiroth-instance',
            owner: 'player-1',
            tapped: false,
        }];
        const catalog = gameSessionCardCatalogFromDeckSelections([
            { cards: [card], name: 'You' },
        ]);
        const projected = projectGameSessionView(view, { cardCatalog: catalog });
        const transformed = projected.players[0].zones.battlefield.creatures[0];
        expect(transformed.imageUrl).toBe('sephiroth-back.jpg');
        expect(transformed.name).toBe('Sephiroth, One-Winged Angel');
        expect(transformed.state.transformed).toBe(true);
    });

    test('Feature: Activated planeswalker actions and stack items expose their exact Oracle ability text.', () => {
        const oracleText = [
            '+2: Until your next turn, whenever a creature attacks you or a planeswalker you control, it gets -1/-0 until end of turn.',
            '-3: Return target instant or sorcery card from your graveyard to your hand.',
            '-7: Draw cards equal to half the number of cards in your library, rounded up.',
        ].join('\n');
        const faces = [
            {
                name: 'Tamiyo, Inquisitive Student',
                oracleText: 'When you draw your third card in a turn, transform Tamiyo.',
            },
            {
                name: 'Tamiyo, Seasoned Scholar',
                oracleText,
            },
        ];
        const tamiyo = {
            controller: 'player-1',
            definition: {
                id: 'tamiyo',
                manaCost: '',
                name: 'Tamiyo, Seasoned Scholar',
                rules: [
                    { activeFaceIndex: 1, kind: 'activatedAbility' },
                    { activeFaceIndex: 1, kind: 'activatedAbility' },
                    { activeFaceIndex: 1, kind: 'activatedAbility' },
                    { kind: 'rulesMarker', transformFaces: faces },
                ],
                typeLine: 'Legendary Planeswalker - Tamiyo',
            },
            flags: { transformed: true },
            instanceId: 'player-1:tamiyo:0',
            owner: 'player-1',
            tapped: false,
        };
        const action = {
            cardInstanceId: tamiyo.instanceId,
            decisions: { abilityRuleIndex: 1 },
            id: 'activate:player-1:tamiyo:0:1',
            kind: 'activateAbility',
            label: 'Activate Tamiyo, Seasoned Scholar',
            playerId: 'player-1',
        };
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({
            decision: {
                ...base.decision,
                options: [action],
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [tamiyo],
                    hand: [],
                }],
                stack: [{
                    abilityKind: 'activatedAbility',
                    abilityRule: tamiyo.definition.rules[1],
                    card: tamiyo,
                    controller: 'player-1',
                    decisions: { abilityRuleIndex: 1 },
                    id: 'stack:tamiyo:1',
                    targets: {},
                }],
            },
        }), {
            cardCatalog: {
                tamiyo: {
                    faces,
                    layout: 'transform',
                    urlBack: 'tamiyo-back.jpg',
                    urlFront: 'tamiyo-front.jpg',
                },
            },
        });

        const permanent = projected.players[0].zones.battlefield.nonCreaturePermanents[0];
        expect(permanent.actionState.options[0].rulesText).toBe(
            '-3: Return target instant or sorcery card from your graveyard to your hand.',
        );
        expect(projected.stack[0].rulesText).toBe(
            '-3: Return target instant or sorcery card from your graveyard to your hand.',
        );
    });

    test('Feature: Modal double-faced permanents display the face selected by the engine action.', () => {
        const card = {
            canonicalRules: [{
                kind: 'rulesMarker',
                splitFaces: [],
                text: 'Modal double-faced card faces.',
            }],
            name: 'Witch Enchanter // Witch-Blessed Meadow',
            selectedOption: {
                faces: [
                    {
                        id: 'witch-enchanter:front',
                        manaCost: '{3}{W}',
                        name: 'Witch Enchanter',
                        power: '2',
                        toughness: '2',
                        typeLine: 'Creature - Human Warlock',
                    },
                    {
                        id: 'witch-enchanter:back',
                        manaCost: '',
                        name: 'Witch-Blessed Meadow',
                        typeLine: 'Land',
                    },
                ],
                id: 'witch-enchanter',
                layout: 'modal_dfc',
                urlBack: 'witch-enchanter-back.jpg',
                urlFront: 'witch-enchanter-front.jpg',
            },
        };
        const request = gameSessionRequestFromDeckSelections([
            { cards: [card], name: 'You' },
            { cards: [], name: 'Opponent' },
        ]);
        const printedDefinition = request.setup.players[0].cards[0];
        const view = sessionView();
        view.state.players[0].hand = [];
        view.state.players[0].battlefield = [
            {
                controller: 'player-1',
                definition: {
                    ...printedDefinition,
                    manaCost: '{3}{W}',
                    name: 'Witch Enchanter',
                    power: '2',
                    toughness: '2',
                    typeLine: 'Creature - Human Warlock',
                },
                flags: {},
                instanceId: 'witch-enchanter-as-creature',
                owner: 'player-1',
                tapped: false,
            },
            {
                controller: 'player-1',
                definition: {
                    ...printedDefinition,
                    manaCost: '',
                    name: 'Witch-Blessed Meadow',
                    power: null,
                    toughness: null,
                    typeLine: 'Land',
                },
                flags: {},
                instanceId: 'witch-enchanter-as-land',
                owner: 'player-1',
                tapped: true,
            },
        ];
        const catalog = gameSessionCardCatalogFromDeckSelections([
            { cards: [card], name: 'You' },
        ]);

        const battlefield = projectGameSessionView(view, { cardCatalog: catalog })
            .players[0].zones.battlefield;

        expect(battlefield.creatures[0]).toEqual(expect.objectContaining({
            imageUrl: 'witch-enchanter-front.jpg',
            name: 'Witch Enchanter',
        }));
        expect(battlefield.lands[0]).toEqual(expect.objectContaining({
            imageUrl: 'witch-enchanter-back.jpg',
            name: 'Witch-Blessed Meadow',
        }));
        expect(battlefield.lands[0].state.transformed).toBe(false);
    });

    test('Feature: A current-turn graveyard permission remains actionable in the end step.', () => {
        const view = sessionView();
        const milledCard = {
            ...view.state.players[0].hand[0],
            instanceId: 'player-1:milled-card',
        };
        view.state.players[0].hand = [];
        view.state.players[0].graveyard = [milledCard];
        view.state.step = 'endStep';
        view.decision.options[0] = {
            cardInstanceId: milledCard.instanceId,
            decisions: { castSourceZone: 'graveyard' },
            id: `cast:graveyard:${milledCard.instanceId}:0`,
            kind: 'castSpell',
            label: 'Cast Opt from graveyard',
            playerId: 'player-1',
        };

        const projected = projectGameSessionView(view);
        const graveyard = projected.players[0].zones.graveyard;
        const card = graveyard.cards[0];

        expect(projected.step.phase).toBe('end');
        expect(graveyard.actionable).toBe(true);
        expect(card).toEqual(expect.objectContaining({
            id: milledCard.instanceId,
            sourceZone: 'graveyard',
            actionState: expect.objectContaining({
                actionable: true,
                actions: ['Cast Opt from graveyard'],
            }),
        }));
        expect(projected.players[0].zones.playableHand).toContainEqual(
            expect.objectContaining({
                id: milledCard.instanceId,
                sourceZone: 'graveyard',
            }),
        );
    });

    test('Feature: The browser submits only an action offered by the current Rust decision.', async () => {
        const initial = sessionView();
        const next = sessionView({
            decision: null,
            revision: 4,
        });
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce({
                json: async () => initial,
                ok: true,
            })
            .mockResolvedValueOnce({
                json: async () => next,
                ok: true,
            });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        const created = await client.create({ setup: { players: [] } });
        const resumed = await client.submitAction(
            created,
            'cast:hand:player-1:card:0:0',
        );

        expect(resumed).toBe(next);
        expect(fetchImpl).toHaveBeenNthCalledWith(
            2,
            'http://engine.test/game/sessions/game-session:1/actions',
            {
                body: JSON.stringify({
                    actionId: 'cast:hand:player-1:card:0:0',
                    decisionId: 'priority:1:0:0',
                    revision: 3,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
        await expect(
            client.submitAction(created, 'client-invented-action'),
        ).rejects.toThrow('is not offered by the Rust engine');
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    test('Feature: The browser submits a bounded number without expanding Rust actions.', async () => {
        const initial = sessionView({
            decision: {
                choice: {
                    decisionId: 'loopIterations',
                    kind: 'numberSelection',
                    maximum: 5,
                    minimum: 0,
                    prompt: 'Choose a finite loop count',
                },
                id: 'loop-iterations:1',
                kind: 'resolutionChoice',
                options: [{
                    id: 'choose-number:loopIterations',
                    kind: 'chooseResolution',
                    label: 'Choose a finite loop count',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
            },
        });
        const next = sessionView({ decision: null, revision: 4 });
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => next,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await client.submitNumber(initial, 4);

        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/sessions/game-session:1/actions',
            {
                body: JSON.stringify({
                    actionId: 'choose-number:loopIterations',
                    decisionId: 'loop-iterations:1',
                    numberValue: 4,
                    revision: 3,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
        await expect(client.submitNumber(initial, 6)).rejects.toThrow('outside 0..5');
        expect(projectGameSessionView(initial).numberChoice).toEqual({
            decisionId: 'loopIterations',
            maximum: 5,
            minimum: 0,
            prompt: 'Choose a finite loop count',
        });
    });

    test('Feature: The browser submits selected card ids outside precomputed combinations.', async () => {
        const initial = sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: ['land-a', 'land-b', 'land-c'],
                    decisionId: 'landsToFind',
                    kind: 'cardSelection',
                    maximum: 2,
                    minimum: 2,
                    prompt: 'Choose two lands.',
                },
                id: 'resolution:landsToFind',
                kind: 'resolutionChoice',
                options: [{
                    decisions: { landsToFind: ['land-a', 'land-b'] },
                    id: 'resolve:landsToFind:0',
                    kind: 'chooseResolution',
                    label: 'Choose land-a, land-b',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
            },
        });
        const next = sessionView({ decision: null, revision: 4 });
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => next,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await client.submitCardSelection(initial, ['land-b', 'land-c']);

        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/sessions/game-session:1/actions',
            {
                body: JSON.stringify({
                    actionId: 'resolve:landsToFind:0',
                    cardInstanceIds: ['land-b', 'land-c'],
                    decisionId: 'resolution:landsToFind',
                    revision: 3,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
    });

    test('Feature: A permanent that asks for a set of objects as it enters is answered with any set.', async () => {
        const initial = sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: ['wall-a', 'wall-b', 'wall-c'],
                    decisionId: 'entryCountedObjects',
                    kind: 'cardSelection',
                    maximum: 3,
                    minimum: 0,
                    prompt: 'Choose any number of objects.',
                    setConstraints: [{ kind: 'totalAtMost', property: 'power', value: 3, values: {} }],
                },
                id: 'replacement:devourer:entryCountedObjects',
                kind: 'replacementChoice',
                options: [{
                    decisions: { entryCountedObjects: ['wall-a'] },
                    id: 'replacement:devourer:entryCountedObjects:0',
                    kind: 'chooseResolution',
                    label: 'Choose Wall',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
            },
        });
        const fetchImpl = vi.fn().mockResolvedValue({ json: async () => sessionView({ decision: null }), ok: true });
        const client = createGameSessionClient({ baseUrl: 'http://engine.test', fetchImpl });

        await client.submitCardSelection(initial, ['wall-b', 'wall-c']);

        expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toMatchObject({
            actionId: 'replacement:devourer:entryCountedObjects:0',
            cardInstanceIds: ['wall-b', 'wall-c'],
        });
        const projected = projectGameSessionView(initial, { cardCatalog: {} });
        expect(projected.resolutionCardChoice).toMatchObject({ kind: 'cardSelection', maximum: 3, minimum: 0 });
        expect(projected.resolutionCardChoice.setConstraints).toHaveLength(1);
    });

    test('Feature: Mana to share says what is left and what is chosen.', () => {
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: { decisionId: 'manaDistribution:U', kind: 'numberSelection', maximum: 5, minimum: 0, prompt: 'How much {U}?' },
                id: 'resolution:ritual:mana:0:U',
                kind: 'resolutionChoice',
                options: [{
                    decisions: { manaDistribution: { amount: 5, chosen: ['W', 'W'], types: ['U', 'B', 'R', 'G'] } },
                    id: 'number', kind: 'chooseResolution', label: 'Choose', playerId: 'player-1',
                }],
                playerId: 'player-1',
            },
        }), { cardCatalog: {} });
        expect(projected.numberChoice).toMatchObject({
            manaDistribution: { amount: 5, chosen: ['W', 'W'], symbol: 'U', types: ['U', 'B', 'R', 'G'] },
            maximum: 5,
        });
    });

    test('Feature: The browser discovers versioned AI controller labels from Rust.', async () => {
        const catalog = {
            schemaVersion: 'ai-controller-catalog/v1',
            controllers: [
                { available: true, id: 'ai-random', label: 'IA aléatoire' },
                { available: true, id: 'ia-gt-0', label: 'ia-gt-0 (étape 0)' },
                { available: true, id: 'ia-gt-1', label: 'ia-gt-1 (étape 1200)' },
                { available: true, id: 'ia-in-training', label: 'ia-in-training' },
            ],
        };
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => catalog,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await expect(client.listAiControllers()).resolves.toEqual(catalog.controllers);
        expect(fetchImpl).toHaveBeenCalledWith('http://engine.test/ai/controllers');
    });

    test('Feature: Play attributes a named human pilot in local-deck analytics.', () => {
        const request = gameSessionRequestFromLocalDecks(
            [
                { id: 'deck-human', name: 'Ada' },
                { id: 'deck-ai', name: 'Opponent' },
            ],
            {
                humanPilotId: 'human:Ada',
                playerRoles: ['human', 'ia-v12-in-training'],
            },
        );

        expect(request.analyticsPilotByPlayerId).toEqual({
            'player-1': 'human:Ada',
            'player-2': 'ia-v12-in-training',
        });
        expect(request.humanPlayerIds).toEqual(['player-1']);
    });

    test('Feature: Random Play decks come from the Rust format legality catalog.', async () => {
        const catalog = {
            decks: [{ deckName: 'Legacy Delver', deckSessionId: 'legacy-delver' }],
            gameMode: 'legacy',
            schemaVersion: 'mtg-legal-deck-catalog/v1',
        };
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => catalog,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });
        const request = { gameMode: 'legacy', openingHandSize: 7 };

        await expect(client.listLegalDecks(request)).resolves.toEqual(catalog);
        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/decks/legal',
            {
                body: JSON.stringify(request),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
    });

    test('Feature: Play matchmaking is selected by Rust from ratings and legal decks.', async () => {
        const match = {
            gameMode: 'legacy',
            human: { plackettLuceOrdinal: 12 },
            opponent: {
                controllerId: 'ai-v12-in-training',
                deckSessionId: 'legacy-delver',
                ratingDistance: 0.5,
            },
            schemaVersion: 'mtg-play-matchmaking/v1',
        };
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => match,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });
        const request = {
            gameMode: 'legacy',
            humanDeckSessionId: 'legacy-doomsday',
            humanPilotId: 'human',
        };

        await expect(client.findPlayMatch(request)).resolves.toEqual(match);
        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/matchmaking',
            {
                body: JSON.stringify(request),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
    });

    test('Feature: The browser asks Rust to validate a Commander setup before creating it.', async () => {
        const validation = {
            gameMode: 'commander',
            startingLife: 40,
            valid: true,
        };
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => validation,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });
        const setup = { players: [] };

        await expect(client.validateSetup({ gameMode: 'commander', setup }))
            .resolves.toEqual(validation);
        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/setups/validate',
            {
                body: JSON.stringify({ gameMode: 'commander', setup }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            },
        );
    });

    test('Feature: Hold priority changes a Rust session setting rather than client timing.', async () => {
        const view = sessionView();
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => view,
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await client.updateSettings('game-session:1', {
            holdPriorityPlayerIds: ['player-1'],
        });

        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/sessions/game-session:1/settings',
            {
                body: JSON.stringify({
                    holdPriorityPlayerIds: ['player-1'],
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'PUT',
            },
        );
    });

    test('Feature: Leaving Play closes the authoritative Rust session.', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => ({ ok: true }),
            ok: true,
        });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await expect(client.close('game-session:1')).resolves.toEqual({ ok: true });
        expect(fetchImpl).toHaveBeenCalledWith(
            'http://engine.test/game/sessions/game-session:1',
            { method: 'DELETE' },
        );
    });

    test('Feature: Rust legal actions annotate rendering without client-side legality inference.', () => {
        const projected = projectGameSessionView(sessionView(), {
            cardCatalog: {
                opt: { imageUrl: 'opt.jpg' },
            },
            playerRoles: ['human'],
        });

        expect(projected.players[0]).toEqual(expect.objectContaining({
            key: 'player-1',
            life: 20,
            role: 'human',
            zones: expect.objectContaining({
                handCount: 1,
                libraryCount: 0,
            }),
        }));
        expect(projected.players[0].zones.playableHand[0]).toEqual(expect.objectContaining({
            actionState: {
                actionable: true,
                actions: ['Cast Opt from hand'],
                options: [
                    expect.objectContaining({
                        id: 'cast:hand:player-1:card:0:0',
                        kind: 'castSpell',
                    }),
                ],
            },
            id: 'player-1:card:0',
            imageUrl: 'opt.jpg',
            state: expect.objectContaining({ tapped: false }),
        }));
        expect(projected.passAction).toEqual(expect.objectContaining({
            id: 'pass:player-1:0',
        }));
        expect(projected.step).toEqual(expect.objectContaining({
            phase: 'main',
            playerKey: 'player-1',
            turn: 1,
        }));
    });

    test('Feature: Commanders project publicly with cast actions and damage metadata.', () => {
        const view = sessionView();
        const commander = {
            controller: 'player-1',
            definition: {
                id: 'commander',
                manaCost: '{2}{R}',
                name: 'Test Commander',
                rules: [{ kind: 'rulesMarker', text: 'Commander' }],
                typeLine: 'Legendary Creature - Human',
            },
            instanceId: 'player-1:commander:0',
            owner: 'player-1',
            tapped: false,
        };
        view.state.players[0].commandZone = [commander];
        view.state.players[0].commanderDamage = [{
            amount: 7,
            commanderId: 'opponent:commander:0',
            commanderName: 'Other Commander',
            controllerId: 'player-2',
            ownerId: 'player-2',
        }];
        view.decision.options.unshift({
            cardInstanceId: commander.instanceId,
            decisions: { castSourceZone: 'commandZone' },
            id: `cast:commandZone:${commander.instanceId}:0`,
            kind: 'castSpell',
            label: 'Cast Test Commander from commandZone',
            playerId: 'player-1',
        });

        const projected = projectGameSessionView(view, {
            cardCatalog: { commander: { imageUrl: 'commander.jpg' } },
            playerRoles: ['human'],
        });

        expect(projected.players[0].zones.handCount).toBe(1);
        expect(projected.players[0].zones.commandZone.count).toBe(1);
        expect(projected.players[0].zones.commandZone.cards[0]).toEqual(expect.objectContaining({
            isCommander: true,
            sourceZone: 'commandZone',
        }));
        expect(projected.players[0].zones.playableHand[0]).toEqual(expect.objectContaining({
            actionState: expect.objectContaining({ actionable: true }),
            imageUrl: 'commander.jpg',
            isCommander: true,
            sourceZone: 'commandZone',
        }));
        expect(projected.players[0].commanderDamage).toEqual([expect.objectContaining({
            amount: 7,
            commanderName: 'Other Commander',
        })]);
    });

    test('Feature: a watched frame names the graveyard or exile card its action plays, never a face-down one.', () => {
        const pile = (id, flags = {}) => ({
            controller: 'player-2', definition: { id, name: id, rules: [], typeLine: 'Instant' }, flags, instanceId: id, owner: 'player-2', tapped: false,
        });
        const playedBy = (cardInstanceId, kind = 'castSpell') => {
            const view = sessionView();
            Object.assign(view.state.players[0], { exile: [pile('open'), pile('down', { faceDown: true })], graveyard: [pile('grave')] });
            const { exile, graveyard } = projectGameSessionView({
                ...view, decision: null, selectedAction: { cardInstanceId, id: 'action', kind, playerId: 'player-2' },
            }).players[0].zones;
            return [...graveyard.cards, ...exile.cards].map(card => card.actionState.playedBy);
        };
        expect(playedBy('grave')).toEqual(['player-2', undefined, undefined]);
        expect(playedBy('open', 'playLand')).toEqual([undefined, 'player-2', undefined]);
        expect(playedBy('down')).toEqual([undefined, undefined, undefined]);
        expect(playedBy('grave', 'activateAbility')).toEqual([undefined, undefined, undefined]);
    });

    test('Feature: among the playable cards of a graveyard, those to cast or a land to play, not an ability.', () => {
        const view = sessionView();
        const pile = (id, typeLine) => ({ controller: 'player-1', definition: { id, name: id, rules: [], typeLine }, flags: {}, instanceId: id, owner: 'player-1', tapped: false });
        view.state.players[0].graveyard = [pile('spell', 'Instant'), pile('land', 'Land'), pile('ability', 'Creature'), pile('mana', 'Land'), pile('dead', 'Instant')];
        const cards = [{ cardInstanceId: 'spell', castCost: '{0}' }, { cardInstanceId: 'land' }, { cardInstanceId: 'ability' }, { cardInstanceId: 'mana', manaOnly: true }];
        const { graveyard } = projectGameSessionView({ ...view, decision: { ...view.decision, options: [] }, playableCards: { cards } }).players[0].zones;
        expect(graveyard.cards.map(card => [card.actionState.actionable, Boolean(card.actionState.plays)]))
            .toEqual([[true, true], [true, true], [true, false], [true, false], [false, false]]);
    });

    test('Bug: Commander and mulligan art survive Rust definition-id changes.', () => {
        const catalog = gameSessionCardCatalogFromDeckSelections([{
            cards: [{
                isCommander: true,
                name: 'test commander',
                selectedOption: {
                    name: 'Test Commander',
                    urlFront: 'commander.jpg',
                },
            }, {
                name: 'replacement card',
                selectedOption: {
                    name: 'Replacement Card',
                    urlFront: 'replacement.jpg',
                },
            }],
        }]);
        const view = sessionView();
        view.state.players[0].commandZone = [{
            controller: 'player-1',
            definition: {
                id: 'rust:commander:remapped',
                name: 'Test Commander',
                rules: [{ kind: 'rulesMarker', text: 'Commander' }],
                typeLine: 'Legendary Creature - Human',
            },
            instanceId: 'player-1:commander:remapped',
            owner: 'player-1',
        }];
        view.state.players[0].hand = [{
            controller: 'player-1',
            definition: {
                id: 'rust:mulligan:replacement',
                name: 'Replacement Card',
                rules: [],
                typeLine: 'Instant',
            },
            instanceId: 'player-1:mulligan:replacement',
            owner: 'player-1',
        }];

        const projected = projectGameSessionView(view, { cardCatalog: catalog });

        expect(projected.players[0].zones.commandZone.cards[0].imageUrl)
            .toBe('commander.jpg');
        expect(projected.players[0].zones.hand[0].imageUrl)
            .toBe('replacement.jpg');
    });

    test('Bug: Universes Beyond flavor names resolve to the selected printing art.', () => {
        const catalog = gameSessionCardCatalogFromDeckSelections([{
            cards: [{
                name: 'Dark Depths',
                selectedOption: {
                    flavorName: 'Alternate Display Name',
                    name: 'Dark Depths',
                    urlFront: 'alternate-printing.jpg',
                },
            }],
        }]);

        expect(catalog['card-art:dark depths'].imageUrl)
            .toBe('alternate-printing.jpg');
        expect(catalog['card-art:alternate display name'].imageUrl)
            .toBe('alternate-printing.jpg');
    });

    test('Feature: Exact nonland-permanent targets project as one authoritative presentation.', () => {
        const base = sessionView();
        const source = {
            controller: 'player-1',
            definition: {
                id: 'inevitable-defeat',
                manaCost: '{1}{R}{W}{B}',
                name: 'Inevitable Defeat',
                rules: [],
                typeLine: 'Instant',
            },
            instanceId: 'player-1:inevitable-defeat',
            owner: 'player-1',
            tapped: false,
        };
        const permanent = (instanceId, name, typeLine) => ({
            controller: 'player-2',
            definition: {
                id: instanceId,
                manaCost: '',
                name,
                rules: [],
                typeLine,
            },
            instanceId,
            owner: 'player-2',
            tapped: false,
        });
        const artifact = permanent('player-2:artifact', 'Target Artifact', 'Artifact');
        const creature = permanent(
            'player-2:creature',
            'Target Creature',
            'Creature - Test',
        );
        const land = permanent('player-2:land', 'Excluded Land', 'Land');
        const targetAction = (id, target) => ({
            cardInstanceId: source.instanceId,
            decisions: {
                castSourceZone: 'hand',
                targetPermanent: [target],
            },
            id,
            kind: 'castSpell',
            label: 'Cast Inevitable Defeat from hand',
            paymentSources: ['player-1:mana-source'],
            playerId: 'player-1',
            targetOrder: ['targetPermanent'],
            targets: {
                targetPermanent: target,
            },
        });
        const actions = [
            targetAction('cast:inevitable:artifact', {
                permanent: { instanceId: artifact.instanceId },
            }),
            targetAction('cast:inevitable:creature', {
                permanent: { instanceId: creature.instanceId },
            }),
        ];
        const projected = projectGameSessionView(sessionView({
            decision: {
                ...base.decision,
                options: actions,
            },
            state: {
                ...base.state,
                players: [
                    {
                        ...base.state.players[0],
                        hand: [source],
                    },
                    {
                        ...base.state.players[0],
                        battlefield: [artifact, creature, land],
                        hand: [],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
            },
        }), {
            playerRoles: ['human', 'ai'],
        });
        const sourceCard = projected.players[0].zones.playableHand[0];

        expect(projected.actions).toHaveLength(2);
        expect(sourceCard.actionState.options).toHaveLength(1);
        expect(sourceCard.actionState.options[0]).toEqual(expect.objectContaining({
            engineTargetActions: actions,
            engineTargetKeys: ['targetPermanent'],
            targets: {},
        }));
    });

    test('Feature: Blocker choices group exact attackers and project Rust combat assignments.', () => {
        const base = sessionView();
        const creature = (instanceId, name, controller, flags = {}) => ({
            controller,
            definition: {
                id: instanceId,
                manaCost: '',
                name,
                power: '2',
                rules: [],
                toughness: '2',
                typeLine: 'Creature - Test',
            },
            flags,
            instanceId,
            owner: controller,
            tapped: false,
        });
        const attackerA = creature(
            'player-1:attacker-a',
            'Attacker A',
            'player-1',
            { attacking: true },
        );
        const attackerB = creature(
            'player-1:attacker-b',
            'Attacker B',
            'player-1',
            { attacking: true },
        );
        const blocker = creature(
            'player-2:blocker',
            'Ready Blocker',
            'player-2',
            { blocking: true },
        );
        const blockAction = attacker => ({
            attackerId: attacker.instanceId,
            blockerId: blocker.instanceId,
            cardInstanceId: blocker.instanceId,
            id: `block:${blocker.instanceId}:${attacker.instanceId}`,
            kind: 'declareBlocker',
            label: `Block ${attacker.definition.name} with Ready Blocker`,
            playerId: 'player-2',
            targetOrder: ['attacker'],
            targets: {
                attacker: {
                    permanent: { instanceId: attacker.instanceId },
                },
            },
        });
        const actions = [blockAction(attackerA), blockAction(attackerB)];
        const projected = projectGameSessionView(sessionView({
            decision: {
                id: 'blockers:1:player-2',
                kind: 'blockers',
                options: actions,
                playerId: 'player-2',
            },
            state: {
                ...base.state,
                combat: {
                    attackers: [{
                        attackerId: attackerA.instanceId,
                        defender: { player: { playerId: 'player-2' } },
                        defendingPlayerId: 'player-2',
                    }],
                    blockers: [{
                        attackerId: attackerA.instanceId,
                        blockerId: blocker.instanceId,
                    }],
                },
                players: [
                    {
                        ...base.state.players[0],
                        battlefield: [attackerA, attackerB],
                        hand: [],
                    },
                    {
                        ...base.state.players[0],
                        battlefield: [blocker],
                        hand: [],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
                step: 'declareBlockers',
            },
        }), {
            playerRoles: ['human', 'human'],
        });
        const projectedBlocker = projected.players[1].zones.battlefield.creatures[0];

        expect(projectedBlocker.state.blocking).toBe(true);
        expect(projectedBlocker.actionState.options).toHaveLength(1);
        expect(projectedBlocker.actionState.options[0]).toEqual(expect.objectContaining({
            engineTargetActions: actions,
            engineTargetKeys: ['attacker'],
            targets: {},
        }));
        expect(projected.combat).toEqual(expect.objectContaining({
            attackers: [expect.objectContaining({ attackerId: attackerA.instanceId })],
            blockers: [expect.objectContaining({ blockerId: blocker.instanceId })],
        }));
    });

    test('Feature: Engine-created opponent tokens resolve public token artwork.', () => {
        const selectedToken = (id, imageUrl) => ({
            name: 'monk',
            selectedOption: {
                id,
                imageUrl,
                isGamePiece: true,
                isToken: true,
                power: '1',
                toughness: '1',
                typeLine: 'Token Creature - Monk',
            },
        });
        const catalog = gameSessionCardCatalogFromDeckSelections([
            { cards: [selectedToken('player-one-monk', 'player-one-monk.jpg')] },
            { cards: [selectedToken('player-two-monk', 'player-two-monk.jpg')] },
        ], [
            {
                imageUrl: 'treasure-token.jpg',
                isGamePiece: true,
                isToken: true,
                name: 'treasure',
                typeLine: 'Token Artifact - Treasure',
            },
        ]);
        const base = sessionView();
        const token = (name, typeLine, power = null, toughness = null) => ({
            controller: 'player-2',
            definition: {
                id: `token:${name.toLowerCase()}`,
                isGamePiece: true,
                isToken: true,
                manaCost: '',
                name,
                power,
                rules: [],
                toughness,
                typeLine,
            },
            instanceId: `player-2:token:${name.toLowerCase()}`,
            owner: 'player-2',
            tapped: false,
        });
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [
                    {
                        ...base.state.players[0],
                        hand: [],
                    },
                    {
                        ...base.state.players[0],
                        battlefield: [
                            token('Monk Token', 'Creature - Monk', '1', '1'),
                            token('Treasure', 'Artifact - Treasure'),
                        ],
                        hand: [],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
            },
        }), {
            cardCatalog: catalog,
            playerRoles: ['human', 'ai'],
        });

        expect(projected.players[1].zones.battlefield.creatures[0].imageUrl)
            .toBe('player-two-monk.jpg');
        expect(projected.players[1].zones.battlefield.nonCreaturePermanents[0].imageUrl)
            .toBe('treasure-token.jpg');
    });

    test('Feature: Exact related-token identities distinguish equal Cat names and stats.', () => {
        const relatedToken = (scryfallId, oracleText, imageUrl) => ({
            imageUrl,
            isGamePiece: true,
            isToken: true,
            name: 'Cat',
            oracleText,
            power: '1',
            scryfallId,
            toughness: '1',
            typeLine: 'Token Creature - Cat',
        });
        const regularCat = relatedToken('cat-regular', '', 'cat-regular.jpg');
        const lifelinkCat = relatedToken('cat-lifelink', 'Lifelink', 'cat-lifelink.jpg');
        const catalog = gameSessionCardCatalogFromDeckSelections([{
            cards: [{
                name: 'Cat makers',
                selectedOption: {
                    id: 'cat-makers',
                    relatedTokens: [regularCat, lifelinkCat],
                    typeLine: 'Sorcery',
                },
            }],
        }]);
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [{
                        controller: 'player-1',
                        definition: {
                            id: 'cat-lifelink',
                            isGamePiece: true,
                            isToken: true,
                            manaCost: '',
                            name: 'Cat',
                            power: '1',
                            rules: [],
                            toughness: '1',
                            typeLine: 'Token Creature - Cat',
                        },
                        instanceId: 'player-1:token:cat-lifelink',
                        owner: 'player-1',
                        tapped: false,
                    }],
                    hand: [],
                }],
            },
        }), { cardCatalog: catalog, playerRoles: ['human'] });

        expect(catalog['cat-regular'].imageUrl).toBe('cat-regular.jpg');
        expect(catalog['cat-lifelink'].imageUrl).toBe('cat-lifelink.jpg');
        expect(projected.players[0].zones.battlefield.creatures[0].imageUrl)
            .toBe('cat-lifelink.jpg');
    });

    test('Bug: compact recordings resolve generated token names without an isToken flag', () => {
        const catalog = gameSessionCardCatalogFromDeckSelections([{cards:[{
            id:'spawn-printing',name:'Eldrazi Spawn',isToken:true,imageUrl:'spawn.jpg',
            typeLine:'Token Creature — Eldrazi Spawn',power:'0',toughness:'1',
        }]}]);
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({state:{...base.state,players:[{
            ...base.state.players[0],hand:[],battlefield:[{
                instanceId:'batch-seat-1:token:stack:8',controller:'batch-seat-1',owner:'batch-seat-1',
                definition:{id:'token:eldrazi spawn token',name:'Eldrazi Spawn Token',typeLine:'Creature - Eldrazi Spawn',power:'0',toughness:'1'},
            }],
        }]}}),{cardCatalog:catalog});
        expect(projected.players[0].zones.battlefield.creatures[0]).toMatchObject({imageUrl:'spawn.jpg',isToken:true});
    });

    test('Bug: double-faced land art survives old snapshots without a layout field', () => {
        const catalog = gameSessionCardCatalogFromDeckSelections([{cards:[{
            id:'witch',name:'Witch Enchanter // Witch-Blessed Meadow',imageUrl:'witch-front.jpg',urlBack:'meadow-back.jpg',
            faces:[{id:'witch:0',name:'Witch Enchanter',imageUrl:'witch-front.jpg'},{id:'witch:1',name:'Witch-Blessed Meadow',imageUrl:'meadow-back.jpg'}],
        }]}]);
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({state:{...base.state,players:[{
            ...base.state.players[0],hand:[],battlefield:[{
                instanceId:'played-meadow',controller:'player-1',owner:'player-1',
                definition:{id:'witch',name:'Witch-Blessed Meadow',typeLine:'Land'},
            }],
        }]}}),{cardCatalog:catalog});
        expect(projected.players[0].zones.battlefield.lands[0].imageUrl).toBe('meadow-back.jpg');
    });

    test('Feature: An animated land stays one permanent and exposes the engine-sent power/toughness from the game state.', () => {
        const base = sessionView();
        const hall = {
            controller: 'player-1',
            counters: { '+1/+1': 1 },
            definition: {
                id: 'great-hall',
                manaCost: '',
                name: 'Great Hall of the Biblioplex',
                power: '2',
                rules: [],
                toughness: '4',
                typeLine: 'Land Creature - Wizard',
            },
            instanceId: 'player-1:great-hall',
            owner: 'player-1',
            powerModifier: 1,
            tapped: false,
            toughnessModifier: 0,
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                calculatedStats: {
                    'player-1:great-hall': { currentPower: 4, currentToughness: 5 },
                },
                players: [{
                    ...base.state.players[0],
                    battlefield: [hall],
                    hand: [],
                }],
            },
        }));
        const battlefield = projected.players[0].zones.battlefield;

        expect(battlefield.lands).toHaveLength(0);
        expect(battlefield.creatures).toHaveLength(1);
        expect(battlefield.nonCreaturePermanents).toHaveLength(0);
        expect(battlefield.creatures[0]).toEqual(expect.objectContaining({
            currentPower: 4,
            currentToughness: 5,
            id: 'player-1:great-hall',
            power: '2',
            toughness: '4',
        }));
    });

    test('Feature: Planeswalkers are projected with other noncreature permanents.', () => {
        const base = sessionView();
        const planeswalker = {
            controller: 'player-1',
            definition: {
                id: 'jace-the-mind-sculptor',
                name: 'Jace, the Mind Sculptor',
                manaCost: '{2}{U}{U}',
                rules: [],
                typeLine: 'Legendary Planeswalker — Jace',
            },
            instanceId: 'player-1:jace-the-mind-sculptor',
            owner: 'player-1',
            tapped: false,
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [planeswalker],
                    hand: [],
                }],
            },
        }));
        const battlefield = projected.players[0].zones.battlefield;

        expect(battlefield.creatures).toHaveLength(0);
        expect(battlefield.lands).toHaveLength(0);
        expect(battlefield.nonCreaturePermanents).toHaveLength(1);
        expect(battlefield.nonCreaturePermanents[0].name).toBe('Jace, the Mind Sculptor');
    });

    test('Feature: A joined network seat authenticates every subsequent session request.', async () => {
        const access = {
            inviteCode: 'ABCDEFGH',
            isHost: false,
            playerId: 'player-2',
            seatToken: 'seat-token-2',
        };
        const bootstrap = {
            cardCatalog: {},
            networkAccess: access,
            schemaVersion: 'mtg-game-bootstrap/v1',
            session: sessionView({ decision: undefined }),
        };
        const fetchImpl = vi.fn()
            .mockResolvedValueOnce({ json: async () => bootstrap, ok: true })
            .mockResolvedValueOnce({ json: async () => bootstrap.session, ok: true })
            .mockResolvedValueOnce({ json: async () => ({ ok: true }), ok: true });
        const client = createGameSessionClient({
            baseUrl: 'http://engine.test',
            fetchImpl,
        });

        await expect(client.joinNetworkGame('abcdefgh')).resolves.toEqual(expect.objectContaining({
            networkAccess: access,
        }));
        await client.read('game-session:1');
        await client.leaveNetworkGame('game-session:1');

        expect(fetchImpl).toHaveBeenNthCalledWith(
            1,
            'http://engine.test/game/sessions/join',
            expect.objectContaining({
                body: JSON.stringify({
                    inviteCode: 'ABCDEFGH',
                    playerId: null,
                    seatToken: null,
                    username: null,
                }),
            }),
        );
        expect(fetchImpl).toHaveBeenNthCalledWith(
            2,
            'http://engine.test/game/sessions/game-session:1',
            {
                headers: {
                    'X-MTG-Player-ID': 'player-2',
                    'X-MTG-Seat-Token': 'seat-token-2',
                },
                method: 'GET',
            },
        );
        expect(fetchImpl).toHaveBeenNthCalledWith(
            3,
            'http://engine.test/game/sessions/game-session:1/leave',
            {
                headers: {
                    'X-MTG-Player-ID': 'player-2',
                    'X-MTG-Seat-Token': 'seat-token-2',
                },
                method: 'POST',
            },
        );
        expect(client.seatAccess()).toBeNull();
    });

    test('Feature: A network host receives and retains its seat credentials at creation.', async () => {
        const access = {
            inviteCode: 'HOSTCODE',
            isHost: true,
            playerId: 'player-1',
            seatToken: 'host-token',
        };
        const fetchImpl = vi.fn().mockResolvedValue({
            json: async () => ({
                cardCatalog: {},
                networkAccess: access,
                schemaVersion: 'mtg-game-bootstrap/v1',
                session: sessionView(),
            }),
            ok: true,
        });
        const client = createGameSessionClient({ baseUrl: 'http://engine.test', fetchImpl });

        const result = await client.createFromLocalDecks({ networkMultiplayer: true });

        expect(result.networkAccess).toEqual(access);
        expect(client.seatAccess()).toEqual(access);
    });

    test('Feature: Rust-calculated continuous bonuses override the printed battlefield stats.', () => {
        const base = sessionView();
        const lecturer = {
            controller: 'player-1',
            counters: {},
            definition: {
                id: 'topiary-lecturer',
                manaCost: '{2}{G}',
                name: 'Topiary Lecturer',
                power: '1',
                rules: [],
                toughness: '2',
                typeLine: 'Creature — Elf Druid',
            },
            instanceId: 'player-1:topiary-lecturer',
            owner: 'player-1',
            tapped: false,
        };
        const projected = projectGameSessionView(sessionView({
            calculatedStats: {
                'player-1:topiary-lecturer': {
                    currentPower: 2,
                    currentToughness: 3,
                },
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [lecturer],
                    hand: [],
                }],
            },
        }));
        const card = projected.players[0].zones.battlefield.creatures[0];

        expect(card.currentPower).toBe(2);
        expect(card.currentToughness).toBe(3);
        // No keyword list from the engine: the table draws no keyword icons.
        expect(card.keywords).toBeNull();
        expect(card.grantedKeywords).toBeNull();
    });

    test('Feature: Rust effective keywords reach each permanent, with the ones not printed on it marked as granted.', () => {
        const base = sessionView();
        const knight = {
            controller: 'player-1',
            counters: {},
            definition: {
                id: 'knight',
                manaCost: '{1}{W}',
                name: 'Knight of the Test',
                power: '2',
                rules: [
                    { ability: { kind: 'firstStrike' }, kind: 'keywordAbility', source: { kind: 'self' } },
                    { effects: [{ keyword: 'vigilance', kind: 'keyword' }], kind: 'staticAbility' },
                    // A back-face keyword is not printed on the face shown.
                    { ability: { kind: 'flying' }, activeFaceIndex: 1, kind: 'keywordAbility' },
                ],
                toughness: '2',
                typeLine: 'Creature — Human Knight',
            },
            instanceId: 'player-1:knight',
            owner: 'player-1',
            tapped: false,
        };
        const projected = projectGameSessionView(sessionView({
            calculatedStats: {
                'player-1:knight': {
                    currentPower: 3,
                    currentToughness: 3,
                    keywords: ['firstStrike', 'flying', 'lifelink', 'vigilance'],
                },
            },
            state: {
                ...base.state,
                players: [{ ...base.state.players[0], battlefield: [knight], hand: [] }],
            },
        }));
        const card = projected.players[0].zones.battlefield.creatures[0];

        expect(card.keywords).toEqual(['firstStrike', 'flying', 'lifelink', 'vigilance']);
        expect(card.grantedKeywords).toEqual(['flying', 'lifelink']);
    });

    test('Feature: effective keywords are read from the state copy of calculatedStats too (replay traces).', () => {
        const base = sessionView();
        const bird = {
            controller: 'player-1',
            counters: {},
            definition: { id: 'bird', name: 'Bird', power: '1', rules: [], toughness: '1', typeLine: 'Creature — Bird' },
            instanceId: 'player-1:bird',
            owner: 'player-1',
            tapped: false,
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                calculatedStats: { 'player-1:bird': { currentPower: 1, currentToughness: 1, keywords: ['flying'] } },
                players: [{ ...base.state.players[0], battlefield: [bird], hand: [] }],
            },
        }));
        const card = projected.players[0].zones.battlefield.creatures[0];

        expect(card.keywords).toEqual(['flying']);
        expect(card.grantedKeywords).toEqual(['flying']);
    });

    test('Feature: summoning sickness comes from the engine; a creature with haste is not marked.', () => {
        const base = sessionView();
        const creature = (id, summoningSick, typeLine = 'Creature — Goblin') => ({
            controller: 'player-1',
            counters: {},
            definition: { id, name: id, power: '1', rules: [], toughness: '1', typeLine },
            instanceId: `player-1:${id}`,
            owner: 'player-1',
            summoningSick,
            tapped: false,
        });
        const projected = projectGameSessionView(sessionView({
            calculatedStats: {
                'player-1:hasty': { currentPower: 1, currentToughness: 1, keywords: ['haste'] },
                'player-1:fresh': { currentPower: 1, currentToughness: 1, keywords: [] },
                'player-1:veteran': { currentPower: 1, currentToughness: 1, keywords: [] },
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    battlefield: [creature('fresh', true), creature('hasty', true), creature('veteran', false), creature('relic', true, 'Artifact')],
                    hand: [],
                }],
            },
        }));
        const zones = projected.players[0].zones.battlefield;
        const byName = Object.fromEntries(Object.values(zones).flat().map(card => [card.name, card]));

        expect(byName.fresh.state.summoningSick).toBe(true);
        expect(pixiSummoningSick(byName.fresh)).toBe(true);
        // The engine still flags it, but haste among its effective keywords lets it attack.
        expect(byName.hasty.state.summoningSick).toBe(true);
        expect(pixiSummoningSick(byName.hasty)).toBe(false);
        // Under its controller's control since the start of the turn.
        expect(pixiSummoningSick(byName.veteran)).toBe(false);
        // Only a creature shows it.
        expect(pixiSummoningSick(byName.relic)).toBe(false);
    });

    test.each([
        [{ '+1/+1': 3 }, null, null],
        [{ '+1/+1': 3, '-1/-1': 2, charge: 8 }, null, null],
        [{ '-1/-1': 3 }, { currentPower: 9, currentToughness: 9 }, 9],
    ])('Feature: counters are displayed as sent and never turned into power/toughness by the UI (%j).', (counters, effectiveStats, expectedStat) => {
        const base = sessionView();
        const alexios = {
            controller: 'player-2',
            counters,
            definition: {
                id: 'alexios',
                manaCost: '{3}{R}',
                name: 'Alexios, Deimos of Kosmos',
                power: '4',
                rules: [],
                toughness: '4',
                typeLine: 'Legendary Creature — Human Berserker',
            },
            instanceId: 'player-1:alexios',
            owner: 'player-1',
            tapped: false,
        };
        const projected = projectGameSessionView(sessionView({
            calculatedStats: effectiveStats ? { 'player-1:alexios': effectiveStats } : {},
            state: {
                ...base.state,
                players: [
                    {
                        ...base.state.players[0],
                        battlefield: [],
                        hand: [],
                    },
                    {
                        ...base.state.players[0],
                        battlefield: [alexios],
                        hand: [],
                        id: 'player-2',
                        name: 'Opponent',
                    },
                ],
            },
        }));
        const card = projected.players[1].zones.battlefield.creatures[0];

        expect(card.currentPower).toBe(expectedStat);
        expect(card.currentToughness).toBe(expectedStat);
        expect(card.state.counters).toEqual(counters);
    });

    test('Feature: Rust card-selection decisions project the exact offered card combinations.', () => {
        const base = sessionView();
        const libraryCard = (id, name) => ({
            controller: 'player-1',
            definition: {
                id,
                manaCost: '',
                name,
                rules: [],
                typeLine: 'Instant',
            },
            instanceId: `player-1:${id}`,
            owner: 'player-1',
            tapped: false,
        });
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: [
                        'player-1:charted-one',
                        'player-1:charted-two',
                    ],
                    decisionId: 'cardsForHand',
                    kind: 'cardSelection',
                    maximum: 1,
                    minimum: 1,
                },
                id: 'resolution:stack:1:cardsForHand',
                kind: 'resolutionChoice',
                options: [
                    {
                        cardInstanceId: 'player-1:consult',
                        decisions: { cardsForHand: ['player-1:charted-one'] },
                        id: 'resolve:stack:1:cardsForHand:0',
                        kind: 'chooseResolution',
                        label: 'Choose Charted One',
                        playerId: 'player-1',
                    },
                    {
                        cardInstanceId: 'player-1:consult',
                        decisions: { cardsForHand: ['player-1:charted-two'] },
                        id: 'resolve:stack:1:cardsForHand:1',
                        kind: 'chooseResolution',
                        label: 'Choose Charted Two',
                        playerId: 'player-1',
                    },
                ],
                playerId: 'player-1',
                sourceCardInstanceId: 'player-1:consult',
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    hand: [],
                    library: [
                        libraryCard('charted-one', 'Charted One'),
                        libraryCard('charted-two', 'Charted Two'),
                    ],
                }],
            },
        }), {
            cardCatalog: {
                'charted-one': { imageUrl: 'charted-one.jpg' },
                'charted-two': { imageUrl: 'charted-two.jpg' },
            },
            playerRoles: ['human'],
        });

        expect(projected.resolutionCardChoice).toEqual({
            cards: [
                expect.objectContaining({
                    id: 'player-1:charted-one',
                    imageUrl: 'charted-one.jpg',
                    name: 'Charted One',
                }),
                expect.objectContaining({
                    id: 'player-1:charted-two',
                    imageUrl: 'charted-two.jpg',
                    name: 'Charted Two',
                }),
            ],
            decisionId: 'cardsForHand',
            kind: 'cardSelection',
            maximum: 1,
            minimum: 1,
            options: [
                {
                    actionId: 'resolve:stack:1:cardsForHand:0',
                    cardInstanceIds: ['player-1:charted-one'],
                },
                {
                    actionId: 'resolve:stack:1:cardsForHand:1',
                    cardInstanceIds: ['player-1:charted-two'],
                },
            ],
            prompt: 'Choose cards for this effect.',
        });
    });

    test('Feature: A searched hand and library are shown face up, the choosable cards marked.', () => {
        const base = sessionView();
        const card = (owner, id, name) => ({
            controller: owner,
            definition: { id, manaCost: '{R}', name, rules: [], typeLine: 'Instant' },
            flags: { knownToViewer: true },
            instanceId: `${owner}:${id}`,
            owner,
            tapped: false,
        });
        const handShock = card('player-2', 'hand-shock', 'Shock');
        const handBear = card('player-2', 'hand-bear', 'Grizzly Bears');
        const libraryShock = card('player-2', 'library-shock', 'Shock');
        const libraryIsland = card('player-2', 'library-island', 'Island');
        const grant = (zone, cards, viewerId = 'player-1') => ({
            cardInstanceIds: cards.map(entry => entry.instanceId),
            duration: { kind: 'whileResolving' },
            kind: 'cardVisibility',
            playerId: 'player-2',
            reason: 'search',
            sourceCardInstanceId: 'player-1:surgical',
            stackObjectId: 'stack:1',
            viewerId,
            zone,
        });
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: [handShock.instanceId, libraryShock.instanceId],
                    decisionId: 'searchedCards',
                    kind: 'cardSelection',
                    maximum: 2,
                    minimum: 0,
                    prompt: 'Choose cards to exile.',
                },
                id: 'resolution:stack:1:searchedCards',
                kind: 'resolutionChoice',
                options: [{
                    decisions: { searchedCards: [] },
                    id: 'resolve:stack:1:searchedCards:0',
                    kind: 'chooseResolution',
                    label: 'Choose no cards',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
                sourceCardInstanceId: 'player-1:surgical',
            },
            state: {
                ...base.state,
                players: [base.state.players[0], {
                    ...base.state.players[0],
                    hand: [handShock, handBear],
                    id: 'player-2',
                    library: [libraryIsland, libraryShock],
                }],
                ruleModifiers: [
                    grant('hand', [handShock, handBear]),
                    grant('library', [libraryIsland, libraryShock]),
                    // Another viewer's grant is not this chooser's to show.
                    grant('hand', [handBear], 'player-3'),
                ],
            },
        }), { playerRoles: ['human', 'ai'] });

        const revealed = projected.resolutionCardChoice.revealedCards;
        expect(revealed.map(entry => [entry.id, entry.sourceZone, entry.selectable])).toEqual([
            [handShock.instanceId, 'hand', true],
            [handBear.instanceId, 'hand', false],
            [libraryIsland.instanceId, 'library', false],
            [libraryShock.instanceId, 'library', true],
        ]);
        expect(revealed.every(entry => entry.knownToViewer && entry.ownerId === 'player-2')).toBe(true);
        expect(revealed[0].revealedUntil).toBe('whileResolving');
        // The engine's knownToViewer flag turns the searched hand face up.
        const opponent = projected.players[1];
        expect(opponent.zones.hand.every(entry => entry.knownToViewer)).toBe(true);
    });

    test('Feature: A choice without a visibility grant reveals nothing more.', () => {
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: ['player-1:card:0'],
                    decisionId: 'pick',
                    kind: 'cardSelection',
                    maximum: 1,
                    minimum: 0,
                },
                id: 'resolution:stack:2:pick',
                kind: 'resolutionChoice',
                options: [],
                playerId: 'player-1',
            },
        }), { playerRoles: ['human'] });
        expect(projected.resolutionCardChoice.revealedCards).toBeUndefined();
    });

    test('Feature: Sideboarding projects the current main deck as the initial selection.', () => {
        const base = sessionView();
        const card = (id, name) => ({
            controller: 'player-1',
            definition: {
                id,
                manaCost: '{1}',
                name,
                rules: [],
                typeLine: 'Artifact',
            },
            instanceId: `player-1:${id}`,
            owner: 'player-1',
            tapped: false,
        });
        const mainOne = card('main-one', 'Repeated Card');
        const mainTwo = card('main-two', 'Repeated Card');
        const side = card('side-one', 'Sideboard Answer');
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    candidateCardInstanceIds: [
                        mainOne.instanceId,
                        mainTwo.instanceId,
                        side.instanceId,
                    ],
                    decisionId: 'sideboard:cards',
                    kind: 'cardSelection',
                    maximum: 3,
                    minimum: 2,
                    prompt: 'Compose the final main deck.',
                },
                id: 'sideboard:1:player-1:configure',
                kind: 'sideboarding',
                options: [{
                    decisions: { 'sideboard:cards': [] },
                    id: 'sideboard:1:player-1:configure:confirm',
                    kind: 'chooseResolution',
                    label: 'Confirm sideboard',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    library: [mainOne, mainTwo],
                    sideboard: [side],
                }],
            },
        }), {
            cardCatalog: {
                'main-one': { imageUrl: 'repeated.jpg' },
                'main-two': { imageUrl: 'repeated.jpg' },
                'side-one': { imageUrl: 'side.jpg' },
            },
            playerRoles: ['human'],
        });

        expect(projected.resolutionCardChoice).toEqual(expect.objectContaining({
            initialSelectedCardIds: [mainOne.instanceId, mainTwo.instanceId],
            isSideboarding: true,
            maximum: 3,
            minimum: 2,
        }));
        expect(projected.resolutionCardChoice.cards).toEqual([
            expect.objectContaining({ id: mainOne.instanceId, sourceZone: 'mainDeck' }),
            expect.objectContaining({ id: mainTwo.instanceId, sourceZone: 'mainDeck' }),
            expect.objectContaining({ id: side.instanceId, sourceZone: 'sideboard' }),
        ]);
    });

    test('Feature: Rust card-order decisions preserve source context and exact sequence.', () => {
        const base = sessionView();
        const libraryCard = (id, name) => ({
            controller: 'player-1',
            definition: {
                id,
                manaCost: '',
                name,
                rules: [],
                typeLine: 'Instant',
            },
            instanceId: `player-1:${id}`,
            owner: 'player-1',
            tapped: false,
        });
        const sourceCard = libraryCard('stock-up', 'Stock Up');
        const projected = projectGameSessionView(sessionView({
            decision: {
                choice: {
                    cardInstanceIds: [
                        'player-1:first',
                        'player-1:second',
                        'player-1:third',
                    ],
                    decisionId: 'bottomOrder',
                    kind: 'cardOrder',
                    prompt: 'Order the remaining cards for the bottom of the library, bottommost first.',
                },
                id: 'resolution:stack:1:bottomOrder',
                kind: 'resolutionChoice',
                options: [{
                    cardInstanceId: sourceCard.instanceId,
                    decisions: {
                        bottomOrder: [
                            'player-1:second',
                            'player-1:first',
                            'player-1:third',
                        ],
                    },
                    id: 'resolve:stack:1:bottomOrder:0',
                    kind: 'chooseResolution',
                    label: 'Order cards: Second, First, Third',
                    playerId: 'player-1',
                }],
                playerId: 'player-1',
                sourceCard,
                sourceCardInstanceId: sourceCard.instanceId,
            },
            state: {
                ...base.state,
                players: [{
                    ...base.state.players[0],
                    hand: [],
                    library: [
                        libraryCard('first', 'First'),
                        libraryCard('second', 'Second'),
                        libraryCard('third', 'Third'),
                    ],
                }],
                stack: [],
            },
        }), {
            cardCatalog: {
                first: { imageUrl: 'first.jpg' },
                second: { imageUrl: 'second.jpg' },
                'stock-up': { imageUrl: 'stock-up.jpg' },
                third: { imageUrl: 'third.jpg' },
            },
            playerRoles: ['human'],
        });

        expect(projected.decisionSourceCard).toEqual(expect.objectContaining({
            id: 'player-1:stock-up',
            imageUrl: 'stock-up.jpg',
            name: 'Stock Up',
        }));
        expect(projected.resolutionCardChoice).toEqual({
            cards: [
                expect.objectContaining({ id: 'player-1:first', name: 'First' }),
                expect.objectContaining({ id: 'player-1:second', name: 'Second' }),
                expect.objectContaining({ id: 'player-1:third', name: 'Third' }),
            ],
            decisionId: 'bottomOrder',
            kind: 'cardOrder',
            maximum: 3,
            minimum: 3,
            options: [{
                actionId: 'resolve:stack:1:bottomOrder:0',
                cardInstanceIds: [
                    'player-1:second',
                    'player-1:first',
                    'player-1:third',
                ],
            }],
            prompt: 'Order the remaining cards for the bottom of the library, bottommost first.',
        });
    });

    test('Bug: An as-enters choice remains in the decision panel before its source is on the battlefield.', () => {
        const cavern = {
            controller: 'player-1',
            definition: {
                id: 'cavern-of-souls',
                manaCost: '',
                name: 'Cavern of Souls',
                rules: [],
                typeLine: 'Land',
            },
            instanceId: 'player-1:cavern',
            owner: 'player-1',
            tapped: false,
        };
        const view = sessionView({
            decision: {
                id: 'replacement:player-1:cavern:chosenCreatureType',
                kind: 'replacementChoice',
                options: ['Eldrazi', 'Human'].map(creatureType => ({
                    cardInstanceId: cavern.instanceId,
                    decisions: { chosenCreatureType: creatureType },
                    id: `choose:chosenCreatureType:${creatureType.toLowerCase()}`,
                    kind: 'chooseResolution',
                    label: `Choose ${creatureType}`,
                    playerId: 'player-1',
                })),
                playerId: 'player-1',
                sourceCard: cavern,
                sourceCardInstanceId: cavern.instanceId,
            },
        });

        expect(projectGameSessionView(view).directActions.map(action => action.label)).toEqual([
            'Choose Eldrazi',
            'Choose Human',
        ]);
    });

    test('Feature: Dungeon and room choices expose their legal Dungeon card art.', () => {
        const base = sessionView();
        const tomb = {
            id: 'tomb-of-annihilation',
            isGamePiece: true,
            manaCost: '',
            name: 'Tomb of Annihilation',
            rules: [],
            typeLine: 'Dungeon',
        };
        const mine = {
            id: 'lost-mine',
            isGamePiece: true,
            manaCost: '',
            name: 'Lost Mine of Phandelver',
            rules: [],
            typeLine: 'Dungeon',
        };
        const dungeonDecision = {
            choice: {
                decisionId: 'resolutionOption',
                kind: 'optionSelection',
                options: [tomb.name, mine.name],
                prompt: 'Choose a Dungeon to enter.',
            },
            id: 'resolution:acererak:dungeon',
            kind: 'resolutionChoice',
            options: [tomb, mine].map(dungeon => ({
                decisions: { resolutionOption: [dungeon.name] },
                id: `choose:${dungeon.id}`,
                kind: 'chooseResolution',
                label: `Choose ${dungeon.name}`,
                playerId: 'player-1',
            })),
            playerId: 'player-1',
        };
        const cardCatalog = {
            'lost-mine': { imageUrl: 'lost-mine.jpg' },
            'tomb-of-annihilation': { imageUrl: 'tomb.jpg' },
        };
        const projected = projectGameSessionView(sessionView({
            decision: dungeonDecision,
            state: { ...base.state, gamePieces: [tomb, mine] },
        }), { cardCatalog, playerRoles: ['human'] });

        expect(projected.dungeonChoice).toEqual(expect.objectContaining({
            kind: 'dungeon',
            options: [
                expect.objectContaining({ actionId: 'choose:tomb-of-annihilation' }),
                expect.objectContaining({ actionId: 'choose:lost-mine' }),
            ],
        }));
        expect(projected.dungeonChoice.cards).toEqual([
            expect.objectContaining({ imageUrl: 'tomb.jpg', name: tomb.name }),
            expect.objectContaining({ imageUrl: 'lost-mine.jpg', name: mine.name }),
        ]);

        const roomDecision = {
            ...dungeonDecision,
            choice: {
                ...dungeonDecision.choice,
                options: ['Veils of Fear', 'Sandfall Cell'],
                prompt: 'Choose the next Dungeon room.',
            },
            options: ['Veils of Fear', 'Sandfall Cell'].map(room => ({
                decisions: { resolutionOption: [room] },
                id: `choose:${room}`,
                kind: 'chooseResolution',
                label: `Choose ${room}`,
                playerId: 'player-1',
            })),
        };
        const roomProjection = projectGameSessionView(sessionView({
            decision: roomDecision,
            state: {
                ...base.state,
                gamePieces: [tomb, mine],
                ruleModifiers: [{
                    dungeonId: tomb.id,
                    kind: 'dungeonPosition',
                    playerId: 'player-1',
                    room: 'Trapped Entry',
                }],
            },
        }), { cardCatalog, playerRoles: ['human'] });
        expect(roomProjection.dungeonChoice).toEqual(expect.objectContaining({
            currentRoom: 'Trapped Entry',
            kind: 'room',
            options: [
                expect.objectContaining({ label: 'Veils of Fear' }),
                expect.objectContaining({ label: 'Sandfall Cell' }),
            ],
        }));
        expect(roomProjection.dungeonChoice.cards).toEqual([
            expect.objectContaining({ imageUrl: 'tomb.jpg', name: tomb.name }),
        ]);
    });

    test('Feature: private search observations become persistent game notes without library order.', () => {
        const base = sessionView();
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                ruleModifiers: [{
                    kind: 'observedCardsNote',
                    orderKnown: false,
                    playerId: 'player-1',
                    sourceName: 'Surgical Extraction',
                    turnNumber: 3,
                    viewerId: 'player-1',
                    zones: [{
                        cards: [
                            { count: 4, name: 'Brainstorm' },
                            { count: 1, name: 'Force of Will' },
                        ],
                        zone: 'library',
                    }],
                }],
            },
        }), { playerRoles: ['human'] });

        expect(projected.gameNotes).toEqual([{
            orderKnown: false,
            playerId: 'player-1',
            playerName: 'You',
            sourceName: 'Surgical Extraction',
            turnNumber: 3,
            zones: [{
                cards: [
                    { count: 4, name: 'Brainstorm' },
                    { count: 1, name: 'Force of Will' },
                ],
                zone: 'library',
            }],
        }]);
    });
});

describe('stack controllers', () => {
    test('each stack object keeps the engine\'s controller, and the table finds its seat from it', () => {
        const base = sessionView();
        const me = base.state.players[0];
        const opponent = { ...me, hand: [], id: 'player-2', name: 'Rival' };
        const opt = me.hand[0];
        const bowmasters = {
            controller: 'player-2',
            definition: { id: 'bowmasters', name: 'Orcish Bowmasters', rules: [], typeLine: 'Creature — Orc Archer' },
            instanceId: 'player-2:card:1',
            owner: 'player-2',
        };
        const projected = projectGameSessionView(sessionView({
            state: {
                ...base.state,
                players: [me, opponent],
                stack: [
                    { card: opt, controller: 'player-1', id: 'stack:spell:1' },
                    { abilityKind: 'triggeredAbility', card: bowmasters, controller: 'player-2', id: 'stack:trigger:2' },
                    { abilityKind: 'activatedAbility', card: bowmasters, controller: 'player-2', id: 'stack:ability:3' },
                    // A spell its owner no longer controls: the engine's controller wins.
                    { card: { ...opt, instanceId: 'player-1:card:9' }, controller: 'player-2', id: 'stack:spell:4' },
                ],
            },
        }));
        expect(projected.stack.map(item => [item.id, item.type, item.controllerKey])).toEqual([
            ['stack:spell:1', 'spell', 'player-1'],
            ['stack:trigger:2', 'triggeredAbility', 'player-2'],
            ['stack:ability:3', 'activatedAbility', 'player-2'],
            ['stack:spell:4', 'spell', 'player-2'],
        ]);
        // The hosts' scenes: seats by the engine's player key, each item with its raw object.
        const seats = projected.players.map(player => ({ id: player.key, name: player.name }));
        const seated = projected.stack.map(item => pixiStackController({ id: item.id, raw: item }, seats));
        expect(seated.map(owner => [owner.id, owner.index, owner.player.name])).toEqual([
            ['player-1', 0, 'You'], ['player-2', 1, 'Rival'], ['player-2', 1, 'Rival'], ['player-2', 1, 'Rival'],
        ]);
        expect(pixiStackController({ id: 'x', raw: { id: 'x' } }, seats), 'no controller, no guess').toBeNull();
        expect(pixiStackController({ controllerId: 'player-9' }, seats), 'no such seat').toBeNull();
    });
});
