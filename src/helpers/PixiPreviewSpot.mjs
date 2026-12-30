// A Magic card's height for its width, as the preview draws it.
const CARD_RATIO = 1.4;

const overlaps = (box, card) => card.x < box.x + box.width && card.x + card.width > box.x &&
    card.y < box.y + box.height && card.y + card.height > box.y;

/**
 * Where the hovered card's preview goes on a table of this size: its usual place
 * (`''`, beside the drawer when it is open), the same side but higher (`raised`), or the other side (`left`). The
 * first place that covers the fewest of `cards`, the ones to choose from.
 */
export function pixiPreviewSpot({ cards = [], drawerOpen = false, height, width }) {
    const size = { height: Math.min(height * 0.32, width * 0.24) * CARD_RATIO, width: Math.min(height * 0.32, width * 0.24) };
    const margin = drawerOpen ? Math.min(width * 0.22, 340) + width * 0.015 : width * 0.02;
    const right = width - margin - size.width;
    const spots = [
        ['', { ...size, x: right, y: height * 0.12 }],
        ['raised', { ...size, x: right, y: height * 0.01 }],
        ['left', { ...size, x: width * 0.02, y: height * 0.01 }],
    ].map(([name, box]) => [name, cards.filter(card => overlaps(box, card)).length]);
    return spots.reduce((best, spot) => spot[1] < best[1] ? spot : best)[0];
}
