/**
 * Visible text of the Pixi table. Hosts pass a partial `labels` prop so the
 * whole table reads in the host's language; anything left out keeps these
 * defaults, which are the strings the renderer has always shown.
 */
export const defaultPixiLabels = Object.freeze({
    advance: 'Continuer',
    attackAll: 'Attaquer avec tout',
    autoPass: 'Auto-pass',
    captions: Object.freeze({
        ability: 'CAPACITÉ',
        attack: 'ATTAQUE',
        attacksWith: 'attaque avec',
        casts: 'lance',
        creature: 'créature',
        creatures: 'créatures',
        damage: 'DÉGÂTS',
        game: 'Manche',
        loses: 'perd',
        noChanges: 'Aucun changement',
        on: 'sur',
        sideboard: 'SIDEBOARD',
        sideboardIn: 'Entrent',
        sideboardOut: 'Sortent',
        spell: 'SORT',
    }),
    card: 'carte',
    cards: 'cartes',
    cinemaMode: 'Mode cinéma',
    hideControls: 'Masquer les commandes',
    clearAttackers: 'Retirer les attaquants',
    cardTypes: Object.freeze({
        artifact: 'Artefact',
        battle: 'Bataille',
        creature: 'Créature',
        enchantment: 'Enchantement',
        instant: 'Éphémère',
        land: 'Terrain',
        other: 'Autre',
        planeswalker: 'Planeswalker',
        sorcery: 'Rituel',
    }),
    close: 'Fermer · Échap',
    commandShort: 'Cmdt',
    drawer: 'Pile · journal',
    endTurn: 'Fin du tour',
    exileShort: 'Exil',
    goToCombat: 'Aller au combat',
    graveyardShort: 'Cim.',
    handShort: 'Main',
    handOf: 'Main de',
    inHand: 'en main',
    libraryShort: 'Biblio',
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
    passPriority: 'Passer',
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
    phaseNames: Object.freeze({
        combat: 'Combat',
        end: 'Fin de tour',
        main: 'Phase principale 1',
        main2: 'Phase principale 2',
        upkeep: 'Entretien',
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
    priority: 'PRIORITÉ',
    priorityHolder: 'Priorité',
    prototypeHint: 'La main reste ancrée au viewport; le survol ne déplace aucun élément DOM.',
    resolve: 'Résoudre',
    replayHint: 'Les décisions enregistrées défilent automatiquement dans la table Pixi.',
    settings: 'Paramètres',
    showControls: 'Afficher les commandes',
    spectatorHands: 'Mains visibles',
    stack: 'Pile',
    stackEmpty: 'La pile est vide.',
    stopPassStack: 'Arrêter auto-pass',
    stopPassTurn: 'Arrêter de passer',
    theirTurn: 'SON TOUR',
    turn: 'Tour',
    turnShort: 'T',
    winChance: 'chances de victoire (évaluation de l’IA)',
    yourTurn: 'TON TOUR',
    zoneAll: 'Tout',
    zoneEmpty: 'Aucune carte',
    zoneHint: 'Survole pour lire la carte · ordre : la plus récente en premier',
    zoneNames: Object.freeze({
        commandZone: 'Zone de commandement',
        exile: 'Exil',
        graveyard: 'Cimetière',
        library: 'Bibliothèque',
    }),
    zoneOf: 'de',
});

const LABEL_GROUPS = ['captions', 'cardTypes', 'phaseNames', 'phases', 'phaseSteps', 'zoneNames'];

function textOr(value, fallback) {
    return typeof value === 'string' ? value : fallback;
}

/** Merges host labels over the defaults. An empty string hides optional text. */
export function resolvePixiLabels(overrides = {}) {
    const labels = { ...defaultPixiLabels };
    for (const [key, fallback] of Object.entries(defaultPixiLabels)) {
        if (!LABEL_GROUPS.includes(key)) labels[key] = textOr(overrides?.[key], fallback);
    }
    for (const group of LABEL_GROUPS) {
        labels[group] = Object.fromEntries(Object.entries(defaultPixiLabels[group])
            .map(([key, fallback]) => [key, textOr(overrides?.[group]?.[key], fallback)]));
    }
    return labels;
}
