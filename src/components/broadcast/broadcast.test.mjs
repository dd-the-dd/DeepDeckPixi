import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, test, vi } from 'vitest';
import BroadcastCardImage from './BroadcastCardImage.vue';
import { broadcastImageUrls, preloadBroadcastImages } from './broadcastImages.mjs';
import BroadcastLayer from './BroadcastLayer.vue';
import BroadcastSettings from './BroadcastSettings.vue';
import CasterBubbles from './CasterBubbles.vue';
import ColdOpen from './ColdOpen.vue';
import DecklistDrawer from './DecklistDrawer.vue';
import IntroVersus from './IntroVersus.vue';
import LowerThird from './LowerThird.vue';
import OutroSummary from './OutroSummary.vue';
import PlanTracker from './PlanTracker.vue';
import Stinger from './Stinger.vue';
import TopThree from './TopThree.vue';
import {
    BROADCAST_PRESETS, BROADCAST_SEATS, broadcastSeats, findContextCard, formatPercent, mainPlan,
    matchingBroadcastPreset, momentumDomain, momentumPoints, normalizeBroadcastSettings, planPieces,
} from './broadcastModel.mjs';
import { defaultBroadcastLabels, fillBroadcastLabel } from '../../helpers/PixiBroadcastLabels.mjs';
import { pixiImageUrl } from '../../helpers/PixiImageUrl.mjs';
import { resolvePixiLabels } from '../../helpers/PixiLabels.mjs';

const img = name => `https://cards.scryfall.io/normal/front/${name}.jpg`;
const players = [{ id: 'p1', life: 20, name: 'Alpha' }, { id: 'p2', life: 20, name: 'Beta' }];

function deck(overrides = {}) {
    return {
        answers: [],
        archetype: 'Aggro',
        colors: ['R', 'W'],
        deckName: 'Boros Aggro',
        deckVersionId: 'v1',
        main: [
            { count: 4, imageUrl: img('adeline'), name: 'Adeline', rank: 1, tone: 'good', type: 'Legendary Creature' },
            { count: 4, imageUrl: img('bolt'), name: 'Lightning Bolt', rank: null, tone: 'bad', type: 'Instant' },
            { count: 20, imageUrl: img('mountain'), name: 'Mountain', rank: null, tone: null, type: 'Basic Land' },
        ],
        pilot: { kind: 'ai', label: 'AI v12' },
        plans: [
            { id: 'a', kind: 'tempo', label: 'Adeline beats', pieces: ['Adeline', 'Lightning Bolt', 'Ragavan'], share: 0.68, typicalTurn: 5 },
            { id: 'b', kind: 'burn', label: 'Burn out', pieces: ['Lightning Bolt'], share: 0.2, typicalTurn: 8 },
        ],
        rating: 1612,
        record: { losses: 3, wins: 14 },
        sideboard: [{ count: 2, imageUrl: img('solitude'), name: 'Solitude' }],
        top: [
            { imageUrl: img('adeline'), name: 'Adeline', reason: 'Carries 68 % of the wins.' },
            { imageUrl: img('ragavan'), name: 'Ragavan', reason: 'Extra mana.' },
            { imageUrl: img('bolt'), name: 'Lightning Bolt', reason: 'Finisher.' },
        ],
        ...overrides,
    };
}

const context = {
    event: { label: 'Legacy Challenge', score: '1-0', stage: 'Final' },
    favourite: { playerId: 'p1', samples: 2000, winRate: 0.61 },
    players: {
        p1: deck(),
        p2: deck({
            archetype: 'Control',
            deckName: 'Esper Control',
            main: [{ count: 4, imageUrl: img('solitude'), name: 'Solitude', rank: 1, tone: 'good' }],
            plans: [{ id: 'c', kind: 'control', label: 'Answer', pieces: ['Solitude'], share: 0.57, typicalTurn: 11 }],
            top: [{ imageUrl: img('solitude'), name: 'Solitude', reason: 'Free removal.' }],
        }),
    },
    status: 'ready',
};

const english = { broadcast: { coldOpenKicker: 'How did we get here?', outroWins: '{name} wins' } };

describe('broadcast model', () => {
    test('settings default to the broadcast preset and keep known values only', () => {
        const settings = normalizeBroadcastSettings({ format: '9:16', intro: false, level: 'expert', unknown: true });
        expect(settings.intro).toBe(false);
        expect(settings.casters).toBe(true);
        expect(settings.format).toBe('9:16');
        expect(settings.level).toBe('expert');
        expect(settings.unknown).toBeUndefined();
        expect(normalizeBroadcastSettings(null).format).toBe('16:9');
    });

    test('a preset is recognised only when every value matches', () => {
        expect(matchingBroadcastPreset(BROADCAST_PRESETS.short)).toBe('short');
        expect(matchingBroadcastPreset(BROADCAST_PRESETS.spectator)).toBe('spectator');
        expect(matchingBroadcastPreset({ ...BROADCAST_PRESETS.broadcast, music: false })).toBeNull();
        expect(BROADCAST_PRESETS.spectator.intro).toBe(false);
        expect(BROADCAST_PRESETS.short.intro).toBe(false);
        expect(BROADCAST_PRESETS.short.format).toBe('9:16');
    });

    test('seats get the colour-blind-safe palette with a glyph each; an explicit colour wins', () => {
        const seats = broadcastSeats([...players, { id: 'p3' }, { color: '#123456', id: 'p4' }]);
        expect(seats.get('p1')).toEqual(BROADCAST_SEATS.a);
        expect(seats.get('p2')).toEqual(BROADCAST_SEATS.b);
        expect(seats.get('p3').glyph).toBe('▲');
        expect(seats.get('p4')).toEqual({ color: '#123456', glyph: '■' });
    });

    test('card lookups, main plan and plan pieces read the match context', () => {
        expect(findContextCard(context, 'Solitude')).toEqual({ imageUrl: img('solitude'), name: 'Solitude', playerId: 'p1', typeLine: '' });
        expect(findContextCard(context, 'Adeline').typeLine).toBe('Legendary Creature');
        expect(findContextCard(context, 'Solitude', 'p2').playerId).toBe('p2');
        expect(findContextCard(context, 'Nope')).toBeNull();
        expect(mainPlan(context.players.p1).id).toBe('a');
        const pieces = planPieces(context.players.p1.plans[0], context.players.p1.main, ['Adeline'], ['Lightning Bolt'], defaultBroadcastLabels);
        expect(pieces.map(piece => piece.state)).toEqual(['have', 'cut', 'missing']);
        expect(pieces[1].stateLabel).toBe(defaultBroadcastLabels.planCut);
        expect(pieces[2].imageUrl).toBe('');
    });

    test('momentum points rise with the player share across the frame span', () => {
        const points = momentumPoints([
            { byPlayer: { p1: 0.5 }, frame: 10 },
            { byPlayer: { p2: 1 }, frame: 15 },
            { byPlayer: { p1: 1 }, frame: 20 },
        ], 'p1', 100, 50);
        expect(points).toEqual([{ frame: 10, x: 0, y: 25 }, { frame: 20, x: 100, y: 0 }]);
        expect(momentumPoints([], 'p1')).toEqual([]);
    });

    test('labels: French defaults, host overrides through the broadcast group, placeholders', () => {
        expect(resolvePixiLabels().broadcast.coldOpenKicker).toBe('Comment en est-on arrivé là ?');
        expect(resolvePixiLabels(english).broadcast.coldOpenKicker).toBe('How did we get here?');
        expect(resolvePixiLabels(english).broadcast.keyCard).toBe('Carte clé');
        expect(fillBroadcastLabel('{name} wins {x}', { name: 'Esper' })).toBe('Esper wins {x}');
        expect(formatPercent(0.61, 'en-US')).toBe('61%');
    });

    test('Scryfall images go through the host image cache', () => {
        expect(pixiImageUrl(img('a'))).toBe('/api/scryfall-images/normal/front/a.jpg');
        expect(pixiImageUrl('/local.png')).toBe('/local.png');
        expect(pixiImageUrl('')).toBe('');
    });
});

describe('BroadcastLayer', () => {
    const mountLayer = props => mount(BroadcastLayer, { props: { matchContext: context, players, ...props } });

    test('renders nothing but the frame without cues, and works without a match context', () => {
        const wrapper = mountLayer({ cues: [], matchContext: null });
        expect(wrapper.find('[data-test=broadcast-layer]').exists()).toBe(true);
        expect(wrapper.find('[data-test=intro]').exists()).toBe(false);
        const intro = mountLayer({ cues: [{ kind: 'intro' }], matchContext: { status: 'pending' } });
        expect(intro.findAll('[data-test=intro-deck]').map(node => node.text())).toEqual([
            expect.stringContaining('Alpha'), expect.stringContaining('Beta'),
        ]);
        expect(intro.find('[data-test=intro-odds]').exists()).toBe(false);
    });

    test('one full-screen shot at a time: cold open, then outro, then intro', () => {
        const wrapper = mountLayer({ cues: [{ kind: 'intro' }, { frame: 4, kind: 'coldOpen', text: 'Hook' }, { kind: 'lowerThird', tag: 'T3', text: 'x' }] });
        expect(wrapper.find('[data-test=cold-open]').exists()).toBe(true);
        expect(wrapper.find('[data-test=intro]').exists()).toBe(false);
        expect(wrapper.find('[data-test=lower-third]').exists()).toBe(false);
    });

    test('settings switch each element off', async () => {
        const cues = [
            { kind: 'lowerThird', playerId: 'p2', tag: 'Combat', text: 'Seven damage. Big.' },
            { kind: 'stinger', text: 'Plan cut', tone: 'cut' },
            { kind: 'caster', role: 'playByPlay', text: 'Go.' },
            { kind: 'caster', role: 'color', text: 'Wow.' },
            { cue: 'lethal', kind: 'sound' },
            { kind: 'tension', level: 0.4 },
            null,
        ];
        const wrapper = mountLayer({ cues });
        expect(wrapper.find('[data-test=lower-third]').text()).toContain('Combat');
        expect(wrapper.find('[data-test=lower-third]').text()).toContain('●');
        expect(wrapper.find('[data-test=stinger]').classes()).toContain('is-cut');
        // One channel per fact: a lower third silences the casters in every format.
        expect(wrapper.findAll('[data-test=caster-line]')).toHaveLength(0);
        await wrapper.setProps({ settings: { lowerThirds: false } });
        expect(wrapper.findAll('[data-test=caster-line]')).toHaveLength(2);
        await wrapper.setProps({ settings: { casters: false, lowerThirds: false, stingers: false } });
        expect(wrapper.find('[data-test=lower-third]').exists()).toBe(false);
        expect(wrapper.find('[data-test=stinger]').exists()).toBe(false);
        expect(wrapper.find('[data-test=casters]').exists()).toBe(false);
        await wrapper.setProps({ cues: [{ kind: 'intro' }], settings: { intro: false } });
        expect(wrapper.find('[data-test=intro]').exists()).toBe(false);
    });

    test('9:16 keeps one caption: the lower third wins over casters', async () => {
        const cues = [{ kind: 'caster', role: 'playByPlay', text: 'One.' }, { kind: 'caster', role: 'color', text: 'Two.' }];
        const wrapper = mountLayer({ cues, settings: { format: '9:16' } });
        expect(wrapper.classes()).toContain('is-portrait');
        expect(wrapper.findAll('[data-test=caster-line]').map(node => node.text())).toEqual([expect.stringContaining('Two.')]);
        await wrapper.setProps({ cues: [...cues, { kind: 'lowerThird', tag: 'T', text: 'x' }] });
        expect(wrapper.find('[data-test=casters]').exists()).toBe(false);
    });

    test('cold open cards and reason come from the analysis highlights, answer first', () => {
        const analysis = {
            highlights: [
                { cardName: 'Adeline', frame: 9, kind: 'keyCard', playerId: 'p1', score: 0.9 },
                { cardName: 'Solitude', frame: 9, kind: 'lineCut', playerId: 'p2', score: 0.95 },
                { cardName: 'Lightning Bolt', frame: 3, kind: 'lifeSwing', playerId: 'p1', score: 1 },
            ],
            momentum: [],
        };
        const wrapper = mountLayer({ analysis, cues: [{ frame: 9, kind: 'coldOpen', text: 'One card.' }], labels: english });
        const cards = wrapper.findAll('.bc-cold__card [role=img]');
        expect(cards.map(card => card.attributes('aria-label'))).toEqual(['Solitude', 'Adeline']);
        expect(cards[0].find('img').attributes('src')).toBe('/api/scryfall-images/normal/front/solitude.jpg');
        expect(wrapper.find('[data-test=shot-reason]').text()).toBe('Plan coupé');
        expect(wrapper.find('[data-test=cold-open-kicker]').text()).toBe('How did we get here?');
    });

    test('the layer flags a playing stinger, so the stage can hide its lead line', async () => {
        const wrapper = mountLayer({ cues: [], settings: { format: '9:16' } });
        expect(wrapper.classes()).not.toContain('has-stinger');
        await wrapper.setProps({ cues: [{ kind: 'stinger', text: 'Plan cut', tone: 'cut' }] });
        expect(wrapper.classes()).toContain('has-stinger');
    });

    test('the stinger shows the card it is about beside the stamp', () => {
        const wrapper = mountLayer({ cues: [{ cardName: 'Solitude', kind: 'stinger', playerId: 'p2', text: 'Plan cut', tone: 'cut' }] });
        expect(wrapper.find('.bc-stinger__card [role=img]').attributes('aria-label')).toBe('Solitude');
        expect(wrapper.find('[data-test=plan-line]').exists()).toBe(true);
    });

    test('the decklist drawer opens for a player and closes back through the model', async () => {
        const wrapper = mountLayer({ cues: [], decklistPlayerId: 'p2' });
        expect(wrapper.find('[data-test=decklist]').text()).toContain('Esper Control');
        await wrapper.find('[data-test=decklist]').trigger('keydown', { key: 'Escape' });
        expect(wrapper.emitted('update:decklistPlayerId')).toEqual([[null]]);
        await wrapper.findAll('[data-test=decklist-tab]')[0].trigger('click');
        expect(wrapper.emitted('update:decklistPlayerId')[1]).toEqual(['p1']);
        await wrapper.setProps({ settings: { decklists: false } });
        expect(wrapper.find('[data-test=decklist]').exists()).toBe(false);
    });
});

describe('IntroVersus', () => {
    test('two decks side by side with facts, top three, plan line and the favourite odds', () => {
        const wrapper = mount(IntroVersus, { props: { matchContext: context, players } });
        const decks = wrapper.findAll('[data-test=intro-deck]');
        expect(decks).toHaveLength(2);
        expect(decks[0].text()).toContain('Boros Aggro');
        expect(decks[0].text()).toContain('14–3');
        expect(decks[0].text()).toContain('Cote 1612');
        expect(decks[0].text()).toContain('Tour 5');
        expect(decks[0].text()).toContain('◆');
        expect(decks[1].classes()).toContain('is-right');
        expect(decks[0].findAll('[data-test=intro-top] li')).toHaveLength(3);
        expect(decks[0].findAll('[data-test=plan-node]')).toHaveLength(3);
        expect(wrapper.find('.bc-intro__event').text()).toBe('Legacy Challenge · Final · 1-0');
        const odds = wrapper.find('[data-test=intro-odds]');
        expect(odds.text()).toContain('Boros Aggro favori');
        expect(odds.text()).toContain('2');
        expect(odds.find('.bc-odds__bar i').attributes('style')).toContain('61%');
    });

    test('top three and plan follow their settings; four players use a 2 x 2 grid', () => {
        const four = [...players, { id: 'p3', name: 'C' }, { id: 'p4', name: 'D' }];
        const wrapper = mount(IntroVersus, { props: { matchContext: context, players: four, showPlan: false, showTop: false } });
        expect(wrapper.find('.bc-intro__grid').classes()).toContain('has-4');
        expect(wrapper.find('[data-test=intro-top]').exists()).toBe(false);
        expect(wrapper.find('[data-test=intro-plan]').exists()).toBe(false);
        expect(wrapper.find('.bc-intro__vs').exists()).toBe(false);
        expect(wrapper.find('.bc-odds__bar').exists()).toBe(false);
        expect(wrapper.find('[data-test=intro-odds]').text()).toContain('61');
    });
});

describe('overlay pieces', () => {
    test('ColdOpen keeps two cards at most and marks the key card', () => {
        const wrapper = mount(ColdOpen, {
            props: { cards: [{ name: 'A', role: 'answer' }, { name: 'B', role: 'key' }, { name: 'C' }], text: 'Hook' },
        });
        expect(wrapper.findAll('.bc-cold__card')).toHaveLength(2);
        expect(wrapper.find('.bc-cold__ribbon').text()).toContain(defaultBroadcastLabels.keyCard);
        expect(wrapper.find('h2').text()).toBe('Hook');
    });

    test('LowerThird reads the first sentence in bold and carries the seat glyph', () => {
        const wrapper = mount(LowerThird, { props: { color: '#56b4e9', glyph: '●', tag: 'Combat', text: 'Seven damage. Esper drops to 7.' } });
        expect(wrapper.find('strong').text()).toBe('Seven damage.');
        expect(wrapper.find('.bc-lower__text span').text()).toBe('Esper drops to 7.');
        expect(wrapper.find('.bc-lower__glyph').text()).toBe('●');
        expect(mount(LowerThird, { props: { tag: 'T', text: 'No split' } }).find('strong').text()).toBe('No split');
    });

    test('Stinger tones fall back to key', () => {
        expect(mount(Stinger, { props: { text: 'x', tone: 'lethal' } }).classes()).toContain('is-lethal');
        expect(mount(Stinger, { props: { text: 'x', tone: 'nope' } }).classes()).toContain('is-key');
        expect(mount(Stinger, { props: { text: 'x', tone: 'key' } }).find('[data-test=plan-line]').exists()).toBe(false);
    });

    test('CasterBubbles shows the newest line per role with initials, or only the newest line', () => {
        const lines = [
            { role: 'playByPlay', text: 'Old.' }, { role: 'color', text: 'Colour.' }, { role: 'playByPlay', text: 'New.' },
        ];
        const wrapper = mount(CasterBubbles, { props: { labels: { broadcast: { casterPlayByPlayName: 'Leo Martin' } }, lines } });
        const shown = wrapper.findAll('[data-test=caster-line]');
        expect(shown.map(node => node.find('.bc-caster__text').text())).toEqual(['New.', 'Colour.']);
        expect(shown[0].find('.bc-caster__avatar').text()).toBe('LM');
        const one = mount(CasterBubbles, { props: { limit: 1, lines } });
        expect(one.findAll('[data-test=caster-line]').map(node => node.find('.bc-caster__text').text())).toEqual(['New.']);
    });

    test('OutroSummary: headline from the winner, curve, one marker per frame, card of the match', () => {
        const wrapper = mount(OutroSummary, {
            props: {
                cardOfTheMatch: { name: 'Solitude', playerId: 'p2', reason: 'Swung it.' },
                highlights: [
                    { cardName: 'Solitude', frame: 5, score: 0.9 },
                    { cardName: 'Adeline', frame: 5, score: 0.5 },
                    { cardName: 'Bolt', frame: 0, score: 0.4 },
                ],
                labels: english,
                matchContext: context,
                momentum: [0, 5, 10].map(frame => ({ byPlayer: { p1: 0.6 - frame / 50, p2: 0.4 + frame / 50 }, frame })),
                momentumSource: 'ai',
                players,
                summary: { winnerId: 'p2' },
            },
        });
        expect(wrapper.find('h2').text()).toBe('Esper Control wins');
        expect(wrapper.findAll('.bc-outro__line')).toHaveLength(1);
        // Marks in time order, alternating above and below so labels never collide.
        expect(wrapper.findAll('[data-test=outro-mark]').map(node => [node.text(), node.attributes('data-side')]))
            .toEqual([['Bolt', 'above'], ['Solitude', 'below']]);
        expect(wrapper.findAll('[data-test=outro-highlights] li strong').map(node => node.text())).toEqual(['Solitude', 'Adeline', 'Bolt']);
        expect(wrapper.find('[data-test=outro-momentum] small').text()).toBe(defaultBroadcastLabels.momentumAi);
        expect(wrapper.find('[data-test=outro-card] img').attributes('src')).toContain('solitude.jpg');
        expect(wrapper.find('[data-test=outro-score]').exists()).toBe(false);
        const directed = mount(OutroSummary, {
            props: {
                markers: [{ frame: 0, label: 'Ragavan' }, { frame: 5, label: 'Solitude' }, { frame: 10, label: 'Lethal' }, { frame: 10, label: 'Extra' }],
                momentum: [0, 5, 10].map(frame => ({ byPlayer: { p1: 0.5, p2: 0.5 }, frame })),
                players,
            },
        });
        expect(directed.findAll('[data-test=outro-mark]').map(node => node.text())).toEqual(['Ragavan', 'Solitude', 'Lethal']);
        expect(mount(OutroSummary, { props: { players, summary: { score: '1-1', winnerId: 'p2' } } }).find('[data-test=outro-score]').text()).toBe('1-1');
        expect(mount(OutroSummary, { props: { players, summary: { text: 'Custom' } } }).find('h2').text()).toBe('Custom');
    });

    test('DecklistDrawer groups by type, shows sideboard, ranks and tones, and closes on Escape', async () => {
        const wrapper = mount(DecklistDrawer, { attachTo: document.body, props: { matchContext: context, open: true, playerId: 'p1', players } });
        const groups = wrapper.findAll('.bc-drawer__group h4').map(node => node.text());
        expect(groups).toEqual(['Créatures4', 'Éphémères4', 'Terrains20', 'Réserve2']);
        expect(wrapper.find('.bc-drawer__rank').text()).toBe('#1');
        expect(wrapper.find('.bc-drawer__tone.is-good').exists()).toBe(true);
        expect(wrapper.find('.bc-drawer__tone.is-bad').exists()).toBe(true);
        expect(wrapper.find('[data-test=decklist]').classes()).toContain('is-right');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(wrapper.emitted('close')).toHaveLength(1);
        await wrapper.setProps({ open: false });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(wrapper.emitted('close')).toHaveLength(1);
        wrapper.unmount();
    });

    test('DecklistDrawer without types keeps one main group', () => {
        const flat = { ...context, players: { p2: context.players.p2 } };
        const wrapper = mount(DecklistDrawer, { props: { matchContext: flat, open: true, playerId: 'p2', players } });
        expect(wrapper.findAll('.bc-drawer__group h4').map(node => node.text())).toEqual(['Deck principal4', 'Réserve2']);
        expect(wrapper.findAll('[data-test=decklist-tab]')).toHaveLength(0);
    });

    test('TopThree shows a tooltip with the reason on focus and opens the list', async () => {
        const wrapper = mount(TopThree, { props: { cards: context.players.p1.top, listButton: true, teleport: false } });
        expect(wrapper.findAll('[data-test=top-three-card]')).toHaveLength(3);
        await wrapper.findAll('[data-test=top-three-card]')[1].trigger('focus');
        const tip = wrapper.find('[data-test=top-three-tip]');
        expect(tip.text()).toContain('N° 2 dans ce matchup');
        expect(tip.text()).toContain('Extra mana.');
        await wrapper.findAll('[data-test=top-three-card]')[1].trigger('blur');
        expect(wrapper.find('[data-test=top-three-tip]').exists()).toBe(false);
        await wrapper.find('[data-test=top-three-list]').trigger('click');
        expect(wrapper.emitted('open-list')).toHaveLength(1);
        expect(mount(TopThree, { props: { cards: [] } }).find('[data-test=top-three]').exists()).toBe(false);
    });

    test('PlanTracker lights found pieces and slices the line at a cut', () => {
        const wrapper = mount(PlanTracker, {
            props: { cards: context.players.p1.main, cut: ['Lightning Bolt'], found: ['Adeline', 'Ragavan'], plan: context.players.p1.plans[0] },
        });
        const nodes = wrapper.findAll('[data-test=plan-node]');
        expect(nodes.map(node => node.attributes('data-state'))).toEqual(['have', 'cut', 'have']);
        expect(nodes[2].classes()).toContain('is-after-cut');
        expect(wrapper.find('.bc-line__slash').exists()).toBe(true);
        expect(wrapper.find('.bc-plan__share').text()).toContain('68');
        expect(mount(PlanTracker, { props: { plan: null } }).find('[data-test=plan-tracker]').exists()).toBe(false);
    });

    test('BroadcastSettings emits whole settings for presets, toggles, format and level', async () => {
        const wrapper = mount(BroadcastSettings, { props: { settings: BROADCAST_PRESETS.broadcast } });
        expect(wrapper.find('[data-test=settings-preset]').element.value).toBe('broadcast');
        await wrapper.find('[data-test=settings-preset]').setValue('short');
        expect(wrapper.emitted('update:settings')[0][0]).toEqual(normalizeBroadcastSettings(BROADCAST_PRESETS.short));
        await wrapper.find('[data-test=settings-music]').setValue(false);
        expect(wrapper.emitted('update:settings')[1][0]).toMatchObject({ format: '16:9', music: false });
        await wrapper.find('[data-test="settings-format-9:16"]').trigger('click');
        expect(wrapper.emitted('update:settings')[2][0].format).toBe('9:16');
        await wrapper.find('[data-test=settings-level-expert]').trigger('click');
        expect(wrapper.emitted('update:settings')[3][0].level).toBe('expert');
        await wrapper.setProps({ settings: { ...BROADCAST_PRESETS.broadcast, music: false } });
        await nextTick();
        expect(wrapper.find('[data-test=settings-preset] option').text()).toBe(defaultBroadcastLabels.presetCustom);
    });
});

describe('pass 2: images, queues and clean unmounts', () => {
    afterEach(() => { vi.useRealTimers(); });

    test('the card image shows a designed fallback until the image loads, then fades it in', async () => {
        const wrapper = mount(BroadcastCardImage, { props: { color: '#f5a623', imageUrl: img('bolt'), name: 'Lightning Bolt', typeLine: 'Instant' } });
        const art = () => wrapper.find('[data-test=card-art]');
        const fallback = wrapper.find('[data-test=card-fallback]');
        expect(fallback.text()).toContain('Lightning Bolt');
        expect(fallback.text()).toContain('Instant');
        expect(art().attributes('style')).toContain('#f5a623');
        expect(wrapper.find('img').attributes('src')).toBe('/api/scryfall-images/normal/front/bolt.jpg');
        expect(art().classes()).not.toContain('is-loaded');
        await wrapper.find('img').trigger('load');
        expect(art().classes()).toContain('is-loaded');
        await wrapper.setProps({ imageUrl: img('ragavan') });
        expect(art().classes()).not.toContain('is-loaded');
        // A first failure tries once more; the fallback stays up meanwhile.
        await wrapper.find('img').trigger('error');
        expect(wrapper.find('img').exists()).toBe(true);
        expect(art().classes()).not.toContain('is-loaded');
        await wrapper.find('img').trigger('error');
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.find('[data-test=card-fallback]').text()).toContain('Lightning Bolt');
        const empty = mount(BroadcastCardImage, { props: { manaCost: '{R}{W/U}', name: 'Ragavan, Nimble Pilferer' } });
        expect(empty.find('img').exists()).toBe(false);
        expect(empty.text()).toContain('Ragavan');
        // Mana symbols and a monogram make the fallback read as a card.
        expect(empty.findAll('.pixi-card-art__mana i').map(node => node.text())).toEqual(['R', 'WU']);
        expect(empty.find('.pixi-card-art__window b').text()).toBe('RN');
    });

    test('the intro rank badge sits outside the card, which shows its type line while loading', () => {
        const wrapper = mount(IntroVersus, { props: { matchContext: context, players } });
        const first = wrapper.find('[data-test=intro-top] li');
        expect(first.find('.bc-deck__rank').exists()).toBe(true);
        expect(first.find('[data-test=card-image] .bc-deck__rank').exists()).toBe(false);
        expect(first.find('[data-test=card-fallback]').text()).toContain('Legendary Creature');
    });

    test('image URLs: decks of a ready context, then the first frames and the highlight frames, deduplicated', () => {
        const scene = name => ({ players: [{ battlefield: [{ imageUrl: img(name) }] }], stack: [{ imageUrl: img('bolt') }] });
        const scenes = [scene('f0'), scene('f1'), scene('f2'), scene('f3')];
        const urls = broadcastImageUrls(context, scenes, { extraFrames: [3, 99], frames: 2 });
        expect(urls).toContain('/api/scryfall-images/normal/front/adeline.jpg');
        expect(urls).toContain('/api/scryfall-images/normal/front/f1.jpg');
        expect(urls).toContain('/api/scryfall-images/normal/front/f3.jpg');
        expect(urls).not.toContain('/api/scryfall-images/normal/front/f2.jpg');
        expect(new Set(urls).size).toBe(urls.length);
        expect(broadcastImageUrls({ status: 'loading' }, null)).toEqual([]);
    });

    test('preloadBroadcastImages resolves when every image settles, or at the timeout', async () => {
        const made = [];
        const createImage = () => { const image = {}; made.push(image); return image; };
        const done = preloadBroadcastImages(context, [], { createImage });
        made.forEach((image, index) => (index === 0 ? image.onerror() : image.onload()));
        const result = await done;
        expect(result.timedOut).toBe(false);
        expect(result.failed).toHaveLength(1);
        expect(result.loaded).toHaveLength(made.length - 1);
        expect(made[0].src).toMatch(/^\/api\/scryfall-images\//);

        vi.useFakeTimers();
        const slow = preloadBroadcastImages(context, [], { createImage: () => ({}), timeoutMs: 1500 });
        vi.advanceTimersByTime(1500);
        const late = await slow;
        expect(late.timedOut).toBe(true);
        expect(late.loaded).toEqual([]);
        expect((await preloadBroadcastImages(null)).urls).toEqual([]);
    });

    test('stingers queue: one at a time, the next after the previous one\'s duration', async () => {
        vi.useFakeTimers();
        const cues = [
            { frame: 4, kind: 'stinger', text: 'PLAN CUT', tone: 'cut' },
            { durationMs: 500, frame: 4, kind: 'stinger', text: 'LETHAL CHECK', tone: 'lethal' },
        ];
        const wrapper = mount(BroadcastLayer, { props: { cues, players } });
        expect(wrapper.findAll('[data-test=stinger]').map(node => node.text())).toEqual(['PLAN CUT']);
        vi.advanceTimersByTime(1800);
        await nextTick();
        expect(wrapper.find('[data-test=stinger]').text()).toContain('LETHAL CHECK');
        expect(wrapper.text()).not.toContain('PLAN CUT');
        vi.advanceTimersByTime(500);
        await nextTick();
        expect(wrapper.find('[data-test=stinger]').exists()).toBe(false);
        // A seek away and back replays the stingers.
        await wrapper.setProps({ cues: [] });
        await wrapper.setProps({ cues });
        expect(wrapper.find('[data-test=stinger]').text()).toContain('PLAN CUT');
    });

    test('lower thirds, stingers and casters stay hidden under a cold open or intro', async () => {
        const overlays = [
            { kind: 'lowerThird', playerId: 'p1', tag: 'Key card', text: 'Adeline.' },
            { kind: 'stinger', text: 'KEY', tone: 'key' },
            { kind: 'caster', speaker: 'pbp', text: 'Here we go.' },
        ];
        const wrapper = mount(BroadcastLayer, { props: { cues: [{ frame: 0, kind: 'coldOpen', text: 'Cut.' }, ...overlays], matchContext: context, players } });
        expect(wrapper.find('[data-test=cold-open]').exists()).toBe(true);
        expect(wrapper.find('[data-test=lower-third]').exists()).toBe(false);
        expect(wrapper.find('[data-test=stinger]').exists()).toBe(false);
        expect(wrapper.find('[data-test=caster-line]').exists()).toBe(false);
        await wrapper.setProps({ cues: [{ kind: 'intro' }, ...overlays] });
        expect(wrapper.find('[data-test=lower-third]').exists()).toBe(false);
    });

    test('overlays unmount when their cues end: no leftover nodes across seeks', async () => {
        const wrapper = mount(BroadcastLayer, { props: { cues: [], matchContext: context, players } });
        const baseline = wrapper.findAll('*').length;
        for (let frame = 0; frame < 6; frame += 1) {
            await wrapper.setProps({ cues: [
                { frame, kind: 'lowerThird', playerId: 'p1', tag: 'Tag', text: `Line ${frame}.` },
                { frame, kind: 'stinger', text: `S${frame}`, tone: 'key' },
                { frame, kind: 'caster', speaker: 'pbp', text: `Caster ${frame}.` },
            ] });
        }
        await wrapper.setProps({ cues: [] });
        await new Promise(resolve => setTimeout(resolve, 400));
        expect(wrapper.findAll('*').length).toBe(baseline);
        expect(wrapper.html()).not.toContain('display: none');
    });
});

describe('one win number', () => {
    test('IntroVersus reads the odds on frame 0 of the momentum series, else the favourite', () => {
        const opening = mount(IntroVersus, { props: { matchContext: context, opening: { p1: 0.61, p2: 0.39 }, players } });
        expect(opening.find('[data-test=intro-odds]').text()).toContain('Boros Aggro favori');
        expect(opening.find('.bc-odds__bar i').attributes('style')).toContain('61%');
        // No context favourite: the series' leader at frame 0, without a sample count.
        const noFavourite = { ...context, favourite: null };
        const seriesOnly = mount(IntroVersus, { props: { matchContext: noFavourite, opening: { p1: 0.42, p2: 0.58 }, players } });
        expect(seriesOnly.find('[data-test=intro-odds]').text()).toContain('Esper Control favori');
        expect(seriesOnly.find('.bc-odds__bar i').attributes('style')).toContain('42%');
        expect(seriesOnly.find('.bc-odds__samples').exists()).toBe(false);
        expect(mount(IntroVersus, { props: { matchContext: noFavourite, opening: { p1: 0.5, p2: 0.5 }, players } })
            .find('[data-test=intro-odds]').exists()).toBe(false);
    });

    test('the outro chart fills its height with the data range and an even line', () => {
        expect(momentumDomain([{ byPlayer: { p1: 0.45 } }, { byPlayer: { p1: 0.66 } }], ['p1'])).toEqual([0.35, 0.76]);
        expect(momentumDomain([{ byPlayer: { p1: 0.5 } }], ['p1'])).toEqual([0.35, 0.65]);
        expect(momentumDomain([{ byPlayer: { p1: 0.02 } }], ['p1'])).toEqual([0, 0.3]);
        expect(momentumDomain([], ['p1'])).toEqual([0, 1]);
        const points = momentumPoints([{ byPlayer: { p1: 0.35 }, frame: 0 }, { byPlayer: { p1: 0.76 }, frame: 1 }], 'p1', 300, 120, [0.35, 0.76]);
        expect(points.map(point => point.y)).toEqual([120, 0]);
        const wrapper = mount(OutroSummary, {
            props: {
                momentum: [0, 5, 10].map(frame => ({ byPlayer: { p1: 0.45 + frame / 50, p2: 0.55 - frame / 50 }, frame })),
                players,
                summary: { winnerId: 'p1' },
            },
        });
        expect(wrapper.find('[data-test=outro-even]').text()).toBe(defaultBroadcastLabels.momentumEven);
        const path = wrapper.find('.bc-outro__line').attributes('d');
        const ys = [...path.matchAll(/[ML][\d.]+ ([\d.]+)/gu)].map(match => Number(match[1]));
        // A 20-point move fills half the plot (a fifth on a 0-100 axis).
        expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(60, 0);
    });

    test('outro markers wear their seat colour; the win sits on the winner line with its glyph', () => {
        const momentum = [0, 5, 10].map(frame => ({ byPlayer: { p1: 0.5 - frame / 40, p2: 0.5 + frame / 40 }, frame }));
        const duel = mount(OutroSummary, {
            props: {
                markers: [{ frame: 5, kind: 'lineCut', label: 'Bolt', playerId: 'p1' }, { frame: 10, kind: 'gameWon', label: 'VICTOIRE', playerId: 'p2' }],
                momentum,
                players,
                summary: { winnerId: 'p2' },
            },
        });
        const marks = duel.findAll('[data-test=outro-mark]');
        expect(marks[0].attributes('style')).toContain('--mark: #f5a623');
        expect(marks[1].attributes('style')).toContain('--mark: #56b4e9');
        expect(marks[1].text()).toBe('● VICTOIRE');
        const four = ['p1', 'p2', 'p3', 'p4'].map(id => ({ id, life: 20, name: id }));
        const quad = mount(OutroSummary, {
            props: {
                markers: [{ frame: 10, kind: 'gameWon', label: 'VICTOIRE', playerId: 'p3' }],
                momentum: [0, 5, 10].map(frame => ({ byPlayer: { p1: 0.25, p2: 0.25 - frame / 50, p3: 0.25 + frame / 25, p4: 0.25 - frame / 50 }, frame })),
                players: four,
                summary: { winnerId: 'p3' },
            },
        });
        const lines = quad.findAll('.bc-outro__line');
        expect(lines).toHaveLength(4);
        expect(lines.filter(line => line.classes().includes('is-faded'))).toHaveLength(3);
        expect(lines[2].attributes('style')).toContain('stroke-width: 3px');
        expect(lines[0].attributes('style')).toContain('stroke-width: 1.5px');
        // The win marker sits on p3's line end (0.65 in a 0-0.75 range), not on another line.
        const win = quad.find('[data-test=outro-mark]');
        expect(win.attributes('data-player')).toBe('p3');
        expect(win.text()).toBe('▲ VICTOIRE');
        expect(Number(win.attributes('style').match(/top: ([\d.]+)%/u)[1])).toBeCloseTo(13.3, 0);
    });
});
