// Public API of the broadcast director (contract 3). Pure, framework-free;
// typed in src/index.d.mts.
export { analyzeGame } from './analysis.mjs';
export { BROADCAST_MOTION, createBroadcastDirector, lowerThirdDuration, tensionBand } from './director.mjs';
export { HIGHLIGHT_KINDS } from './highlights.mjs';
export { MOMENTUM_TEXT_MAX, MOMENTUM_WEIGHTS, broadcastWinBar, estimateMomentum, explainMomentum, smoothMomentum } from './momentum.mjs';
export { narrateTransition } from './narration.mjs';
export { BROADCAST_PRESETS, BROADCAST_SETTING_KEYS, resolveBroadcastSettings } from './presets.mjs';
