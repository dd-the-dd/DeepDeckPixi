import { mount } from '@vue/test-utils';
import { nextTick, toRaw } from 'vue';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import PixiBroadcastStage from './PixiBroadcastStage.vue';
import * as images from './broadcastImages.mjs';

vi.mock('./broadcastImages.mjs', async original => ({ ...(await original()), preloadBroadcastImages: vi.fn(() => Promise.resolve({ failed: 0, loaded: 0, timedOut: false, urls: [] })) }));
import { duelContext, scriptedDuel } from '../../helpers/broadcast/__fixtures__/scenes.mjs';
import { pixiBroadcastSafeArea, pixiCameraClip, pixiCameraShot } from '../../helpers/broadcast/camera.mjs';

const PixiGameStub = { name: 'PixiGame', props: ['activity', 'scene', 'matchContext', 'labels', 'format'], template: '<div class="table-stub" :data-turn="scene && scene.turn"></div>' };
const BroadcastLayerStub = { name: 'BroadcastLayer', props: ['cues', 'matchContext', 'settings', 'players', 'labels', 'analysis', 'decklistPlayerId'], template: '<div class="layer-stub"></div>' };

function scenes() {
    const result = scriptedDuel();
    return Array.isArray(result) ? result : result.frames;
}

function mountStage(props) {
    return mount(PixiBroadcastStage, {
        global: { stubs: { BroadcastLayer: BroadcastLayerStub, PixiGame: PixiGameStub } },
        props,
    });
}

/** Let the brand sting run out (its minimum time; the mocked preload is instant). */
async function passSting() {
    await vi.advanceTimersByTimeAsync(800);
    await nextTick();
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('PixiBroadcastStage', () => {
    test('9:16: the table sits in a centred portrait frame and gets the format', async () => {
        const all = scenes();
        const wrapper = mountStage({ scene: all[0], settings: { preset: 'broadcast', format: '9:16' } });
        await nextTick();
        expect(wrapper.classes()).toContain('is-portrait');
        const frame = wrapper.find('.pixi-broadcast-stage__frame');
        expect(frame.exists()).toBe(true);
        expect(frame.find('.table-stub').exists()).toBe(true);
        expect(frame.find('.layer-stub').exists()).toBe(true);
        expect(wrapper.findComponent(PixiGameStub).props('format')).toBe('9:16');
    });

    test('16:9: the same frame fills the host, the table gets the landscape format', async () => {
        const wrapper = mountStage({ scene: scenes()[0], settings: 'broadcast' });
        await nextTick();
        expect(wrapper.classes()).not.toContain('is-portrait');
        expect(wrapper.findComponent(PixiGameStub).props('format')).toBe('16:9');
    });

    test('spectator preset: the plain table, no overlay, the newest live frame', async () => {
        const all = scenes();
        const wrapper = mountStage({ scene: all[0], settings: 'spectator' });
        await wrapper.setProps({ scene: all[1] });
        await wrapper.setProps({ scene: all[2] });
        expect(wrapper.find('.layer-stub').exists()).toBe(false);
        expect(toRaw(wrapper.findComponent(PixiGameStub).props('scene'))).toBe(all[2]);
    });

    test('replay broadcast: frame 0 carries the cold open, frame 1 the intro, each asking the host to hold', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        await nextTick();
        const layer = wrapper.findComponent(BroadcastLayerStub);
        expect(layer.exists()).toBe(true);
        // The brand sting covers the opening images' preload; the host holds meanwhile.
        expect(wrapper.find('[data-test=brand-sting]').text()).toContain('Deep');
        expect(layer.props('cues').map(cue => cue.kind)).not.toContain('coldOpen');
        expect(wrapper.emitted('hold')).toEqual([[1500]]);
        const [, , options] = images.preloadBroadcastImages.mock.calls.at(-1);
        expect(options).toMatchObject({ deckLists: ['top'], frames: 0, timeoutMs: 1500 });
        await passSting();
        expect(wrapper.find('[data-test=brand-sting]').exists()).toBe(false);
        const kinds = layer.props('cues').map(cue => cue.kind);
        expect(kinds).toContain('coldOpen');
        expect(kinds).not.toContain('intro');
        expect(wrapper.emitted('hold').length).toBe(2);
        expect(layer.props('analysis')).toBeTruthy();
        // The intro's images loaded in the same wait: no second sting.
        await wrapper.setProps({ frameIndex: 1 });
        expect(wrapper.find('[data-test=brand-sting]').exists()).toBe(false);
        expect(layer.props('cues').map(cue => cue.kind)).toContain('intro');
        expect(wrapper.emitted('hold').length).toBe(3);
        // A seek back plays the cold open at once.
        await wrapper.setProps({ frameIndex: 0 });
        expect(wrapper.find('[data-test=brand-sting]').exists()).toBe(false);
        expect(layer.props('cues').map(cue => cue.kind)).toContain('coldOpen');
    });

    test('replay: seeking away during the sting drops the deferred shot', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        await nextTick();
        expect(wrapper.find('[data-test=brand-sting]').exists()).toBe(true);
        await wrapper.setProps({ frameIndex: 5 });
        expect(wrapper.find('[data-test=brand-sting]').exists()).toBe(false);
        await passSting();
        expect(wrapper.findComponent(BroadcastLayerStub).props('cues').map(cue => cue.kind)).not.toContain('coldOpen');
    });

    test('replay: the director rate for the shown frame goes to the host, and sound cues are emitted, not shown', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        for (let frame = 1; frame < all.length; frame += 1) await wrapper.setProps({ frameIndex: frame });
        const rates = wrapper.emitted('update:playbackRate').map(([rate]) => rate);
        expect(rates.length).toBe(all.length);
        expect(rates.some(rate => rate > 1)).toBe(true);
        const shown = wrapper.findComponent(BroadcastLayerStub).props('cues');
        expect(shown.every(cue => cue.kind !== 'sound' && cue.kind !== 'tension')).toBe(true);
        expect((wrapper.emitted('broadcast-cue') ?? []).length).toBeGreaterThan(0);
    });

    test('sound: the table hears the director, its tension and its stingers, under the host\'s settings', async () => {
        const all = scenes();
        const SoundTable = { name: 'PixiGame', props: ['scene', 'matchContext', 'labels', 'format', 'sound'], template: '<div class="table-stub"></div>' };
        const sound = { settings: { enabled: true, theme: 'tides' }, layer: 'calm', resetKey: 'g1:0' };
        const wrapper = mount(PixiBroadcastStage, {
            global: { stubs: { BroadcastLayer: BroadcastLayerStub, PixiGame: SoundTable } },
            props: { frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast', sound },
        });
        for (let frame = 1; frame < all.length; frame += 1) await wrapper.setProps({ frameIndex: frame });
        const heard = wrapper.findComponent(SoundTable).props('sound');
        expect(heard.settings).toEqual(sound.settings);
        expect(heard.layer).toBe('calm');
        const cues = (wrapper.emitted('broadcast-cue') ?? []).map(([cue]) => cue);
        if (cues.some(cue => cue.kind === 'tension')) expect(heard.tension).toBe(cues.filter(cue => cue.kind === 'tension').at(-1).level);
        if (cues.some(cue => cue.kind === 'sound')) expect(heard.stinger).toMatchObject({ sound: cues.filter(cue => cue.kind === 'sound').at(-1).cue });
        expect(cues.some(cue => cue.kind === 'tension' || cue.kind === 'sound')).toBe(true);
        // A new game forgets the tension until the director speaks again.
        await wrapper.setProps({ sound: { ...sound, resetKey: 'g2:0' } });
        expect(wrapper.findComponent(SoundTable).props('sound').tension).toBeNull();
        // Without the prop, the table stays silent.
        await wrapper.setProps({ sound: undefined });
        expect(wrapper.findComponent(SoundTable).props('sound')).toBeNull();
    });

    test('replay: the host scene is shown when given, the frames only feed the director', async () => {
        const all = scenes();
        const rich = { ...all[3], rich: true };
        const wrapper = mountStage({ frameIndex: 3, scene: rich, scenes: all, settings: 'broadcast' });
        await nextTick();
        expect(wrapper.findComponent(PixiGameStub).props('scene').rich).toBe(true);
    });

    test('replay: a match context arriving late still plays the opening shot and hold', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: null, scenes: all, settings: 'broadcast' });
        await nextTick();
        const holdsBefore = wrapper.emitted('hold')?.length ?? 0;
        await wrapper.setProps({ matchContext: duelContext });
        await passSting();
        const kinds = wrapper.findComponent(BroadcastLayerStub).props('cues').map(cue => cue.kind);
        expect(kinds).toContain('coldOpen');
        expect(wrapper.emitted('hold').length).toBeGreaterThan(holdsBefore);
    });

    test('overlays get the table seat colours: the local player is seat a even when listed second', async () => {
        const all = scenes();
        const base = all[0];
        const swapped = { ...base, players: [base.players[1], { ...base.players[0], local: true }] };
        const wrapper = mountStage({ frameIndex: 0, scene: swapped, scenes: all, settings: 'broadcast' });
        await nextTick();
        const players = wrapper.findComponent(BroadcastLayerStub).props('players');
        const local = players.find(player => player.id === base.players[0].id);
        const other = players.find(player => player.id === base.players[1].id);
        expect(local.color).toBe('#f5a623');
        expect(other.color).toBe('#56b4e9');
    });

    test('directed: the table win bar follows the director and is 100/0 on the last frame', async () => {
        const all = scenes();
        const last = all.length - 1;
        const wrapper = mountStage({ frameIndex: last, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        await nextTick();
        const shown = wrapper.findComponent(PixiGameStub).props('scene');
        expect([0, 1]).toContain(shown.evaluation);
        const spectator = mountStage({ frameIndex: last, matchContext: duelContext, scenes: all, settings: 'spectator' });
        await nextTick();
        expect(spectator.findComponent(PixiGameStub).props('scene').evaluation).toBe(all[last].evaluation);
    });

    test('directed with a ready context: the opening and highlight images are preloaded; spectator does not preload', async () => {
        images.preloadBroadcastImages.mockClear();
        const all = scenes();
        mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'spectator' });
        expect(images.preloadBroadcastImages).not.toHaveBeenCalled();
        mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        expect(images.preloadBroadcastImages).toHaveBeenCalled();
        const [context, frames, options] = images.preloadBroadcastImages.mock.calls[0];
        expect(context).toBe(duelContext);
        expect(frames.length).toBe(all.length);
        expect(options.extraFrames.length).toBeGreaterThan(0);
    });

    test('while the intro is on screen the table bar shows the opening odds the intro quotes', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        await nextTick();
        await wrapper.setProps({ frameIndex: 1 });
        const layer = wrapper.findComponent(BroadcastLayerStub);
        const opening = wrapper.vm.director.momentumAt(0);
        const seatA = all[1].players.find(player => player.local) ?? all[1].players[0];
        expect(layer.props('cues').some(cue => cue.kind === 'intro' || cue.kind === 'coldOpen')).toBe(true);
        expect(wrapper.findComponent(PixiGameStub).props('scene').evaluation).toBe(opening.byPlayer[seatA.id]);
    });

    test('cues expire after their duration', async () => {
        const all = scenes();
        const wrapper = mountStage({ frameIndex: 0, matchContext: duelContext, scenes: all, settings: 'broadcast' });
        await passSting();
        expect(wrapper.findComponent(BroadcastLayerStub).props('cues').length).toBeGreaterThan(0);
        vi.advanceTimersByTime(8000);
        vi.setSystemTime(Date.now() + 8000);
        vi.advanceTimersByTime(200);
        await nextTick();
        const left = wrapper.findComponent(BroadcastLayerStub).props('cues');
        expect(left.every(cue => cue.kind === 'outro')).toBe(true);
    });

    test('live broadcast: the table runs behind the newest frame by the buffer', async () => {
        const all = scenes();
        const wrapper = mountStage({ bufferFrames: 3, matchContext: duelContext, scene: all[0], settings: 'broadcast' });
        for (let index = 1; index < 8; index += 1) await wrapper.setProps({ scene: all[index] });
        // 8 frames known, 3 of delay: at most frame 4 may be shown, and the clock walks there.
        for (let step = 0; step < 100; step += 1) {
            vi.setSystemTime(Date.now() + 500);
            vi.advanceTimersByTime(100);
        }
        await nextTick();
        const shown = wrapper.findComponent(PixiGameStub).props('scene');
        expect(all.findIndex(scene => scene.players === toRaw(shown.players))).toBe(4);
    });

    test.each([2, 4])('live broadcast, %i players: a context that arrives late completes the intro, never plays it again', async count => {
        const all = scenes().map(scene => ({ ...scene, players: Array.from({ length: count }, (_, index) => ({ ...scene.players[index % 2], id: `p${index}`, name: `Player ${index + 1}` })) }));
        const wrapper = mountStage({ bufferFrames: 3, matchContext: null, scene: all[0], settings: 'broadcast' });
        for (let index = 1; index < 5; index += 1) await wrapper.setProps({ scene: all[index] });
        const layer = wrapper.findComponent(BroadcastLayerStub);
        const intros = new Set();
        let gone = false;
        const watchIntro = async ms => {
            for (let step = 0; step < ms / 100; step += 1) {
                await vi.advanceTimersByTimeAsync(100);
                const intro = layer.props('cues').find(cue => cue.kind === 'intro');
                if (intro) {
                    expect(gone).toBe(false);
                    intros.add(intro.id);
                } else gone = intros.size > 0;
            }
        };
        await watchIntro(1000);
        expect(intros.size).toBe(1);
        expect(layer.props('players').map(player => player.name)).toEqual(all[0].players.map(player => player.name));
        await wrapper.setProps({ matchContext: { ...duelContext, status: 'pending' } });
        await watchIntro(1000);
        await wrapper.setProps({ matchContext: duelContext });
        await watchIntro(1000);
        expect(gone).toBe(false);
        expect(layer.props('matchContext')).toEqual(duelContext);
        await watchIntro(20000);
        expect(intros.size).toBe(1);
        expect(gone).toBe(true);
    });

    test('live broadcast: card images that arrive late also reach the buffered frames', async () => {
        const card = (id, name, imageUrl = '') => ({ id, imageUrl, name, typeLine: 'Land' });
        const table = (turn, imageUrl) => ({
            players: [{ battlefield: [card('a1', 'Forest', imageUrl)], hand: [card('a2', 'Swamp')], id: 'a', life: 20, name: 'A' }, { battlefield: [], id: 'b', life: 20, name: 'B' }],
            stack: [], turn,
        });
        const wrapper = mountStage({ bufferFrames: 3, scene: table(1), settings: 'broadcast' });
        const shown = () => wrapper.findComponent(PixiGameStub).props('scene');
        expect(shown().players[0].battlefield[0].imageUrl).toBe('');
        await wrapper.setProps({ scene: table(2, '/forest.jpg') });
        // Still the first, delayed frame, now with the image; an unknown one stays empty.
        expect(shown().turn).toBe(1);
        expect(shown().players[0].battlefield[0].imageUrl).toBe('/forest.jpg');
        expect(shown().players[0].hand[0].imageUrl).toBe('');
    });

    test('live: who the game waits for shows once the stage has no frame left to play', async () => {
        const all = scenes();
        const activity = { elapsedMs: 5000, phase: 'computing', startedAtUnixMs: 1 };
        const plain = mountStage({ activity, scene: all[0], settings: 'spectator' });
        expect(plain.findComponent(PixiGameStub).props('activity')).toEqual(activity);

        const wrapper = mountStage({ activity, bufferFrames: 3, matchContext: duelContext, scene: all[0], settings: 'broadcast' });
        for (let index = 1; index < 8; index += 1) await wrapper.setProps({ scene: all[index] });
        const table = wrapper.findComponent(PixiGameStub);
        expect(table.props('activity')).toMatchObject({ ...activity, behind: expect.any(Number) });
        expect(table.props('activity').behind).toBeGreaterThan(0);
        await vi.advanceTimersByTimeAsync(60000);
        await nextTick();
        expect(table.props('activity')).toEqual(activity);
        await wrapper.setProps({ activity: { ...activity, behind: 2 }, scene: all[8] });
        expect(table.props('activity').behind).toBeGreaterThan(2);

        // A replay waits for no one.
        const replay = mountStage({ activity, frameIndex: 0, scenes: all, settings: 'spectator' });
        expect(replay.findComponent(PixiGameStub).props('activity')).toBeNull();
    });

    describe('live, a series of games', () => {
        const game = key => scenes().map(scene => ({ ...scene, gameKey: key }));
        const shown = wrapper => toRaw(wrapper.findComponent(PixiGameStub).props('scene'));
        const kinds = wrapper => wrapper.findComponent(BroadcastLayerStub).props('cues').map(cue => cue.kind);
        async function run(ms) {
            await vi.advanceTimersByTimeAsync(ms);
            await nextTick();
        }

        test('broadcast: the summary gives way to the next game, with its own intro', async () => {
            const [first, second] = [game('one'), game('two')];
            const wrapper = mountStage({ bufferFrames: 3, matchContext: duelContext, scene: first[0], settings: 'broadcast' });
            for (const scene of first.slice(1)) await wrapper.setProps({ scene });
            await wrapper.setProps({ scene: second[0] });
            // The first game still plays to its end: the next one never cuts it.
            await run(10000);
            expect(shown(wrapper).gameKey).toBe('one');
            let sawSummary = false;
            for (let step = 0; step < 600 && shown(wrapper).gameKey === 'one'; step += 1) {
                sawSummary ||= kinds(wrapper).includes('outro');
                await run(500);
            }
            expect(sawSummary).toBe(true);
            expect(shown(wrapper).gameKey).toBe('two');
            expect(kinds(wrapper)).not.toContain('outro');
            for (const scene of second.slice(1, 8)) await wrapper.setProps({ scene });
            await run(200);
            expect(kinds(wrapper)).toContain('intro');
            await run(20000);
            expect(shown(wrapper).players).toBe(second[4].players);
        });

        test('broadcast: a game stopped without a result also gives way', async () => {
            const [first, second] = [game('one'), game('two')];
            const wrapper = mountStage({ bufferFrames: 3, matchContext: duelContext, scene: first[0], settings: 'broadcast' });
            for (const scene of first.slice(1, 6)) await wrapper.setProps({ scene });
            await wrapper.setProps({ scene: second[0] });
            await run(30000);
            expect(shown(wrapper).gameKey).toBe('two');
        });

        test('spectator, and a change to it: the newest game at once', async () => {
            const [first, second] = [game('one'), game('two')];
            const plain = mountStage({ scene: first[0], settings: 'spectator' });
            await plain.setProps({ scene: second[0] });
            expect(shown(plain)).toBe(second[0]);
            const wrapper = mountStage({ scene: first[0], settings: 'broadcast' });
            await wrapper.setProps({ scene: second[0] });
            await wrapper.setProps({ scene: second[1] });
            await wrapper.setProps({ settings: 'spectator' });
            expect(shown(wrapper)).toBe(second[1]);
        });

        test('broadcast: a host faster than the stage does not leave it ever further behind', async () => {
            const long = Array.from({ length: 8 }, () => game('one').slice(0, 40)).flat().map(scene => ({ ...scene }));
            const wrapper = mountStage({ bufferFrames: 9, scene: long[0], settings: 'broadcast' });
            for (const scene of long.slice(1)) {
                await wrapper.setProps({ scene });
                await run(350);
            }
            const lag = long.length - 1 - wrapper.vm.displayFrame;
            expect(lag).toBeGreaterThanOrEqual(9);
            expect(lag).toBeLessThan(45);
        });
    });

    describe('camera', () => {
        const bounds = { height: 168, insets: { bottom: 200, left: 0, right: 0, top: 0 }, viewport: { height: 1080, width: 1920 }, width: 120, x: 900, y: 500 };
        const CameraGameStub = {
            name: 'PixiGame',
            props: ['scene', 'matchContext', 'labels', 'directed', 'camera'],
            methods: { getCardBounds: () => bounds },
            template: '<div class="table-stub"></div>',
        };
        function shots(settings) {
            const all = scenes();
            const wrapper = mount(PixiBroadcastStage, {
                global: { stubs: { BroadcastLayer: BroadcastLayerStub, PixiGame: CameraGameStub } },
                props: { frameIndex: 0, matchContext: duelContext, scenes: all, settings },
            });
            return { all, wrapper };
        }

        test('zooms the table canvas, aimed at the focus card, and tells the table it is directed', async () => {
            const { all, wrapper } = shots('broadcast');
            const table = () => wrapper.findComponent(CameraGameStub);
            expect(table().props('directed')).toBe(true);
            const seen = [];
            for (let frame = 1; frame < all.length; frame += 1) {
                await wrapper.setProps({ frameIndex: frame });
                if (table().props('camera')) seen.push(table().props('camera'));
            }
            expect(seen.length).toBeGreaterThan(0);
            const safe = pixiBroadcastSafeArea(1080);
            const expected = pixiCameraShot({ ...bounds, insets: safe });
            expect(seen).toContainEqual({ ...expected, clip: pixiCameraClip(expected, bounds.viewport, safe) });
            // On screen, the clip is exactly the safe area: 150 px top, 360 px sides, 170 px bottom.
            const shot = seen.find(entry => entry.clip);
            const toScreen = (local, origin) => origin + (local - origin) * shot.zoom;
            expect(toScreen(shot.clip.top, shot.y)).toBeCloseTo(150, 5);
            expect(toScreen(shot.clip.left, shot.x)).toBeCloseTo(360, 5);
            expect(toScreen(1080 - shot.clip.bottom, shot.y)).toBeCloseTo(1080 - 170, 5);
            expect(toScreen(1920 - shot.clip.right, shot.x)).toBeCloseTo(1920 - 360, 5);
            // The stage itself no longer scales: no transform on its own elements.
            expect(wrapper.find('.pixi-broadcast-stage__camera').exists()).toBe(false);
        });

        test('no zoom in 9:16, and the spectator preset is not directed', async () => {
            const portrait = shots({ format: '9:16', preset: 'broadcast' });
            for (let frame = 1; frame < portrait.all.length; frame += 1) {
                await portrait.wrapper.setProps({ frameIndex: frame });
                expect(portrait.wrapper.findComponent(CameraGameStub).props('camera')).toBeNull();
            }
            const spectator = shots('spectator');
            expect(spectator.wrapper.findComponent(CameraGameStub).props('directed')).toBe(false);
        });
    });
});

describe('PixiBroadcastStage win bar', () => {
    const favourite = { ...duelContext, favourite: { playerId: 'eli', samples: 900, winRate: 0.56 } };
    const tableScene = wrapper => wrapper.findComponent(PixiGameStub).props('scene');

    test('directed: the bar is the director series, replacing a host estimate', async () => {
        const all = scenes().map(scene => ({ ...scene, evaluation: 0.54, evaluationSource: 'estimate' }));
        const wrapper = mountStage({ frameIndex: 0, matchContext: favourite, scenes: all, settings: 'broadcast' });
        await nextTick();
        expect(tableScene(wrapper).evaluation).toBeCloseTo(0.44, 6);
        const values = [];
        for (const frame of [10, 30, 50]) {
            await wrapper.setProps({ frameIndex: frame });
            values.push(tableScene(wrapper).evaluation);
        }
        expect(new Set(values).size).toBe(3);
        expect(values).not.toContain(0.54);
        await wrapper.setProps({ frameIndex: all.length - 1 });
        expect(tableScene(wrapper)).toMatchObject({ evaluation: 0, evaluationSource: 'result' });
    });

    test('an AI evaluation from the host is kept until the result', async () => {
        const all = scenes().map(scene => ({ ...scene, evaluation: 0.7, evaluationSource: 'ai' }));
        const wrapper = mountStage({ frameIndex: 10, matchContext: favourite, scenes: all, settings: 'broadcast' });
        await nextTick();
        expect(tableScene(wrapper)).toMatchObject({ evaluation: 0.7, evaluationSource: 'ai' });
        await wrapper.setProps({ frameIndex: all.length - 1 });
        expect(tableScene(wrapper).evaluation).toBe(0);
    });

    test('live: a frame the director has not decided shows no bar', async () => {
        const all = scenes().map(scene => ({ ...scene, evaluation: 0.54 }));
        const wrapper = mountStage({ bufferFrames: 6, matchContext: favourite, scene: all[0], settings: 'broadcast' });
        await nextTick();
        expect(tableScene(wrapper).evaluation).toBeNull();
    });
});
