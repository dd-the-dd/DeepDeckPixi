/**
 * Player markers: the game pieces a player keeps beside their board to follow a
 * rules state. The dungeon they are in (and the room), the initiative, the
 * monarch, the city's blessing and the Ring. They are read from the
 * engine's rule modifiers and drawn as cards; they are not permanents, so they
 * stay out of the player's `battlefield`.
 */

const image = (side, id) => `https://cards.scryfall.io/normal/${side}/${id[0]}/${id[1]}/${id}.jpg`;

// A room's outline on its card, in fractions of the card: x0, y0, x1, y1.
const room = (x0, y0, x1, y1) => Object.freeze([x0 / 488, y0 / 680, x1 / 488, y1 / 680]);

/** The dungeons, by the slug that ends the engine's id (`builtin-dungeon:undercity`). */
export const PIXI_DUNGEONS = Object.freeze({
    undercity: {
        name: 'Undercity',
        imageUrl: image('front', '2c65185b-6cf0-451d-985e-56aa45d9a57d'),
        rooms: {
            'Secret Entrance': room(40, 133, 452, 207),
            Forge: room(40, 214, 245, 284),
            'Lost Well': room(248, 214, 452, 284),
            'Trap!': room(40, 291, 192, 389),
            Arena: room(197, 291, 297, 389),
            Stash: room(302, 291, 452, 389),
            Archives: room(40, 396, 245, 492),
            Catacombs: room(248, 396, 452, 492),
            'Throne of the Dead Three': room(40, 499, 452, 625),
        },
    },
    'tomb-of-annihilation': {
        name: 'Tomb of Annihilation',
        imageUrl: image('front', 'cd019600-9c91-4a23-a337-c50237aa2950'),
        rooms: {
            'Trapped Entry': room(38, 96, 450, 199),
            'Veils of Fear': room(38, 206, 240, 330),
            Oubliette: room(245, 206, 450, 462),
            'Sandfall Cell': room(38, 337, 240, 462),
            'Cradle of the Death God': room(38, 469, 450, 592),
        },
    },
    'lost-mine-of-phandelver': {
        name: 'Lost Mine of Phandelver',
        imageUrl: image('front', '1a9f4382-38fc-4fc7-b177-dc6e643738c2'),
        rooms: {
            'Cave Entrance': room(38, 102, 450, 199),
            'Goblin Lair': room(38, 206, 243, 330),
            'Mine Tunnels': room(247, 206, 450, 330),
            Storeroom: room(38, 337, 165, 489),
            'Dark Pool': room(169, 337, 322, 489),
            'Fungi Cavern': room(326, 337, 450, 489),
            'Temple of Dumathoin': room(38, 496, 450, 592),
        },
    },
    'dungeon-of-the-mad-mage': {
        name: 'Dungeon of the Mad Mage',
        imageUrl: image('front', '0202cf00-cbdd-499f-809d-cb0b8c085550'),
        rooms: {
            'Yawning Portal': room(38, 98, 450, 146),
            'Dungeon Level': room(38, 153, 450, 200),
            'Goblin Bazaar': room(38, 207, 236, 303),
            'Twisted Caverns': room(247, 207, 450, 303),
            'Lost Level': room(38, 311, 450, 357),
            'Runestone Caverns': room(38, 364, 240, 462),
            "Muiral's Graveyard": room(246, 364, 450, 462),
            'Deep Mines': room(38, 469, 450, 512),
            "Mad Wizard's Lair": room(38, 520, 450, 592),
        },
    },
});

const DESIGNATIONS = Object.freeze({
    initiative: { name: 'The Initiative', imageUrl: image('back', '2c65185b-6cf0-451d-985e-56aa45d9a57d') },
    monarch: { name: 'The Monarch', imageUrl: image('front', '11608fa5-2c53-4008-ad82-555380f5e6f1') },
    cityBlessing: { name: "City's Blessing", imageUrl: image('front', '0f6a6dc8-1c3c-45d2-be4f-bfab58a5a66f') },
    ringEmblem: { name: 'The Ring', imageUrl: image('front', '7215460e-8c06-47d0-94e5-d1832d0218af') },
});

/** The rule modifiers markers are read from: a host that trims its frames keeps these. */
export const PIXI_MARKER_MODIFIERS = Object.freeze(['dungeonPosition', ...Object.keys(DESIGNATIONS)]);

function markerNote(modifier) {
    if (modifier.kind === 'dungeonPosition') return String(modifier.room ?? '');
    return modifier.kind === 'ringEmblem' && Number(modifier.level) > 0 ? String(modifier.level) : '';
}

/**
 * The markers of one player, as scene cards. `marker.note` is the text to show on
 * the card (the room, the Ring's level) and `marker.area` the current
 * room's outline, null for a dungeon or a room this table does not know.
 */
export function pixiPlayerMarkers(ruleModifiers, playerId) {
    return (Array.isArray(ruleModifiers) ? ruleModifiers : []).flatMap(modifier => {
        if (!modifier || modifier.playerId !== playerId || !PIXI_MARKER_MODIFIERS.includes(modifier.kind)) return [];
        const slug = String(modifier.dungeonId ?? '').split(':').at(-1);
        const dungeon = modifier.kind === 'dungeonPosition';
        const piece = dungeon ? PIXI_DUNGEONS[slug] ?? { name: 'Dungeon', imageUrl: '' } : DESIGNATIONS[modifier.kind];
        const note = markerNote(modifier);
        return [{
            id: `marker:${playerId}:${modifier.kind}`,
            imageUrl: piece.imageUrl,
            kind: 'other',
            marker: { area: piece.rooms?.[note] ?? null, note },
            name: note ? `${piece.name} · ${note}` : piece.name,
            typeLine: dungeon ? 'Dungeon' : 'Marker',
        }];
    });
}
