// Group identical permanents and stack objects, MTG Arena style.
//
// Pure functions: scene cards in, groups out. A group is drawn as one view
// (its `top` card) with a "×N" badge. Anything the player may need to pick
// individually is never merged, so clicks and choices keep working:
// - target/selection candidates (`targetable`, `selectionOrder`),
// - cards linked to other views (attachments, their hosts, linked exile,
//   combat arrows), commanders,
// - creatures while attackers/blockers are being declared (`expandCreatures`).
// Cards with different legal actions or visible state get different keys.

export const MAX_GROUP_GHOSTS = 2;

// Phases in which attackers/blockers are chosen one by one.
export const COMBAT_DECLARATION_PHASES = Object.freeze([
    'attack',
    'beginningOfCombat',
    'blockers',
    'combat',
    'declareAttackers',
    'declareBlockers',
]);

function stableStringify(value) {
    if (Array.isArray(value)) {
        return `[${value.map(stableStringify).join(',')}]`;
    }
    if (value && typeof value === 'object') {
        return `{${Object.keys(value).sort().map(key => {
            return `${JSON.stringify(key)}:${stableStringify(value[key])}`;
        }).join(',')}}`;
    }
    return JSON.stringify(value ?? null);
}

// Free-form annotations the host may attach (chosen colour/type/name, notes).
const annotationKeyPattern = /^(chosen|annotation|note|label|marker)/iu;

function annotations(card) {
    const result = {};
    for (const source of [card, card.raw ?? {}]) {
        for (const [key, value] of Object.entries(source)) {
            if (annotationKeyPattern.test(key)) {
                result[key] = value;
            }
        }
    }
    return result;
}

function actionLabels(card) {
    const raw = card.raw ?? {};
    const actionState = card.actionState ?? raw.actionState ?? {};
    return (actionState.actions ?? []).map(String);
}

// Identity + visible state + legal interaction of one battlefield permanent.
export function battlefieldGroupKey(card) {
    const raw = card.raw ?? {};
    const state = { ...(raw.state ?? {}), ...(card.state ?? {}) };
    return stableStringify([
        raw.definitionId ?? card.definitionId ?? null,
        card.name ?? raw.name ?? '',
        card.kind ?? '',
        card.imageUrl ?? raw.imageUrl ?? '',
        raw.typeLine ?? card.typeLine ?? '',
        Boolean(raw.isToken ?? card.isToken),
        Boolean(card.faceDown),
        Boolean(card.knownToViewer ?? raw.knownToViewer),
        Boolean(card.tapped ?? state.tapped),
        card.counters ?? state.counters ?? raw.counters ?? {},
        card.currentPower ?? raw.currentPower ?? card.power ?? raw.power ?? null,
        card.currentToughness ?? raw.currentToughness ?? card.toughness ?? raw.toughness ?? null,
        state,
        annotations(card),
        Boolean(card.actionable),
        actionLabels(card),
    ]);
}

function mustStaySingle(card, linkedIds, expandCreatures) {
    return Boolean(
        card.targetable ||
        Number(card.selectionOrder ?? 0) > 0 ||
        card.commander ||
        card.attachedTo ||
        card.linkedTo ||
        linkedIds.has(card.id) ||
        (expandCreatures && card.kind === 'creature'),
    );
}

/**
 * @param {object[]} cards one player's battlefield, in scene order
 * @param {{ combat?: object[], expandCreatures?: boolean }} [options]
 * @returns {{ key: string, cards: object[], top: object, count: number }[]}
 *   groups in order of first appearance; `top` is the instance a click acts on.
 */
export function groupBattlefieldCards(cards = [], options = {}) {
    const linkedIds = new Set();
    for (const card of cards) {
        if (card.attachedTo) linkedIds.add(card.attachedTo);
    }
    for (const link of options.combat ?? []) {
        if (link.sourceCardId) linkedIds.add(link.sourceCardId);
        if (link.targetCardId) linkedIds.add(link.targetCardId);
    }
    const groups = [];
    const byKey = new Map();
    for (const card of cards) {
        if (mustStaySingle(card, linkedIds, options.expandCreatures)) {
            groups.push({ key: `single:${card.id}`, cards: [card] });
            continue;
        }
        const key = battlefieldGroupKey(card);
        const group = byKey.get(key);
        if (group) {
            group.cards.push(card);
        } else {
            const created = { key, cards: [card] };
            byKey.set(key, created);
            groups.push(created);
        }
    }
    return groups.map(group => ({
        ...group,
        count: group.cards.length,
        top: group.cards[0],
    }));
}

export function stackGroupKey(item) {
    const card = item.card ?? {};
    return stableStringify([
        item.name ?? '',
        item.type ?? '',
        item.imageUrl ?? '',
        item.detail ?? '',
        item.sourceId ?? card.definitionId ?? card.name ?? null,
        item.targets ?? null,
        // Two players' copies of a spell are two objects, never one ×2.
        item.controllerId ?? item.controllerKey ?? item.raw?.controllerKey ?? item.raw?.controller ?? null,
    ]);
}

/**
 * Collapse consecutive identical stack objects. The representative is the
 * last (topmost) item of each run, so a click resolves the right object.
 * @returns {object[]} stack items with an added `count` and `groupedIds`
 */
export function groupStackItems(items = []) {
    const runs = [];
    for (const item of items) {
        const key = item.targetable ? null : stackGroupKey(item);
        const run = runs.at(-1);
        if (key !== null && run?.key === key) {
            run.items.push(item);
        } else {
            runs.push({ key, items: [item] });
        }
    }
    return runs.map(run => ({
        ...run.items.at(-1),
        count: run.items.length,
        groupedIds: run.items.map(item => item.id),
    }));
}
