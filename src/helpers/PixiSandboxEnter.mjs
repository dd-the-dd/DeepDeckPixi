import { pixiSandboxCardFilter, pixiSandboxSearchMatches } from './PixiSandboxAbilities.mjs';

/**
 * How a permanent enters the battlefield, as the host read it from its rules
 * (`entersTapped`): `true` when it always enters tapped, or an object when
 * there is a condition. The table never answers a condition: it asks, tapped
 * or untapped, and pays the `life` the untapped answer costs. When it can
 * count what `unless` asks for ("unless you control a Forest"), it only puts
 * the likely answer first.
 */
const MAX_LIFE = 20;
const MAX_COUNT = 20;

const upTo = (value, most) => {
    const number = Math.floor(Number(value));
    return number >= 1 && number <= most ? number : null;
};

/** A card's `entersTapped`, cleaned: true, a condition to ask about, or null. */
export function pixiSandboxEntersTapped(value) {
    if (value === true) return true;
    if (!value || typeof value !== 'object') return null;
    const life = upTo(value.life, MAX_LIFE);
    const filter = pixiSandboxCardFilter(value.unless?.filter);
    return {
        ...(life ? { life } : {}),
        ...(filter ? { unless: { filter, count: upTo(value.unless.count, MAX_COUNT) ?? 1 } } : {}),
    };
}

/** Whether what `unless` asks for is on the battlefield, the entering permanent aside; null when the table cannot tell. */
export function pixiSandboxEntersUntapped(state, id) {
    const unless = state.cards[id]?.entersTapped?.unless;
    if (!unless) return null;
    return state.zones.battlefield.filter(other => other !== id && pixiSandboxSearchMatches(unless.filter, state.cards[other])).length >= unless.count;
}

/** The two answers, the likely one first: `{ tapped, life }`. */
export function pixiSandboxEnterAnswers(state, id) {
    const answers = [{ tapped: true, life: 0 }, { tapped: false, life: state.cards[id]?.entersTapped?.life ?? 0 }];
    return pixiSandboxEntersUntapped(state, id) ? answers.reverse() : answers;
}
