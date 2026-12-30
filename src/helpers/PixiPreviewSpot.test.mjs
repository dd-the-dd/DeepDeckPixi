import { describe, expect, it } from 'vitest';
import { pixiPreviewSpot } from './PixiPreviewSpot.mjs';

const table = { height: 768, width: 1024 };
const card = (x, y) => ({ height: 158, width: 112, x, y });

describe('pixiPreviewSpot', () => {
    it('keeps its usual place when it hides no card to choose', () => {
        expect(pixiPreviewSpot(table)).toBe('');
        expect(pixiPreviewSpot({ ...table, cards: [card(202, 390), card(446, 390)] })).toBe('');
    });

    it('goes up when it would hide one of the player\'s own cards', () => {
        expect(pixiPreviewSpot({ ...table, cards: [card(202, 390), card(690, 390)] })).toBe('raised');
    });

    it('knows that the open drawer pushes it over the board', () => {
        const wide = { height: 900, width: 1440, cards: [card(880, 458)] };
        expect(pixiPreviewSpot(wide)).toBe('');
        expect(pixiPreviewSpot({ ...wide, drawerOpen: true })).toBe('raised');
    });

    it('changes sides for the opponent\'s cards on the right', () => {
        expect(pixiPreviewSpot({ ...table, cards: [card(700, 200)] })).toBe('left');
    });

    it('hides the fewest when every place hides some', () => {
        expect(pixiPreviewSpot({ ...table, cards: [card(150, 100), card(700, 100), card(800, 100)] })).toBe('left');
    });
});
