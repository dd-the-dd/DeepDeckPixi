/**
 * A static table shown when no host scene is given, and the fixture of the
 * demo page (demo/index.html). The cards are the ones of the approved
 * mockup (docs/design/table-b-mockup.html); every value is fixed sample data,
 * never computed.
 */

const IMAGES = {
    adeline: '1/8/18092f68-b96e-4084-9eba-b240d2195d81',
    bauble: '8/a/8a720448-017f-4f4a-9501-678245eaed17',
    bolt: 'd/5/d573ef03-4730-45aa-93dd-e45ac1dbaf4a',
    consider: 'a/2/a211d505-4d40-4914-a9da-220770d6ddbc',
    construct: 'c/5/c5eafa38-5333-4ef2-9661-08074c580a32',
    drc: '4/c/4ced112a-e775-4f97-97b3-74877e9dce12',
    esper: 'e/6/e61ae0e2-8170-453e-93dd-f8ee82290677',
    foothills: 'c/d/cdad38f7-9dfa-4f1b-9fac-41ab2b253f53',
    forest: '6/f/6f1c8cb0-38eb-408b-94e8-16db83999b3b',
    goyf: 'b/6/b6876d9e-0908-43ac-8542-09c7aa02b5ba',
    human: '7/8/78fa0a70-986a-4f92-99c6-0d325dad7d08',
    island: '9/0/90a57c0e-fa61-45ef-955d-d296403967d5',
    mountain: 'e/a/eace2c85-976c-425e-9800-5a6ccbd91b56',
    plains: 'b/1/b1623d57-4729-4796-b3f7-f1837a05c6ed',
    plating: '9/0/90ea95d0-9f95-462b-a080-22a5da7b2e97',
    ponder: 'b/a/ba6b6fc5-5077-4812-b8e9-906783dbaf67',
    ragavan: 'c/0/c058155b-0fe3-4e80-9f0a-6db221d00edd',
    saga: '1/c/1cf96437-0943-40f9-b175-31a1504028ba',
    solitude: 'b/6/b648cc94-7880-456b-82ea-859746d52397',
    thalia: '8/2/824423ff-6441-4be6-b754-810adf9ca6a2',
};

const CARDS = {
    adeline: ['Adeline, Resplendent Cathar', 'Legendary Creature — Human Knight', 'creature'],
    bauble: ['Mishra’s Bauble', 'Artifact', 'hand'],
    bolt: ['Lightning Bolt', 'Instant', 'hand'],
    consider: ['Consider', 'Instant', 'hand'],
    construct: ['Urza’s Saga Construct', 'Token Artifact Creature — Construct', 'creature'],
    drc: ['Dragon’s Rage Channeler', 'Creature — Human Shaman', 'creature'],
    esper: ['Esper Sentinel', 'Artifact Creature — Human Soldier', 'creature'],
    foothills: ['Wooded Foothills', 'Land', 'land'],
    forest: ['Forest', 'Basic Land — Forest', 'land'],
    goyf: ['Tarmogoyf', 'Creature — Lhurgoyf', 'creature'],
    human: ['Human', 'Token Creature — Human', 'creature'],
    island: ['Island', 'Basic Land — Island', 'land'],
    mountain: ['Mountain', 'Basic Land — Mountain', 'land'],
    plains: ['Plains', 'Basic Land — Plains', 'land'],
    plating: ['Cranial Plating', 'Artifact — Equipment', 'other'],
    ponder: ['Ponder', 'Sorcery', 'hand'],
    ragavan: ['Ragavan, Nimble Pilferer', 'Legendary Creature — Monkey Pirate', 'creature'],
    saga: ['Urza’s Saga', 'Enchantment Land — Urza’s Saga', 'land'],
    solitude: ['Solitude', 'Creature — Elemental Incarnation', 'creature'],
    thalia: ['Thalia, Guardian of Thraben', 'Legendary Creature — Human Soldier', 'creature'],
};

export function pixiDemoImageUrl(key, size = 'normal') {
    return `https://cards.scryfall.io/${size}/front/${IMAGES[key]}.jpg`;
}

let serial = 0;

function card(key, overrides = {}) {
    const [name, typeLine, kind] = CARDS[key];
    serial += 1;
    const id = `${key}-${serial}`;
    const token = /\bToken\b/u.test(typeLine);
    return {
        counters: {},
        id,
        imageUrl: pixiDemoImageUrl(key),
        kind: kind === 'hand' ? 'hand' : kind,
        name,
        raw: { id, imageUrl: pixiDemoImageUrl(key), isToken: token, name, typeLine },
        typeLine,
        ...overrides,
    };
}

// A card the sample engine lets the local player cast from its zone.
function castable(key, label) {
    const value = card(key, { actionable: true });
    return { ...value, raw: { ...value.raw, actionState: { actionable: true, options: [{ kind: 'castSpell', label }] } } };
}

function many(key, count, overrides = {}) {
    return Array.from({ length: count }, () => card(key, overrides));
}

function zone(id, cards, count = cards.length) {
    return { cards, count, id };
}

function backs(count) {
    return Array.from({ length: count }, (_, index) => ({
        faceDown: true,
        id: `back-${(serial += 1)}-${index}`,
        imageUrl: '',
        kind: 'hand',
        name: 'Hidden card',
        raw: { typeLine: 'Card' },
        typeLine: 'Card',
    }));
}

function stats(power, toughness, keywords = [], grantedKeywords = []) {
    return { raw: { currentPower: power, currentToughness: toughness, grantedKeywords, keywords } };
}

// Effective keywords as the engine sends them, and the granted ones.
function withStats(value, power, toughness, keywords = [], grantedKeywords = []) {
    return { ...value, raw: { ...value.raw, ...stats(power, toughness, keywords, grantedKeywords).raw } };
}

/**
 * A two-, three- or four-player table in the declare-attackers step, like the
 * mockup. `viewMode: 'spectator'` gives the broadcast sample: both hands
 * known, deck lines and a sample win probability.
 */
export function pixiDemoScene({ players = 2, viewMode = 'player' } = {}) {
    const spectator = viewMode === 'spectator';
    serial = 0;
    const drc = withStats(card('drc'), 3, 3, ['flying'], ['flying']);
    const construct = withStats(card('construct', { counters: { '+1/+1': 1 } }), 5, 5,
        ['firstStrike', 'haste', 'lifelink', 'trample', 'vigilance'], ['haste']);
    const me = {
        active: true,
        avatarUrl: pixiDemoImageUrl('drc', 'art_crop'),
        battlefield: [
            drc,
            construct,
            // Cast this turn: Tarmogoyf shows summoning sickness; Ragavan's haste lets it attack.
            withStats(card('goyf', { state: { summoningSick: true } }), 4, 5),
            withStats(card('ragavan', { state: { summoningSick: true } }), 2, 1, ['haste']),
            ...many('mountain', 2),
            card('mountain', { tapped: true }),
            ...many('forest', 2),
            card('saga', { counters: { lore: 2 }, id: 'saga-demo' }),
            card('plating'),
        ],
        handCount: 7,
        hand: [
            card('bolt', { actionable: true }),
            card('ponder', { actionable: true }),
            card('foothills'),
            card('consider', { actionable: true }),
            card('bauble', { actionable: true }),
            card('bolt', { actionable: true }),
            card('saga'),
        ],
        id: 'me',
        life: 20,
        local: true,
        mana: [{ amount: 1, symbol: 'R' }, { amount: 1, symbol: 'G' }, { amount: 2, symbol: 'C' }],
        matchWins: 1,
        name: spectator ? 'Alpha' : 'Toi',
        subtitle: 'Izzet Prowess · ELO 1840',
        zones: [
            zone('library', [], 38),
            zone('graveyard', [
                ...['bauble', 'bolt', 'foothills', 'ragavan'].map(key => card(key)),
                castable('ponder', 'Flashback'),
            ]),
            zone('exile', [castable('bolt', 'Cast from exile'), card('ponder', { linkedTo: 'saga-demo' })]),
        ],
    };
    const mathilde = {
        avatarUrl: pixiDemoImageUrl('thalia', 'art_crop'),
        battlefield: [
            ...many('plains', 4),
            withStats(card('esper'), 0, 3),
            withStats(card('thalia'), 3, 1, ['firstStrike']),
            withStats(card('adeline', { tapped: true }), 3, 4, ['vigilance']),
            ...many('human', 2).map(value => withStats(value, 1, 1)),
        ],
        hand: spectator
            ? ['bolt', 'solitude', 'thalia', 'plains'].map(key => card(key, { knownToViewer: true }))
            : backs(4),
        handCount: 4,
        id: 'mathilde',
        life: 18,
        local: false,
        matchWins: 1,
        name: spectator ? 'Bêta' : 'Mathilde',
        priority: true,
        subtitle: 'Boros Humains · ELO 1795',
        zones: [
            zone('library', [], 41),
            zone('graveyard', [card('thalia'), card('human'), card('plains')]),
            zone('exile', []),
        ],
    };
    const opponents = [mathilde];
    // Spectators see every hand face up.
    const known = keys => keys.map(key => card(key, { knownToViewer: true }));
    if (players >= 3) {
        opponents.push({
            avatarUrl: pixiDemoImageUrl('solitude', 'art_crop'),
            battlefield: [...many('island', 5), withStats(card('esper'), 0, 3), withStats(card('solitude'), 3, 2, ['lifelink'])],
            hand: spectator ? known(['ponder', 'consider', 'island', 'solitude', 'bolt', 'ponder']) : backs(6),
            handCount: 6,
            id: 'jules',
            life: 24,
            local: false,
            name: 'Jules',
            zones: [zone('library', [], 44), zone('graveyard', [card('island')]), zone('exile', [card('solitude')])],
        });
    }
    if (players >= 4) {
        opponents.push({
            avatarUrl: pixiDemoImageUrl('goyf', 'art_crop'),
            battlefield: [...many('forest', 4), card('foothills'), withStats(card('goyf'), 4, 5, ['trample'])],
            hand: spectator ? known(['goyf', 'forest']) : backs(2),
            handCount: 2,
            id: 'ines',
            life: 11,
            local: false,
            name: 'Inès',
            zones: [
                zone('library', [], 30),
                zone('graveyard', ['goyf', 'forest', 'bolt', 'ponder', 'consider', 'bauble', 'saga', 'plating', 'foothills']
                    .map(key => card(key))),
                zone('exile', []),
            ],
        });
    }
    return {
        combat: [drc, construct].map(attacker => ({
            key: `attack:${attacker.id}:mathilde`,
            kind: 'attack',
            sourceCardId: attacker.id,
            targetCardId: '',
            targetPlayerId: 'mathilde',
        })),
        controls: {
            canPassPriority: true,
            canPassTurn: true,
            showPassPriority: true,
            showPassTurn: true,
        },
        ...(spectator ? { evaluation: 0.54, viewMode: 'spectator' } : {}),
        log: [
            { id: 'l1', text: `${spectator ? 'Alpha lance' : 'Toi lances'} Mishra’s Bauble`, turn: 5 },
            { id: 'l2', text: `${spectator ? 'Alpha surveille' : 'Toi surveilles'} 1 — au cimetière`, turn: 5 },
            { id: 'l3', text: 'Delirium : Dragon’s Rage Channeler devient 3/3, vol', turn: 5 },
            { id: 'l4', text: `${spectator ? 'Bêta' : 'Mathilde'} lance Swords to Plowshares`, turn: 5 },
        ],
        match: { gameNumber: 2, winsNeeded: 2 },
        phase: 'attack',
        players: [opponents[0], me, ...opponents.slice(1)],
        stack: [{
            card: drc,
            controllerId: 'me',
            detail: 'Surveiller 1',
            id: 'stack-1',
            imageUrl: drc.imageUrl,
            name: 'Dragon’s Rage Channeler',
            type: 'TRIGGER',
        }, (() => {
            // The opponent's answer on top: the stack shows whose object each one is.
            const bolt = card('bolt');
            return { card: bolt, controllerId: 'mathilde', detail: '3 blessures à Dragon’s Rage Channeler', id: 'stack-2', imageUrl: bolt.imageUrl, name: 'Lightning Bolt', type: 'INSTANT' };
        })()],
        status: 'Déclarer les attaquants — 2 attaquants choisis',
        turn: { number: 5, playerName: spectator ? 'Alpha' : 'Toi' },
    };
}
