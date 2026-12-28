/**
 * What an ability does to the permanents it takes, in the card's own word: a
 * step's optional `verb`. Without one the table names the destination only
 * ("1 to Graveyard"): it never calls a destruction a sacrifice.
 */
export const PIXI_SANDBOX_VERBS = Object.freeze(['destroy', 'exile', 'sacrifice', 'return']);

/** The English words, part of the sandbox's own labels. */
export const pixiSandboxVerbLabels = Object.freeze({
    stepDestroyOthers: 'Destroy {count}',
    stepExileOthers: 'Exile {count}',
    stepSacrificeOthers: 'Sacrifice {count}',
    stepReturnOthers: 'Return {count} to hand',
    stepDestroy: 'Destroy it',
    logDestroyed: '{name}: destroyed.',
    logExiled: '{name}: exiled.',
    logSacrificed: '{name}: sacrificed.',
    logReturned: '{name}: returned to hand.',
    pickTheirs: 'An opponent\'s permanent',
    pickMine: 'One of mine',
    pickMineDestroy: 'Destroy one of mine',
    pickMineExile: 'Exile one of mine',
    pickMineSacrifice: 'Sacrifice one of mine',
    pickMineReturn: 'Return one of mine to hand',
    pickMineNow: 'Choose it on the battlefield.',
    logTheirs: '{name}: {effect} (an opponent\'s permanent).',
    logNoneOfMine: '{name}: {effect}, no target of mine.',
    logPerTheirs: '{name}: {effect}: by hand, that card is an opponent\'s.',
});

/** The same words in French, with the neutral ones: a French host passes them in `sandboxLabels`. */
export const pixiSandboxVerbLabelsFr = Object.freeze({
    stepPick: '{count} vers {zone}',
    stepMayPick: 'Vous pouvez : {count} vers {zone}',
    logChose: 'Choisi : {name}, vers {zone}.',
    stepDestroyOthers: 'Détruire {count}',
    stepExileOthers: 'Exiler {count}',
    stepSacrificeOthers: 'Sacrifier {count}',
    stepReturnOthers: 'Renvoyer {count} en main',
    stepDestroy: 'Le détruire',
    logDestroyed: '{name} : détruit.',
    logExiled: '{name} : exilé.',
    logSacrificed: '{name} : sacrifié.',
    logReturned: '{name} : renvoyé en main.',
    pickTheirs: 'Un permanent adverse',
    pickMine: 'Un des miens',
    pickMineDestroy: 'Détruire un des miens',
    pickMineExile: 'Exiler un des miens',
    pickMineSacrifice: 'Sacrifier un des miens',
    pickMineReturn: 'Renvoyer un des miens en main',
    pickMineNow: 'Choisissez-le sur le champ de bataille.',
    logTheirs: '{name} : {effect} (un permanent adverse).',
    logNoneOfMine: '{name} : {effect}, aucune cible chez moi.',
    logPerTheirs: '{name} : {effect} : à la main, cette carte est adverse.',
});

const STEP_LABELS = { destroy: 'stepDestroyOthers', exile: 'stepExileOthers', sacrifice: 'stepSacrificeOthers', return: 'stepReturnOthers' };
const LOG_LABELS = { destroy: 'logDestroyed', exile: 'logExiled', sacrifice: 'logSacrificed', return: 'logReturned' };
const MINE_LABELS = { destroy: 'pickMineDestroy', exile: 'pickMineExile', sacrifice: 'pickMineSacrifice', return: 'pickMineReturn' };

/** The label keys of a step's verb: its name, its log line, its "one of mine" button; the neutral ones without a verb. */
export const pixiSandboxVerbStep = step => STEP_LABELS[step.verb] ?? null;
export const pixiSandboxVerbLog = step => LOG_LABELS[step.verb] ?? 'logChose';
export const pixiSandboxVerbMine = step => MINE_LABELS[step.verb] ?? 'pickMine';
