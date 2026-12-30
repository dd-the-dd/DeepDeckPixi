/**
 * A card with two faces that can each be played (a split or a modal card): the
 * front one is the card itself, the others are its `faces`. A face played
 * lends the card its name, its type, its cost and its rules while it is on the
 * stack or the battlefield; anywhere else the card is its front face again.
 */
const FACE_KEYS = Object.freeze([
    'name', 'typeLine', 'imageUrl', 'power', 'toughness', 'loyalty', 'abilities', 'mana', 'grants', 'manaCost', 'manaValue', 'costChanges', 'showsLibraryTop', 'colors', 'linkedMana',
    'everyType', 'oracleText', 'entersTapped',
]);
export const PIXI_SANDBOX_MAX_FACES = 3;

const only = card => Object.fromEntries(FACE_KEYS.map(key => [key, card[key] ?? null]));

/** The card with its face `index` up; the same card when it has no such face. */
export function pixiSandboxFaceUp(card, index) {
    const face = card?.faces?.[index];
    if (!face) return card;
    const front = card.front ?? only(card);
    return { ...card, ...only(face), imageUrl: face.imageUrl || front.imageUrl, front };
}

/** The card with its front face up again. */
export function pixiSandboxFrontUp(card) {
    if (!card?.front) return card;
    const { front, ...rest } = card;
    return { ...rest, ...front };
}
