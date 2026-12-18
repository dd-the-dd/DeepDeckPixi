// A recording stand-in for WebAudio, for tests: every node, connection and
// parameter change is kept so routing and automation can be checked.
import { vi } from 'vitest';
function param(initial = 1) {
    const record = { value: initial, calls: [] };
    for (const method of ['setValueAtTime', 'setTargetAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) {
        record[method] = (value, time) => { record.calls.push([method, value, time]); record.value = value; return record; };
    }
    record.cancelScheduledValues = (time) => { record.calls.push(['cancelScheduledValues', 0, time]); return record; };
    return record;
}
export function createFakeAudioContext({ state = 'running', currentTime = 10 } = {}) {
    const nodes = [];
    const node = (kind, extra = {}) => {
        const created = {
            kind,
            connections: [],
            connect(target) { created.connections.push(target); return target; },
            disconnect: vi.fn(() => { created.connections = []; }),
            ...extra,
        };
        nodes.push(created);
        return created;
    };
    const source = (kind, extra = {}) => node(kind, {
        started: false,
        stopped: false,
        onended: null,
        start: vi.fn(function () { this.started = true; }),
        stop: vi.fn(function () { this.stopped = true; }),
        ...extra,
    });
    const context = {
        state,
        currentTime,
        sampleRate: 8000,
        destination: { kind: 'destination' },
        resume: vi.fn(async () => { }),
        close: vi.fn(async () => { }),
        createGain: () => node('gain', { gain: param(1) }),
        createOscillator: () => source('oscillator', { type: 'sine', frequency: param(440), detune: param(0) }),
        createBiquadFilter: () => node('filter', { type: 'lowpass', frequency: param(350), Q: param(1) }),
        createDynamicsCompressor: () => node('compressor', { threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }),
        createStereoPanner: () => node('panner', { pan: param(0) }),
        createDelay: () => node('delay', { delayTime: param(0) }),
        createBuffer: (_channels, length) => ({ length, getChannelData: () => new Float32Array(length) }),
        createBufferSource: () => source('bufferSource', { buffer: null }),
        nodes,
    };
    return context;
}
/** Sources (oscillators and noise) that were started, optionally only those routed into `bus`. */
export function startedSources(audio) {
    return audio.nodes.filter(entry => (entry.kind === 'oscillator' || entry.kind === 'bufferSource') && entry.started);
}
/** Follows connections from `from` and says whether they reach `to`. */
export function reaches(from, to, seen = new Set()) {
    if (from === to)
        return true;
    if (!from || seen.has(from))
        return false;
    seen.add(from);
    return (from.connections ?? []).some(next => reaches(next, to, seen));
}
/** Installs the fake as the global AudioContext; returns the instances it creates. */
export function stubAudioContext(options) {
    const made = [];
    vi.stubGlobal('AudioContext', vi.fn(function () { const audio = createFakeAudioContext(options); made.push(audio); return audio; }));
    return made;
}
