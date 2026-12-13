/**
 * Visible text of the Pixi table. Hosts pass a partial `labels` prop so the
 * whole table reads in the host's language; anything left out keeps these
 * defaults, which are the strings the renderer has always shown.
 */
export const defaultPixiLabels = Object.freeze({
    advance: 'Continuer',
    attackAll: 'Attaquer avec tout',
    counters: 'Marqueurs',
    exitToMenu: 'Retour au menu',
    liveHint: 'Les cartes et les actions proviennent de la session Rust active.',
    log: 'Journal',
    logEmpty: 'Rien pour l’instant.',
    localBattlefield: 'VOTRE BATTLEFIELD',
    manaPool: 'Réserve de mana',
    matchScore: 'Manches gagnées',
    nextPlayer: 'Joueur suivant',
    opponentBattlefield: 'BATTLEFIELD ADVERSE',
    passPriority: 'Pass priority',
    passStack: 'Passer toute la pile',
    passTurn: 'Passer le tour',
    phaseSteps: Object.freeze({
        blockers: 'Bloqueurs',
        combat: 'Combat',
        end: 'Fin',
        main: 'Principale 1',
        main2: 'Principale 2',
        untap: 'Début',
    }),
    phaseTrack: 'Phases du tour',
    phases: Object.freeze({
        blockers: 'Déclaration des bloqueurs',
        combat: 'Attaque et blessures de combat',
        end: 'Fin de tour et nettoyage',
        main: 'Première phase principale',
        main2: 'Deuxième phase principale',
        untap: 'Dégagement, entretien et pioche',
    }),
    playerNavigator: 'Changer le joueur observé',
    previousPlayer: 'Joueur précédent',
    priority: 'priorité',
    priorityHolder: 'Priorité',
    prototypeHint: 'La main reste ancrée au viewport; le survol ne déplace aucun élément DOM.',
    replayHint: 'Les décisions enregistrées défilent automatiquement dans la table Pixi.',
    stack: 'Stack',
    stackEmpty: 'La pile est vide.',
    stopPassStack: 'Arrêter auto-pass',
    stopPassTurn: 'Arrêter de passer',
    turn: 'Tour',
    turnShort: 'T',
});

function textOr(value, fallback) {
    return typeof value === 'string' ? value : fallback;
}

/** Merges host labels over the defaults. An empty string hides optional text. */
export function resolvePixiLabels(overrides = {}) {
    const labels = { ...defaultPixiLabels };
    for (const [key, fallback] of Object.entries(defaultPixiLabels)) {
        if (key !== 'phases' && key !== 'phaseSteps') labels[key] = textOr(overrides?.[key], fallback);
    }
    for (const group of ['phases', 'phaseSteps']) {
        labels[group] = Object.fromEntries(Object.entries(defaultPixiLabels[group])
            .map(([key, fallback]) => [key, textOr(overrides?.[group]?.[key], fallback)]));
    }
    return labels;
}
