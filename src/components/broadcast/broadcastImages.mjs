/**
 * Image preloading for the broadcast hero shots (critique 2, item 6): the
 * stage holds the intro until the cards the first shots show are decoded, or
 * until a timeout, so a viewer never sees an empty frame.
 */
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';

/** Card image URLs of a scene: every battlefield permanent and stack item. */
export function sceneImageUrls(scene) {
    const urls = [];
    for (const player of scene?.players ?? []) {
        for (const card of player?.battlefield ?? []) urls.push(card?.imageUrl);
    }
    for (const item of scene?.stack ?? []) urls.push(item?.imageUrl ?? item?.card?.imageUrl);
    return urls;
}

/**
 * Every image the opening shots may show, deduplicated and routed through the
 * host cache: the decks' top three, main deck and sideboard of a ready match
 * context, then the stack and battlefield of the first `frames` scenes and of
 * the `extraFrames` indexes (the highlight frames).
 */
export function broadcastImageUrls(matchContext, scenes = [], { extraFrames = [], frames = 20 } = {}) {
    const urls = [];
    if (matchContext?.status === 'ready') {
        for (const deck of Object.values(matchContext.players ?? {})) {
            for (const card of [...(deck?.top ?? []), ...(deck?.main ?? []), ...(deck?.sideboard ?? [])]) urls.push(card?.imageUrl);
        }
    }
    const list = Array.isArray(scenes) ? scenes : [];
    const indexes = new Set([...list.keys()].slice(0, frames));
    for (const index of extraFrames) if (Number.isInteger(index) && list[index]) indexes.add(index);
    for (const index of [...indexes].sort((a, b) => a - b)) urls.push(...sceneImageUrls(list[index]));
    return [...new Set(urls.filter(url => typeof url === 'string' && url).map(pixiImageUrl))];
}

function loadImage(src, createImage) {
    return new Promise((resolve, reject) => {
        const image = createImage();
        image.onload = () => resolve(src);
        image.onerror = () => reject(new Error(`image failed: ${src}`));
        image.decoding = 'async';
        image.src = src;
    });
}

/**
 * Preloads the broadcast images. Resolves (never rejects) once every image has
 * loaded or failed, or when `timeoutMs` passes, whichever comes first:
 * `{ urls, loaded, failed, timedOut }`.
 */
export function preloadBroadcastImages(matchContext, scenes = [], {
    createImage = () => new Image(),
    extraFrames = [],
    frames = 20,
    timeoutMs = 1500,
} = {}) {
    const urls = broadcastImageUrls(matchContext, scenes, { extraFrames, frames });
    const result = { failed: [], loaded: [], timedOut: false, urls };
    if (!urls.length) return Promise.resolve(result);
    let timer = null;
    const all = Promise.allSettled(urls.map(src => loadImage(src, createImage).then(
        () => { result.loaded.push(src); },
        () => { result.failed.push(src); },
    ))).then(() => result);
    const timeout = new Promise(resolve => {
        timer = setTimeout(() => {
            resolve({ ...result, failed: [...result.failed], loaded: [...result.loaded], timedOut: true });
        }, Math.max(0, timeoutMs));
    });
    return Promise.race([all, timeout]).finally(() => clearTimeout(timer));
}
