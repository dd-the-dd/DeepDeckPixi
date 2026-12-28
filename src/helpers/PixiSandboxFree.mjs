/**
 * The free area of a playtest: everything outside the battlefield. A card
 * dropped there is set aside from the game, exactly where it was dropped. Its
 * place is kept in fractions of the table, so a resize keeps it in view.
 */
export const PIXI_SANDBOX_FREE = 'free';

/** A place on the table from what a host or a drop gives (`{ x, y }`, 0 to 1), or null. */
export function pixiSandboxPlace(point) {
    const { x, y } = point ?? {};
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const inside = value => Math.max(0, Math.min(1, value));
    return { x: inside(x), y: inside(y) };
}

/** The table pixels where the centre of a card set at `place` goes: whole on the table, clear of the `covers` boxes on its right. */
export function pixiSandboxFreeSpot(place, card, table, covers = []) {
    const within = (value, size, room) => Math.max(size / 2, Math.min(room - size / 2, value));
    const y = within(place.y * table.height, card.height, table.height);
    const right = covers
        .filter(box => box.y1 > y - card.height / 2 && box.y0 < y + card.height / 2)
        .reduce((edge, box) => Math.min(edge, box.x0), table.width);
    return { x: within(place.x * table.width, card.width, right), y };
}

/**
 * What a drop at `point` means: the smallest box under it when the card may go
 * there, nothing when that box does not take it, and the free area
 * (`anywhere`, the drop that has no box) outside them all.
 */
export function pixiSandboxDropMeaning(point, boxes, drops, dropAt) {
    const hit = dropAt(point, boxes);
    if (hit === null) return drops.find(drop => drop.anywhere)?.id ?? null;
    return drops.some(drop => drop.id === hit && !drop.anywhere) ? hit : null;
}
