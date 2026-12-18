// The cost a table shows on a card it may cast: the engine's offered total
// (`castCosts`, keyed by cast action id: printed cost with every tax and
// reduction applied, CR 601.2f) instead of the printed cost.

function manaSymbols(cost) {
    return [...String(cost ?? '').matchAll(/\{([^}]+)\}/gu)].map(match => match[1].toUpperCase());
}

// Mana value of a cost (CR 202.3): X counts zero, a generic hybrid symbol
// its generic part, every other symbol one.
export function castCostManaValue(cost) {
    return manaSymbols(cost).reduce((total, symbol) => {
        if (/^\d+$/u.test(symbol)) return total + Number(symbol);
        if (symbol === 'X' || symbol === 'Y' || symbol === 'Z') return total;
        const generic = /^(\d+)\//u.exec(symbol);
        return total + (generic ? Number(generic[1]) : 1);
    }, 0);
}

// Compact text of a cost: `{2}{G}{G}` reads `2GG`, an empty cost `0`.
export function castCostText(cost) {
    const symbols = manaSymbols(cost);
    return symbols.length ? symbols.join('') : '0';
}

// The first spell cast the decision offers for a card, with its total.
export function offeredCastCost(cardId, actions = [], castCosts = {}) {
    if (!cardId || !castCosts) return null;
    const action = actions.find(candidate => {
        return candidate?.kind === 'castSpell' &&
            candidate.cardInstanceId === cardId &&
            typeof castCosts[candidate.id] === 'string';
    });
    return action ? castCosts[action.id] : null;
}

// How the offered total differs from the printed cost, or null when it
// doesn't: `lower` and `higher` compare mana values, `changed` keeps the
// value but changes the symbols.
export function castCostChange(printed, offered) {
    if (typeof offered !== 'string') return null;
    const before = manaSymbols(printed).join('|');
    const after = manaSymbols(offered).join('|');
    if (before === after) return null;
    const difference = castCostManaValue(offered) - castCostManaValue(printed);
    return {
        cost: offered,
        direction: difference < 0 ? 'lower' : difference > 0 ? 'higher' : 'changed',
        printed: printed ?? '',
        text: castCostText(offered),
    };
}
