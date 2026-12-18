// The table's sound, public API: the engine, the themes, the cue rules and
// the controller. Original procedural music and effects, MIT licensed.
export {
    AmbientMixer, applyVolumes, BROADCAST_SOUNDS, createSoundGraph, currentSoundGraph, disposeSoundGraph, DUCK_LEVEL, DUCK_SECONDS,
    duckMusic, MUSIC_HEADROOM, playCue, playStinger, STINGER_CUES, STINGER_SECONDS,
} from './audioEngine.mjs';
export {
    AMBIENT_RANK, ambientLayer, castManaValue, CLIMAX_LIFE, CLIMAX_THRESHOLD, cueAmount, lifeGain, lifeLoss, musicLayer, TENSION_LIFE,
    TENSION_THRESHOLD, tensionLayer,
} from './matchAudio.mjs';
export { broadcastAudioCue, CUE_IMPORTANCE, EVENT_CUES, matchCue, phaseForStep, sceneLayer, sceneThemeCards } from './matchCues.mjs';
export { SynthArrangement, THEME_FADE_SECONDS } from './musicConductor.mjs';
export { autoMusicTheme, deckProfile, resolveMusicTheme, THEME_MIN_SCORE, THEME_SIGNALS, themeScores } from './musicThemeChoice.mjs';
export { DEFAULT_MUSIC_THEME, isMusicThemeId, MUSIC_THEME_IDS, MUSIC_THEMES } from './musicThemes.mjs';
export { DEFAULT_SOUND_SETTINGS, ENDING_WINDOW_SECONDS, normalizeSoundSettings, PixiMatchAudio } from './PixiMatchAudio.mjs';
