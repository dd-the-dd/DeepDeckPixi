import { castCostChange, offeredCastCost } from './castCost.mjs';
import { defaultEngineBaseUrl } from './EngineBaseUrl.mjs';
import { pixiCardKeywords } from './broadcast/keywords.mjs';
import { pixiChosenValues } from './PixiGameChoices.mjs';
import { pixiPlayerMarkers } from './PixiPlayerMarkers.mjs';
import { pixiManaSources } from './PixiSeatMana.mjs';
import { pixiPlayerStorm } from './PixiStorm.mjs';
import { pixiTargetRefs } from './PixiTargetRefs.mjs';
import { controllingPlayerId, decidingPlayerId } from './PlayerControl.mjs';

/** The decisions that may ask for a set of cards: an effect, a permanent as it enters (devour), the sideboard. */
const CARD_CHOICE_DECISIONS = ['resolutionChoice', 'replacementChoice', 'sideboarding'];

const gameSessionSchemaVersion = 'mtg-game-session/v1';

function selectedCardData(card) {
    return card?.selectedOption ?? card ?? {};
}

function playableCardData(card) {
    const selected = selectedCardData(card);
    const primaryFace = ['flip', 'prepare', 'transform'].includes(selected.layout)
        ? selected.faces?.[0]
        : null;
    return primaryFace
        ? { ...selected, ...primaryFace, id: selected.id }
        : selected;
}

function playableCanonicalRules(card) {
    const selected = selectedCardData(card);
    const rules = card?.canonicalRules ?? selected.canonicalRules ?? [];
    if (selected.layout !== 'prepare') {
        return rules;
    }
    return rules.filter(rule => rule?.kind !== 'spellAbility');
}

function cardColorIdentity(card) {
    const selected = selectedCardData(card);
    const faces = selected.faces?.length ? selected.faces : [{ ...card, ...selected }];
    const colors = new Set();
    const collectManaSymbols = text => {
        for (const symbol of String(text ?? '').matchAll(/\{([^}]+)\}/gu)) {
            for (const color of symbol[1].toUpperCase().match(/[WUBRG]/gu) ?? []) {
                colors.add(color);
            }
        }
    };
    const collectLandTypes = typeLine => {
        const normalized = String(typeLine ?? '').toLowerCase();
        if (!/(?:^|\W)land(?:\W|$)/u.test(normalized)) {
            return;
        }
        for (const [landType, color] of [
            ['plains', 'W'],
            ['island', 'U'],
            ['swamp', 'B'],
            ['mountain', 'R'],
            ['forest', 'G'],
        ]) {
            if (new RegExp(`(?:^|\\W)${landType}(?:\\W|$)`, 'u').test(normalized)) {
                colors.add(color);
            }
        }
    };
    for (const face of faces) {
        collectManaSymbols(face.manaCost);
        collectManaSymbols(String(face.oracleText ?? '').replace(/\([^)]*\)/gu, ''));
        collectLandTypes(face.typeLine);
    }
    return ['W', 'U', 'B', 'R', 'G'].filter(color => colors.has(color));
}

function positiveQuantity(card) {
    const quantity = Number(card?.quantity ?? 1);
    return Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 1;
}

function cardDefinitionId(card, playerIndex, cardIndex) {
    const selected = selectedCardData(card);
    return String(
        selected.id ??
        selected.oracleId ??
        card?.id ??
        card?.oracleId ??
        `player-${playerIndex + 1}:definition-${cardIndex + 1}`,
    );
}

function cardDefinition(card, playerIndex, cardIndex) {
    const selected = selectedCardData(card);
    const playable = playableCardData(card);
    const usesPrimaryFace = ['flip', 'prepare', 'transform'].includes(selected.layout);
    const section = String(card?.section ?? selected?.section ?? '').trim().toLowerCase();
    const isCommander = Boolean(
        card?.isCommander ||
        selected?.isCommander ||
        section === 'commander' ||
        section === 'commanders',
    );
    const rules = playableCanonicalRules(card);
    const relatedTokenOracle = Array.isArray(selected.relatedTokens)
        ? selected.relatedTokens.filter(token => token?.name && token?.typeLine)
        : [];
    const rulesWithIdentity = [
        ...rules,
        ...(relatedTokenOracle.length > 0
            ? [{
                kind: 'rulesMarker',
                relatedTokenOracle,
                text: 'Source-linked token definitions',
            }]
            : []),
        {
            colorIdentity: cardColorIdentity(card),
            kind: 'rulesMarker',
            text: 'Color identity',
        },
    ];
    return {
        id: cardDefinitionId(card, playerIndex, cardIndex),
        isCommander,
        isGamePiece: Boolean(card?.isGamePiece || selected.isGamePiece),
        isSideboard: Boolean(card?.isSideboard || selected.isSideboard),
        isToken: Boolean(card?.isToken || selected.isToken),
        manaCost: playable.manaCost ?? card?.manaCost ?? '',
        name: usesPrimaryFace
            ? playable.name ?? card?.name ?? `Card ${cardIndex + 1}`
            : card?.name ?? playable.name ?? `Card ${cardIndex + 1}`,
        power: playable.power ?? card?.power ?? null,
        rules: isCommander
            ? [...rulesWithIdentity, { kind: 'rulesMarker', source: { kind: 'self' }, text: 'Commander' }]
            : rulesWithIdentity,
        toughness: playable.toughness ?? card?.toughness ?? null,
        typeLine: playable.typeLine ?? card?.typeLine ?? '',
    };
}

function cardCatalogMetadata(card) {
    const selected = selectedCardData(card);
    return {
        ...card,
        ...selected,
        canonicalRules: card?.canonicalRules ?? selected.canonicalRules ?? [],
        imageUrl: selected.imageUrl ||
            selected.imageUri ||
            selected.urlFront ||
            card?.imageUrl ||
            card?.imageUri ||
            card?.urlFront ||
            '',
    };
}

function cardPresentationKey(name) {
    const normalized = String(name ?? '')
        .normalize('NFKC')
        .trim()
        .toLocaleLowerCase('en-US')
        .replace(/\s+/gu, ' ');
    return normalized ? `card-art:${normalized}` : '';
}

function activeModalFaceIndex(definition, metadata) {
    // Older League snapshots include front/back URLs and face names but omit
    // layout. A distinct back URL still identifies a true double-faced card;
    // split/adventure cards printed on one face must not flip their artwork.
    if (metadata?.layout !== 'modal_dfc' && !metadata?.urlBack) {
        return -1;
    }
    const activeName = cardPresentationKey(definition?.name);
    if (!activeName) {
        return -1;
    }
    return (metadata.faces ?? []).findIndex(face => {
        return cardPresentationKey(face?.name) === activeName;
    });
}

function cardFaceMetadata(definition, metadata, showingBackFace = false) {
    const definitionName = cardPresentationKey(definition?.name);
    const metadataFaces = Array.isArray(metadata?.faces) ? metadata.faces : [];
    const ruleFaces = (definition?.rules ?? []).flatMap(rule => {
        return rule?.kind === 'rulesMarker' && Array.isArray(rule.transformFaces)
            ? rule.transformFaces
            : [];
    });
    const faces = ruleFaces.length > 0 ? ruleFaces : metadataFaces;
    const matchingFace = faces.find(face => {
        return definitionName && cardPresentationKey(face?.name) === definitionName;
    });
    if (matchingFace) {
        return matchingFace;
    }
    if (showingBackFace && faces[1]) {
        return faces[1];
    }
    return faces[0] ?? metadata ?? {};
}

function oracleAbilityTexts(oracleText) {
    const abilities = [];
    for (const rawLine of String(oracleText ?? '').replace(/\r\n?/gu, '\n').split('\n')) {
        const line = rawLine.trim();
        if (!line) {
            continue;
        }
        if (/^(?:•|\+\s)/u.test(line) && abilities.length > 0) {
            abilities[abilities.length - 1] += `\n${line}`;
            continue;
        }
        abilities.push(line);
    }
    return abilities.filter(text => {
        const normalized = text.toLowerCase();
        return !(
            text.startsWith('(') &&
            text.endsWith(')') &&
            normalized.includes('{t}') &&
            normalized.includes(': add ')
        );
    });
}

function abilityRulesText(action, definition, oracleText) {
    const rawRuleIndex = action?.decisions?.abilityRuleIndex;
    const ruleIndex = Number(rawRuleIndex);
    const rules = definition?.rules ?? [];
    if (!Number.isInteger(ruleIndex) || ruleIndex < 0 || ruleIndex >= rules.length) {
        return '';
    }
    if (rules[ruleIndex]?.kind === 'rulesMarker') {
        return '';
    }
    const abilityIndex = rules
        .slice(0, ruleIndex)
        .filter(rule => rule?.kind !== 'rulesMarker')
        .length;
    return oracleAbilityTexts(oracleText)[abilityIndex] ?? '';
}

function registerCardPresentation(catalog, metadata, ...names) {
    for (const name of names) {
        const key = cardPresentationKey(name);
        if (key) {
            catalog[key] ??= metadata;
        }
    }
}

function normalizedTokenName(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+token$/u, '')
        .replace(/\s+/gu, ' ');
}

function normalizedTokenTypeLine(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/\btoken\b/gu, '')
        .replace(/[\u2013\u2014-]+/gu, ' ')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .replace(/\s+/gu, ' ');
}

function tokenPresentationKeys(card) {
    const name = normalizedTokenName(card?.name);
    if (!name) {
        return [];
    }

    const typeLine = normalizedTokenTypeLine(card?.typeLine);
    const power = card?.power ?? '';
    const toughness = card?.toughness ?? '';
    const stats = power !== '' || toughness !== '' ? `${power}/${toughness}` : '';
    return [
        typeLine && stats ? `token-art:${name}:${typeLine}:${stats}` : '',
        stats ? `token-art:${name}:${stats}` : '',
        typeLine ? `token-art:${name}:${typeLine}` : '',
        `token-art:${name}`,
    ].filter((key, index, keys) => key && keys.indexOf(key) === index);
}

function isTokenMetadata(card) {
    return Boolean(card?.isToken || /^\s*token\b/iu.test(card?.typeLine ?? ''));
}

function registerTokenPresentation(catalog, metadata, playerId = '') {
    if (
        !isTokenMetadata(metadata) ||
        !(metadata.imageUrl || metadata.urlFront)
    ) {
        return;
    }

    for (const identity of [metadata.scryfallId, metadata.printingId, metadata.id]) {
        if (identity) {
            catalog[String(identity)] ??= metadata;
        }
    }

    for (const key of tokenPresentationKeys(metadata)) {
        if (playerId) {
            catalog[`${playerId}:${key}`] ??= metadata;
        }
        catalog[key] ??= metadata;
    }
}

export function expandedDeckDefinitions(cards, playerIndex) {
    return cards.flatMap((card, cardIndex) => {
        const definition = cardDefinition(card, playerIndex, cardIndex);
        return Array.from({ length: positiveQuantity(card) }, () => ({ ...definition }));
    });
}

function defaultBaseUrl() {
    return defaultEngineBaseUrl();
}

async function responseError(response) {
    try {
        const body = await response.json();
        return body.error ?? `Rust game engine returned HTTP ${response.status}.`;
    } catch {
        return `Rust game engine returned HTTP ${response.status}.`;
    }
}

function validateSessionView(view) {
    if (view?.schemaVersion !== gameSessionSchemaVersion) {
        throw new Error(
            `Unsupported Rust game session schema: ${view?.schemaVersion ?? 'missing'}.`,
        );
    }
    return view;
}

function validateNetworkLobby(lobby) {
    if (lobby?.schemaVersion !== 'mtg-network-lobby/v1') {
        throw new Error(`Unsupported network lobby: ${lobby?.schemaVersion ?? 'missing'}.`);
    }
    return lobby;
}

function sessionPath(baseUrl, sessionId, suffix = '') {
    const normalizedId = String(sessionId ?? '');
    if (!normalizedId || normalizedId.includes('/')) {
        throw new Error('Invalid Rust game session ID.');
    }
    return `${baseUrl}/game/sessions/${normalizedId}${suffix}`;
}

export function gameSessionRequestFromDeckSelections(selections, options = {}) {
    const roles = (options.playerRoles ?? []).map(role => {
        if (role === 'ai') {
            return 'ai-random';
        }
        if (role === 'ia-ground-truth') {
            return 'ia-gt-0';
        }
        return role;
    });
    const players = selections.map((selection, playerIndex) => ({
        cards: expandedDeckDefinitions(selection.cards ?? [], playerIndex),
        id: `player-${playerIndex + 1}`,
        name: selection.name || `Player ${playerIndex + 1}`,
        startingLife: Number(options.startingLife ?? 20),
    }));
    const humanPlayerIds = players
        .filter((_, playerIndex) => (roles[playerIndex] ?? 'human') === 'human')
        .map(player => player.id);
    const aiControllerByPlayerId = Object.fromEntries(players.flatMap((player, playerIndex) => {
        const role = roles[playerIndex];
        return role?.startsWith('ia-')
            ? [[player.id, role]]
            : [];
    }));
    const analyticsPilotByPlayerId = Object.fromEntries(players.map((player, playerIndex) => {
        const role = roles[playerIndex] ?? 'human';
        const pilotId = role === 'human'
            ? options.humanPilotId ?? 'human'
            : role === 'ia-in-training' ? 'ia-v6-in-training' : role;
        return [player.id, pilotId];
    }));

    return {
        aiControllerByPlayerId,
        analyticsContextId: options.analyticsContextId ?? 'player-match',
        analyticsPilotByPlayerId,
        freeMulligans: Number(options.freeMulligans ?? 0),
        gameMode: options.gameMode ?? 'free',
        holdPriorityPlayerIds: options.holdPriority ? humanPlayerIds : [],
        humanPlayerIds,
        maxTurns: Number(options.maxTurns ?? 200),
        mulliganEnabled: Boolean(options.mulliganEnabled),
        seed: Number(options.seed ?? 1),
        setup: {
            openingHandSize: Number(options.openingHandSize ?? 7),
            players,
            startingPlayer: Number(options.startingPlayer ?? 0),
        },
    };
}

export function gameSessionRequestFromLocalDecks(selections, options = {}) {
    const roles = (options.playerRoles ?? []).map(role => {
        if (role === 'ai') {
            return 'ai-random';
        }
        if (role === 'ia-ground-truth') {
            return 'ia-gt-0';
        }
        return role;
    });
    const players = selections.map((selection, playerIndex) => ({
        deckSessionId: String(selection.id ?? ''),
        id: `player-${playerIndex + 1}`,
        name: selection.name || `Player ${playerIndex + 1}`,
        startingLife: Number(options.startingLife ?? 20),
    }));
    const humanPlayerIds = players
        .filter((_, playerIndex) => (roles[playerIndex] ?? 'human') === 'human')
        .map(player => player.id);
    const aiControllerByPlayerId = Object.fromEntries(players.flatMap((player, playerIndex) => {
        const role = roles[playerIndex];
        return role?.startsWith('ia-')
            ? [[player.id, role]]
            : [];
    }));
    const analyticsPilotByPlayerId = Object.fromEntries(players.map((player, playerIndex) => {
        const role = roles[playerIndex] ?? 'human';
        const pilotId = role === 'human'
            ? options.humanPilotId ?? 'human'
            : role === 'ia-in-training' ? 'ia-v8-in-training' : role;
        return [player.id, pilotId];
    }));
    return {
        aiControllerByPlayerId,
        analyticsContextId: options.analyticsContextId ?? 'player-match',
        analyticsPilotByPlayerId,
        freeMulligans: Number(options.freeMulligans ?? 0),
        gameMode: options.gameMode ?? 'free',
        holdPriorityPlayerIds: options.holdPriority ? humanPlayerIds : [],
        humanPlayerIds,
        maxMulligans: options.maxMulligans == null
            ? null
            : Number(options.maxMulligans),
        maxTurns: Number(options.maxTurns ?? 200),
        mulliganEnabled: Boolean(options.mulliganEnabled),
        networkMultiplayer: Boolean(options.networkMultiplayer),
        hostPlayerId: options.hostPlayerId ?? null,
        hostUsername: options.hostUsername ?? null,
        openingHandSize: Number(options.openingHandSize ?? 7),
        players,
        seed: Number(options.seed ?? 1),
        startingPlayer: Number(options.startingPlayer ?? 0),
    };
}

export function gameSessionCardCatalogFromDeckSelections(selections, gamePieces = []) {
    const catalog = {};
    selections.forEach((selection, playerIndex) => {
        (selection.cards ?? []).forEach((card, cardIndex) => {
            const id = cardDefinitionId(card, playerIndex, cardIndex);
            const metadata = cardCatalogMetadata(card);
            catalog[id] = metadata;
            registerCardPresentation(
                catalog,
                metadata,
                card?.name,
                selectedCardData(card)?.name,
                selectedCardData(card)?.flavorName,
                metadata.name,
                metadata.flavorName,
            );
            for (const face of selectedCardData(card).faces ?? []) {
                if (!face.id) {
                    continue;
                }
                catalog[face.id] = {
                    ...metadata,
                    ...face,
                    imageUrl: face.imageUrl ||
                        face.imageUri ||
                        face.urlFront ||
                        metadata.imageUrl ||
                        metadata.urlFront ||
                        '',
                };
                registerCardPresentation(
                    catalog,
                    catalog[face.id],
                    face.name,
                    face.flavorName,
                );
            }
            registerTokenPresentation(catalog, metadata, `player-${playerIndex + 1}`);
            for (const relatedToken of selectedCardData(card).relatedTokens ?? []) {
                registerTokenPresentation(
                    catalog,
                    cardCatalogMetadata({
                        ...relatedToken,
                        isGamePiece: true,
                        isToken: true,
                    }),
                    `player-${playerIndex + 1}`,
                );
            }
        });
    });
    gamePieces.forEach(gamePiece => {
        registerTokenPresentation(catalog, cardCatalogMetadata(gamePiece));
    });
    return catalog;
}

export function createGameSessionClient(options = {}) {
    const baseUrl = (options.baseUrl ?? defaultBaseUrl()).replace(/\/$/u, '');
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    let seatAccess = options.seatAccess ?? null;

    if (typeof fetchImpl !== 'function') {
        throw new Error('Fetch is unavailable for the Rust game engine client.');
    }

    const request = async (url, requestOptions = {}) => {
        const response = await fetchImpl(url, {
            ...requestOptions,
            headers: {
                ...(requestOptions.headers ?? {}),
                ...(seatAccess ? {
                    'X-MTG-Player-ID': seatAccess.playerId,
                    'X-MTG-Seat-Token': seatAccess.seatToken,
                } : {}),
            },
        });
        if (!response.ok) {
            throw new Error(await responseError(response));
        }
        return validateSessionView(await response.json());
    };

    return {
        seatAccess() {
            return seatAccess ? { ...seatAccess } : null;
        },
        setSeatAccess(access) {
            seatAccess = access ? { ...access } : null;
        },
        async listAiControllers() {
            const response = await fetchImpl(`${baseUrl}/ai/controllers`);
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const catalog = await response.json();
            if (catalog?.schemaVersion !== 'ai-controller-catalog/v1') {
                throw new Error(
                    `Unsupported AI controller catalog: ${catalog?.schemaVersion ?? 'missing'}.`,
                );
            }
            return catalog.controllers ?? [];
        },
        async listGameFormats() {
            const response = await fetchImpl(`${baseUrl}/game/formats`);
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const catalog = await response.json();
            if (catalog?.schemaVersion !== 'mtg-game-format-catalog/v1') {
                throw new Error(
                    `Unsupported game format catalog: ${catalog?.schemaVersion ?? 'missing'}.`,
                );
            }
            return catalog;
        },
        async listLegalDecks(request) {
            const response = await fetchImpl(`${baseUrl}/game/decks/legal`, {
                body: JSON.stringify(request),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const catalog = await response.json();
            if (catalog?.schemaVersion !== 'mtg-legal-deck-catalog/v1') {
                throw new Error(
                    `Unsupported legal deck catalog: ${catalog?.schemaVersion ?? 'missing'}.`,
                );
            }
            return catalog;
        },
        async findPlayMatch(request) {
            const response = await fetchImpl(`${baseUrl}/game/matchmaking`, {
                body: JSON.stringify(request),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const match = await response.json();
            if (match?.schemaVersion !== 'mtg-play-matchmaking/v1') {
                throw new Error(
                    `Unsupported play matchmaking response: ${match?.schemaVersion ?? 'missing'}.`,
                );
            }
            return match;
        },
        async close(sessionId) {
            const response = await fetchImpl(sessionPath(baseUrl, sessionId), {
                ...(seatAccess ? {
                    headers: {
                        'X-MTG-Player-ID': seatAccess.playerId,
                        'X-MTG-Seat-Token': seatAccess.seatToken,
                    },
                } : {}),
                method: 'DELETE',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            return response.json();
        },
        async leaveNetworkGame(sessionId) {
            const response = await fetchImpl(sessionPath(baseUrl, sessionId, '/leave'), {
                headers: seatAccess ? {
                    'X-MTG-Player-ID': seatAccess.playerId,
                    'X-MTG-Seat-Token': seatAccess.seatToken,
                } : {},
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            seatAccess = null;
            return response.json();
        },
        create(createRequest) {
            return request(`${baseUrl}/game/sessions`, {
                body: JSON.stringify(createRequest),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
        },
        async createFromLocalDecks(createRequest) {
            const response = await fetchImpl(`${baseUrl}/game/sessions/from-local-decks`, {
                body: JSON.stringify(createRequest),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const bootstrap = await response.json();
            if (bootstrap?.schemaVersion !== 'mtg-game-bootstrap/v1') {
                throw new Error(
                    `Unsupported Rust game bootstrap: ${bootstrap?.schemaVersion ?? 'missing'}.`,
                );
            }
            if (bootstrap.networkAccess) {
                seatAccess = { ...bootstrap.networkAccess };
            }
            return {
                cardCatalog: bootstrap.cardCatalog ?? {},
                networkAccess: bootstrap.networkAccess ?? null,
                session: validateSessionView(bootstrap.session),
            };
        },
        async joinNetworkGame(inviteCode, playerId = null, seatToken = null, username = null) {
            const response = await fetchImpl(`${baseUrl}/game/sessions/join`, {
                body: JSON.stringify({
                    inviteCode: String(inviteCode ?? '').trim().toUpperCase(),
                    playerId: playerId || null,
                    seatToken: seatToken || null,
                    username: username || null,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const bootstrap = await response.json();
            if (bootstrap?.schemaVersion !== 'mtg-game-bootstrap/v1') {
                throw new Error(
                    `Unsupported Rust game bootstrap: ${bootstrap?.schemaVersion ?? 'missing'}.`,
                );
            }
            seatAccess = bootstrap.networkAccess ? { ...bootstrap.networkAccess } : null;
            return {
                cardCatalog: bootstrap.cardCatalog ?? {},
                networkAccess: seatAccess ? { ...seatAccess } : null,
                session: validateSessionView(bootstrap.session),
            };
        },
        async createNetworkLobby(createRequest) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies`, {
                body: JSON.stringify(createRequest),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) throw new Error(await responseError(response));
            const lobby = validateNetworkLobby(await response.json());
            seatAccess = { ...lobby.access };
            return lobby;
        },
        async joinNetworkLobby(inviteCode, username, playerId = null, seatToken = null) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies/join`, {
                body: JSON.stringify({ inviteCode, playerId, seatToken, username }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) throw new Error(await responseError(response));
            const lobby = validateNetworkLobby(await response.json());
            seatAccess = { ...lobby.access };
            return lobby;
        },
        async readNetworkLobby(inviteCode) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies/${inviteCode}`, {
                headers: seatAccess ? {
                    'X-MTG-Player-ID': seatAccess.playerId,
                    'X-MTG-Seat-Token': seatAccess.seatToken,
                } : {},
            });
            if (!response.ok) throw new Error(await responseError(response));
            return validateNetworkLobby(await response.json());
        },
        async updateNetworkLobbySeat(inviteCode, update) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies/${inviteCode}/seat`, {
                body: JSON.stringify(update),
                headers: {
                    'Content-Type': 'application/json',
                    'X-MTG-Player-ID': seatAccess?.playerId ?? '',
                    'X-MTG-Seat-Token': seatAccess?.seatToken ?? '',
                },
                method: 'PUT',
            });
            if (!response.ok) throw new Error(await responseError(response));
            return validateNetworkLobby(await response.json());
        },
        async updateNetworkLobbyDeck(inviteCode, deckSessionId, playerId = null) {
            return this.updateNetworkLobbySeat(inviteCode, { deckSessionId, playerId });
        },
        async leaveNetworkLobby(inviteCode) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies/${inviteCode}/leave`, {
                headers: {
                    'X-MTG-Player-ID': seatAccess?.playerId ?? '',
                    'X-MTG-Seat-Token': seatAccess?.seatToken ?? '',
                },
                method: 'POST',
            });
            if (!response.ok) throw new Error(await responseError(response));
            seatAccess = null;
            return response.json();
        },
        async startNetworkLobby(inviteCode) {
            const response = await fetchImpl(`${baseUrl}/game/lobbies/${inviteCode}/start`, {
                headers: {
                    'X-MTG-Player-ID': seatAccess?.playerId ?? '',
                    'X-MTG-Seat-Token': seatAccess?.seatToken ?? '',
                },
                method: 'POST',
            });
            if (!response.ok) throw new Error(await responseError(response));
            const bootstrap = await response.json();
            if (bootstrap?.schemaVersion !== 'mtg-game-bootstrap/v1') {
                throw new Error(
                    `Unsupported Rust game bootstrap: ${bootstrap?.schemaVersion ?? 'missing'}.`,
                );
            }
            seatAccess = { ...bootstrap.networkAccess };
            return { ...bootstrap, session: validateSessionView(bootstrap.session) };
        },
        async validateSetup(validationRequest) {
            const response = await fetchImpl(`${baseUrl}/game/setups/validate`, {
                body: JSON.stringify(validationRequest),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(await responseError(response));
            }
            const result = await response.json();
            if (typeof result?.valid !== 'boolean') {
                throw new Error('Invalid game setup validation response from Rust.');
            }
            return result;
        },
        read(sessionId) {
            return request(sessionPath(baseUrl, sessionId), {
                method: 'GET',
            });
        },
        submitAction(view, actionId) {
            const decision = view?.decision;
            if (!decision) {
                return Promise.reject(new Error('The Rust game session is not awaiting a decision.'));
            }
            if (!(decision.options ?? []).some(action => action.id === actionId)) {
                return Promise.reject(
                    new Error(`Action ${actionId} is not offered by the Rust engine.`),
                );
            }

            return request(sessionPath(baseUrl, view.sessionId, '/actions'), {
                body: JSON.stringify({
                    actionId,
                    decisionId: decision.id,
                    revision: view.revision,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
        },
        submitCardSelection(view, cardInstanceIds) {
            const decision = view?.decision;
            const choice = decision?.choice;
            if (
                !CARD_CHOICE_DECISIONS.includes(decision?.kind) ||
                !['cardSelection', 'cardOrder'].includes(choice?.kind)
            ) {
                return Promise.reject(
                    new Error('The Rust game session is not awaiting a card selection.'),
                );
            }
            const selected = [...(cardInstanceIds ?? [])].map(String);
            const candidates = choice.kind === 'cardOrder'
                ? choice.cardInstanceIds ?? []
                : choice.candidateCardInstanceIds ?? [];
            const minimum = choice.kind === 'cardOrder'
                ? candidates.length
                : Number(choice.minimum ?? 0);
            const maximum = choice.kind === 'cardOrder'
                ? candidates.length
                : Number(choice.maximum ?? 0);
            if (
                selected.length < minimum ||
                selected.length > maximum ||
                new Set(selected).size !== selected.length ||
                selected.some(instanceId => !candidates.includes(instanceId))
            ) {
                return Promise.reject(
                    new Error(`Invalid card selection for ${decision.id}.`),
                );
            }
            const action = decision.options?.[0];
            if (!action) {
                return Promise.reject(new Error('The card selection has no engine action.'));
            }
            return request(sessionPath(baseUrl, view.sessionId, '/actions'), {
                body: JSON.stringify({
                    actionId: action.id,
                    cardInstanceIds: selected,
                    decisionId: decision.id,
                    revision: view.revision,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
        },
        submitNumber(view, numberValue) {
            const decision = view?.decision;
            const choice = decision?.choice;
            if (choice?.kind !== 'numberSelection') {
                return Promise.reject(new Error('The Rust game session is not awaiting a number.'));
            }
            const minimum = Number(choice.minimum);
            const maximum = Number(choice.maximum);
            const selected = Number(numberValue);
            if (!Number.isInteger(selected) || selected < minimum || selected > maximum) {
                return Promise.reject(
                    new Error(`Number ${numberValue} is outside ${minimum}..${maximum}.`),
                );
            }
            const action = decision.options?.[0];
            if (!action) {
                return Promise.reject(new Error('The number decision has no engine action.'));
            }
            return request(sessionPath(baseUrl, view.sessionId, '/actions'), {
                body: JSON.stringify({
                    actionId: action.id,
                    decisionId: decision.id,
                    numberValue: selected,
                    revision: view.revision,
                }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            });
        },
        updateSettings(sessionId, settings) {
            return request(sessionPath(baseUrl, sessionId, '/settings'), {
                body: JSON.stringify(settings),
                headers: { 'Content-Type': 'application/json' },
                method: 'PUT',
            });
        },
    };
}

function engineTargetKeysForActions(actions) {
    const keys = [];
    const seen = new Set();
    const append = key => {
        if (key && !seen.has(key)) {
            seen.add(key);
            keys.push(key);
        }
    };
    for (const action of actions) {
        for (const key of action.targetOrder ?? []) {
            append(key);
        }
    }
    for (const action of actions) {
        for (const key of Object.keys(action.targets ?? {})) {
            append(key);
        }
    }
    return keys;
}

// The Oracle Engine mirrors each chosen target into `decisions` under its
// target key and records the target's identity under `__deepdeck…IdentitiesV1`.
// Both vary with the target, so neither may split one declaration in two.
const engineTargetIdentityDecision = /^__deepdeck\w*IdentitiesV\d+$/u;

function engineDeclarationSignature(action, targetKeys) {
    // `cost:0`, `cost:1`… are the objects of one choice, mirrored whole under `cost`.
    const targetKeySet = new Set(targetKeys.flatMap(key => [key, key.replace(/:\d+$/u, '')]));
    const decisions = Object.entries(action.decisions ?? {})
        .filter(([key]) => !targetKeySet.has(key) && !engineTargetIdentityDecision.test(key))
        .sort(([left], [right]) => left.localeCompare(right));
    return JSON.stringify({
        attackerId: targetKeySet.has('attacker') ? null : action.attackerId ?? null,
        blockerId: action.blockerId ?? null,
        cardInstanceId: action.cardInstanceId ?? null,
        decisions,
        kind: action.kind,
        paymentSources: [...(action.paymentSources ?? [])].sort(),
        playerId: action.playerId ?? null,
    });
}

export function gameSessionActionPresentations(actions = []) {
    const targetKeys = engineTargetKeysForActions(actions);
    if (targetKeys.length === 0) {
        return actions;
    }

    const groups = new Map();
    for (const action of actions) {
        const signature = engineDeclarationSignature(action, targetKeys);
        const group = groups.get(signature) ?? [];
        group.push(action);
        groups.set(signature, group);
    }

    return [...groups.values()].map(exactActions => {
        const engineTargetKeys = engineTargetKeysForActions(exactActions);
        if (engineTargetKeys.length === 0) {
            return exactActions[0];
        }
        const representative = exactActions.find(action => {
            return Object.keys(action.targets ?? {}).length > 0;
        }) ?? exactActions[0];
        return {
            ...representative,
            engineTargetActions: exactActions,
            engineTargetKeys,
            targets: {},
        };
    });
}

export function gameSessionActionCardId(action = {}) {
    return action.cardInstanceId ??
        action.card_instance_id ??
        action.blockerId ??
        action.blocker_id ??
        action.attackerId ??
        action.attacker_id ??
        action.sourceCardInstanceId ??
        action.source_card_instance_id ??
        '';
}

function displayCard(instance, cardCatalog, actions, sourceZone = '', calculatedStats = {}, options = {}) {
    const definition = instance.definition ?? {};
    const isCommander = Boolean(definition.isCommander) || (definition.rules ?? []).some(rule => {
        return rule?.kind === 'rulesMarker' && rule?.text === 'Commander';
    });
    // Compact saved frames predate isToken and engine-created tokens use a
    // generated definition id/name ("Eldrazi Spawn Token"), not a printing id.
    const isToken = Boolean(definition.isToken || instance.isToken ||
        /^token:/iu.test(definition.id ?? '') || /^\s*token\b/iu.test(definition.typeLine ?? ''));
    const tokenKeys = isToken ? tokenPresentationKeys(definition) : [];
    const playerScopes = [...new Set([instance.owner, instance.controller].filter(Boolean))];
    const scopedTokenMetadata = playerScopes
        .flatMap(playerId => tokenKeys.map(key => `${playerId}:${key}`))
        .map(key => cardCatalog[key])
        .find(Boolean);
    const globalTokenMetadata = tokenKeys
        .map(key => cardCatalog[key])
        .find(Boolean);
    const embeddedMetadata = {
        ...definition,
        ...instance,
        imageUrl: instance.imageUrl || instance.imageUri || definition.imageUrl || definition.imageUri || '',
    };
    const metadata = cardCatalog[definition.id] ??
        scopedTokenMetadata ??
        cardCatalog[cardPresentationKey(definition.name)] ??
        globalTokenMetadata ??
        embeddedMetadata;
    const transformed = Boolean(instance.flags?.transformed);
    const showingBackFace = transformed || activeModalFaceIndex(definition, metadata) > 0;
    const activeFace = cardFaceMetadata(definition, metadata, showingBackFace);
    const oracleText = activeFace.oracleText ?? metadata.oracleText ?? '';
    const cardActions = actions.filter(action => {
        return gameSessionActionCardId(action) === instance.instanceId;
    });
    const presentationActions = gameSessionActionPresentations(cardActions).map(action => ({
        ...action,
        rulesText: abilityRulesText(action, definition, oracleText),
    }));
    // Current power/toughness come only from the Rust engine; the UI never
    // derives them from printed stats, counters or modifiers.
    const effectiveStats = calculatedStats[instance.instanceId] ?? null;
    // Effective keywords also come only from the engine (null: none sent);
    // the printed rules only tell which of them were granted.
    const { grantedKeywords, keywords } = pixiCardKeywords(effectiveStats, definition.rules ?? [], {
        faceIndex: showingBackFace ? 1 : 0,
    });
    const chosenValues = options.battlefield ? pixiChosenValues(instance, options.chosenValues) : [];
    // Told only that a card can be used, the table opens it to learn how.
    const opens = presentationActions.length === 0 && options.playable?.has(instance.instanceId) === true;
    // From a graveyard or exile, a cast comes with its cost and a land has none; the
    // engine names no action, so an ability to activate there is told apart by both.
    const told = opens ? options.playable.get(instance.instanceId) : null;
    const playedFrom = ['exile', 'graveyard'].includes(sourceZone) && !told?.manaOnly &&
        (Boolean(told?.castCost) || /\bland\b/iu.test(definition.typeLine ?? ''));
    return {
        ...metadata,
        canonicalRules: definition.rules ?? [],
        ...(chosenValues.length ? { chosenValues } : {}),
        currentPower: effectiveStats?.currentPower ?? null,
        currentToughness: effectiveStats?.currentToughness ?? null,
        grantedKeywords,
        keywords,
        id: instance.instanceId,
        definitionId: definition.id,
        isCommander,
        isToken,
        imageUrl: showingBackFace
            ? metadata.urlBack || metadata.imageBackUri || metadata.imageUrl || metadata.urlFront || embeddedMetadata.imageUrl || ''
            : metadata.imageUrl || metadata.urlFront || metadata.imageUri || embeddedMetadata.imageUrl || '',
        manaCost: definition.manaCost ?? '',
        name: definition.name ?? metadata.name ?? 'Unknown card',
        oracleText,
        power: definition.power ?? null,
        quantity: 1,
        ...(sourceZone && sourceZone !== 'hand' ? { sourceZone } : {}),
        state: {
            attachedTo: instance.attachedTo ?? null,
            attacking: Boolean(instance.flags?.attacking),
            blocking: Boolean(instance.flags?.blocking),
            counters: instance.counters ?? {},
            damageMarked: Number(instance.damageMarked ?? 0),
            powerModifier: Number(instance.powerModifier ?? 0),
            summoningSick: Boolean(instance.summoningSick),
            tapped: Boolean(instance.tapped),
            transformed,
            toughnessModifier: Number(instance.toughnessModifier ?? 0),
        },
        toughness: definition.toughness ?? null,
        typeLine: definition.typeLine ?? '',
        actionState: {
            actionable: presentationActions.length > 0 || opens,
            actions: presentationActions.map(action => action.label),
            ...(opens ? { opens } : {}),
            ...(opens && playedFrom ? { plays: true } : {}),
            options: presentationActions,
        },
    };
}

function zoneView(instances, cardCatalog, actions, sourceZone, playable) {
    // Local spectator streams deliberately replace private sideboard cards
    // with null. Preserve the zone count without resolving identities/artwork
    // from the catalog or passing a concealed slot to displayCard.
    const cards = instances.filter(instance => instance && typeof instance === 'object').map(instance => {
        return displayCard(instance, cardCatalog, actions, sourceZone, {}, { playable });
    });
    return {
        actionable: cards.some(card => card.actionState.actionable),
        cards,
        count: instances.length,
        top: instances.at(-1) ? cards.at(-1) ?? null : null,
    };
}

/**
 * The engine's current power/toughness map: the session view's own copy, or
 * the one projected inside the game state (agent observations, replay traces).
 */
function engineCalculatedStats(view) {
    const viewStats = view.calculatedStats;
    if (viewStats && Object.keys(viewStats).length > 0) {
        return viewStats;
    }
    return view.state?.calculatedStats ?? {};
}

function battlefieldView(instances, cardCatalog, actions, calculatedStats = {}, chosenValues = null, playable = null) {
    const cards = instances.map(instance => {
        return displayCard(instance, cardCatalog, actions, '', calculatedStats, { battlefield: true, chosenValues, playable });
    });
    return {
        creatures: cards.filter(card => /\bcreature\b/iu.test(card.typeLine)),
        lands: cards.filter(card => {
            return /\bland\b/iu.test(card.typeLine) && !/\bcreature\b/iu.test(card.typeLine);
        }),
        nonCreaturePermanents: cards.filter(card => {
            return !/\bcreature\b/iu.test(card.typeLine) && !/\bland\b/iu.test(card.typeLine);
        }),
    };
}

function manaPoolView(manaPool = []) {
    return manaPool.reduce((symbols, mana) => {
        const symbol = String(mana?.symbol ?? '').toUpperCase();
        if (symbol) {
            symbols[symbol] = Number(symbols[symbol] ?? 0) + 1;
        }
        return symbols;
    }, {});
}

function stateCardInstance(state, instanceId) {
    for (const player of state.players ?? []) {
        for (const zone of [
            player.library,
            player.hand,
            player.battlefield,
            player.graveyard,
            player.exile,
            player.sideboard,
            player.commandZone,
        ]) {
            const card = (zone ?? []).find(candidate => candidate?.instanceId === instanceId);
            if (card) {
                return card;
            }
        }
    }
    return (state.stack ?? [])
        .map(stackObject => stackObject.card)
        .find(card => card?.instanceId === instanceId) ?? null;
}

/** The mana being shared between types (`manaDistribution`): what is left, of which types, and what is chosen already. */
function manaDistribution(decision) {
    const shared = decision?.options?.[0]?.decisions?.manaDistribution;
    const symbol = /^manaDistribution:(.+)$/u.exec(decision?.choice?.decisionId ?? '')?.[1];
    if (!symbol || !shared) return null;
    return {
        amount: Number(shared.amount ?? 0),
        chosen: [...(shared.chosen ?? [])].map(String),
        symbol,
        types: [...(shared.types ?? [])].map(String),
    };
}

function resolutionCardChoice(state, decision, cardCatalog) {
    const choice = decision?.choice;
    if (
        !CARD_CHOICE_DECISIONS.includes(decision?.kind) ||
        !['cardOrder', 'cardSelection'].includes(choice?.kind)
    ) {
        return null;
    }

    const cardInstanceIds = choice.kind === 'cardOrder'
        ? choice.cardInstanceIds ?? []
        : choice.candidateCardInstanceIds ?? [];
    const isSideboarding = decision.kind === 'sideboarding';
    const sideboardCardInstanceIds = new Set(
        (state.players ?? []).flatMap(player => {
            return (player.sideboard ?? []).map(card => card.instanceId);
        }),
    );
    const cards = cardInstanceIds.flatMap(instanceId => {
        const instance = stateCardInstance(state, instanceId);
        const sourceZone = isSideboarding
            ? sideboardCardInstanceIds.has(instanceId) ? 'sideboard' : 'mainDeck'
            : '';
        return instance
            ? [displayCard(instance, cardCatalog, [], sourceZone)]
            : [];
    });
    const revealedCards = decisionRevealedCards(state, decision, cardInstanceIds, cardCatalog);
    const options = (decision.options ?? []).flatMap(action => {
        const cardInstanceIds = action.decisions?.[choice.decisionId];
        return action.kind === 'chooseResolution' && Array.isArray(cardInstanceIds)
            ? [{
                actionId: action.id,
                cardInstanceIds: [...cardInstanceIds],
            }]
            : [];
    });

    return {
        cards,
        decisionId: choice.decisionId,
        ...(isSideboarding
            ? {
                initialSelectedCardIds: cardInstanceIds.filter(instanceId => {
                    return !sideboardCardInstanceIds.has(instanceId);
                }),
                isSideboarding: true,
            }
            : {}),
        kind: choice.kind,
        maximum: choice.kind === 'cardOrder'
            ? cardInstanceIds.length
            : Number(choice.maximum ?? 0),
        minimum: choice.kind === 'cardOrder'
            ? cardInstanceIds.length
            : Number(choice.minimum ?? 0),
        options,
        ...(revealedCards.length ? { revealedCards } : {}),
        prompt: choice.prompt ?? (
            choice.kind === 'cardOrder'
                ? 'Order the cards for this effect.'
                : 'Choose cards for this effect.'
        ),
        ...(choice.setConstraints?.length ? { setConstraints: choice.setConstraints } : {}),
    };
}

/**
 * The cards the engine shows the chooser while this decision's effect
 * resolves: every `cardVisibility` grant of the chooser made by the
 * decision's source (a searched hand or library). Each card says the zone
 * it was found in, whose zone it is, and whether it can be chosen. The
 * engine alone decides what is visible; this only reads its grants.
 */
export function decisionRevealedCards(state, decision, candidateIds, cardCatalog = {}) {
    const candidates = new Set((candidateIds ?? []).map(String));
    const seen = new Set();
    const cards = [];
    for (const grant of state?.ruleModifiers ?? []) {
        if (
            grant?.kind !== 'cardVisibility' ||
            ![decision?.playerId, decidingPlayerId(decision)].includes(grant.viewerId) ||
            (decision?.sourceCardInstanceId &&
                grant.sourceCardInstanceId !== decision.sourceCardInstanceId)
        ) {
            continue;
        }
        for (const instanceId of grant.cardInstanceIds ?? []) {
            const id = String(instanceId);
            if (seen.has(id)) continue;
            const instance = stateCardInstance(state, id);
            if (!instance) continue;
            seen.add(id);
            cards.push({
                ...displayCard(instance, cardCatalog, [], grant.zone ?? ''),
                knownToViewer: true,
                ownerId: grant.playerId ?? instance.owner ?? null,
                revealedUntil: grant.duration?.kind ?? null,
                selectable: candidates.has(id),
                sourceZone: grant.zone ?? '',
            });
        }
    }
    return cards;
}

function resolutionCardNameChoice(decision) {
    const choice = decision?.choice;
    if (
        !['resolutionChoice', 'replacementChoice'].includes(decision?.kind) ||
        choice?.kind !== 'cardNameSelection'
    ) {
        return null;
    }
    const action = (decision.options ?? []).find(option => option.kind === 'chooseResolution') ??
        decision.options?.[0];
    if (!action) {
        return null;
    }
    return {
        actionId: action.id,
        decisionId: choice.decisionId,
        prompt: choice.prompt ?? 'Choose a card name.',
        suggestions: Array.isArray(choice.suggestions) ? [...choice.suggestions] : [],
    };
}

function resolutionBoardTargetChoice(state, decision) {
    const choice = decision?.choice;
    if (decision?.kind !== 'resolutionChoice' || choice?.kind !== 'optionSelection') {
        return null;
    }

    const targetKey = 'resolutionBoardTarget';
    const playerIds = new Set((state.players ?? []).map(player => player.id));
    const permanentIds = new Set(
        (state.players ?? []).flatMap(player => {
            return (player.battlefield ?? []).map(card => card.instanceId);
        }),
    );
    const stackIds = new Set((state.stack ?? []).map(object => object.id));
    const visualTarget = selected => {
        if (typeof selected !== 'string') return null;
        // Ordinary resolution choices use raw IDs. Copy/retarget choices use
        // typed IDs; preserve the entire suffix because IDs themselves contain colons.
        if (playerIds.has(selected)) return { player: { playerId: selected } };
        if (permanentIds.has(selected)) return { permanent: { instanceId: selected } };
        if (stackIds.has(selected)) return { stackObject: { stackId: selected } };
        const separator = selected.indexOf(':');
        if (separator < 0) return null;
        const kind = selected.slice(0, separator);
        const id = selected.slice(separator + 1);
        if (kind === 'player' && playerIds.has(id)) return { player: { playerId: id } };
        if (kind === 'permanent' && permanentIds.has(id)) return { permanent: { instanceId: id } };
        if (kind === 'stack' && stackIds.has(id)) return { stackObject: { stackId: id } };
        if (kind === 'card' && permanentIds.has(id)) return { card: { instanceId: id } };
        return null;
    };
    const actions = (decision.options ?? []).flatMap(action => {
        const selected = action.decisions?.[choice.decisionId];
        if (action.kind !== 'chooseResolution' || !Array.isArray(selected) || selected.length !== 1) {
            return [];
        }
        const target = visualTarget(selected[0]);
        return target
            ? [{ ...action, targetOrder: [targetKey], targets: { [targetKey]: target } }]
            : [];
    });
    if (actions.length === 0 || actions.length !== (decision.options ?? []).length) {
        return null;
    }
    return {
        actions,
        prompt: choice.prompt ?? 'Choose a player or permanent.',
        targetKey,
    };
}

function resolutionDungeonChoice(state, decision, cardCatalog) {
    const choice = decision?.choice;
    const prompt = String(choice?.prompt ?? '');
    if (
        decision?.kind !== 'resolutionChoice' ||
        choice?.kind !== 'optionSelection' ||
        !/dungeon|room/iu.test(prompt)
    ) {
        return null;
    }
    const gamePieces = (state.gamePieces ?? []).filter(piece => {
        return /(?:^|\W)dungeon(?:\W|$)/iu.test(String(piece?.typeLine ?? ''));
    });
    const position = (state.ruleModifiers ?? []).find(modifier => {
        return modifier?.kind === 'dungeonPosition' &&
            modifier.playerId === decision.playerId;
    });
    const currentDungeon = position
        ? gamePieces.find(piece => piece.id === position.dungeonId) ?? null
        : null;
    const options = (decision.options ?? []).flatMap(action => {
        const selected = action.decisions?.[choice.decisionId];
        if (action.kind !== 'chooseResolution' || !Array.isArray(selected) || selected.length !== 1) {
            return [];
        }
        const value = String(selected[0]);
        const dungeon = currentDungeon ?? gamePieces.find(piece => piece.name === value) ?? null;
        if (!dungeon) {
            return [];
        }
        return [{
            actionId: action.id,
            dungeonId: dungeon.id,
            label: value,
            value,
        }];
    });
    if (options.length === 0 || options.length !== (decision.options ?? []).length) {
        return null;
    }
    const dungeonIds = [...new Set(options.map(option => option.dungeonId))];
    const cards = dungeonIds.flatMap(dungeonId => {
        const dungeon = gamePieces.find(piece => piece.id === dungeonId);
        if (!dungeon) {
            return [];
        }
        return [displayCard({
            controller: decision.playerId,
            definition: dungeon,
            flags: {},
            instanceId: `dungeon:${dungeon.id}`,
            owner: decision.playerId,
            tapped: false,
        }, cardCatalog, [], 'dungeon')];
    });
    return {
        cards,
        currentRoom: position?.room ?? null,
        kind: currentDungeon ? 'room' : 'dungeon',
        options,
        prompt: prompt || (currentDungeon
            ? 'Choose the next Dungeon room.'
            : 'Choose a Dungeon to enter.'),
    };
}

/**
 * Whether players hold priority between the first-strike damage and the
 * regular damage of one combat. The Engine names both damage steps
 * `combatDamage` and logs `attackResolved` after the last damage.
 */
function betweenCombatDamageSteps(state, decisionKind) {
    if (state.step !== 'combatDamage' || decisionKind !== 'priority') {
        return false;
    }
    const last = (state.events ?? []).findLast(event => {
        return event?.kind === 'attackResolved' || event?.kind === 'combatPhaseStarted';
    });
    return last?.kind === 'combatPhaseStarted';
}

function phaseFromEngineStep(step, decisionKind) {
    if (decisionKind === 'mulligan' || decisionKind === 'mulliganBottom') {
        return 'mulligan';
    }
    if (step === 'cleanup') {
        return decisionKind === 'discard' ? 'discard' : 'end';
    }
    return {
        combatDamage: 'combat',
        declareAttackers: 'attack',
        declareBlockers: 'blockers',
        draw: 'draw',
        endStep: 'end',
        postcombatMain: 'secondMain',
        precombatMain: 'main',
        untap: 'untap',
        upkeep: 'upkeep',
    }[step] ?? step;
}

/**
 * The best-of-N score the engine publishes in `matchState`, or null for a
 * single game. The engine owns the count; the table only shows it.
 */
export function gameSessionMatchScore(matchState) {
    const winsNeeded = Number(matchState?.gamesToWin ?? 0);
    if (!Number.isInteger(winsNeeded) || winsNeeded < 2) {
        return null;
    }
    const winsByPlayerKey = Object.fromEntries(
        Object.entries(matchState.winsByPlayerId ?? {}).map(([key, wins]) => [key, Number(wins) || 0]),
    );
    return {
        gameNumber: Number(matchState.gameNumber ?? 1),
        phase: matchState.phase ?? 'game',
        winnerPlayerKey: matchState.winnerPlayerId ?? null,
        winsByPlayerKey,
        winsNeeded,
    };
}

// Between-games sideboard swaps exactly as the host sends them in
// matchState.sideboardChanges: [{ playerId, fromGame, toGame, out: [{ name,
// cardId?, imageUrl?, count }], in: [...] }]. Only card art is filled in from
// the catalog; counts and the cards themselves are never derived here.
export function gameSessionSideboardChanges(matchState, cardCatalog = {}) {
    const entries = Array.isArray(matchState?.sideboardChanges) ? matchState.sideboardChanges : [];
    const cards = list => (Array.isArray(list) ? list : []).flatMap(card => {
        const name = String(card?.name ?? '').trim();
        if (!name) return [];
        const metadata = cardCatalog[card.cardId] ?? cardCatalog[cardPresentationKey(name)] ?? {};
        const count = Number(card.count);
        return [{
            count: Number.isInteger(count) && count > 0 ? count : 1,
            imageUrl: card.imageUrl || card.imageUri || metadata.imageUrl || '',
            name,
        }];
    });
    return entries.flatMap(entry => {
        const fromGame = Number(entry?.fromGame);
        const toGame = Number(entry?.toGame);
        if (!entry?.playerId || !Number.isInteger(fromGame) || !Number.isInteger(toGame)) return [];
        return [{ fromGame, in: cards(entry.in), out: cards(entry.out), playerId: String(entry.playerId), toGame }];
    });
}

/**
 * Whether the viewer sees the top card of a library. A view made for one player
 * marks the card (`knownToViewer`) and hides the others; a local one holds every
 * library, and says whose top card is shown and to whom (`libraryTops`) and which
 * cards a player has looked at.
 */
function seesLibraryTop(view, playerId, card, isViewer) {
    if (!card?.instanceId || card.definition?.id === 'hidden-card' || card.definition?.name === 'Hidden card') return false;
    if (card.flags?.knownToViewer) return true;
    const shownTo = view.libraryTops?.[playerId];
    return shownTo === 'everyone' || (shownTo === 'owner' && isViewer(playerId)) ||
        (view.state?.ruleModifiers ?? []).some(modifier => modifier?.kind === 'knownLibraryCards' &&
            modifier.playerId === playerId && isViewer(modifier.viewerId) &&
            (modifier.cardInstanceIds ?? []).includes(card.instanceId));
}

/**
 * The card a seat opened, for a seat told only its playable cards: the
 * `actions` it offers now, the `choices` already made for it, and the
 * `numbers` still to announce, each with the actions that wait for it, and the
 * `payment` it asks for once an action is chosen (null until then).
 */
function openedCard(playableCards, actions) {
    const opened = playableCards?.opened;
    if (!opened) return null;
    return {
        actions: actions.filter(action => action.cardInstanceId === opened.cardInstanceId),
        cardInstanceId: opened.cardInstanceId,
        choices: opened.choices ?? {},
        numbers: opened.numbers ?? [],
        payment: opened.payment ?? null,
        refusal: playableCards.refusal ?? null,
    };
}

export function projectGameSessionView(view, options = {}) {
    validateSessionView(view);
    const matchScore = gameSessionMatchScore(view.matchState);
    const sideboardChanges = gameSessionSideboardChanges(view.matchState, options.cardCatalog ?? {});
    const match = matchScore && sideboardChanges.length ? { ...matchScore, sideboardChanges } : matchScore;
    const state = view.state ?? {};
    const decision = view.decision ?? null;
    const actions = decision?.options ?? [];
    const castCosts = view.castCosts ?? {};
    // A seat told only its playable cards: the options are the opened one's.
    const playable = view.playableCards
        ? new Map((view.playableCards.cards ?? []).map(card => [card.cardInstanceId, card]))
        : null;
    // A castable card shows the engine's total cost (taxes, reductions).
    const withCastCost = card => {
        const offered = playable?.get(card.id)?.castCost ?? offeredCastCost(card.id, actions, castCosts);
        const castCost = castCostChange(card.manaCost, offered);
        return castCost ? { ...card, castCost } : card;
    };
    // A watched or saved frame lists no options, only the action chosen: that card
    // is played from its zone. One lying face down there is not pointed out.
    const chosen = /^(cast|play)/u.test(view.selectedAction?.kind ?? '') ? view.selectedAction : null;
    const withChosenPlay = instances => card => {
        if (!chosen?.playerId || card.id !== chosen.cardInstanceId) return card;
        if (instances.find(instance => instance?.instanceId === card.id)?.flags?.faceDown) return card;
        return { ...card, actionState: { ...card.actionState, playedBy: chosen.playerId } };
    };
    const cardCatalog = options.cardCatalog ?? {};
    const roles = options.playerRoles ?? [];
    const roleByPlayerId = options.playerRoleById ?? {};
    const roleOf = playerId => {
        const index = (state.players ?? []).findIndex(player => player.id === playerId);
        return roleByPlayerId[playerId] ?? roles[index] ?? 'ai';
    };
    const revealedHandPlayerIds = new Set(
        (state.ruleModifiers ?? [])
            .filter(modifier => {
                return modifier?.kind === 'revealedHand' &&
                    Number(modifier.expiresAfterTurn ?? state.turnNumber) >=
                        Number(state.turnNumber ?? 0);
            })
            .map(modifier => modifier.playerId)
            .filter(Boolean),
    );
    const knownHandCardIdsByPlayer = new Map();
    for (const modifier of state.ruleModifiers ?? []) {
        if (modifier?.kind !== 'knownHandCards' || !modifier.playerId) {
            continue;
        }
        const known = knownHandCardIdsByPlayer.get(modifier.playerId) ?? new Set();
        for (const instanceId of modifier.cardInstanceIds ?? []) {
            if (instanceId) {
                known.add(String(instanceId));
            }
        }
        knownHandCardIdsByPlayer.set(modifier.playerId, known);
    }
    const linkedExileSourceByCardId = new Map(
        (state.ruleModifiers ?? []).flatMap(modifier => {
            if (
                !['exiledWith', 'exiledWithSource'].includes(modifier?.kind) ||
                !modifier.cardInstanceId ||
                !modifier.sourceCardInstanceId
            ) {
                return [];
            }
            return [[modifier.cardInstanceId, modifier.sourceCardInstanceId]];
        }),
    );
    const players = (state.players ?? []).map(player => {
        // Whoever makes a player's decisions sees that player's hand, and nobody else does.
        const controllerKey = controllingPlayerId(state, player.id);
        const controlledByViewer = controllerKey !== null && roleOf(controllerKey) === 'human';
        const hand = (player.hand ?? []).map(instance => {
            return {
                ...withCastCost(displayCard(instance, cardCatalog, actions, 'hand', {}, { playable })),
                knownToViewer: Boolean(instance.flags?.knownToViewer) ||
                    revealedHandPlayerIds.has(player.id) ||
                    controlledByViewer ||
                    knownHandCardIdsByPlayer.get(player.id)?.has(instance.instanceId) === true,
            };
        });
        const exile = zoneView(player.exile ?? [], cardCatalog, actions, 'exile', playable);
        exile.cards = exile.cards.map(card => {
            const linkedTo = linkedExileSourceByCardId.get(card.id);
            return linkedTo
                ? {
                    ...card,
                    state: {
                        ...card.state,
                        linkedExileSourceId: linkedTo,
                    },
                }
                : card;
        });
        exile.cards = exile.cards.map(withChosenPlay(player.exile ?? []));
        exile.top = exile.cards.at(-1) ?? null;
        const graveyard = zoneView(player.graveyard ?? [], cardCatalog, actions, 'graveyard', playable);
        graveyard.cards = graveyard.cards.map(withChosenPlay(player.graveyard ?? []));
        graveyard.top = graveyard.cards.at(-1) ?? null;
        const libraryTopInstance = (player.library ?? []).at(-1) ?? null;
        const libraryTop = seesLibraryTop(view, player.id, libraryTopInstance, playerId => (
            roleOf(playerId) === 'human' || (playerId === player.id && controlledByViewer)
        ))
            ? withCastCost({
                ...displayCard(libraryTopInstance, cardCatalog, actions, 'library', {}, { playable }),
                knownToViewer: true,
            })
            : null;
        const commandZone = zoneView(
            player.commandZone ?? [],
            cardCatalog,
            actions,
            'commandZone',
            playable,
        );
        commandZone.cards = commandZone.cards.map(withCastCost);
        const permissionCards = [...graveyard.cards, ...exile.cards, libraryTop].filter(card => {
            return card?.actionState.actionable;
        });
        return {
            controllerKey,
            hasLost: Boolean(player.hasLost),
            key: player.id,
            life: Number(player.life ?? 0),
            markers: pixiPlayerMarkers(state.ruleModifiers, player.id),
            matchWins: match?.winsByPlayerKey[player.id] ?? 0,
            commanderDamage: (player.commanderDamage ?? []).map(damage => ({
                amount: Number(damage.amount ?? 0),
                commanderId: damage.commanderId,
                commanderName: damage.commanderName,
                controllerId: damage.controllerId,
                ownerId: damage.ownerId,
            })),
            name: player.name,
            role: roleOf(player.id),
            storm: pixiPlayerStorm(state, player, new Set(hand.filter(card => card.knownToViewer).map(card => card.id))),
            zones: {
                battlefield: battlefieldView(
                    player.battlefield ?? [],
                    cardCatalog,
                    actions,
                    engineCalculatedStats(view),
                    view.chosenValues,
                    playable,
                ),
                commandZone,
                exile,
                graveyard,
                hand,
                handCount: hand.length,
                handRevealed: revealedHandPlayerIds.has(player.id),
                landPlaysAvailable: Number(player.landPlaysRemaining ?? 0),
                libraryCount: player.library?.length ?? 0,
                libraryTop,
                manaPool: manaPoolView(player.manaPool),
                manaSources: pixiManaSources(player.battlefield, engineCalculatedStats(view)),
                maxHandSize: Number(player.maxHandSize ?? 7),
                playableHand: [...commandZone.cards, ...hand, ...permissionCards],
                sideboard: zoneView(player.sideboard ?? [], cardCatalog, actions, 'sideboard', playable),
            },
        };
    });
    const activePlayer = players[state.activePlayer] ?? null;
    const decisionPlayer = decision
        ? players.find(player => player.key === decision.playerId) ?? null
        : null;
    // The same player, unless another one controls them.
    const decidingPlayer = decision
        ? players.find(player => player.key === decidingPlayerId(decision)) ?? null
        : null;
    const stepPlayer = ['mulligan', 'mulliganBottom'].includes(decision?.kind)
        ? decisionPlayer
        : activePlayer;
    const priorityPlayer = Number.isInteger(state.priorityPlayer)
        ? players[state.priorityPlayer] ?? null
        : null;
    const stack = (state.stack ?? []).map(item => {
        const card = displayCard(item.card, cardCatalog, []);
        return {
            card,
            controllerKey: item.controller,
            id: item.id,
            label: item.abilityKind
                ? `${item.card?.definition?.name ?? 'Ability'} - ${item.abilityKind}`
                : item.card?.definition?.name ?? 'Spell',
            rulesText: abilityRulesText(item, item.card?.definition, card.oracleText),
            // In the order chosen: cards, players or other stack objects, by id.
            targets: pixiTargetRefs(item.targets),
            type: item.abilityKind ?? 'spell',
        };
    });
    const phase = betweenCombatDamageSteps(state, decision?.kind)
        ? 'firstStrikeDamage'
        : phaseFromEngineStep(state.step, decision?.kind);
    const resolutionChoice = resolutionCardChoice(state, decision, cardCatalog);
    const resolutionTargetChoice = resolutionBoardTargetChoice(state, decision);
    const dungeonChoice = resolutionDungeonChoice(state, decision, cardCatalog);
    const cardNameChoice = resolutionCardNameChoice(decision);
    const sharedMana = manaDistribution(decision);
    const numberChoice = decision?.choice?.kind === 'numberSelection'
        ? {
            decisionId: decision.choice.decisionId,
            maximum: Number(decision.choice.maximum),
            minimum: Number(decision.choice.minimum),
            prompt: decision.choice.prompt ?? 'Choose a number.',
            ...(sharedMana ? { manaDistribution: sharedMana } : {}),
        }
        : null;
    const decisionSourceInstance = decision?.sourceCard ??
        stateCardInstance(state, decision?.sourceCardInstanceId);
    const decisionSourceCard = decisionSourceInstance
        ? displayCard(decisionSourceInstance, cardCatalog, [])
        : null;
    const hasStructuredResolutionChoice = Boolean(
        resolutionChoice || resolutionTargetChoice || dungeonChoice || cardNameChoice || numberChoice,
    );
    const hasAbstractResolutionChoice = decision?.kind === 'resolutionChoice' &&
        !hasStructuredResolutionChoice;
    const gameNotes = (state.ruleModifiers ?? []).flatMap(modifier => {
        if (modifier?.kind !== 'observedCardsNote') {
            return [];
        }
        const observedPlayer = players.find(player => player.key === modifier.playerId);
        return [{
            orderKnown: Boolean(modifier.orderKnown),
            playerId: modifier.playerId,
            playerName: observedPlayer?.name ?? modifier.playerId ?? 'Player',
            sourceName: modifier.sourceName ?? 'Search effect',
            turnNumber: Number(modifier.turnNumber ?? 0),
            zones: (modifier.zones ?? []).map(zone => ({
                cards: (zone.cards ?? []).map(card => ({
                    count: Number(card.count ?? 0),
                    name: card.name ?? 'Unknown card',
                })),
                zone: zone.zone,
            })),
        }];
    });

    return {
        actions,
        cardNameChoice,
        combat: state.combat ?? { attackers: [], blockers: [] },
        decidingPlayer,
        decision,
        decisionPlayer,
        decisionSourceCard,
        dungeonChoice,
        gameNotes,
        match,
        directActions: actions.filter(action => {
            return hasAbstractResolutionChoice ||
                decision?.kind === 'replacementChoice' ||
                !gameSessionActionCardId(action);
        }),
        numberChoice,
        opened: openedCard(view.playableCards, actions),
        passAction: actions.find(action => action.kind === 'passPriority') ?? null,
        players,
        priorityPlayer,
        resolutionCardChoice: resolutionChoice,
        resolutionTargetChoice,
        stack,
        state,
        step: stepPlayer
            ? {
                actionContext: {
                    availableMana: null,
                },
                phase,
                playerKey: stepPlayer.key,
                playerName: stepPlayer.name,
                players,
                turn: Number(state.turnNumber ?? 1),
            }
            : null,
    };
}
