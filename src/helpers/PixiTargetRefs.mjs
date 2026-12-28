/**
 * The objects a stack item or an event targets, in order, once each:
 * `[{ id, kind }]` with kind 'card', 'player' or 'stack'. Reads the engine's
 * map (`{ targetPermanent: { permanent: { instanceId } } }`) and host lists.
 */
export function pixiTargetRefs(targets) {
    const refs = [];
    const add = (kind, id) => {
        if (id && !refs.some(ref => ref.id === String(id))) refs.push({ id: String(id), kind });
    };
    const read = value => {
        if (typeof value === 'string') add('card', value);
        else if (Array.isArray(value)) value.forEach(read);
        else if (value && typeof value === 'object') {
            const card = value.instanceId ?? value.cardInstanceId ?? value.cardId;
            if (card) add('card', card);
            else if (value.stackId) add('stack', value.stackId);
            else if (value.playerId) add('player', value.playerId);
            else if (typeof value.id === 'string') add(value.kind === 'player' || value.kind === 'stack' ? value.kind : 'card', value.id);
            else Object.values(value).filter(entry => entry && typeof entry === 'object').forEach(read);
        }
    };
    read(targets);
    return refs;
}
