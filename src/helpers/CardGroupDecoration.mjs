import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { MAX_GROUP_GHOSTS } from './cardGroups.mjs';

const ghostOffset = 7;

// Draws up to two offset cards behind `view` and a "×N" badge in its top-right
// corner. Idempotent: call it after every render with the current count; a
// count of 1 removes the decoration. The badge is a child of the card view, so
// it follows hover zoom; it is counter-rotated so it reads upright when tapped.
export function applyCardGroupDecoration(view, count, { width, height }) {
    view.groupGhosts?.forEach(ghost => {
        view.removeChild(ghost);
        ghost.destroy({ children: true, texture: false, baseTexture: false });
    });
    view.groupGhosts = [];
    if (view.groupBadge) {
        view.removeChild(view.groupBadge);
        view.groupBadge.destroy({ children: true });
        view.groupBadge = null;
    }
    view.groupCount = count;
    if (count <= 1) {
        return;
    }
    const sprite = view.cardSprite;
    const ghostCount = Math.min(count - 1, MAX_GROUP_GHOSTS);
    for (let index = ghostCount; index >= 1; index -= 1) {
        const ghost = new Container();
        if (sprite?.loadedImageUrl && sprite.texture) {
            const image = new Sprite(sprite.texture);
            image.anchor.set(0.5);
            image.width = width;
            image.height = height;
            image.tint = 0xb8c0cc;
            ghost.addChild(image);
        }
        const frame = new Graphics();
        frame.beginFill(0x1d2939, ghost.children.length ? 0 : 1);
        frame.lineStyle(2, 0xd0d5dd, 0.9);
        frame.drawRoundedRect(-width / 2, -height / 2, width, height, 7);
        frame.endFill();
        ghost.addChild(frame);
        ghost.position.set(index * ghostOffset, -index * ghostOffset);
        ghost.eventMode = 'none';
        view.addChildAt(ghost, 0);
        view.groupGhosts.push(ghost);
    }
    const badge = new Container();
    const label = new Text(`×${count}`, new TextStyle({
        fill: 0xffffff,
        fontFamily: 'system-ui',
        fontSize: 26,
        fontWeight: '900',
        stroke: 0x101828,
        strokeThickness: 4,
    }));
    label.anchor.set(0.5);
    const badgeWidth = Math.max(44, label.width + 16);
    const background = new Graphics();
    background.beginFill(0x101828, 0.94);
    background.lineStyle(3, 0xfacc15, 1);
    background.drawRoundedRect(-badgeWidth / 2, -18, badgeWidth, 36, 18);
    background.endFill();
    badge.addChild(background, label);
    badge.position.set(width / 2 - badgeWidth / 2 + 6 + ghostCount * ghostOffset, -height / 2 + 4 - ghostCount * ghostOffset);
    badge.rotation = view.tapped ? -Math.PI / 2 : 0;
    badge.eventMode = 'none';
    badge.label = `group:${count}`;
    view.addChild(badge);
    view.groupBadge = badge;
}
