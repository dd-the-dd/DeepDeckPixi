/**
 * Card image URL as the host serves it: Scryfall images go through the host's
 * `/api/scryfall-images` cache, so the DOM overlays and the board fetch each
 * card once. Same rule as the table's own image loader.
 */
export function pixiImageUrl(url) {
    if (!url) return '';
    try {
        const parsed = new URL(url, globalThis.location?.href ?? 'http://localhost/');
        if (parsed.protocol === 'https:' && parsed.hostname === 'cards.scryfall.io') {
            return `/api/scryfall-images${parsed.pathname}${parsed.search}`;
        }
    } catch {
        // Malformed URLs are left for the image element to report.
    }
    return url;
}
