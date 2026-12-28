/**
 * Storm: the ability of the spell runs once per copy (one for each spell cast
 * before it this turn), then once for the spell itself. A run carries
 * `copy: { at, of, done, cast }`: which run this is, whether its part by hand
 * was already done for all of them, and whether this run cast a spell.
 */
const MAX_COPIES = 200;

const byHandOnly = ability => ability.steps.every(step => step.op === 'manual');

/** The copies a run starts with, or null: only a whole ability of a storm spell, with something the table runs. */
export function pixiStormCopies(state, card, ability, run) {
    if (run.copy) return run.copy;
    if (run.only || run.from !== 0 || run.later != null || ability.when !== 'resolve') return null;
    if (!(card.copies > 0) || !state.zones.stack.includes(card.id) || byHandOnly(ability)) return null;
    return { at: 1, of: Math.min(MAX_COPIES, card.copies) };
}

/** The next run of the copies: null after the spell itself. */
export const pixiNextCopy = copy => (copy && copy.at <= copy.of ? { at: copy.at + 1, of: copy.of, ...(copy.done ? { done: true } : {}) } : null);
