/**
 * Artwork that reaches the host after a frame was made. A live broadcast shows
 * buffered frames: those built before the host knew the card images would keep
 * empty frames for as long as they play, while the newest frame has them.
 */

function visitCards(scene, visit) {
    for (const player of scene?.players ?? []) {
        for (const zone of Object.values(player ?? {})) {
            if (Array.isArray(zone)) zone.forEach(visit);
        }
    }
    for (const item of scene?.stack ?? []) {
        visit(item);
        visit(item?.card);
    }
}

// The type line tells the two faces of a double-faced card apart.
const cardKey = card => `${card.name}|${card.typeLine ?? ''}`;
const isCard = card => Boolean(card && typeof card === 'object' && card.name);

/** Remembers the image of every card the scenes show, by object and by card. */
export function createArtworkMemory() {
    const images = new Map();
    const seen = new WeakSet();

    function learn(scene) {
        if (!scene || seen.has(scene)) return;
        seen.add(scene);
        visitCards(scene, (card) => {
            if (!isCard(card) || !card.imageUrl) return;
            images.set(`${card.id}|${cardKey(card)}`, card.imageUrl);
            if (!images.has(cardKey(card))) images.set(cardKey(card), card.imageUrl);
        });
    }

    function filled(card) {
        if (!isCard(card)) return card;
        let next = card;
        if (!card.imageUrl) {
            const imageUrl = images.get(`${card.id}|${cardKey(card)}`) ?? images.get(cardKey(card));
            if (imageUrl) next = { ...card, imageUrl };
        }
        const inner = isCard(card.card) ? filled(card.card) : card.card;
        return inner === card.card ? next : { ...next, card: inner };
    }

    function filledList(list) {
        let changed = false;
        const next = list.map((card) => {
            const value = filled(card);
            if (value !== card) changed = true;
            return value;
        });
        return changed ? next : list;
    }

    /** The scene with its missing images filled in; the same object when none was. */
    function complete(scene) {
        if (!scene) return scene;
        let changed = false;
        const players = (scene.players ?? []).map((player) => {
            let next = player;
            for (const [zone, cards] of Object.entries(player ?? {})) {
                if (!Array.isArray(cards)) continue;
                const list = filledList(cards);
                if (list !== cards) next = { ...next, [zone]: list };
            }
            if (next !== player) changed = true;
            return next;
        });
        const stack = Array.isArray(scene.stack) ? filledList(scene.stack) : scene.stack;
        return changed || stack !== scene.stack ? { ...scene, players, stack } : scene;
    }

    return { complete, learn };
}
