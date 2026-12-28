import { pixiSandboxCardFilter, pixiSandboxSearchMatches } from './PixiSandboxAbilities.mjs';

/**
 * What a sandbox card costs now and how the mana pool pays for it. Nothing here
 * is a rule the table enforces: a cost the pool cannot pay leaves the pool
 * alone and says what is missing.
 *
 * A cost is read from its symbols (front face): generic, X, one colour or {C},
 * hybrid, a colour or two generic ({2/W}), Phyrexian (mana when the pool has it,
 * else life, left to the player), and snow (any mana: the pool does not know
 * which mana is snow).
 */
const POOL = ['W', 'U', 'B', 'R', 'G', 'C'];
const MAX_CHANGES = 8;
const MAX_CHANGE = 20;
const CHANGE_ZONES = ['hand', 'command', 'exile'];
// Every choice of a hybrid symbol is tried: a cost with more of them than this keeps to their first one.
const MAX_TRIED = 6;

/**
 * A card's `costChanges`, cleaned: while it is on the battlefield, the player's
 * spells cost `amount` more generic mana (negative: less). A spell must have one
 * of `colors` (or none with `colorless`), fit `filter`, and be cast `from` a
 * zone, or from any but `notFrom`. A change with a condition that cannot be read
 * is dropped, never applied to every spell.
 */
export function pixiSandboxCostChanges(card) {
    return (Array.isArray(card?.costChanges) ? card.costChanges : []).slice(0, MAX_CHANGES).flatMap(change => {
        const amount = Math.trunc(Number(change?.amount));
        if (!amount || Math.abs(amount) > MAX_CHANGE) return [];
        const clean = { amount };
        if (change.colors != null) {
            if (!Array.isArray(change.colors) || !change.colors.length || !change.colors.every(color => /^[WUBRG]$/u.test(color))) return [];
            clean.colors = [...change.colors];
        }
        if (change.colorless === true) clean.colorless = true;
        if (change.filter != null) {
            clean.filter = pixiSandboxCardFilter(change.filter);
            if (!clean.filter) return [];
        }
        for (const key of ['from', 'notFrom']) {
            if (change[key] == null) continue;
            if (!CHANGE_ZONES.includes(change[key])) return [];
            clean[key] = change[key];
        }
        return [clean];
    });
}

/** The generic mana `changes` add to (or take from) a card cast from `zone`. */
export function pixiSandboxCostChange(changes, card, zone) {
    const colors = card?.colors ?? [];
    return changes
        .filter(change => (!change.colors || change.colors.some(color => colors.includes(color)))
            && (!change.colorless || !colors.length)
            && (!change.from || change.from === zone)
            && (!change.notFrom || change.notFrom !== zone)
            && pixiSandboxSearchMatches(change.filter, card?.typeLine))
        .reduce((sum, change) => sum + change.amount, 0);
}

/** A mana cost read: `generic`, how many X, and each other symbol with the ways to pay it. Null when there is none to read. */
export function pixiSandboxManaCost(manaCost) {
    const symbols = [...String(manaCost ?? '').split('//')[0].toUpperCase().matchAll(/\{([^{}]+)\}/gu)].map(([, symbol]) => symbol);
    if (!symbols.length) return null;
    const cost = { generic: 0, x: 0, symbols: [] };
    for (const symbol of symbols) {
        if (/^\d+$/u.test(symbol)) cost.generic += Number(symbol);
        else if (symbol === 'X') cost.x += 1;
        // Any one mana, and never reduced: snow is not generic mana.
        else if (symbol === 'S') cost.symbols.push({ symbol, options: [...POOL] });
        else {
            const parts = symbol.split('/');
            const options = parts.filter(part => POOL.includes(part));
            const generic = parts.map(Number).find(number => number > 0) ?? 0;
            // A symbol nobody reads is left out rather than asked for.
            if (options.length) cost.symbols.push({ symbol, options, generic, life: parts.includes('P') });
        }
    }
    return cost;
}

/** The cost as text, changed by `change`: `{1}{R}`, or `{0}`. */
export function pixiSandboxCostText(cost, change = 0) {
    const generic = Math.max(0, cost.generic + change);
    return `${'{X}'.repeat(cost.x)}${generic ? `{${generic}}` : ''}${cost.symbols.map(({ symbol }) => `{${symbol}}`).join('')}` || '{0}';
}

/** What a hand still needs of each colour: one per symbol, shared between the colours of a hybrid. */
export function pixiSandboxManaNeeds(manaCosts) {
    const needs = Object.fromEntries(POOL.map(symbol => [symbol, 0]));
    for (const { symbol, options } of manaCosts.flatMap(manaCost => pixiSandboxManaCost(manaCost)?.symbols ?? [])) {
        if (symbol === 'S') continue;
        for (const option of options) needs[option] += 1 / options.length;
    }
    return needs;
}

/** Takes the one mana that `needs` misses least: colourless first, then the colour with the most to spare. */
function takeAny(pool, needs) {
    const spare = symbol => pool[symbol] - needs[symbol];
    const rank = symbol => (spare(symbol) <= 0 ? 0 : symbol === 'C' ? 3 : needs[symbol] ? 1 : 2);
    const [best] = POOL.filter(symbol => pool[symbol] > 0).sort((left, right) => rank(right) - rank(left) || spare(right) - spare(left));
    if (best) pool[best] -= 1;
    return best ?? null;
}

/** Every way to pay the symbols, one choice each: `{ take }` one mana, `{ generic }`, or `{ life }`. */
function waysToPay(symbols) {
    let tried = 0;
    return symbols.reduce((ways, { life, generic, options, symbol }) => {
        const all = [
            ...options.map(option => ({ take: option, symbol })),
            ...(generic ? [{ generic }] : []),
            ...(life ? [{ life: true, symbol }] : []),
        ];
        if (all.length > 1) tried += 1;
        const kept = tried > MAX_TRIED ? all.slice(0, 1) : all;
        return ways.flatMap(way => kept.map(choice => [...way, choice]));
    }, [[]]);
}

const better = (left, right) => {
    const at = left.findIndex((value, index) => value !== right[index]);
    return at >= 0 && left[at] < right[at];
};

/**
 * Pays `cost` from `pool`, with X chosen and `change` more (or less) generic
 * mana, never under none. Among the ways to pay: the least mana missing, the
 * fewest Phyrexian symbols left to life, the least mana spent, then the most
 * kept of what the hand `needs`. `{ pool, paid, missing, life }`: the pool
 * after (the same one when something is missing), and symbols as text.
 */
export function pixiSandboxPay(pool, cost, { x = 0, change = 0, needs = pixiSandboxManaNeeds([]) } = {}) {
    const snow = cost.symbols.filter(({ symbol }) => symbol === 'S').length;
    let best = null;
    for (const way of waysToPay(cost.symbols.filter(({ symbol }) => symbol !== 'S'))) {
        const left = Object.fromEntries(POOL.map(symbol => [symbol, Math.max(0, Number(pool?.[symbol]) || 0)]));
        const spent = [];
        const missing = [];
        const life = [];
        let generic = cost.generic + cost.x * x + change;
        for (const choice of way) {
            if (choice.generic) generic += choice.generic;
            else if (choice.life) life.push(choice.symbol);
            else if (left[choice.take] > 0) {
                left[choice.take] -= 1;
                spent.push(choice.take);
            } else missing.push(choice.symbol);
        }
        let short = 0;
        for (let count = Math.max(0, generic) + snow; count > 0; count -= 1) {
            const taken = takeAny(left, needs);
            if (taken) spent.push(taken);
            else short += 1;
        }
        const snowShort = Math.min(short, snow);
        const lost = POOL.reduce((sum, symbol) => sum + Math.max(0, needs[symbol] - left[symbol]), 0);
        const score = [missing.length + short, life.length, spent.length, lost];
        if (best && !better(score, best.score)) continue;
        best = { score, left, spent, life, missing: [...(short > snowShort ? [String(short - snowShort)] : []), ...missing, ...Array(snowShort).fill('S')] };
    }
    const symbols = list => list.map(symbol => `{${symbol}}`).join('');
    if (best.missing.length) return { pool, paid: '', missing: symbols(best.missing), life: '' };
    return {
        pool: Object.fromEntries(Object.entries(best.left).filter(([, count]) => count > 0)),
        paid: symbols(POOL.flatMap(symbol => best.spent.filter(entry => entry === symbol))),
        missing: '',
        life: symbols(best.life),
    };
}

/** The largest X the pool can pay for (0 when the rest of the cost already takes it all). */
export function pixiSandboxMaxX(pool, cost, options = {}) {
    if (!cost.x) return 0;
    const total = POOL.reduce((sum, symbol) => sum + (Number(pool?.[symbol]) || 0), 0) + Math.max(0, -(options.change ?? 0));
    for (let x = Math.floor(total / cost.x); x > 0; x -= 1) {
        const { missing, life } = pixiSandboxPay(pool, cost, { ...options, x });
        if (!missing && !life) return x;
    }
    return 0;
}
