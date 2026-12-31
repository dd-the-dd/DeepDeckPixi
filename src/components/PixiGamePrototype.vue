<template>
  <section
    ref="tableRoot"
    class="pixi-game-prototype pixi-table-b"
    :class="{
      'pixi-game-live': isPlay,
      'pixi-game-mobile-focus': mobileFocusEnabled,
      'pixi-table-multi': multiOpponent,
      'pixi-drawer-open': drawerOpen && drawerShown,
      [`pixi-view-${viewMode}`]: true,
      'pixi-spectator-duel': spectatorDuel,
      'pixi-spectator-multi': spectatorMulti,
      'pixi-portrait': portrait,
      'pixi-portrait-grid': portrait && tableLayout?.grid,
      'pixi-directed': directed,
      'pixi-sandbox': Boolean(sandboxBar),
      'pixi-table-passive': displayOpponents.length > 0 && displayOpponents.every(player => player.passive),
      'pixi-sandbox-dragging': Boolean(sandboxDrag),
    }"
    :data-mode="mode"
    :data-view-mode="viewMode"
    :data-format="portrait ? '9:16' : undefined"
    :style="seatColorVars"
    aria-label="Client de jeu PixiJS"
    @touchstart.passive="beginMobilePlayerSwipe"
    @touchend.passive="endMobilePlayerSwipe"
    @keydown.esc="sandboxGesture.cancel(); closeSandboxMenu(); closeKnownZone(); closeDecklist()"
    @contextmenu="sandboxTouch && $event.preventDefault()"
  >
    <PixiMatchSound
      v-if="sound"
      v-bind="sound"
      :scene="scene"
      @sound-state="emit('sound-state', $event)"
    />
    <div
      ref="canvasHost"
      class="pixi-game-canvas"
      :class="cameraSide && !directed ? `pixi-camera-${cameraSide}` : ''"
      :style="cameraShotStyle"
      :aria-busy="imageDiagnostics.loading > 0 ? 'true' : 'false'"
      :data-card-images-expected="imageDiagnostics.expected"
      :data-card-images-failed="imageDiagnostics.failed"
      :data-card-images-loading="imageDiagnostics.loading"
      :data-card-images-missing="imageDiagnostics.missing"
      :data-card-images-ready="imageDiagnostics.ready"
      :data-token-images-expected="imageDiagnostics.tokenExpected"
      :data-token-images-ready="imageDiagnostics.tokenReady"
    />

    <header v-if="!directed" class="pixi-game-corner">
      <div class="pixi-game-brand">
        <span class="pixi-game-live-dot" />
        <img
          v-if="brandLogoUrl"
          class="pixi-game-brand-logo"
          :src="brandLogoUrl"
          :alt="brandName"
        >
        <strong v-else class="pixi-game-brand-name">{{ brandName }}</strong>
        <span v-if="scene?.subtitle" class="pixi-game-subtitle" :title="scene.subtitle">{{ scene.subtitle }}</span>
      </div>
      <span v-if="showDiagnostics" class="pixi-game-mode">Oracle Engine · PixiJS / WebGL</span>
      <span v-if="showDiagnostics" class="pixi-game-frame-rate">{{ fps }} FPS</span>
    </header>

    <div v-if="scene?.outcome" class="pixi-game-outcome" role="status" aria-live="polite">
      <span>{{ scene.outcome.draw ? 'Game over' : 'Victory' }}</span>
      <strong>{{ scene.outcome.draw ? 'Draw game' : outcomeShout }}</strong>
      <small>{{ outcomeDetail }}</small>
    </div>

    <nav v-if="phaseTrackVisible && !directed" class="pixi-turn-track" :aria-label="labels.phaseTrack">
      <strong :title="turnLabel">{{ turnNumberLabel }}</strong>
      <ol>
        <li
          v-for="step in phaseSteps"
          :key="step.id"
          class="pixi-phase-step"
          :class="step.state"
          :data-phase-key="step.id"
          :aria-current="step.state === 'now' ? 'step' : undefined"
          :aria-label="labels.phaseNames[step.id]"
          :title="labels.phaseNames[step.id]"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" v-html="phaseIcons[step.icon]" />
          <span class="pixi-phase-tip">{{ labels.phaseNames[step.id] }}</span>
        </li>
      </ol>
    </nav>

    <template v-if="layers.plates">
      <div
        v-for="player in displayPlayers"
        :key="player.id"
        class="pixi-player-hud"
        :class="seatClasses(player)"
        :style="seatStyle(player)"
        :data-player-id="player.id"
      >
        <button
          type="button"
          class="pixi-avatar"
          :class="{
            turn: player.active,
            attacked: attackedPlayerIds.has(player.id),
            targetable: player.targetable,
          }"
          :style="avatarStyle(player)"
          :disabled="isLiveGame && !player.targetable && !sandboxBar"
          :aria-label="`${player.name} · ${player.life}`"
          @click="handlePlayerClick(player, $event)"
        >
          <span v-if="!playerAvatarUrl(player)" class="pixi-avatar-initial">{{ playerInitial(player) }}</span>
          <span
            class="pixi-life-orb"
            :class="{ local: player.local, hit: orbHits[player.id]?.delta < 0, heal: orbHits[player.id]?.delta > 0 }"
          >{{ player.life }}<em
            v-if="orbHits[player.id]"
            :key="orbHits[player.id].key"
            class="pixi-orb-float"
          >{{ orbHits[player.id].delta > 0 ? '+' : '−' }}{{ Math.abs(orbHits[player.id].delta) }}</em></span>
        </button>
        <!-- Zone lists: an opponent's public piles unrolled as names (mine are the strips below). -->
        <div v-if="openZoneLists(player).length" class="pixi-zone-lists">
          <PixiZoneList
            v-for="chip in openZoneLists(player)"
            :key="chip.id"
            :player="player"
            :zone="chip.zone"
            :labels="labels"
            :preview-name="previewCard?.name ?? ''"
            :highlight="!sandboxBar"
            @hover="emitCardHover"
            @leave="leaveCardHover"
            @pick="(card, event) => pickZoneListCard(card, { player, zone: chip.zone }, event)"
            @press="(card, event) => pressZoneCard(card, { player, zone: chip.zone }, event)"
            @open-zone="openKnownZone(player, chip.zone)"
          />
        </div>
        <div class="pixi-player-identity">
          <div class="pixi-plate" :class="{ turn: player.active, prio: player.priority, ranked: standings[player.id], thinking: activity && thinkingPlayerId === player.id }">
            <i v-if="viewMode === 'spectator' && seatGlyph(player)" class="pixi-seat-glyph" aria-hidden="true">{{ seatGlyph(player) }}</i>
            <img v-if="player.flag?.url" class="pixi-plate-flag" :src="player.flag.url" :alt="player.flag.name" :title="player.flag.name">
            <strong class="pixi-plate-name">{{ player.name }}</strong>
            <span
              v-if="standings[player.id]"
              class="pixi-standing"
              role="img"
              :aria-label="standings[player.id].title"
              :title="standings[player.id].title"
            ><b v-if="standings[player.id].rank">{{ standings[player.id].rank }}</b>{{ standings[player.id].record }}</span>
            <span
              v-if="viewMode === 'spectator' && lastLifeChange[player.id]"
              class="pixi-life-last"
              :class="lastLifeChange[player.id] > 0 ? 'heal' : 'hit'"
              :title="labels.story.life"
            >{{ lastLifeChange[player.id] > 0 ? '+' : '−' }}{{ Math.abs(lastLifeChange[player.id]) }}</span>
            <span v-if="player.active && labels.yourTurn" class="pixi-tag pixi-tag-turn">{{ turnTag(player) }}</span>
            <span v-if="player.priority && labels.priority" class="pixi-tag pixi-tag-priority">{{ labels.priority }}</span>
            <span
              v-if="matchWinsNeeded"
              class="pixi-match-pips"
              role="img"
              :aria-label="matchScoreLabel(player)"
              :title="matchScoreLabel(player)"
            ><i
              v-for="pip in matchWinsNeeded"
              :key="pip"
              :class="{ won: pip <= matchWins(player) }"
            /></span>
          </div>
          <div v-if="commanderDamageEntries(player).length" class="pixi-commander-damages">
            <span
              v-for="damage in commanderDamageEntries(player)"
              :key="`${player.id}:${damage.commanderId}`"
              class="pixi-commander-damage"
              :style="commanderDamageStyle(damage)"
            >
              {{ labelValue(damage.commanderName, damage.amount) }}
            </span>
          </div>
          <!-- A passive opponent: how it died, or is about to. -->
          <p v-if="player.note" class="pixi-seat-note">
            {{ player.note }}
          </p>
          <div v-if="seatSteppers(player).length" class="pixi-seat-steppers">
            <span v-for="stepper in seatSteppers(player)" :key="stepper.id" class="pixi-seat-stepper" :data-stepper="stepper.id">
              {{ stepper.label }} <b v-if="stepper.count !== ''">{{ stepper.count }}</b>
              <button type="button" class="down" :disabled="stepper.disabled" :aria-label="`${player.name} · ${stepper.label} −1`" @click="changeSeat(player, stepper, -1)">▾</button>
              <button type="button" class="up" :disabled="stepper.disabled" :aria-label="`${player.name} · ${stepper.label} +1`" @click="changeSeat(player, stepper, 1)">▴</button>
            </span>
          </div>
          <!-- A pool the player corrects by hand (sandbox): every kind of mana, always there. -->
          <div v-if="manaCounters(player).length" class="pixi-mana-counters" role="group" :aria-label="labels.manaPool">
            <span
              v-for="counter in manaCounters(player)"
              :key="counter.symbol"
              class="pixi-mana-counter"
              :class="{ none: !counter.amount }"
              :data-mana="counter.symbol"
            >
              <img :src="counter.url" :alt="counter.name" :title="counter.name" draggable="false">
              <b>{{ counter.amount }}</b>
              <button
                type="button"
                class="up"
                :disabled="counter.disabled"
                :aria-label="counter.add"
                :title="counter.add"
                @click="emit('sandbox-action', { id: counter.addId })"
              >▴</button>
              <button
                type="button"
                class="down"
                :disabled="counter.disabled || !counter.amount"
                :aria-label="counter.remove"
                :title="counter.remove"
                @click="emit('sandbox-action', { id: counter.removeId })"
              >▾</button>
            </span>
          </div>
          <div v-else-if="manaIcons(player).icons.length && !(viewMode === 'spectator' && boardTags.length)" class="pixi-mana-pool" :aria-label="labels.manaPool">
            <img
              v-for="icon in manaIcons(player).icons"
              :key="icon.key"
              :src="icon.url"
              :alt="icon.symbol"
              draggable="false"
            >
            <span v-if="manaIcons(player).hidden">+{{ manaIcons(player).hidden }}</span>
          </div>
          <div class="pixi-zone-chips">
            <span v-if="seatCompact(player)" class="pixi-zone-chip">{{ labels.handShort }} <b>{{ handCount(player) }}</b></span>
            <component
              :is="zoneChipOpenable(chip) ? 'button' : 'span'"
              v-for="chip in zoneChips(player)"
              :key="chip.id"
              :type="zoneChipOpenable(chip) ? 'button' : undefined"
              class="pixi-zone-chip"
              :class="{ z: zoneChipOpenable(chip), actionable: chip.actionable, open: isZoneOpen(player, chip.id) }"
              :data-zone="chip.id"
              :aria-haspopup="zoneChipOpenable(chip) ? 'dialog' : undefined"
              @click="zoneChipOpenable(chip) && openKnownZone(player, chip.zone)"
            >
              {{ chip.label }} <b>{{ chip.count }}</b>
            </component>
            <!-- A seat's own counters (the storm count), read like its zones. -->
            <span
              v-for="counter in seatCounters(player)"
              :key="`counter:${counter.id}`"
              class="pixi-zone-chip pixi-seat-counter"
              :data-counter="counter.id"
              :title="counter.title"
            >
              {{ counter.label }} <b>{{ counter.count }}</b>
            </span>
          </div>
          <!-- Three or four spectated players: the deck in the plate itself. -->
          <section
            v-if="spectatorMulti && deckPanels[player.id]"
            class="pixi-seat-deck"
            data-broadcast-slot="deck-plate"
            :data-player-id="player.id"
          >
            <header class="pixi-deck-head">
              <strong class="pixi-deck-name" :title="deckPanels[player.id].deckName">{{ deckPanels[player.id].deckName }}</strong>
              <button
                type="button"
                class="pixi-deck-list-button"
                :aria-expanded="decklistPlayerId === player.id ? 'true' : 'false'"
                @click="toggleDecklist(player.id)"
              >
                {{ labels.deck.decklist }}
              </button>
            </header>
            <div v-if="deckPanels[player.id].top.length" class="pixi-seat-deck-top" data-broadcast-slot="top-three" :aria-label="labels.deck.topThree">
              <figure
                v-for="(card, index) in deckPanels[player.id].top"
                :key="card.name"
                class="pixi-deck-thumb"
                :class="`status-${card.status}`"
                :title="`${index + 1}. ${card.name}${card.reason ? ` — ${card.reason}` : ''} (${pieceStatusLabel(card.status)})`"
                @mouseenter="showPreview(card)"
                @mouseleave="previewCard = null"
              >
                <img :src="domImageUrl(card.imageUrl || magicCardBackUrl)" :alt="card.name" @error="retryImageOnce">
                <b>{{ index + 1 }}</b>
              </figure>
            </div>
          </section>
        </div>
        <PixiLibraryTop
          v-for="{ card, zone } in libraryTops(player)"
          :key="card.id"
          :card="card"
          :chosen="chosenOnTable(card)"
          :count="Number(zone.count ?? 1)"
          :labels="labels"
          :highlight="!sandboxBar"
          :image-url="domImageUrl"
          @hover="emitCardHover"
          @leave="leaveCardHover"
          @pick="(top, event) => pickLibraryTop(top, { player, zone }, event)"
          @press="(top, event) => pressZoneCard(top, { player, zone }, event)"
        />
      </div>
    </template>

    <!-- My piles unrolled as cards around the board. -->
    <PixiZoneStrip
      v-for="{ player, zone } in boardStrips.filter(strip => strip.count)"
      :key="`strip-${zone.id}`"
      :player="player"
      :zone="zone"
      :labels="labels"
      :place="zonePlaces[zone.id]"
      :highlight="!sandboxBar"
      :back-url="magicCardBackUrl"
      :image-url="domImageUrl"
      :class="{ 'pixi-zone-strip-nowhere': zonePlaces[zone.id] === null }"
      @hover="emitCardHover"
      @leave="leaveCardHover"
      @pick="(card, event) => pickZoneListCard(card, { player, zone }, event)"
      @press="(card, event) => pressZoneCard(card, { player, zone }, event)"
    />

    <!-- Spectators: each deck's identity, top three and plan, from the
         host's matchup context. Every block is a data-broadcast-slot. -->
    <section
      v-for="{ panel, player } in deckPanelList"
      :key="`deck-${player.id}`"
      class="pixi-deck-panel"
      :class="[player.local ? 'pixi-deck-panel-local' : 'pixi-deck-panel-opponent', { 'pixi-deck-panel-directed': directed }]"
      :style="{ ...deckPanelStyle(player), '--seat-color': seatStyle(player)['--seat-color'] }"
      :data-player-id="player.id"
      data-broadcast-slot="deck-plate"
    >
      <header class="pixi-deck-head">
        <span class="pixi-deck-id">
          <strong class="pixi-deck-name" :title="panel.deckName">{{ panel.deckName }}</strong>
          <small v-if="!directed && (panel.archetype || panel.pilot)" class="pixi-deck-sub">{{ [panel.archetype, panel.pilot?.label].filter(Boolean).join(' · ') }}</small>
        </span>
        <button
          type="button"
          class="pixi-deck-list-button"
          :aria-expanded="decklistPlayerId === player.id ? 'true' : 'false'"
          @click="toggleDecklist(player.id)"
        >
          {{ labels.deck.decklist }}
        </button>
      </header>
      <div v-if="panel.top.length" class="pixi-deck-top" data-broadcast-slot="top-three">
        <span class="pixi-deck-kicker">{{ labels.deck.topThree }}</span>
        <figure
          v-for="(card, index) in panel.top"
          :key="card.name"
          class="pixi-deck-thumb"
          :class="`status-${card.status}`"
          :title="`${index + 1}. ${card.name}${card.reason ? ` — ${card.reason}` : ''} (${pieceStatusLabel(card.status)})`"
          @mouseenter="showPreview(card)"
          @mouseleave="previewCard = null"
        >
          <img :src="domImageUrl(card.imageUrl || magicCardBackUrl)" :alt="card.name" @error="retryImageOnce">
          <b>{{ index + 1 }}</b>
        </figure>
      </div>
      <div v-if="panel.plan" class="pixi-deck-plan" :class="`plan-${panel.plan.state}`" data-broadcast-slot="plan-tracker">
        <div class="pixi-deck-plan-head">
          <span class="pixi-deck-kicker">{{ labels.deck.plan }}<template v-if="panel.plan.share"> · {{ percentText(Math.round(panel.plan.share * 100)) }} {{ labels.deck.wins }}</template></span>
          <span class="pixi-deck-plan-state">{{ planStateLabel(panel.plan.state) }} · {{ panel.plan.found }}/{{ panel.plan.total }}</span>
        </div>
        <strong class="pixi-deck-plan-label" :title="panel.plan.typicalTurn ? `${labels.deck.typicalTurn} ${panel.plan.typicalTurn}` : panel.plan.label">{{ panel.plan.label }}</strong>
        <div v-if="!directed" class="pixi-deck-pieces">
          <span
            v-for="piece in panel.plan.pieces"
            :key="piece.name"
            class="pixi-deck-piece"
            :class="`status-${piece.status}`"
            :data-status="piece.status"
            :title="`${piece.name} — ${pieceStatusLabel(piece.status)}`"
          >{{ piece.name }}</span>
        </div>
        <small v-if="panel.plan.cuts.length" class="pixi-deck-cut">✂ {{ panel.plan.cuts.map(cut => cut.card).join(', ') }}</small>
      </div>
    </section>

    <!-- Three or four players: the turn order around the table's centre,
         the active seat highlighted, eliminated seats dimmed. -->
    <div
      v-if="turnRing"
      class="pixi-turn-ring"
      :style="turnRing.style"
      role="group"
      :aria-label="labels.table.turnOrder"
      data-broadcast-slot="turn-ring"
    >
      <svg class="pixi-turn-ring-track" viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="41" />
        <path d="M 28.99 -28.99 A 41 41 0 0 1 38.53 14.02" />
        <path d="M -28.99 28.99 A 41 41 0 0 1 -38.53 -14.02" />
        <path class="pixi-turn-ring-head" d="M 38.53 14.02 l -5.2 -4.4 m 5.2 4.4 l 2.2 -6.3" />
        <path class="pixi-turn-ring-head" d="M -38.53 -14.02 l 5.2 4.4 m -5.2 -4.4 l -2.2 6.3" />
      </svg>
      <span
        v-for="seat in turnRing.seats"
        :key="seat.id"
        class="pixi-turn-ring-seat"
        :class="{ active: seat.active, out: seat.eliminated }"
        :style="seat.style"
        :title="seat.name"
        :data-player-id="seat.id"
      >{{ seat.glyph }}</span>
      <div class="pixi-turn-ring-center">
        <small v-if="turnRing.turn">{{ labels.turn }} {{ turnRing.turn }}</small>
        <strong v-if="turnRing.active" :style="{ color: turnRing.active.color }">{{ turnRing.active.name }}</strong>
      </div>
    </div>
    <span
      v-for="tag in quadrantTags"
      :key="`${tag.kind}-${tag.id}`"
      class="pixi-quadrant-tag"
      :class="[`pixi-quadrant-tag-${tag.kind}`, `corner-${tag.corner}`]"
      :style="tag.style"
      :data-player-id="tag.id"
    >{{ tag.text }}</span>

    <!-- The whole decklist of a spectated player. -->
    <aside
      v-if="decklistOpen"
      class="pixi-decklist"
      role="dialog"
      :aria-label="`${labels.deck.decklist} · ${decklistOpen.panel.deckName}`"
      data-broadcast-slot="decklist-drawer"
      :data-player-id="decklistOpen.player?.id"
      @keydown.esc.stop="closeDecklist"
    >
      <header>
        <span>
          <strong>{{ decklistOpen.panel.deckName }}</strong>
          <small>{{ [decklistOpen.panel.archetype, decklistOpen.player?.name].filter(Boolean).join(' · ') }}</small>
        </span>
        <button type="button" class="pixi-decklist-close" @click="closeDecklist">
          {{ labels.deck.close }}
        </button>
      </header>
      <section v-for="part in [['main', decklistOpen.panel.decklist.main, decklistOpen.panel.decklist.mainCount], ['sideboard', decklistOpen.panel.decklist.sideboard, decklistOpen.panel.decklist.sideboardCount]].filter(entry => entry[1].length)" :key="part[0]">
        <h4>{{ labels.deck[part[0]] }} <b>{{ part[2] }}</b></h4>
        <ul>
          <li
            v-for="card in part[1]"
            :key="card.name"
            :class="[card.tone ? `tone-${card.tone}` : '', card.status ? `status-${card.status}` : '']"
            @mouseenter="showPreview(card)"
            @mouseleave="previewCard = null"
          >
            <b>{{ card.count }}</b>
            <span>{{ card.name }}</span>
            <i v-if="card.rank" class="pixi-decklist-rank">#{{ card.rank }}</i>
          </li>
        </ul>
      </section>
    </aside>

    <!-- A keyword icon's name and reminder text. -->
    <div
      v-if="keywordTip"
      class="pixi-keyword-tip"
      :class="{ below: keywordTip.below }"
      role="tooltip"
      :style="{ left: `${Math.round(keywordTip.x)}px`, top: `${Math.round(keywordTip.y)}px` }"
    >
      <p v-for="item in keywordTip.items" :key="item.id">
        <svg viewBox="0 0 24 24" aria-hidden="true" v-html="pixiKeywordSvg(item.id)" />
        <span>
          <strong>{{ item.name }}<em v-if="keywordTip.granted"> · {{ labels.keywordNames.granted }}</em></strong>
          <small>{{ item.text }}</small>
        </span>
      </p>
    </div>

    <template v-if="layers.opponentHandBacks">
      <span
        v-for="count in opponentHandCounts"
        :key="`hand-count-${count.id}`"
        class="pixi-hand-count"
        :style="count.style"
      >{{ count.count }} {{ labels.inHand }}</span>
    </template>

    <!-- Spectator: broadcast scoreboard and the host's win probability. -->
    <div
      v-if="layers.scoreboard && scoreboard"
      class="pixi-scoreboard"
      :class="{ 'pixi-scoreboard-compact': layers.plates }"
      :style="scoreboardStyle"
      role="group"
      :aria-label="turnLabel"
    >
      <template v-for="side in layers.plates ? [] : [scoreboard.a, scoreboard.b]" :key="side?.key ?? 'empty'">
        <div
          v-if="side"
          class="pixi-sb-side"
          :class="[`pixi-sb-${side.key}`, { active: side.active }]"
          :data-player-id="side.id"
        >
          <span
            class="pixi-sb-portrait"
            :style="side.avatarUrl ? { backgroundImage: `url(&quot;${domImageUrl(side.avatarUrl)}&quot;)` } : {}"
          >{{ side.avatarUrl ? '' : playerInitial(side) }}</span>
          <span class="pixi-sb-who">
            <strong class="pixi-sb-name" :title="side.name">
              <span class="pixi-sb-name-text">{{ portrait ? pixiShortPlayerName(side, matchContext) : side.name }}</span>
              <span v-if="side.pips.length" class="pixi-match-pips" role="img" :aria-label="`${labels.matchScore} : ${side.pips.filter(Boolean).length}/${side.pips.length}`">
                <i v-for="(won, index) in side.pips" :key="index" :class="{ won }" />
              </span>
            </strong>
            <small class="pixi-sb-sub">
              <span
                v-if="standings[side.id]"
                class="pixi-standing"
                role="img"
                :aria-label="standings[side.id].title"
                :title="standings[side.id].title"
              ><b v-if="standings[side.id].rank">{{ standings[side.id].rank }}</b>{{ standings[side.id].record }}</span>
              <span v-if="side.subtitle">{{ side.subtitle }}</span>
              <template v-for="chip in zoneChips(playerById(side.id))" :key="chip.id">
                <button
                  v-if="chip.id !== 'library' && zoneChipOpenable(chip)"
                  type="button"
                  class="pixi-sb-zone"
                  :class="{ open: isZoneOpen(playerById(side.id), chip.id) }"
                  :data-zone="chip.id"
                  @click="openKnownZone(playerById(side.id), chip.zone)"
                >{{ chip.label }} <b>{{ chip.count }}</b></button>
              </template>
            </small>
            <span class="pixi-sb-lifebar"><i :style="{ width: `${Math.round(side.lifeRatio * 100)}%` }" /></span>
          </span>
          <span class="pixi-sb-life" :class="{ hit: lifeHits[side.key]?.delta < 0, heal: lifeHits[side.key]?.delta > 0 }">
            <span class="pixi-sb-life-value">{{ side.life }}</span>
            <em v-if="lifeHits[side.key]" :key="lifeHits[side.key].key" class="pixi-sb-float">{{ lifeHits[side.key].delta > 0 ? '+' : '−' }}{{ Math.abs(lifeHits[side.key].delta) }}</em>
          </span>
          <PixiLibraryTop
            v-for="{ card, zone } in libraryTops(playerById(side.id))"
            :key="card.id"
            :card="card"
            :count="Number(zone.count ?? 1)"
            :labels="labels"
            :image-url="domImageUrl"
            @hover="emitCardHover"
            @leave="leaveCardHover"
            @pick="(top, event) => pickLibraryTop(top, { player: playerById(side.id), zone }, event)"
          />
        </div>
      </template>
      <div class="pixi-sb-mid">
        <span class="pixi-sb-turn">{{ scoreboard.turn ? `${labels.turn.toUpperCase()} ${scoreboard.turn}` : '' }}</span>
        <span class="pixi-sb-phase">{{ promptPhaseName }}</span>
        <span v-if="stormCounter" class="pixi-zone-chip pixi-seat-counter pixi-sb-counter" :data-counter="stormCounter.id" :title="stormCounter.title">{{ stormCounter.label }} <b>{{ stormCounter.count }}</b></span>
        <span
          v-if="layers.plates && scoreboard.a?.pips.length"
          class="pixi-sb-score"
          role="img"
          :aria-label="`${labels.matchScore} : ${scoreboard.a.name} ${scoreboard.a.pips.filter(Boolean).length}, ${scoreboard.b?.name ?? ''} ${scoreboard.b?.pips.filter(Boolean).length ?? 0}`"
        >{{ scoreboard.a.pips.filter(Boolean).length }} – {{ scoreboard.b?.pips.filter(Boolean).length ?? 0 }}</span>
      </div>
    </div>
    <div v-if="evaluation && scoreboard" class="pixi-evaluation" :style="evaluationStyle" role="meter" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="evaluation.aPercent" :aria-label="winChanceLabel">
      <div class="pixi-evaluation-bar">
        <i :style="{ width: `${evaluation.aPercent}%` }" />
      </div>
      <div class="pixi-evaluation-labels">
        <span>{{ scoreboard.a?.name }} <b>{{ percentText(evaluation.aPercent) }}</b></span>
        <span>{{ winChanceLabel }}</span>
        <span><b>{{ percentText(evaluation.bPercent) }}</b> {{ scoreboard.b?.name }}</span>
      </div>
    </div>
    <div
      v-if="spectatorMomentum?.why || (coachLine && !spectatorMulti)"
      class="pixi-spectator-why"
      role="status"
      aria-live="polite"
    >
      <p v-if="spectatorMomentum?.why" class="pixi-why-line">
        {{ spectatorMomentum.why }}
      </p>
      <p v-if="coachLine && !spectatorMulti" class="pixi-coach-line">
        {{ coachLine }}
      </p>
    </div>
    <span
      v-for="label in spectatorHandLabels"
      :key="`spectator-hand-${label.id}`"
      class="pixi-spectator-hand-label"
      :style="label.style"
    >{{ label.text }}</span>

    <PixiActivity
      v-if="activity"
      :activity="activity"
      :labels="labels"
      :scene="scene"
      :view-mode="viewMode"
      @thinking="thinkingPlayerId = $event"
    />

    <div v-if="promptVisible && layers.prompt" class="pixi-game-hint pixi-prompt" role="status">
      <template v-if="promptPhaseName">
        <span class="pixi-prompt-phase">{{ promptPhaseName }}</span> ·
      </template>
      <strong>{{ displayStatus }}</strong>
    </div>

    <nav
      v-if="mobileFocusEnabled"
      class="pixi-mobile-player-navigator"
      :aria-label="labels.playerNavigator"
    >
      <button type="button" :aria-label="labels.previousPlayer" @click="focusAdjacentOpponent(-1)">
        ‹
      </button>
      <div class="pixi-mobile-player-summaries">
        <button
          v-for="player in summarizedPlayers"
          :key="player.id"
          type="button"
          @click="focusOpponent(player.id)"
        >
          <span>{{ player.name }}</span>
          <strong>{{ player.life }} PV · {{ permanentCount(player) }} perm.</strong>
        </button>
      </div>
      <button type="button" :aria-label="labels.nextPlayer" @click="focusAdjacentOpponent(1)">
        ›
      </button>
    </nav>

    <aside
      v-if="drawerShown"
      ref="drawerElement"
      class="pixi-stack-panel pixi-drawer"
      :class="{ closed: !drawerOpen, 'pixi-side-panel': sidePanelVisible }"
    >
      <button
        type="button"
        class="pixi-drawer-tab"
        :aria-expanded="drawerOpen ? 'true' : 'false'"
        @click="toggleDrawer"
      >
        {{ labels.drawer }}<b v-if="displayStackItems.length">{{ displayStackItems.length }}</b>
      </button>
      <div class="pixi-drawer-inner">
        <div class="pixi-panel-title">
          <strong>{{ labels.stack }}</strong>
          <span v-if="priorityHolderName">{{ labelValue(labels.priorityHolder, priorityHolderName) }}</span>
        </div>
        <p v-if="!displayStackItems.length" class="pixi-stack-empty">
          {{ labels.stackEmpty }}
        </p>
        <div v-else class="pixi-stack-card-fan">
          <button
            v-for="(item, index) in stackItemsTopFirst"
            :key="item.id"
            type="button"
            class="pixi-stack-item"
            :class="{
              top: index === 0,
              ability: item.type !== 'INSTANT' && item.type !== 'spell',
              targetable: item.targetable,
              controlled: Boolean(stackOwner(item)),
            }"
            :style="stackOwnerStyle(item)"
            :title="stackOwner(item)?.title"
            :data-controller="stackOwner(item)?.id"
            :data-card-id="item.card?.id"
            @click="handleStackClick(item)"
            @mouseenter="emitCardHover(item.card ?? item)"
            @mouseleave="leaveCardHover"
          >
            <img
              class="pixi-stack-art"
              :src="domImageUrl(item.imageUrl || magicCardBackUrl)"
              :alt="item.name"
              @error="retryImageOnce"
            >
            <span class="pixi-stack-text">
              <strong>{{ item.name }}</strong>
              <em v-if="item.count > 1" class="pixi-stack-count">×{{ item.count }}</em>
              <span>{{ stackKindLabel(item) }}</span>
              <!-- Who cast it, or whose ability or trigger: the seat's colour and name. -->
              <span v-if="stackOwner(item)" class="pixi-stack-owner"><i aria-hidden="true" :style="stackOwner(item).avatar ? { backgroundImage: `url(&quot;${stackOwner(item).avatar}&quot;)` } : null" />{{ stackOwner(item).name }}</span>
              <small>{{ item.detail }}</small>
            </span>
          </button>
        </div>
        <section v-if="layers.story" class="pixi-story" :class="`pixi-story-${storyLevel}`" :aria-label="labels.story.title">
          <div class="pixi-panel-title">
            <strong>{{ labels.story.title }}</strong>
            <span class="pixi-level-toggle" role="group" :aria-label="labels.story.level">
              <button
                v-for="value in ['beginner', 'expert']"
                :key="value"
                type="button"
                :class="{ on: storyLevel === value }"
                :aria-pressed="storyLevel === value ? 'true' : 'false'"
                @click="setStoryLevel(value)"
              >{{ labels.story[value] }}</button>
            </span>
          </div>
          <!-- Four players: no free table space for the coach, so it leads the rail. -->
          <p v-if="coachLine && spectatorMulti" class="pixi-coach-line pixi-coach-rail" role="status">
            {{ coachLine }}
          </p>
          <ol aria-live="polite">
            <template v-for="row in storyRows" :key="row.entry.id">
              <li v-if="row.turnHeader" class="pixi-story-turn">
                {{ labels.story.turn }} {{ row.turnHeader }}
              </li>
              <li
                class="pixi-story-entry"
                :class="{ highlight: row.entry.highlight, [`highlight-${row.entry.highlight?.kind}`]: row.entry.highlight }"
                :style="storyEntryStyle(row.entry)"
                :data-player-id="row.entry.playerId"
                @mouseenter="row.entry.imageUrl && showPreview(row.entry)"
                @mouseleave="previewCard = null"
              >
                <img v-if="row.entry.imageUrl" class="pixi-story-thumb" :src="domImageUrl(row.entry.imageUrl)" :alt="row.entry.cardName" @error="retryImageOnce">
                <span v-else class="pixi-story-thumb pixi-story-thumb-empty" aria-hidden="true" />
                <span class="pixi-story-text">
                  <strong>{{ row.entry.text }}</strong>
                  <small v-if="storyLevel === 'beginner' && row.showDetail" class="pixi-story-detail">{{ row.entry.detail }}</small>
                  <em v-if="row.entry.highlight" class="pixi-story-highlight">{{ row.entry.highlight.text }}</em>
                </span>
              </li>
            </template>
            <li v-if="!storyEntries.length" class="pixi-game-log-empty">
              {{ labels.story.empty }}
            </li>
          </ol>
        </section>
        <section v-else-if="logVisible" class="pixi-game-log" :aria-label="labels.log">
          <div class="pixi-panel-title">
            <strong>{{ labels.log }}</strong>
          </div>
          <ol ref="logList" aria-live="polite">
            <li v-for="entry in activeScene.log" :key="entry.id">
              <span v-if="entry.turn">{{ labels.turnShort }}{{ entry.turn }}</span>
              {{ entry.text }}
            </li>
            <li v-if="!activeScene.log.length" class="pixi-game-log-empty">
              {{ labels.logEmpty }}
            </li>
          </ol>
        </section>
      </div>
    </aside>

    <details v-if="counterCards.length && !directed" class="pixi-counter-inspector">
      <summary>{{ labels.counters }} · {{ counterCards.length }}</summary>
      <div class="pixi-counter-list">
        <section v-for="card in counterCards" :key="card.id">
          <strong>{{ card.name }}</strong>
          <small>{{ card.playerName }}</small>
          <dl>
            <template v-for="counter in card.entries" :key="counter.name">
              <dt>{{ counter.name }}</dt><dd>{{ counter.count }}</dd>
            </template>
          </dl>
        </section>
      </div>
    </details>

    <!-- The stack, readable on the table: top object large, the others below. -->
    <section
      v-if="layers.stackCard && stackFocus && !previewCard"
      class="pixi-stack-showcase"
      :aria-label="labels.stack"
    >
      <button
        type="button"
        class="pixi-stack-showcase-top"
        :class="{ targetable: stackFocus.targetable, resolving: stackFocus === stackShowcase.top, controlled: Boolean(stackOwner(stackFocus)) }"
        :style="stackOwnerStyle(stackFocus)"
        :data-controller="stackOwner(stackFocus)?.id"
        :data-card-id="stackFocus.card?.id"
        :title="[stackFocus.detail || stackFocus.name, stackOwner(stackFocus)?.title].filter(Boolean).join(' · ')"
        @pointerdown="pressStackItem(stackFocus, $event)"
        @click="handleStackClick(stackFocus)"
      >
        <PixiCardArt :src="domImageUrl(stackFocus.imageUrl || magicCardBackUrl)" :name="stackFocus.name" :type-line="stackFocus.typeLine || stackKindLabel(stackFocus)" :mana-cost="stackFocus.manaCost || ''" />
        <em v-if="stackFocus.count > 1" class="pixi-stack-count">×{{ stackFocus.count }}</em>
        <span class="pixi-stack-showcase-caption">
          <strong>{{ stackFocus.name }}</strong>
          <span v-if="stackOwner(stackFocus)" class="pixi-stack-owner"><i aria-hidden="true" :style="stackOwner(stackFocus).avatar ? { backgroundImage: `url(&quot;${stackOwner(stackFocus).avatar}&quot;)` } : null" />{{ stackOwner(stackFocus).name }}</span>
          <small>{{ stackFocus.detail || stackKindLabel(stackFocus) }}</small>
        </span>
      </button>
      <div v-if="stackShowcase.below.length" class="pixi-stack-showcase-below">
        <button
          v-for="item in stackShowcase.below"
          :key="item.id"
          type="button"
          :class="{ targetable: item.targetable, controlled: Boolean(stackOwner(item)) }"
          :style="stackOwnerStyle(item)"
          :data-controller="stackOwner(item)?.id"
          :data-card-id="item.card?.id"
          :title="[item.name, stackOwner(item)?.title].filter(Boolean).join(' · ')"
          @pointerdown="pressStackItem(item, $event)"
          @click="handleStackClick(item)"
          @mouseenter="stackFocusId = item.id"
          @mouseleave="stackFocusId = null"
        >
          <PixiCardArt :src="domImageUrl(item.imageUrl || magicCardBackUrl)" :name="item.name" />
        </button>
        <span v-if="stackShowcase.hidden" class="pixi-stack-showcase-more">+{{ stackShowcase.hidden }}</span>
      </div>
    </section>

    <!-- Cards moving between zones (draw, mill, discard…), in every mode. -->
    <img
      v-for="flight in moveFlights"
      :key="flight.id"
      class="pixi-move-flight"
      :class="{ back: !flight.imageUrl }"
      :src="domImageUrl(flight.imageUrl || magicCardBackUrl)"
      :style="{
        left: `${Math.round(flight.x)}px`,
        top: `${Math.round(flight.y)}px`,
        '--dx': `${Math.round(flight.dx)}px`,
        '--dy': `${Math.round(flight.dy)}px`,
        '--move-ms': `${flight.duration}ms`,
        '--move-delay': `${flight.delay}ms`,
        '--lift': flight.lift,
      }"
      alt=""
      aria-hidden="true"
      @error="retryImageOnce"
    >
    <div v-if="previewCard" class="pixi-card-preview" :class="previewCard.spot && `pixi-card-preview-${previewCard.spot}`" aria-hidden="true">
      <img :src="domImageUrl(previewCard.imageUrl)" alt="" @error="retryImageOnce">
      <p v-if="previewCard.choice" class="pixi-card-preview-note pixi-card-preview-choice">
        {{ previewCard.choice }}
      </p>
      <p v-if="previewCard.note" class="pixi-card-preview-note">
        <span aria-hidden="true">Zz</span>{{ previewCard.note }}
      </p>
    </div>

    <div
      class="pixi-game-controls pixi-actions"
      :class="{ 'pixi-spectator-controls': layers.spectatorControls, 'pixi-dock-collapsed': dockFolded }"
      @click="dockFolded && setDockCollapsed(false)"
    >
      <!-- The watch dock folds into a small pill. Host controls stay mounted
           (sound keeps playing); only a host element marked
           .pixi-dock-summary stays visible while folded. -->
      <button
        v-if="layers.spectatorControls && !directed"
        type="button"
        class="pixi-dock-handle"
        :aria-expanded="dockFolded ? 'false' : 'true'"
        :aria-label="dockFolded ? labels.showControls : labels.hideControls"
        :title="dockFolded ? labels.showControls : labels.hideControls"
        @click.stop="setDockCollapsed(!dockFolded)"
      >
        <span aria-hidden="true">{{ dockFolded ? '▴' : '▾' }}</span>
      </button>
      <!-- In a live seat, what the host marks `pixi-in-settings` waits behind ⚙: it would cover cards to click. -->
      <div ref="extensionControls" class="pixi-extension-controls" :class="{ 'settings-closed': liveSettings && !settingsOpen }" />
      <template v-if="layers.spectatorControls && !dockFolded">
        <button
          v-if="layers.handsVisible"
          type="button"
          class="pixi-spectator-toggle pixi-toggle-hands"
          :class="{ on: handsShown }"
          :aria-pressed="handsShown ? 'true' : 'false'"
          @click="toggleSpectatorHands"
        >
          {{ labels.spectatorHands }}
        </button>
      </template>
      <!-- Settings for every table but a live seat (whose ⚙ sits among its buttons). -->
      <div v-if="!liveSettings && !directed && !dockFolded" class="pixi-settings">
        <button
          type="button"
          class="pixi-settings-toggle pixi-settings-dock-toggle"
          :aria-expanded="settingsOpen ? 'true' : 'false'"
          :aria-label="labels.settings"
          :title="labels.settings"
          @click.stop="settingsOpen = !settingsOpen"
        >
          ⚙
        </button>
        <div v-if="settingsOpen" class="pixi-settings-menu pixi-settings-popover">
          <PixiVisualPreferences
            :values="visualPreferences"
            :labels="labels.preferences"
            :view-mode="viewMode"
            @change="setVisualPreference"
          />
        </div>
      </div>
      <template v-if="!layers.actions" />
      <template v-else-if="isReplay">
        <span class="pixi-replay-label">{{ scene?.spectator ? 'Live spectator' : 'Official replay' }}</span>
      </template>
      <template v-else-if="isPlay">
        <!-- Every choice the host asks for sits here, above the buttons, never in the drawer. -->
        <div v-if="isLiveGame" ref="decisionHost" class="pixi-decision-host" />
        <!-- Objects chosen by clicking them. With a pile open the bar sits in its viewer, above the veil. -->
        <PixiTableChoiceBar
          v-if="tableChoice && !inspectedZone"
          :class="{ across: compactViewport && pixiTableChoiceOnOwnSide(hostScene) }"
          :bar="tableChoice"
          :labels="labels.tableChoice"
          :mana-symbol-base-url="manaSymbolBaseUrl"
          :piles="tableChoicePiles"
          @choice="id => emit('table-choice', { id })"
          @pile="openChoicePile"
        />
        <!-- A sandbox's offers (an ability its card just brought) and the pick a running ability waits for. -->
        <!-- A pick in an open viewer sits in that viewer, above its veil; here otherwise (a discard from the hand). -->
        <div v-if="sandboxBar && ((sandboxBar.pick?.title && !pickInViewer) || (!sandboxBar.pick && sandboxBar.offers.length))" class="pixi-sandbox-prompt" role="group">
          <template v-if="sandboxBar.pick">
            <p>{{ sandboxBar.pick.title }}</p>
            <!-- A manual step: what to do by hand, the card's rules text, and its hints in one click each. -->
            <p v-if="sandboxBar.pick.text" class="pixi-sandbox-text">
              {{ sandboxBar.pick.text }}
            </p>
            <p v-if="sandboxBar.pick.detail" class="pixi-sandbox-detail">
              {{ sandboxBar.pick.detail }}
            </p>
            <button
              v-for="hint in sandboxBar.pick.hints"
              :key="hint.id"
              type="button"
              :class="{ suggested: !hint.quiet }"
              :disabled="hint.disabled"
              @click="emitSandboxAction(hint, $event)"
            >
              {{ hint.label }}
            </button>
            <PixiNumberField
              v-if="sandboxBar.pick.number"
              :key="sandboxBar.pick.step"
              v-model="pickNumber"
              focused
              shortcuts
              label="X"
              :labels="labels"
              :action="sandboxBar.pick.number.action"
              :minimum="sandboxBar.pick.number.minimum"
              :maximum="sandboxBar.pick.number.maximum"
              @confirm="count => emitSandboxAction({ id: `${sandboxBar.pick.number.id}:${count}` })"
            />
            <div v-if="sandboxBar.pick.destinations.length && !sandboxBar.pick.each" class="pixi-sandbox-destinations">
              <button
                v-for="destination in sandboxBar.pick.destinations"
                :key="destination.id"
                type="button"
                :class="{ on: pickDestination === destination.id }"
                :aria-pressed="pickDestination === destination.id ? 'true' : 'false'"
                @click="pickDestination = destination.id"
              >
                {{ destination.label }}
              </button>
            </div>
            <button v-if="sandboxBar.pick.stop" type="button" class="pixi-sandbox-stop" @click="emit('sandbox-action', { id: 'pick-stop' })">
              {{ sandboxBar.pick.stop }}
            </button>
          </template>
          <button
            v-for="offer in sandboxBar.pick ? [] : sandboxBar.offers"
            :key="offer.id"
            type="button"
            :class="{ suggested: offer.suggested }"
            @click="emitSandboxAction(offer, $event)"
          >
            {{ offer.label }}
          </button>
        </div>
        <div class="pixi-actions-secondary">
          <button
            v-for="action in dockCommands.secondary"
            :key="action.id"
            type="button"
            class="pixi-control-slot"
            :disabled="action.disabled"
            :aria-keyshortcuts="action.shortcut || undefined"
            :title="action.shortcut ? `${action.label} · ${action.shortcut}` : action.label"
            @click="emitSandboxAction(action, $event)"
          >
            {{ action.label }}
          </button>
          <div v-if="attackChoiceOpen" class="pixi-attack-choice" role="group" :aria-label="labels.attackAllTarget">
            <span>{{ labels.attackAllTarget }}</span>
            <button
              v-for="defender in attackChoices"
              :key="defender.id"
              type="button"
              class="pixi-control-slot pixi-attack-defender"
              :disabled="scene?.controls?.canAttackAll === false"
              @click="attackDefender(defender.id)"
            >
              {{ defender.name }}
            </button>
            <button
              type="button"
              class="pixi-control-slot pixi-attack-choice-cancel"
              :aria-label="labels.attackAllCancel"
              :title="labels.attackAllCancel"
              @click="attackChoiceRequested = false"
            >
              ×
            </button>
          </div>
          <button
            v-else-if="attackAllShown"
            type="button"
            class="pixi-control-slot pixi-attack-all"
            :title="labels.attackAllTitle"
            :class="{ armed: attackAllArmed }"
            :aria-pressed="attackAllArmed ? 'true' : 'false'"
            :disabled="scene?.controls?.canAttackAll === false"
            @click="toggleAttackAll"
          >
            {{ attackAll.allSelected && !attackDefenderList.length ? labels.clearAttackers : labels.attackAll }}
          </button>
          <button
            v-if="scene?.controls?.showPassStack"
            type="button"
            class="pixi-control-slot"
            :class="{ danger: scene.controls.passStackActive }"
            :disabled="!scene.controls.canPassStack"
            @click="emit('toggle-pass-stack')"
          >
            {{ scene.controls.passStackActive ? labels.stopPassStack : labels.passStack }}
          </button>
          <button
            v-if="scene?.controls?.showPassTurn"
            type="button"
            class="pixi-control-slot pixi-pass-turn"
            :class="{ danger: scene.controls.passTurnActive }"
            :aria-pressed="scene.controls.passTurnActive ? 'true' : 'false'"
            title="Pass priority until the end of the turn; stops if an opponent casts something or a choice is needed"
            :disabled="!scene.controls.canPassTurn"
            @click="emit('toggle-pass-turn')"
          >
            {{ scene.controls.passTurnActive ? labels.stopPassTurn : labels.passTurn }}
          </button>
          <button
            type="button"
            class="pixi-settings-toggle"
            :aria-expanded="settingsOpen ? 'true' : 'false'"
            :aria-label="labels.settings"
            :title="labels.settings"
            @click="settingsOpen = !settingsOpen"
          >
            ⚙
          </button>
        </div>
        <div v-show="settingsOpen" class="pixi-settings-menu" role="menu">
          <button
            v-if="isLiveGame && !sandboxBar"
            type="button"
            class="pixi-auto-pass"
            :class="{ active: autoPassShown }"
            :aria-pressed="autoPassShown ? 'true' : 'false'"
            title="Pass priority automatically outside your main phases while the stack is empty"
            @click="toggleAutoPass"
          >
            {{ labels.autoPass }}: {{ autoPassShown ? 'ON' : 'OFF' }}
          </button>
          <PixiVisualPreferences
            :values="visualPreferences"
            :labels="labels.preferences"
            :view-mode="viewMode"
            @change="setVisualPreference"
          />
          <button v-if="!sandboxBar" type="button" class="pixi-return-menu" @click="emit('exit')">
            {{ labels.exitToMenu }}
          </button>
        </div>
        <template v-if="isLiveGame && !sandboxBar && !dockCommands.primary">
          <button
            v-if="scene.controls?.showPassPriority"
            type="button"
            class="primary pixi-control-primary pixi-pass-priority"
            :disabled="!scene.controls?.canPassPriority"
            @click="emit('pass-priority')"
          >
            {{ passPriorityLabel }}
          </button>
          <button
            v-else-if="scene.controls?.showAdvance !== false"
            type="button"
            class="primary pixi-control-primary"
            :title="scene.controls?.advanceLabel || labels.advance"
            :disabled="!scene.controls?.canAdvance"
            @click="emit('advance')"
          >
            {{ scene.controls?.advanceLabel || labels.advance }}
          </button>
          <!-- The big button's place stays reserved, except under a choice bar: lower, the bar
               clears the cards to click. -->
          <span v-else-if="compactViewport || !tableChoice || inspectedZone" class="pixi-control-primary pixi-control-placeholder" aria-hidden="true" />
        </template>
        <button
          v-else-if="dockCommands.primary"
          type="button"
          class="primary pixi-control-primary"
          :disabled="dockCommands.primary.disabled"
          :aria-keyshortcuts="dockCommands.primary.shortcut || undefined"
          :title="dockCommands.primary.shortcut ? `${dockCommands.primary.label} · ${dockCommands.primary.shortcut}` : dockCommands.primary.label"
          @click="emitSandboxAction(dockCommands.primary, $event)"
        >
          {{ dockCommands.primary.label }}
        </button>
      </template>
    </div>

    <!-- Whose board is whose: a name tag in the seat colour at each board's
         outer edge. Spectators only: players already read names on the plates. -->
    <div
      v-for="tag in viewMode === 'spectator' ? boardTags : []"
      :key="tag.id"
      class="pixi-board-head"
      :class="`pixi-board-head-${tag.side}`"
      :style="{ left: `${Math.round(tag.x)}px`, top: `${Math.round(tag.y)}px`, '--seat-color': tag.color }"
    >
      <span
        class="pixi-board-tag"
        aria-hidden="true"
        :class="`pixi-board-tag-${tag.side}`"
        :data-player-id="tag.id"
        :data-seat="tag.key"
      ><i class="pixi-seat-glyph">{{ tag.glyph }}</i> {{ tag.name }}<b
        v-if="portrait && tableLayout?.grid"
        class="pixi-board-tag-life"
      >{{ playerById(tag.id)?.life }}</b><span
        v-if="portrait && tableLayout?.grid && standings[tag.id]"
        class="pixi-standing"
      ><b v-if="standings[tag.id].rank">{{ standings[tag.id].rank }}</b>{{ standings[tag.id].record }}</span></span><PixiSeatMana :labels="labels" :mana-symbol-base-url="manaSymbolBaseUrl" :player-id="tag.id" :scene="scene" />
    </div>

    <!-- Spectator cinema layer: cast stage, snaps onto targets, lower third, floating numbers. -->
    <template v-if="layers.cinematic">
      <!-- Casts are the only centre beats: the stack grows with each one. -->
      <div
        v-if="castShow"
        :key="castShow.key"
        class="pixi-cast-stage pixi-cast-rail"
        :class="{ 'with-target': castNewest?.target }"
        aria-hidden="true"
      >
        <div
          v-for="card in castShow.cards"
          :key="card.id"
          class="pixi-cast-card"
          :class="{ newest: card === castNewest, fresh: card.isNew }"
          :style="{ '--glow': seatGlow(card.caster?.id, card.side), '--cast-size': card === castNewest ? castShow.size : castShow.olderSize }"
        >
          <PixiCardArt
            class="pixi-cast-art"
            :src="domImageUrl(card.imageUrl || magicCardBackUrl)"
            :name="card.name"
            :type-line="card.typeLine || stackKindLabel(card)"
            :mana-cost="card.manaCost || ''"
            :color="seatGlow(card.caster?.id, card.side)"
          />
          <span v-if="card.caster" class="pixi-cast-caster">
            <i class="pixi-cast-portrait" :style="casterPortraitStyle(card.caster)">{{ casterAvatarUrl(card.caster) ? '' : playerInitial(card.caster) }}</i>
            <b>{{ card.caster.name }}</b>
          </span>
        </div>
        <span v-if="castShow.hidden" class="pixi-cast-more">+{{ castShow.hidden }}</span>
        <template v-if="castNewest?.target">
          <span class="pixi-cast-arrow" :style="{ color: seatGlow(castNewest.caster?.id, castNewest.side) }">➜</span>
          <PixiCardArt
            v-if="castNewest.target.imageUrl"
            class="pixi-cast-target"
            :src="domImageUrl(castNewest.target.imageUrl)"
            :name="castNewest.target.name"
          />
          <span v-else class="pixi-cast-target-player">{{ castNewest.target.name }}</span>
        </template>
      </div>
      <!-- Between games: each player's sideboard swaps, as the host reports them. -->
      <div
        v-if="sideboardShow"
        :key="sideboardShow.key"
        class="pixi-sbi"
        :class="`players-${sideboardShow.players.length}`"
        role="status"
      >
        <header class="pixi-sbi-head">
          <span class="pixi-sbi-kicker">{{ labels.captions.sideboard }}</span>
          <b>{{ labels.captions.game }} {{ sideboardShow.fromGame }} → {{ sideboardShow.toGame }}</b>
        </header>
        <div class="pixi-sbi-grid">
          <section
            v-for="entry in sideboardShow.players"
            :key="entry.playerId"
            class="pixi-sbi-player"
            :data-player-id="entry.playerId"
            :style="{ '--glow': seatGlow(entry.playerId, entry.side) }"
          >
            <div class="pixi-sbi-plate">
              <i class="pixi-sbi-portrait" :style="casterPortraitStyle({ id: entry.playerId, name: entry.name })">{{ casterAvatarUrl({ id: entry.playerId, name: entry.name }) ? '' : playerInitial({ name: entry.name }) }}</i>
              <b>{{ entry.name }}</b>
            </div>
            <p v-if="entry.unchanged" class="pixi-sbi-none">
              {{ labels.captions.noChanges }}
            </p>
            <div
              v-for="row in entry.unchanged ? [] : [['out', entry.out], ['in', entry.in]].filter(([, cards]) => cards.length)"
              :key="row[0]"
              class="pixi-sbi-row"
              :class="row[0]"
            >
              <span class="pixi-sbi-label">{{ row[0] === 'out' ? labels.captions.sideboardOut : labels.captions.sideboardIn }}</span>
              <figure v-for="card in row[1]" :key="card.name" class="pixi-sbi-card">
                <img :src="domImageUrl(card.imageUrl || magicCardBackUrl)" :alt="card.name" @error="retryImageOnce">
                <figcaption>{{ row[0] === 'out' ? '−' : '+' }}{{ card.count }} {{ card.name }}</figcaption>
              </figure>
            </div>
          </section>
        </div>
      </div>
      <!-- Outcomes happen on the table: the source snaps onto its target. -->
      <img
        v-for="flight in snapFlights"
        :key="flight.id"
        class="pixi-snap"
        :class="`pixi-snap-${flight.kind}`"
        :src="domImageUrl(flight.imageUrl || magicCardBackUrl)"
        :style="{
          left: `${Math.round(flight.x)}px`,
          top: `${Math.round(flight.y)}px`,
          '--dx': `${Math.round(flight.dx)}px`,
          '--dy': `${Math.round(flight.dy)}px`,
          '--snap-ms': `${flight.duration}ms`,
        }"
        alt=""
        aria-hidden="true"
        @error="retryImageOnce"
      >
      <span
        v-for="impact in snapImpacts"
        :key="impact.id"
        class="pixi-impact"
        :class="`pixi-impact-${impact.kind}`"
        :style="{ left: `${Math.round(impact.x)}px`, top: `${Math.round(impact.y)}px` }"
        aria-hidden="true"
      />
      <span
        v-for="drop in lifeDrops"
        :key="drop.id"
        class="pixi-life-drop"
        :class="{ heal: drop.to > drop.from }"
        :style="{ left: `${Math.round(drop.x)}px`, top: `${Math.round(drop.y)}px` }"
        :data-player-id="drop.playerId"
        role="status"
      >
        <b>{{ drop.shown }}</b>
        <em>{{ drop.to > drop.from ? '+' : '−' }}{{ Math.abs(drop.to - drop.from) }}</em>
      </span>
      <div
        v-if="caption && !directed"
        :key="caption.key"
        class="pixi-lower-third"
        :style="{ '--glow': seatGlow(caption.playerId, caption.side) }"
        role="status"
      >
        <span class="pixi-lower-tag">{{ caption.tag }}</span>
        <span class="pixi-lower-text">{{ caption.text }}</span>
      </div>
      <span
        v-for="item in floats"
        :key="item.id"
        class="pixi-float"
        :class="`pixi-float-${item.kind}`"
        :style="{ left: `${Math.round(item.x)}px`, top: `${Math.round(item.y)}px` }"
        aria-hidden="true"
      >{{ item.text }}</span>
    </template>
    <div v-if="layers.commentator && $slots.commentator" class="pixi-commentator-slot">
      <slot name="commentator" :scene="activeScene" />
    </div>

    <div
      v-if="inspectedZone"
      class="pixi-zone-viewer"
      @click.self="closeKnownZone"
    >
      <div
        ref="zoneInspectorElement"
        class="pixi-zone-inspector"
        :class="[inspectedZone.player.local
          ? 'pixi-zone-inspector-local'
          : 'pixi-zone-inspector-opponent', { 'pixi-zone-closed': zoneClosed }]"
        role="dialog"
        aria-modal="true"
        :aria-label="zoneTitle(inspectedZone)"
        tabindex="-1"
        @keydown.esc.stop="closeKnownZone"
      >
        <header>
          <h3>{{ zoneTitle(inspectedZone) }}</h3>
          <span class="pixi-zone-count">{{ inspectedZone.zone.count ?? inspectedZone.zone.cards.length }} {{ (inspectedZone.zone.count ?? inspectedZone.zone.cards.length) > 1 ? labels.cards : labels.card }}</span>
          <button type="button" class="pixi-zone-close" :aria-label="labels.close" @click="closeKnownZone">
            {{ labels.close }}
          </button>
        </header>
        <PixiTableChoiceBar
          v-if="tableChoice"
          class="pixi-zone-pick"
          :bar="tableChoice"
          :labels="labels.tableChoice"
          :mana-symbol-base-url="manaSymbolBaseUrl"
          :piles="tableChoicePiles"
          @choice="id => emit('table-choice', { id })"
          @pile="openChoicePile"
        />
        <div v-if="zonePick(inspectedZone)" class="pixi-sandbox-prompt pixi-zone-pick" role="group">
          <p>{{ sandboxBar.pick.title }}</p>
          <p v-if="sandboxBar.pick.text" class="pixi-sandbox-text">
            {{ sandboxBar.pick.text }}
          </p>
          <button v-for="hint in sandboxBar.pick.hints" :key="hint.id" type="button" :disabled="hint.disabled" @click="emitSandboxAction(hint, $event)">
            {{ hint.label }}
          </button>
          <div v-if="sandboxBar.pick.destinations.length && !sandboxBar.pick.each" class="pixi-sandbox-destinations">
            <button
              v-for="destination in sandboxBar.pick.destinations"
              :key="destination.id"
              type="button"
              :class="{ on: pickDestination === destination.id }"
              :aria-pressed="pickDestination === destination.id ? 'true' : 'false'"
              @click="pickDestination = destination.id"
            >
              {{ destination.label }}
            </button>
          </div>
          <button v-if="sandboxBar.pick.stop" type="button" class="pixi-sandbox-stop" @click="emit('sandbox-action', { id: 'pick-stop' })">
            {{ sandboxBar.pick.stop }}
          </button>
        </div>
        <!-- Scry, surveil: each card with a button per place, one tap each. -->
        <div v-if="zoneSortCards.length" class="pixi-zone-sort">
          <figure v-for="card in zoneSortCards" :key="card.id" :data-card-id="card.id" @mouseenter="emitCardHover(card)" @mouseleave="leaveCardHover">
            <img :src="domImageUrl(card.imageUrl || magicCardBackUrl)" :alt="card.name" @error="retryImageOnce">
            <figcaption>{{ card.name }}</figcaption>
            <button
              v-for="destination in sandboxBar.pick.destinations"
              :key="destination.id"
              type="button"
              :aria-label="`${card.name}: ${destination.label}`"
              :data-to="destination.id"
              @click="emitSandboxPick(card.id, destination.id)"
            >
              {{ destination.label }}
            </button>
          </figure>
        </div>
        <div
          v-if="inspectedZone.zone.menu?.length && !zoneSortCards.length"
          class="pixi-zone-ops"
          role="group"
          :aria-label="labels.zoneOperations"
        >
          <PixiNumberField
            v-if="inspectedZone.zone.menu.some(item => item.counted)"
            v-model="zoneOperationCount"
            class="pixi-zone-ops-count"
            clamp
            :labels="labels"
            :label="labels.zoneCount"
            :minimum="1"
            :maximum="inspectedZoneSize"
          />
          <button
            v-for="item in inspectedZone.zone.menu"
            :key="item.id"
            type="button"
            :disabled="item.disabled"
            @click="emitZoneAction(inspectedZone, item)"
          >
            {{ zoneOperationLabel(item) }}
          </button>
        </div>
        <PixiCardFilter
          v-if="!zoneSortCards.length && zoneShows === 'all' && (zoneFilters.length || zoneSearchable)"
          v-model="zoneFilter"
          class="pixi-zone-filters"
          :types="zoneFilters"
          v-bind="zoneFilterOffers"
          :labels="labels"
        >
          <input
            v-if="zoneSearchable"
            v-model="zoneSearch"
            type="search"
            :placeholder="labels.zoneSearch"
            :aria-label="labels.zoneSearch"
          >
        </PixiCardFilter>
        <div v-if="!zoneSortCards.length && !zoneClosed" ref="zoneGrid" class="pixi-zone-inspector-grid">
          <button
            v-for="{ card, top } in zoneCardsShown"
            :key="card.id"
            type="button"
            :data-card-id="card.id"
            :class="{
              linked: card.linkedTo,
              out: zonePick(inspectedZone) && !sandboxBar.pick.pickable.includes(String(card.id)),
              pickable: zonePick(inspectedZone) ? sandboxBar.pick.pickable.includes(String(card.id)) : card.playable,
              actionable: card.actionable,
              chosen: tableChoice && card.selectionOrder > 0,
              targetable: card.targetable,
            }"
            :aria-pressed="tableChoice && (card.targetable || card.selectionOrder > 0) ? String(card.selectionOrder > 0) : undefined"
            @pointerdown="pressZoneCard(card, inspectedZone, $event)"
            @dragstart.prevent
            @click="handleKnownZoneCardClick(card, inspectedZone, $event)"
            @focus="emitCardHover(card)"
            @blur="leaveCardHover"
            @mouseenter="emitCardHover(card)"
            @mouseleave="leaveCardHover"
          >
            <img :src="domImageUrl(card.imageUrl || magicCardBackUrl)" :alt="card.name" @error="retryImageOnce">
            <span>{{ card.name }}</span>
            <small v-if="card.linkedTo">{{ labels.linkedExile }}</small>
            <b v-if="top" class="pixi-zone-top" :title="labels.zoneFromTop.replace('{n}', top)">{{ top }}</b>
          </button>
          <p v-if="!zoneCardsShown.length" class="pixi-zone-empty">
            {{ labels.zoneEmpty }}
          </p>
        </div>
        <p v-if="!zoneClosed" class="pixi-zone-hint">
          {{ zoneHint(inspectedZone.zone) }}
        </p>
      </div>
    </div>

    <!-- A sandbox has no options bar: its commands sit in the dock, its card and
         seat actions in their menus. Only its notice shows up here. -->
    <div v-if="sandboxBar?.notice" class="pixi-sandbox-bar">
      <p class="pixi-sandbox-notice" role="note">
        {{ sandboxBar.notice }}
      </p>
    </div>

    <!-- A dragged card: the zones it may go to, each where it is on the table, the piles that are
         only a number over the seat, and the card under the pointer. Around them is the free area. -->
    <div v-if="sandboxDrag" ref="sandboxDropLayer" class="pixi-sandbox-drops" aria-hidden="true">
      <span
        v-for="(box, index) in sandboxDrag.boxes"
        :key="index"
        class="pixi-sandbox-drop"
        :class="{ over: box.label && sandboxDrag.over === box.id, shut: !box.label }"
        :data-drop="box.id"
        :style="box.style"
      >{{ box.label }}</span>
      <div v-if="sandboxDrag.piles.length" class="pixi-sandbox-piles" data-drop="" :style="sandboxDrag.pilesStyle">
        <span
          v-for="drop in sandboxDrag.piles"
          :key="drop.id"
          class="pixi-sandbox-drop"
          :class="{ over: sandboxDrag.over === drop.id }"
          :data-drop="drop.id"
        >{{ drop.label }}</span>
      </div>
      <span
        v-for="target in sandboxDrag.targets"
        :key="target.id"
        class="pixi-sandbox-drop-target"
        :class="{ over: sandboxDrag.over === target.id }"
        :style="target.style"
      />
      <figure
        class="pixi-sandbox-ghost"
        :class="{ aside: sandboxDrag.aside }"
        :data-label="sandboxDrag.aside"
        :style="{ width: `${sandboxDrag.width}px`, transform: `translate(${sandboxDrag.x}px, ${sandboxDrag.y}px) translate(-50%, -60%)` }"
      >
        <img v-if="sandboxDrag.imageUrl" :src="domImageUrl(sandboxDrag.imageUrl)" alt="" draggable="false">
        <figcaption v-else>
          {{ sandboxDrag.name }}
        </figcaption>
      </figure>
    </div>

    <PixiRandomPick
      v-if="sandboxBar?.random"
      :random="sandboxBar.random"
      :labels="labels"
      :image="domImageUrl"
      @act="emit('sandbox-random', $event)"
    />

    <PixiSandboxOpponents
      v-if="sandboxBar?.opponents?.panel"
      :key="sandboxBar.opponents.panel"
      :opponents="sandboxBar.opponents"
      :labels="labels"
      @act="emit('sandbox-opponents', $event)"
    />

    <PixiFloatingMenu
      v-if="sandboxMenu"
      :anchor="sandboxMenu.anchor"
      :items="sandboxMenu.items"
      :labels="labels"
      :title="sandboxMenu.title"
      @choose="chooseSandboxMenuEntry"
      @close="closeSandboxMenu"
    />
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
    Application,
    ColorMatrixFilter,
    Container,
    Graphics,
    MIPMAP_MODES,
    Rectangle,
    Sprite,
    Text,
    TextStyle,
    Texture,
} from 'pixi.js';
import {
    PIXI_CARD_OUTLINE_COLORS,
    pixiCardOutlineColor,
    pixiCounterEntries,
    pixiLinkedExileFan,
    pixiRowSlots,
    pixiToggledZoneKey,
} from '../helpers/PixiGameLayout.mjs';
import {
    pixiAttackArrow,
    pixiBoardProjection,
    pixiBoardQuad,
    pixiBoardRows,
    pixiDashedQuadratic,
    pixiHandFanB,
    pixiHandHoverLift,
    pixiManaIcons,
    pixiManaSymbolUrl,
    pixiOpponentHandFan,
    pixiPassLabel,
    pixiPermanentGroups,
    pixiPhaseTrackStates,
    pixiPhaseTrackStep,
    pixiPileOffset,
    pixiPlayerAvatarUrl,
    pixiPortraitLayout,
    pixiPortraitTable,
    pixiQuadrantAttackPath,
    pixiTableLayout,
    pixiZoneCardShown,
    pixiZoneFilters,
} from '../helpers/PixiTableLayout.mjs';
import {
    pixiEvaluation,
    pixiHandZoneCastables,
    pixiHandZoneLifts,
    PIXI_SEAT_COLORS,
    pixiAttackLean,
    pixiScoreboard,
    pixiSeatBoards,
    pixiSeatColors,
    pixiSideboardInterlude,
    pixiSpectatorEvents,
    pixiSpectatorHandRow,
    pixiSpectatorLayout,
    pixiSpectatorMultiLayout,
    pixiSpectatorSeats,
    pixiStackController,
    pixiStackItemName,
    pixiSummoningSick,
    pixiStackKindLabel,
    pixiStackShowcase,
    pixiEliminationTurns,
    pixiPlayerEliminated,
    pixiPlayerStanding,
    pixiShortPlayerName,
    pixiTableLayers,
    pixiThreatPlayerId,
    pixiTurnRing,
    pixiViewMode,
} from '../helpers/PixiTableModes.mjs';
import { pixiDemoScene } from '../helpers/PixiDemoScene.mjs';
import { CardTextureCache } from '../helpers/CardTextureCache.mjs';
import PixiActivity from './PixiActivity.vue';
import PixiSeatMana from './PixiSeatMana.vue';
import { pixiStormCounter } from '../helpers/PixiStorm.mjs';
import PixiCardArt from './PixiCardArt.vue';
import PixiMatchSound from './PixiMatchSound.vue';
import PixiZoneList from './PixiZoneList.vue';
import PixiZoneStrip from './PixiZoneStrip.vue';
import PixiLibraryTop from './PixiLibraryTop.vue';
import { usePixiBoardZones } from './usePixiBoardZones.mjs';
import PixiVisualPreferences from './PixiVisualPreferences.vue';
import PixiFloatingMenu from './PixiFloatingMenu.vue';
import PixiCardFilter from './PixiCardFilter.vue';
import PixiNumberField from './PixiNumberField.vue';
import PixiTableChoiceBar from './PixiTableChoiceBar.vue';
import { pixiPreviewSpot } from '../helpers/PixiPreviewSpot.mjs';
import { pixiTableChoiceBar, pixiTableChoiceOnOwnSide, pixiTableChoiceOnlyInPiles, pixiTableChoicePiles } from '../helpers/PixiTableChoice.mjs';
import PixiRandomPick from './PixiRandomPick.vue';
import PixiSandboxOpponents from './PixiSandboxOpponents.vue';
import { pixiCardFits, pixiFilterOffers } from '../helpers/PixiSandboxFilter.mjs';
import { pixiLibraryTopCard, pixiZoneListed, pixiZoneListSettings } from '../helpers/PixiZoneLists.mjs';
import { zoneMoveEvents } from '../helpers/broadcast/zoneMoves.mjs';
import {
    loadPixiVisualPreferences,
    resolvePixiVisualPreferences,
    savePixiVisualPreference,
} from '../helpers/PixiVisualPreferences.mjs';
import { VisualSceneLatch } from '../helpers/VisualSceneLatch.mjs';
import { resolvePixiLabels } from '../helpers/PixiLabels.mjs';
import { fillBroadcastLabel } from '../helpers/PixiBroadcastLabels.mjs';
import { pixiAutoPassKey, pixiShouldAutoPass } from '../helpers/PixiPriorityStops.mjs';
import { groupStackItems } from '../helpers/cardGroups.mjs';
import { PIXI_KEYWORD_GLYPHS, pixiKeywordRow, pixiKeywordSvg } from '../helpers/broadcast/keywords.mjs';
import { pixiDeckPanel, pixiMatchContextReady } from '../helpers/broadcast/planProgress.mjs';
import { broadcastWinBar, estimateMomentum, explainMomentum } from '../helpers/broadcast/momentum.mjs';
import { pixiCardChoiceText, pixiSceneChoices } from '../helpers/PixiGameChoices.mjs';
import { pixiAppendStory, pixiCoachLine, pixiStoryEntriesFromEvents, pixiStoryLevel } from '../helpers/PixiStoryRail.mjs';
import { attackAllPlan, attackDefenders, sceneAttackOptions } from '../helpers/attackAll.mjs';
import {
    pixiDockActions,
    pixiSandboxBar,
    pixiSandboxCardAt,
    pixiSandboxCardDrops,
    pixiSandboxCardMenu,
    pixiSandboxCardShortcut,
    pixiSandboxShortcut,
    pixiSandboxTapper,
    pixiTypesText,
    pixiSeatCounters,
} from '../helpers/PixiSandbox.mjs';
import { pixiSandboxDropAt, pixiSandboxGesture } from '../helpers/PixiSandboxDrag.mjs';
import { PIXI_SANDBOX_FREE, pixiSandboxDropMeaning, pixiSandboxFreeSpot } from '../helpers/PixiSandboxFree.mjs';
import { pixiAsideCardWidth, pixiTopRowReserve } from '../helpers/PixiBoardZones.mjs';

const props = defineProps({
    // Live tables: who the game waits for, a player or the Engine (see
    // helpers/PixiActivity.mjs). Null: nothing to say (a replay, a table still
    // catching up with the game).
    activity: {
        default: null,
        type: Object,
    },
    // Arena-like stops: pass priority automatically outside your own main
    // phases while the stack is empty. The settings menu switches it off.
    autoPassStops: {
        default: true,
        type: Boolean,
    },
    // Extra phases (projected ids such as 'upkeep' or 'end') to always stop in.
    priorityStops: {
        default: () => [],
        type: Array,
    },
    // Hosts may route the card back and the mana symbols through their own
    // image proxy; the defaults are Scryfall's.
    cardBackUrl: {
        default: 'https://cards.scryfall.io/back.png',
        type: String,
    },
    // Base URL of the mana symbol SVGs (`${base}R.svg`).
    manaSymbolBaseUrl: {
        default: 'https://svgs.scryfall.io/card-symbols/',
        type: String,
    },
    // The large hover preview of any card; hosts with their own preview turn it off.
    cardPreview: {
        default: true,
        type: Boolean,
    },
    brandLogoUrl: {
        default: '',
        type: String,
    },
    brandName: {
        default: 'DeepDeck Pixi',
        type: String,
    },
    labels: {
        default: () => ({}),
        type: Object,
    },
    // Spectator commentary level ('beginner' | 'expert'); empty: the
    // viewer's own choice, remembered on this device.
    level: {
        default: '',
        type: String,
    },
    // Broadcast frame: '9:16' lays the spectator table out for a Short
    // (portrait bands). Without it, a host taller than 1.3x its width also
    // gets the portrait table.
    format: {
        default: null,
        type: String,
    },
    // The host's matchup context (decklists, top three, plans, answers),
    // shown on spectator plates only; null or not 'ready' hides the panels.
    matchContext: {
        default: null,
        type: Object,
    },
    mode: {
        default: 'play',
        type: String,
        validator: value => ['play', 'replay'].includes(value),
    },
    scene: {
        default: null,
        type: Object,
    },
    // A directed broadcast (PixiBroadcastStage with overlays): the table
    // drops its interactive HUD (story rail, stack panel, phase rail, level
    // toggle, counters, hand labels, brand, dock handle, its own captions),
    // keeps the bottom band free for lower thirds and casters, and stacks
    // the deck plates in the left column.
    directed: {
        default: false,
        type: Boolean,
    },
    // Replays: the scenes from the start up to the shown one. A seek
    // backward or a jump rebuilds the story rail from them; a step forward
    // appends as live play does.
    history: {
        default: null,
        type: Array,
    },
    // The stage's camera shot on the board only: `{ zoom, x, y }`, the
    // origin in canvas pixels (see getCardBounds). Null: no zoom.
    camera: {
        default: null,
        type: Object,
    },
    showDiagnostics: {
        default: true,
        type: Boolean,
    },
    // The table's music and effects (see PixiMatchSound.vue): settings,
    // and optionally the host's music layer, cues, stingers and decklists.
    // Null: the table stays silent.
    sound: {
        default: null,
        type: Object,
    },
    // The host's defaults for the visual preferences (PIXI_VISUAL_PREFERENCES),
    // e.g. `{ zoneListOpponents: true }`. The viewer's own choice in the settings
    // menu's "Visual preferences", saved on the device, wins.
    visualPreferences: {
        default: null,
        type: Object,
    },
});
const labels = computed(() => resolvePixiLabels(props.labels));
const emit = defineEmits([
    'advance',
    'attack-all',
    'card-click',
    'clear-attackers',
    'card-double-click',
    'card-hover',
    'card-leave',
    'exit',
    'player-click',
    'pass-priority',
    'dock-action',
    'sandbox-action',
    'sandbox-card-action',
    'sandbox-zone-action',
    'sandbox-pick',
    'sandbox-drop',
    'sandbox-random',
    'sandbox-opponents',
    'stack-click',
    'table-choice',
    'toggle-pass-stack',
    'toggle-pass-turn',
    'toggle-priority',
    'update:level',
    'controls-ready',
    'decision-host-ready',
    'visual-settled',
    'sound-state',
]);
const extensionControls = ref(null);
// A host that enforces no rules sends `scene.sandbox`: an action bar and card menus.
const sandboxBar = computed(() => pixiSandboxBar(props.scene));
const sandboxMenu = ref(null);
const pickDestination = ref('hand');
// The card being dragged on a sandbox table: where it is, and where it may go.
const sandboxDrag = ref(null);
const sandboxDropLayer = ref(null);
const drawerElement = ref(null);
// The last press was a finger or a pen: a long press opens a card's menu, not the browser's.
const sandboxTouch = ref(false);
const visualSceneLatch = new VisualSceneLatch();
// Without a host scene the table shows a fixed sample game.
const demoScene = pixiDemoScene();
// "Attack with everything" with several possible defenders: the player says whom,
// on the bar or on the table, where those defenders are outlined meanwhile.
const attackChoiceRequested = ref(false);
const hostScene = computed(() => props.scene ?? demoScene);
const attackDefenderList = computed(() => {
    const local = (hostScene.value.players ?? []).find(player => player.local);
    return isLiveGame.value && local ? attackDefenders(sceneAttackOptions(local)) : [];
});
const attackChoiceOpen = computed(() => attackChoiceRequested.value && attackDefenderList.value.length > 1);
const activeScene = computed(() => {
    const scene = hostScene.value;
    if (!attackChoiceOpen.value) return scene;
    const ids = new Set(attackDefenderList.value.map(defender => defender.id));
    return {
        ...scene,
        players: scene.players.map(player => ({
            ...player,
            battlefield: (player.battlefield ?? []).map(card => ids.has(String(card.id)) ? { ...card, targetable: true } : card),
            targetable: player.targetable || ids.has(String(player.id)),
        })),
    };
});
const counterCards = computed(() => (props.scene?.players ?? []).flatMap(player => {
    return (player.battlefield ?? []).flatMap(card => {
        const entries = pixiCounterEntries(card.counters ?? card.state?.counters ??
            card.raw?.state?.counters ?? card.raw?.counters);
        return entries.length ? [{
            id: `${player.id}:${card.id}`,
            name: card.name ?? card.raw?.name ?? 'Permanent',
            playerName: player.name,
            entries,
        }] : [];
    });
}));
const canvasHost = ref(null);
const fps = ref(60);
const compactViewport = ref(typeof window !== 'undefined' && window.innerWidth <= 700);
const focusedOpponentId = ref('');
const inspectedZoneKey = ref(null);
const zoneInspectorElement = ref(null);
const zoneGrid = ref(null);
// The viewer's filter (see PixiSandboxFilter; nothing set: every card) and a name.
const zoneFilter = ref([]);
const zoneSearch = ref('');
const zoneOperationCount = ref(1);
// The number typed for a pick that asks for one: an X starts at all the pool pays.
const pickNumber = ref(0);
const savedVisualPreferences = ref(loadPixiVisualPreferences());
const visualPreferences = computed(() => resolvePixiVisualPreferences(savedVisualPreferences.value, props.visualPreferences));
const zoneListSettings = computed(() => pixiZoneListSettings(visualPreferences.value));
const swipeStartX = ref(null);
const drawerOpen = ref(typeof window === 'undefined' || window.innerWidth >= 1280);
const settingsOpen = ref(false);
const previewCard = ref(null);
// Pixel geometry of the table, shared by the canvas and the DOM seats.
const tableLayout = ref(null);
// Name tags at each board's outer edge, in that player's seat colour.
const boardTags = ref([]);
const seatColorVars = Object.fromEntries(Object.entries(PIXI_SEAT_COLORS).map(([key, color]) => [`--seat-${key}`, color]));

// One table, two view modes (`scene.viewMode`): a mode only switches the
// overlay layers; the battlefield, cards, arrows, phases, zone viewer and
// hover preview are shared.
const viewMode = computed(() => pixiViewMode(activeScene.value));
// Spectators see where each player stands in the competition, during the match.
const standings = computed(() => (viewMode.value === 'spectator'
    ? Object.fromEntries(allPlayers.value.map(({ id }) => [id, pixiPlayerStanding(props.matchContext, id, labels.value.standing)]))
    : {}));
// The table host's size, kept by layoutScene: a tall host gets the portrait table.
const tableHostSize = ref({ height: 0, width: 0 });
// The Standard presentation keeps the player's table on a tall screen too;
// only a host asking for a 9:16 Short gets the portrait bands then.
const portrait = computed(() => viewMode.value === 'spectator'
    && (visualPreferences.value.spectatorPresentation !== 'standard' || props.format === '9:16')
    && pixiPortraitTable({ ...tableHostSize.value, format: props.format }));
const layers = computed(() => pixiTableLayers(viewMode.value, {
    overrides: activeScene.value.layers,
    presentation: visualPreferences.value.spectatorPresentation,
    playerCount: (activeScene.value.players ?? []).length,
    portrait: portrait.value,
}));
// A new format (or a host turning portrait) lays the table out again.
watch(portrait, () => layoutScene());
const spectatorHandsChoice = ref(null);
const handsShown = computed(() => spectatorHandsChoice.value ?? layers.value.handsVisible);
const spectatorDuel = computed(() => viewMode.value === 'spectator' && layers.value.scoreboard);
// Cinematic layer state, driven by what changed between two host scenes.
const tableRoot = ref(null);
const castShow = ref(null);
const sideboardShow = ref(null);
const castNewest = computed(() => castShow.value?.cards.at(-1) ?? null);
const snapFlights = ref([]);
const moveFlights = ref([]);
const snapImpacts = ref([]);
const lifeDrops = ref([]);
const caption = ref(null);
const cameraSide = ref('');
const floats = ref([]);
const lifeHits = ref({});
// Life changes flashed on each player's portrait orb, by player id.
const orbHits = ref({});

const isPlay = computed(() => props.mode === 'play');
const isLiveGame = computed(() => isPlay.value && Boolean(props.scene));
const isReplay = computed(() => props.mode === 'replay');
// A live seat keeps its ⚙ among its buttons; every other table has one in the dock.
const liveSettings = computed(() => Boolean(layers.value.actions && isPlay.value));
// The host's commands in the dock, its primary one where Pass priority sits: a
// sandbox's, or a match's own (`controls.actions`: keep or mulligan).
const dockCommands = computed(() => {
    const actions = sandboxBar.value?.actions ?? (isLiveGame.value ? pixiDockActions(props.scene?.controls?.actions) : []);
    return { primary: actions.find(action => action.primary) ?? null, secondary: actions.filter(action => !action.primary) };
});
// The host opts into the game log and a decision host by sending `scene.log`.
const sidePanelVisible = computed(() => isPlay.value && Array.isArray(props.scene?.log));
const logVisible = computed(() => Array.isArray(activeScene.value.log));
const drawerVisible = computed(() => Boolean(activeScene.value) && !props.directed);
const drawerShown = computed(() => drawerVisible.value && layers.value.drawer);
const directed = computed(() => props.directed);
const cameraShotStyle = computed(() => {
    const shot = props.camera;
    const zoom = Number(shot?.zoom);
    if (!props.directed) return null;
    // An explicit zero clip at rest lets the safe-area clip ease in with the zoom.
    if (!(zoom > 1)) return { clipPath: 'inset(0px 0px 0px 0px)' };
    const clip = shot.clip;
    return {
        transform: `scale(${zoom})`,
        transformOrigin: `${Math.round(shot.x)}px ${Math.round(shot.y)}px`,
        // Only the safe area of the zoomed board shows: nothing slides under the HUD.
        ...(clip ? { clipPath: `inset(${['top', 'right', 'bottom', 'left'].map(side => `${Math.round(clip[side])}px`).join(' ')})` } : {}),
    };
});
const logList = ref(null);
// Hosts render the current decision at the bottom of the drawer.
const decisionHost = ref(null);
watch(decisionHost, element => emit('decision-host-ready', element ?? null), { flush: 'post' });
// "Label : value" in the table's language (French puts a space before the colon).
function labelValue(label, value) {
    return String(labels.value.labelValue ?? '{label} : {value}')
        .replace('{label}', String(label ?? ''))
        .replace('{value}', String(value ?? ''));
}

const priorityHolderName = computed(() => {
    return (activeScene.value.players ?? []).find(player => player.priority)?.name ?? '';
});
// A sandbox has no phases or priority: its host's action bar replaces them.
const phaseTrackVisible = computed(() => Boolean(activeScene.value) && !sandboxBar.value);
const displayPhase = computed(() => activeScene.value.phase ?? '');
const phaseSteps = computed(() => pixiPhaseTrackStates(displayPhase.value));
// Keep the newest log line in view, like a chat.
watch([() => activeScene.value.log?.length ?? 0, logList], async () => {
    await nextTick();
    if (logList.value) {
        logList.value.scrollTop = logList.value.scrollHeight;
    }
}, { flush: 'post', immediate: true });
const turnLabel = computed(() => {
    const turn = activeScene.value.turn;
    const activeName = turn?.playerName ??
        (activeScene.value.players ?? []).find(player => player.active)?.name ?? '';
    const number = turn?.number ? `${labels.value.turn} ${turn.number}` : '';
    return [number, activeName].filter(Boolean).join(' · ');
});
const turnNumberLabel = computed(() => {
    const number = activeScene.value.turn?.number;
    return number ? `${labels.value.turnShort}${number}` : '';
});
const allPlayers = computed(() => activeScene.value.players ?? []);
const localPlayer = computed(() => {
    return allPlayers.value.find(player => player.local) ?? allPlayers.value[0] ?? null;
});
const opponentPlayers = computed(() => {
    return allPlayers.value.filter(player => player.id !== localPlayer.value?.id);
});
const mobileFocusEnabled = computed(() => {
    // A Short shows every seat in its grid, however narrow it is on screen.
    if (portrait.value) return false;
    return compactViewport.value && allPlayers.value.length > 2;
});
const focusedOpponent = computed(() => {
    const selected = opponentPlayers.value.find(player => player.id === focusedOpponentId.value);
    const active = opponentPlayers.value.find(player => player.active);
    return selected ?? active ?? opponentPlayers.value[0] ?? null;
});
// Arena's "Attack all": selects every creature the Engine lets attack; the
// host declares them one by one and the normal confirm finishes attackers.
const attackAll = computed(() => {
    if (!isLiveGame.value || !localPlayer.value?.local) {
        return { allSelected: false, cancel: [], declare: [] };
    }
    return attackAllPlan(sceneAttackOptions(localPlayer.value), {
        preferredPlayerId: focusedOpponent.value?.id,
    });
});
// Arena also offers "Attack all" in your first main phase, before the Engine
// lists any attack: a click passes priority to combat and arms the button,
// which declares the Engine's offered attacks once the attackers decision comes.
// Only the Engine decides which creatures may attack.
const attackAllArmed = ref(false);
const attackAllBeforeCombat = computed(() => {
    const local = localPlayer.value;
    const controls = props.scene?.controls ?? {};
    return Boolean(isLiveGame.value && local?.local && local.active && local.priority &&
        displayPhase.value === 'main' && displayStackItems.value.length === 0 &&
        controls.showPassPriority && controls.canPassPriority &&
        (local.battlefield ?? []).some(card => card.kind === 'creature' && !card.tapped));
});
// The defenders by the name the table shows for them.
const attackChoices = computed(() => attackDefenderList.value.map(defender => {
    const player = allPlayers.value.find(candidate => String(candidate.id) === defender.id);
    const card = player ? null : allPlayers.value.flatMap(candidate => candidate.battlefield ?? [])
        .find(candidate => String(candidate.id) === defender.id);
    return { ...defender, name: player?.name ?? card?.raw?.name ?? card?.name ?? defender.id };
}));
// Whom to attack is asked only when there is more than one answer.
function declareAttackAll(plan) {
    if (attackDefenderList.value.length > 1) attackChoiceRequested.value = true;
    else emit('attack-all', { actionIds: attackDefenderList.value[0]?.declare ?? plan.declare });
}
/** Attacks `id` with every creature still free to. False when no such choice is open. */
function attackDefender(id) {
    const defender = attackChoiceOpen.value && attackDefenderList.value.find(candidate => candidate.id === String(id));
    if (!defender || props.scene?.controls?.canAttackAll === false) return false;
    attackChoiceRequested.value = false;
    emit('attack-all', { actionIds: defender.declare });
    return true;
}
// The question goes with the attackers decision it was asked in.
watch(() => attackDefenderList.value.length > 1, open => { if (!open) attackChoiceRequested.value = false; });
const attackAllShown = computed(() => {
    return attackAll.value.declare.length > 0 || attackDefenderList.value.length > 0 || attackAll.value.allSelected ||
        attackAllBeforeCombat.value || attackAllArmed.value;
});
watch([attackAll, displayPhase, () => localPlayer.value?.active, () => props.scene?.controls?.canAttackAll], ([plan, phase, active]) => {
    if (!attackAllArmed.value) return;
    if (!active || ['blockers', 'firstStrikeDamage', 'combat', 'secondMain', 'end'].includes(phase)) {
        attackAllArmed.value = false;
        return;
    }
    if (attackDefenderList.value.length && props.scene?.controls?.canAttackAll !== false) {
        attackAllArmed.value = false;
        declareAttackAll(plan);
    }
});
function toggleAttackAll() {
    const plan = attackAll.value;
    if (props.scene?.controls?.canAttackAll === false) return;
    if (!attackDefenderList.value.length && !plan.allSelected) {
        if (attackAllArmed.value) {
            attackAllArmed.value = false;
        } else if (attackAllBeforeCombat.value) {
            attackAllArmed.value = true;
            emit('pass-priority');
        }
        return;
    }
    if (attackDefenderList.value.length) declareAttackAll(plan);
    else emit('clear-attackers', { actionIds: plan.cancel });
}
const displayPlayers = computed(() => {
    if (!mobileFocusEnabled.value) {
        return allPlayers.value;
    }
    return [focusedOpponent.value, localPlayer.value].filter(Boolean);
});
const displayOpponents = computed(() => {
    return displayPlayers.value.filter(player => player.id !== localPlayer.value?.id);
});
const multiOpponent = computed(() => displayOpponents.value.length >= 2);
// A spectated table of three or four players: one equal quadrant per seat.
const spectatorMulti = computed(() => viewMode.value === 'spectator' && multiOpponent.value && displayPlayers.value.length <= 4);
const summarizedPlayers = computed(() => {
    const visibleIds = new Set(displayPlayers.value.map(player => player.id));
    return allPlayers.value.filter(player => !visibleIds.has(player.id));
});
const inspectedZone = computed(() => {
    if (!inspectedZoneKey.value) {
        return null;
    }
    const player = allPlayers.value.find(candidate => {
        return candidate.id === inspectedZoneKey.value.playerId;
    });
    const zone = player?.zones?.find(candidate => {
        return candidate.id === inspectedZoneKey.value.zoneId;
    });
    return player && zone ? { player, zone } : null;
});
const inspectedZoneSize = computed(() => Math.max(1, Number(inspectedZone.value?.zone.count ?? inspectedZone.value?.zone.cards?.length ?? 0)));
// How many cards an operation takes, whatever is typed: 1 to the size of the pile.
const zoneCountNow = computed(() => Math.max(1, Math.min(inspectedZoneSize.value, Math.floor(Number(zoneOperationCount.value) || 1))));
// A pile that lies face down (`closed`, a sandbox library) shows no card, nor names one, until an operation
// turns some up (`shows`): the `top` ones just looked at, by id, or `all` of them. An ability's pick shows it all.
const zoneTurnedUp = ref(null);
const zoneShows = computed(() => {
    if (!inspectedZone.value?.zone.closed || zonePick(inspectedZone.value)) return 'all';
    if (zoneTurnedUp.value !== 'all' && !zoneLookedAt.value.length) return 'none';
    return zoneTurnedUp.value === 'all' ? 'all' : 'top';
});
// The cards looked at that are still on top: one taken, put away or shuffled is face down again.
const zoneLookedAt = computed(() => {
    const zone = inspectedZone.value?.zone;
    return Array.isArray(zoneTurnedUp.value)
        ? (zone?.cards ?? []).slice(0, zone.knownTop ?? 0).filter(card => zoneTurnedUp.value.includes(String(card.id))) : [];
});
const zoneClosed = computed(() => zoneShows.value === 'none');
const zoneFilters = computed(() => pixiZoneFilters(inspectedZone.value?.zone.cards ?? []));
// A handful of cards is read at a glance: a name, numbers and creature types are for more.
const ZONE_SEARCH_FROM = 8;
const zoneSearchable = computed(() => (inspectedZone.value?.zone.cards ?? []).length >= ZONE_SEARCH_FROM);
const zoneFilterOffers = computed(() => {
    if (!zoneSearchable.value) return {};
    const offers = pixiFilterOffers(inspectedZone.value.zone.cards);
    // A playtest suggests the creature types of its whole deck.
    const creatureTypes = sandboxBar.value?.creatureTypes.length ? sandboxBar.value.creatureTypes : offers.creatureTypes;
    return { ...offers, creatureTypes };
});
/**
 * The cards of the open viewer, filtered. A pile lists its oldest card first and
 * reads newest first; a zone with an `order` reads as it is given: `top-first`
 * from its top. The cards of a library are numbered from the top, and those an
 * ability asks for come first.
 */
const zoneCardsShown = computed(() => {
    const zone = inspectedZone.value?.zone;
    if (!zone || zoneClosed.value) return [];
    if (zoneShows.value === 'top') return zoneLookedAt.value.map(card => ({ card, top: zone.cards.indexOf(card) + 1 }));
    const cards = (zone.order ? zone.cards : [...zone.cards].reverse())
        .map((card, index) => ({ card, top: zone.closed ? index + 1 : 0 }))
        .filter(({ card }) => pixiZoneCardShown(card, { search: zoneSearchable.value ? zoneSearch.value : '' }) && pixiCardFits(zoneFilter.value, card));
    if (!zone.closed || !zonePick(inspectedZone.value)) return cards;
    const wanted = new Set(sandboxBar.value.pick.pickable);
    return [...cards.filter(({ card }) => wanted.has(String(card.id))), ...cards.filter(({ card }) => !wanted.has(String(card.id)))];
});
// The cards a scry or a surveil still asks about, the top one first.
const zoneSortCards = computed(() => {
    const pick = sandboxBar.value?.pick;
    if (!pick?.each || !zonePick(inspectedZone.value)) return [];
    return inspectedZone.value.zone.cards.filter(card => pick.pickable.includes(String(card.id)));
});
const displayStackItems = computed(() => groupStackItems((activeScene.value.stack ?? [])
    .map(item => (item?.name ? { ...item, name: pixiStackItemName(item.name) } : item))));
const stackItemsTopFirst = computed(() => [...displayStackItems.value].reverse());
// The stack beside the board: the top object large enough to read, the rest small.
const stackShowcase = computed(() => pixiStackShowcase(stackItemsTopFirst.value, { maxBelow: 4 }));
// Hovering a smaller entry shows it in the large slot.
const stackFocusId = ref(null);
const stackFocus = computed(() => {
    return stackShowcase.value.below.find(item => item.id === stackFocusId.value) ?? stackShowcase.value.top;
});
function stackKindLabel(item) {
    return pixiStackKindLabel(item, labels.value.stackKinds);
}
// A stack object's controller, from the engine's view: its seat's portrait, name
// and seat colour (the colour the story rail and the spectator seats wear).
function stackOwner(item) {
    const owner = pixiStackController(item, allPlayers.value);
    if (!owner) return null;
    const name = String(owner.player.name ?? owner.id);
    const avatar = playerAvatarUrl(owner.player);
    return {
        avatar: avatar ? domImageUrl(avatar) : '',
        color: pixiSeatColors(allPlayers.value).get(owner.id)?.color ?? playerAccent(owner.player, owner.index),
        id: owner.id,
        name,
        title: String(labels.value.stackControlledBy ?? '').replace('{name}', name),
    };
}
function stackOwnerStyle(item) {
    const owner = stackOwner(item);
    return owner ? { '--stack-controller': owner.color } : null;
}
const displayStatus = computed(() => activeScene.value.status ?? '');
const promptVisible = computed(() => Boolean(displayStatus.value));
const promptPhaseName = computed(() => {
    const step = pixiPhaseTrackStep(displayPhase.value);
    return step ? labels.value.phaseNames[step] : '';
});
const attackedPlayerIds = computed(() => new Set((activeScene.value.combat ?? [])
    .filter(link => link.kind === 'attack' && link.targetPlayerId)
    .map(link => link.targetPlayerId)));
const passPriorityLabel = computed(() => {
    return props.scene?.controls?.passPriorityLabel || pixiPassLabel({
        labels: labels.value,
        localActive: Boolean(localPlayer.value?.active),
        phase: displayPhase.value,
        stackCount: displayStackItems.value.length,
    });
});
const opponentHandCounts = computed(() => {
    const layout = tableLayout.value;
    if (!layout) return [];
    return displayOpponents.value.flatMap((player, index) => {
        const hand = layout.opponents[index]?.hand;
        return hand && !player.passive ? [{
            count: handCount(player),
            id: player.id,
            style: { left: `${Math.round(hand.centerX)}px`, top: `${Math.round(hand.backWidth * 0.5)}px` },
        }] : [];
    });
});
const outcomeDetail = computed(() => {
    const reason = props.scene?.outcome?.reason;
    const messages = {
        commanderDamage: 'The game was decided by 21 commander damage.',
        drawFromEmptyLibrary: 'The last opponent could not draw from an empty library.',
        lifeTotal: 'The last opponent fell to 0 life.',
        mandatoryLoop: 'A mandatory loop ended the game in a draw.',
        poison: 'The game was decided by 10 poison counters.',
        simultaneous: 'Every remaining player lost at the same time.',
        simulationLimit: 'The game reached its simulation limit.',
        spellOrAbility: 'A spell or ability decided the game.',
        unpaidPact: 'The last opponent could not pay a pact cost.',
    };
    return messages[reason] ?? (props.scene?.outcome?.draw
        ? 'No winner this time.'
        : 'Well played. The game is yours.');
});

// Line icons of the phase track (24×24 viewBox).
const phaseIcons = {
    attack: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>',
    end: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    main: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    upkeep: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/>',
};

let app = null;
let backgroundLayer = null;
let combatLayer = null;
let cardLayer = null;
let handLayer = null;
let opponentHandLayer = null;
let handViews = [];
let livePlayerViews = [];
let linkedExileViews = [];
let freeViews = [];
let livePlayerAnchors = new Map();
// The near (middle-facing) edge of each player's board, in screen pixels.
let livePlayerBoardEdges = new Map();
const liveCardPositions = new Map();
let frameCounter = 0;
let elapsedFpsTime = 0;
let mobileFocusTimer = null;
let disposed = false;
const imageTextureCache = new CardTextureCache(loadImageTextureWithRetries);
const cancelImageLoads = new Set();
const animatedViews = new Set();
const hoverTweens = new Set();
const imageDiagnostics = ref({
    expected: 0,
    failed: 0,
    loading: 0,
    missing: 0,
    ready: 0,
    tokenExpected: 0,
    tokenReady: 0,
});

const cardWidth = 118;
const cardHeight = 166;
const handHoverDurationMs = 180;
const handHover = pixiHandHoverLift(cardWidth);
// A hand card answers the pointer from a fixed slot (its card plus a strip
// above it), never from the moving image; while lifted, the slot also covers
// the lifted image so the hover holds.
const handSlotHeight = (20 / 13) * cardWidth;
const handSlotHitArea = new Rectangle(-cardWidth / 2, cardHeight / 2 - handSlotHeight, cardWidth, handSlotHeight);
const cardHitArea = new Rectangle(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
const handHoverTop = -handHover.lift - (cardHeight / 2) * handHover.scale;
const handHoverHitArea = new Rectangle(
    -(cardWidth / 2) * handHover.scale,
    handHoverTop,
    cardWidth * handHover.scale,
    cardHeight / 2 - handHoverTop,
);
// Scryfall publishes the canonical card back independently from individual
// printings. Hosts can override this with a same-origin cached/proxied URL.
const magicCardBackUrl = props.cardBackUrl || 'https://cards.scryfall.io/back.png';
const imageLoadMaxAttempts = 4;
const imageLoadMaxConcurrent = 6;
const imageLoadRetryDelayMs = 250;
const imageLoadTimeoutMs = 8_000;
const queuedImageLoads = [];
let activeImageLoads = 0;

function runQueuedImageLoads() {
    while (activeImageLoads < imageLoadMaxConcurrent && queuedImageLoads.length) {
        const queued = queuedImageLoads.shift();
        activeImageLoads += 1;
        Promise.resolve()
            .then(queued.task)
            .then(queued.resolve, queued.reject)
            .finally(() => {
                activeImageLoads -= 1;
                runQueuedImageLoads();
            });
    }
}
function enqueueImageLoad(task) {
    return new Promise((resolve, reject) => {
        queuedImageLoads.push({ reject, resolve, task });
        runQueuedImageLoads();
    });
}
function waitForImageRetry(attempt) {
    return new Promise(resolve => {
        window.setTimeout(resolve, imageLoadRetryDelayMs * (2 ** attempt));
    });
}
function pixiImageUrl(url) {
    try {
        const parsed = new URL(url, window.location.href);
        if (parsed.protocol === 'https:' && parsed.hostname === 'cards.scryfall.io') {
            return `/api/scryfall-images${parsed.pathname}${parsed.search}`;
        }
    } catch {
        // Let the image loader report malformed or unsupported URLs normally.
    }
    return url;
}
// Every card image the page shows (canvas and DOM) goes through the host's
// image cache, at the size the board already loaded, so a card is fetched once.
function domImageUrl(url) {
    return url ? pixiImageUrl(url) : '';
}
// A DOM card image that fails (a cold host cache timing out, a dropped
// request) asks once more after a short pause instead of staying broken.
function retryImageOnce(event) {
    const image = event?.target;
    if (!image || image.dataset.retried) return;
    image.dataset.retried = '1';
    const source = image.getAttribute('src');
    if (!source) return;
    window.setTimeout(() => {
        if (!disposed && image.isConnected && image.getAttribute('src') === source) image.src = source;
    }, imageLoadRetryDelayMs * 4);
}
function loadDecodedImage(url) {
    return new Promise((resolve, reject) => {
        if (disposed) {
            reject(new Error('Renderer disposed'));
            return;
        }
        const image = new Image();
        let settled = false;
        const finish = (callback, value) => {
            if (settled) {
                return;
            }
            settled = true;
            window.clearTimeout(timeoutId);
            image.onload = null;
            image.onerror = null;
            cancelImageLoads.delete(cancel);
            callback(value);
        };
        const cancel = () => {
            finish(reject, new Error('Renderer disposed'));
            image.src = '';
        };
        cancelImageLoads.add(cancel);
        const timeoutId = window.setTimeout(() => {
            // An Image request can remain pending indefinitely. Because Pixi limits
            // concurrent downloads, a handful of stalled CDN requests otherwise
            // prevents every image still in the queue from ever starting.
            finish(reject, new Error(`Timed out loading card image: ${url}`));
            image.src = '';
        }, imageLoadTimeoutMs);
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        image.onload = async () => {
            try {
                await image.decode?.();
                finish(resolve, image);
            } catch (error) {
                if (image.complete && image.naturalWidth > 0) {
                    finish(resolve, image);
                } else {
                    finish(reject, error);
                }
            }
        };
        image.onerror = () => finish(
            reject,
            new Error(`Unable to load card image: ${url}`),
        );
        image.src = pixiImageUrl(url);
    });
}
async function loadImageTextureWithRetries(url) {
    for (let attempt = 0; attempt < imageLoadMaxAttempts; attempt += 1) {
        if (disposed) return null;
        try {
            return await enqueueImageLoad(async () => {
                const image = await loadDecodedImage(url);
                if (disposed) return null;
                const texture = Texture.from(image, {
                    // Mipmaps keep downscaled card text crisp on far, small cards.
                    anisotropicLevel: 8,
                    mipmap: MIPMAP_MODES.ON,
                });
                if (!texture || texture.destroyed || texture.baseTexture?.destroyed) {
                    throw new Error(`Pixi rejected card image texture: ${url}`);
                }
                return texture;
            });
        } catch {
            if (attempt === imageLoadMaxAttempts - 1) {
                return null;
            }
            await waitForImageRetry(attempt);
        }
    }
    return null;
}
function loadImageTexture(url) {
    return imageTextureCache.get(url);
}
function replaceSpriteTextureWhenReady(
    sprite,
    url,
    width,
    height,
    onReady = null,
    onError = null,
) {
    const requestingApp = app;
    loadImageTexture(url).then(texture => {
        if (!texture) {
            onError?.();
            return;
        }
        if (app !== requestingApp || sprite.destroyed) {
            return;
        }
        if (sprite.requestedImageUrl && sprite.requestedImageUrl !== url) {
            return;
        }
        sprite.texture = texture;
        sprite.width = width;
        sprite.height = height;
        onReady?.();
    });
}
function refreshImageDiagnostics() {
    const views = [...livePlayerViews.flatMap(entry => [
        ...entry.permanentViews,
        ...entry.handViews,
    ]), ...linkedExileViews];
    const sprites = views.map(view => view.cardSprite).filter(Boolean);
    const tokens = views.filter(view => view.sceneCard?.raw?.isToken && !view.sceneCard?.faceDown);
    imageTextureCache.retain(sprites.map(sprite => sprite.requestedImageUrl));
    const states = sprites
        .filter(sprite => sprite.requestedImageUrl !== magicCardBackUrl)
        .map(sprite => sprite.imageLoadState);
    imageDiagnostics.value = {
        expected: states.length,
        failed: states.filter(state => state === 'failed').length,
        loading: states.filter(state => state === 'loading').length,
        missing: states.filter(state => state === 'missing').length,
        ready: states.filter(state => state === 'ready').length,
        tokenExpected: tokens.length,
        tokenReady: tokens.filter(view => view.cardSprite?.imageLoadState === 'ready').length,
    };
}
function createFaceUpPlaceholder(model, width, height) {
    const placeholder = new Container();
    const frame = new Graphics();
    frame.beginFill(0x1b2027);
    frame.lineStyle(2, 0x5a5546, 0.9);
    frame.drawRoundedRect(-width / 2, -height / 2, width, height, 8);
    frame.endFill();

    const art = new Graphics();
    art.beginFill(0x2a313a);
    art.drawRect(-width / 2 + 7, -height / 2 + 25, width - 14, Math.max(28, height * 0.42));
    art.endFill();

    const name = new Text(model.name, new TextStyle({
        fill: 0xece6d6,
        fontFamily: 'system-ui',
        fontSize: Math.max(8, Math.min(12, width / 9)),
        fontWeight: '700',
        wordWrap: true,
        wordWrapWidth: width - 14,
    }));
    name.anchor.set(0.5, 0);
    name.position.set(0, -height / 2 + 7);

    const type = new Text(model.type, new TextStyle({
        fill: 0x9c968a,
        fontFamily: 'system-ui',
        fontSize: Math.max(7, Math.min(10, width / 11)),
        wordWrap: true,
        wordWrapWidth: width - 14,
    }));
    type.anchor.set(0.5, 0);
    type.position.set(0, height * 0.05);

    placeholder.addChild(frame, art, name, type);
    return placeholder;
}

function targetView(view, x, y, rotation = view.rotation, scale = 1) {
    view.targetX = x;
    view.targetY = y;
    view.targetRotation = rotation;
    view.targetScale = scale;
    animatedViews.add(view);
}
function createCounterBadges(container, counters, width, height) {
    const entries = pixiCounterEntries(counters);
    const visible = entries.slice(0, 3).map(counter => `${counter.count} ${counter.name}`);
    if (entries.length > 3) visible.push(`+${entries.length - 3} types`);
    const badges = [];
    visible.forEach((text, index) => {
        const badge = new Container();
        const label = new Text(text, new TextStyle({
            fill: 0x9fe8a9,
            fontFamily: 'system-ui',
            fontSize: 13,
            fontWeight: '800',
        }));
        const availableWidth = width - 12;
        if (label.width > availableWidth) {
            // Full arbitrary names remain available in the accessible inspector.
            while (label.text.length > 2 && label.width > availableWidth) {
                label.text = label.text.slice(0, -2) + '…';
            }
        }
        label.anchor.set(0, 0.5);
        const background = new Graphics();
        background.beginFill(0x13361b, 0.96);
        background.lineStyle(1, 0x3f7f49);
        background.drawRoundedRect(-4, -10, Math.min(width, label.width + 8), 20, 5);
        background.endFill();
        badge.addChild(background, label);
        badge.position.set(-width / 2 + 6, -height / 2 + 13 + index * 22);
        badge.eventMode = 'none';
        badge.label = `counter:${entries[index]?.name ?? 'more'}`;
        container.addChild(badge);
        badges.push(badge);
    });
    return badges;
}
// Where a player's marker stands: the current room outlined on its dungeon, and
// its name (or the Ring's level) at the bottom of the card.
function createMarkerBadge(container, { area, note }, width, height) {
    if (area) {
        const [x0, y0, x1, y1] = area;
        const outline = new Graphics();
        const box = [(x0 - 0.5) * width, (y0 - 0.5) * height, (x1 - x0) * width, (y1 - y0) * height];
        outline.lineStyle(8, 0xffd54a, 0.35);
        outline.drawRoundedRect(...box, 3);
        outline.beginFill(0xffd54a, 0.22);
        outline.lineStyle(3, 0xffd54a, 1);
        outline.drawRoundedRect(...box, 3);
        outline.endFill();
        outline.eventMode = 'none';
        outline.label = 'marker-area';
        container.addChild(outline);
    }
    if (!note) return null;
    const badge = badgeBox(container, note, { color: 0x101828, fill: 0xffd54a, stroke: 0x7a5a00 });
    badge.position.set(0, height / 2 - 4);
    badge.label = 'marker-note';
    badge.widestScale = (width * 1.15) / badge.width;
    container.addChild(badge);
    return badge;
}
// The name, type or colour a permanent chose as it entered, across its art.
function createChoiceBadge(container, choice, width) {
    const text = choice.length > 26 ? `${choice.slice(0, 25).trimEnd()}…` : choice;
    const badge = badgeBox(container, text, { color: 0x101828, fill: 0xd9f0ff, stroke: 0x1570ef });
    badge.label = 'card-choice';
    // At most a little wider than the card, however far the table is.
    badge.widestScale = (width * 1.12) / badge.width;
    container.addChild(badge);
    return badge;
}
function createSelectionOrderBadge(container, value, width, height) {
    const badge = new Container();
    const shadow = new Graphics();
    shadow.beginFill(0x101828, 0.38);
    shadow.drawCircle(1, 2, 16);
    shadow.endFill();
    const circle = new Graphics();
    circle.beginFill(0xdc2626);
    circle.lineStyle(3, 0xffffff);
    circle.drawCircle(0, 0, 15);
    circle.endFill();
    const label = new Text(String(value), new TextStyle({
        fill: 0xffffff,
        fontFamily: 'system-ui',
        fontSize: 15,
        fontWeight: '900',
        stroke: 0x7f1d1d,
        strokeThickness: 2,
    }));
    label.anchor.set(0.5);
    badge.addChild(shadow, circle, label);
    badge.position.set(-width / 2 + 15, -height / 2 + 15);
    badge.eventMode = 'none';
    badge.label = 'card-selection-order';
    container.addChild(badge);
}
// Summoning sickness: a small "Zz" disc in the card's top-right corner, in the
// palette of the other card badges; the preview says what it means.
function createSummoningSickBadge(container) {
    const badge = new Container();
    const background = new Graphics();
    background.beginFill(0x101828, 0.9);
    background.lineStyle(1.5, 0xa5b4fc, 0.95);
    background.drawCircle(0, 0, 11);
    background.endFill();
    const text = new Text('Zz', new TextStyle({ fill: 0xc7d2fe, fontFamily: 'system-ui', fontSize: 11, fontStyle: 'italic', fontWeight: '800' }));
    text.anchor.set(0.5);
    badge.addChild(background, text);
    badge.eventMode = 'none';
    badge.label = 'summoning-sick';
    container.addChild(badge);
    return badge;
}

function createKnownCardBadge(container, width = cardWidth, height = cardHeight) {
    const badge = new Container();
    const background = new Graphics();
    background.beginFill(0x101828, 0.92);
    background.lineStyle(2, 0xffffff, 0.95);
    background.drawCircle(0, 0, 13);
    background.endFill();
    const eye = new Graphics();
    eye.lineStyle(2, 0xffffff, 1);
    eye.drawEllipse(0, 0, 8, 5);
    eye.beginFill(0x60a5fa, 1);
    eye.drawCircle(0, 0, 3);
    eye.endFill();
    badge.addChild(background, eye);
    badge.position.set(-width / 2 + 15, -height / 2 + 15);
    badge.eventMode = 'none';
    badge.label = 'known-card-indicator';
    container.addChild(badge);
    return badge;
}
function badgeBox(container, text, { fill, stroke, color, fontSize = 13 }) {
    const badge = new Container();
    const label = new Text(String(text), new TextStyle({
        fill: color,
        fontFamily: 'system-ui',
        fontSize,
        fontWeight: '800',
    }));
    label.anchor.set(0.5);
    const width = Math.max(fontSize * 2.2, label.width + 10);
    const height = fontSize + 9;
    const background = new Graphics();
    background.beginFill(0x000000, 0.45);
    background.drawRoundedRect(-width / 2 + 1, -height / 2 + 2, width, height, 6);
    background.endFill();
    background.beginFill(fill, 0.97);
    background.lineStyle(1.5, stroke, 1);
    background.drawRoundedRect(-width / 2, -height / 2, width, height, 6);
    background.endFill();
    badge.addChild(background, label);
    badge.eventMode = 'none';
    badge.badgeLabel = label;
    return badge;
}

// The engine's total cost of a castable card over its printed one: green
// when lower, red when higher, gold when only the symbols change.
const CAST_COST_BADGE_COLORS = {
    changed: { color: 0x101828, fill: 0xf1d78d, stroke: 0x8a6d1d },
    higher: { color: 0xffffff, fill: 0xb42318, stroke: 0xfecdca },
    lower: { color: 0xffffff, fill: 0x067647, stroke: 0xabefc6 },
};
function createCastCostBadge(container, castCost, width, height) {
    const arrow = { higher: '▲ ', lower: '▼ ' }[castCost.direction] ?? '';
    const colors = CAST_COST_BADGE_COLORS[castCost.direction] ?? CAST_COST_BADGE_COLORS.changed;
    const badge = badgeBox(container, `${arrow}${castCost.text}`, { ...colors, fontSize: 14 });
    badge.position.set(width / 2 - badge.width / 2 - 4, -height / 2 + 14);
    badge.label = `card-cast-cost:${castCost.direction}`;
    container.addChild(badge);
    return badge;
}

function createStatsBadge(container, value) {
    const badge = badgeBox(container, value, { color: 0xffffff, fill: 0x0d0f12, fontSize: 15, stroke: 0x55524a });
    badge.position.set(cardWidth / 2 - 16, cardHeight / 2 - 13);
    badge.label = 'card-stats';
    container.addChild(badge);
    return badge;
}

function createHoveredStatsBadge(container, value) {
    const badge = badgeBox(container, value, { color: 0xffffff, fill: 0x0d0f12, fontSize: 22, stroke: 0xc9a24a });
    badge.position.set(cardWidth / 2 - 22, cardHeight / 2 - 18);
    badge.visible = false;
    container.addChild(badge);
    return badge;
}

function createZoneBadge(container, zoneId, count) {
    const shortName = {
        commandZone: 'CMD',
        exile: 'EX',
        graveyard: 'GY',
        linkedExile: labels.value.linkedExileShort,
        library: 'LIB',
    }[zoneId] ?? zoneId.toUpperCase();
    const label = new Text(
        `${shortName} ${count}`,
        new TextStyle({
            fill: 0xffffff,
            fontFamily: 'system-ui',
            fontSize: 16,
            fontWeight: '800',
            stroke: 0x101828,
            strokeThickness: 5,
        }),
    );
    label.anchor.set(0.5);
    label.position.set(0, cardHeight / 2 - 11);
    container.addChild(label);
    return label;
}
// "Cim." / "Exil" on a hand copy of a card castable from that zone.
function createHandZoneBadge(container, zone) {
    const color = PIXI_CARD_OUTLINE_COLORS[zone] ?? 0xffffff;
    const text = {
        commandZone: labels.value.commandShort,
        graveyard: labels.value.graveyardShort,
    }[zone] ?? labels.value.exileShort;
    const badge = badgeBox(container, text, { color: 0x0d0f12, fill: color, fontSize: 14, stroke: 0x0d0f12 });
    // The size at rest, before any scale: the badge keeps the card's top-left
    // corner, the part the next card of the hand leaves in view.
    badge.boxSize = { height: badge.height, width: badge.width };
    badge.label = 'hand-zone-source';
    container.addChild(badge);
    return badge;
}

// "×N" on top of a pile of identical permanents.
function setGroupBadge(view, count) {
    if (count <= 1) {
        if (view.groupBadge) view.groupBadge.visible = false;
        return;
    }
    if (!view.groupBadge || view.groupBadge.count !== count) {
        view.groupBadge?.destroy({ children: true });
        const badge = badgeBox(view.visual, `×${count}`, { color: 0xf1d78d, fill: 0x0d0f12, fontSize: 15, stroke: 0x8d7434 });
        badge.position.set(-cardWidth / 2 + 14, -cardHeight / 2 + 12);
        badge.label = 'pile-count';
        badge.count = count;
        view.visual.addChild(badge);
        view.groupBadge = badge;
    }
    view.groupBadge.visible = true;
}

// Badges keep a readable size on small, far-away cards.
const badgeFactor = scale => Math.min(2.4, Math.max(1, 0.9 / Math.max(0.05, scale)));
function applyBadgeScale(view, scale) {
    const factor = badgeFactor(scale);
    for (const badge of [view.statsBadge, view.groupBadge]) {
        badge?.scale.set(factor);
    }
    if (view.handZoneBadge) {
        const { height, width } = view.handZoneBadge.boxSize;
        view.handZoneBadge.scale.set(factor);
        view.handZoneBadge.position.set((width * factor - cardWidth) / 2, (height * factor - cardHeight) / 2);
    }
    view.markerBadge?.scale.set(Math.min(factor, view.markerBadge.widestScale));
    (view.counterBadges ?? []).forEach((badge, index) => {
        badge.scale.set(factor);
        // Below the group's number or the zone's name, or below the eye of a known card, which would hide the count.
        const under = view.groupBadge?.visible || view.handZoneBadge ? 34 * factor : (view.knownBadge ? 28 : 0) + 13 * factor;
        badge.position.set(-cardWidth / 2 + 6, -cardHeight / 2 + under + index * 22 * factor);
    });
    if (view.choiceBadge) {
        view.choiceBadge.scale.set(Math.min(factor, view.choiceBadge.widestScale));
        view.choiceBadge.rotation = view.tapped ? -Math.PI / 2 : 0;
    }
    // P/T and keywords never turn with a tapped card: they stay upright at
    // the bottom corners of what the viewer sees.
    const tapped = Boolean(view.tapped);
    if (view.statsBadge) {
        view.statsBadge.rotation = tapped ? -Math.PI / 2 : 0;
        if (tapped) view.statsBadge.position.set(cardWidth / 2 - 13, -cardHeight / 2 + 16);
        else view.statsBadge.position.set(cardWidth / 2 - 16, cardHeight / 2 - 13);
    }
    if (view.hoveredStatsBadge) {
        view.hoveredStatsBadge.rotation = tapped ? -Math.PI / 2 : 0;
        if (tapped) view.hoveredStatsBadge.position.set(cardWidth / 2 - 18, -cardHeight / 2 + 22);
        else view.hoveredStatsBadge.position.set(cardWidth / 2 - 22, cardHeight / 2 - 18);
    }
    if (view.summoningSickBadge) {
        // Upright in the top-right corner of what the viewer sees, tapped or not.
        view.summoningSickBadge.scale.set(factor);
        view.summoningSickBadge.rotation = tapped ? -Math.PI / 2 : 0;
        if (tapped) view.summoningSickBadge.position.set(-cardWidth / 2 + 14 * factor, -cardHeight / 2 + 14 * factor);
        else view.summoningSickBadge.position.set(cardWidth / 2 - 14 * factor, -cardHeight / 2 + 14 * factor);
    }
    if (view.keywordRow) {
        // Grow with the other badges within the visible width: above the P/T
        // badge when upright (or on the bottom edge without one), beside it
        // when the card is tapped.
        const row = view.keywordRow;
        const visibleWidth = tapped ? cardHeight - 50 * (view.statsBadge ? factor : 0) : cardWidth;
        const room = (visibleWidth - 8) / Math.max(1, row.rowWidth);
        row.scale.set(Math.max(0.5, Math.min(factor, room)));
        row.rotation = tapped ? -Math.PI / 2 : 0;
        if (tapped) {
            row.position.set(cardWidth / 2 - 3, cardHeight / 2 - 4);
        } else {
            const bottom = view.statsBadge
                ? cardHeight / 2 - 13 - 12 * factor - 2
                : cardHeight / 2 - 3;
            row.position.set(-cardWidth / 2 + 4, bottom);
        }
    }
}

// --- Keyword icons ---------------------------------------------------------
// Our own glyphs (helpers/broadcast/keywords.mjs), rasterised once per
// keyword and state into a small texture shared by every permanent.
const keywordIconRadius = 12;
const keywordTextures = new Map();
function keywordTexture(id, granted) {
    const key = `${id}:${granted ? 'granted' : 'printed'}`;
    if (keywordTextures.has(key)) return keywordTextures.get(key);
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const center = size / 2;
    const radius = size / 2 - 6;
    if (granted) {
        context.shadowColor = 'rgba(98, 182, 255, 0.95)';
        context.shadowBlur = 9;
    }
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.fillStyle = granted ? 'rgba(9, 30, 52, 0.96)' : 'rgba(13, 15, 18, 0.94)';
    context.fill();
    context.shadowBlur = 0;
    context.lineWidth = 3;
    context.strokeStyle = granted ? '#62b6ff' : 'rgba(201, 162, 74, 0.95)';
    context.stroke();
    const glyph = PIXI_KEYWORD_GLYPHS[id];
    if (glyph && typeof Path2D !== 'undefined') {
        const scale = (radius * 1.25) / 24;
        context.save();
        context.translate(center - 12 * scale, center - 12 * scale);
        context.scale(scale, scale);
        const path = new Path2D(glyph.d);
        const ink = granted ? '#cfe6ff' : '#f4ead2';
        if (glyph.fill) {
            context.fillStyle = ink;
            context.fill(path);
        } else {
            context.strokeStyle = ink;
            context.lineWidth = 2.3;
            context.lineCap = 'round';
            context.lineJoin = 'round';
            context.stroke(path);
        }
        context.restore();
    }
    if (granted) {
        // A small "+" so "granted" does not rely on the blue alone.
        context.beginPath();
        context.arc(size - 11, 11, 9, 0, Math.PI * 2);
        context.fillStyle = '#62b6ff';
        context.fill();
        context.strokeStyle = '#0e1116';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(size - 16, 11);
        context.lineTo(size - 6, 11);
        context.moveTo(size - 11, 6);
        context.lineTo(size - 11, 16);
        context.stroke();
    }
    const texture = Texture.from(canvas);
    keywordTextures.set(key, texture);
    return texture;
}

// Hover or tap a keyword icon: its name and plain-English reminder.
const keywordTip = ref(null);
function showKeywordTip(target, entry) {
    const root = tableRoot.value;
    const canvas = canvasHost.value;
    if (!root || !canvas || target.destroyed) return;
    const point = target.getGlobalPosition();
    const offset = canvas.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    const names = labels.value.keywordNames;
    const rules = labels.value.keywordRules;
    keywordTip.value = {
        granted: Boolean(entry.granted),
        id: entry.id,
        items: entry.ids.map(id => ({ id, name: names[id] ?? id, text: rules[id] ?? '' })),
        // Kept on screen: clamped horizontally, below the icon near the top.
        below: point.y + offset.top - origin.top < origin.height * 0.25,
        x: Math.min(Math.max(point.x + offset.left - origin.left, 12), origin.width - Math.min(320, origin.width * 0.26) - 12),
        y: point.y + offset.top - origin.top,
    };
}
function hideKeywordTip() {
    keywordTip.value = null;
}

function createKeywordRow(container, model, width, height) {
    const row = pixiKeywordRow(model.keywords, model.grantedKeywords, { max: 4 });
    if (!row.icons.length) return null;
    const holder = new Container();
    holder.label = 'card-keywords';
    const diameter = keywordIconRadius * 2;
    const step = diameter + 3;
    const hidden = pixiKeywordRow(model.keywords, model.grantedKeywords, { max: 99 }).icons.slice(row.icons.length);
    const entries = [
        ...row.icons.map(icon => ({ granted: icon.granted, id: icon.id, ids: [icon.id] })),
        ...(row.more ? [{ granted: false, id: 'more', ids: hidden.map(icon => icon.id) }] : []),
    ];
    entries.forEach((entry, index) => {
        let icon;
        if (entry.id === 'more') {
            icon = new Container();
            const disc = new Graphics();
            disc.beginFill(0x0d0f12, 0.94);
            disc.lineStyle(1.5, 0x8d7434, 1);
            disc.drawCircle(0, 0, keywordIconRadius - 1);
            disc.endFill();
            const text = new Text(`+${row.more}`, new TextStyle({ fill: 0xf1d78d, fontFamily: 'system-ui', fontSize: 11, fontWeight: '800' }));
            text.anchor.set(0.5);
            icon.addChild(disc, text);
        } else {
            icon = new Sprite(keywordTexture(entry.id, entry.granted));
            icon.anchor.set(0.5);
            icon.width = diameter + 6;
            icon.height = diameter + 6;
        }
        icon.position.set(keywordIconRadius + index * step, -keywordIconRadius);
        icon.label = `keyword:${entry.id}`;
        icon.eventMode = 'static';
        icon.cursor = 'help';
        icon.hitArea = new Rectangle(-keywordIconRadius, -keywordIconRadius, diameter, diameter);
        icon.on('pointerover', () => showKeywordTip(icon, entry));
        icon.on('pointerout', hideKeywordTip);
        // A tap (touch) shows the reminder without clicking the card.
        icon.on('pointertap', event => {
            event.stopPropagation();
            if (keywordTip.value?.id === entry.id) hideKeywordTip();
            else showKeywordTip(icon, entry);
        });
        holder.addChild(icon);
    });
    holder.rowWidth = entries.length * step;
    // Bottom-left corner of the card; the P/T badge keeps the right corner.
    holder.position.set(-width / 2 + 4, height / 2 - 3);
    container.addChild(holder);
    return holder;
}

// Where the preview hides the fewest cards the player may click for the choice in progress.
function previewSpot() {
    if (!app) return '';
    const { height, width } = app.screen;
    const choosable = livePlayerViews.flatMap(entry => entry.permanentViews ?? [])
        .filter(view => !view.destroyed && (view.sceneCard?.targetable || view.sceneCard?.selectionOrder > 0))
        .map(view => view.getBounds());
    return pixiPreviewSpot({ cards: choosable, drawerOpen: drawerOpen.value && drawerShown.value, height, width });
}

function showPreview(card, zone = '') {
    const url = card && !card.faceDown
        ? card.imageUrl || card.raw?.imageUrl || card.urlFront || ''
        : '';
    previewedCardId = card ? String(card.id) : null;
    previewedOnCanvas = Boolean(card && zone);
    previewCard.value = props.cardPreview && url
        ? {
            imageUrl: url,
            name: card.name ?? '',
            spot: previewSpot(),
            // A permanent's summoning sickness, as the host marks it.
            choice: zone === 'battlefield' && !card.faceDown && choiceText(card)
                ? labels.value.broadcast.choiceBadge.replace('{value}', choiceText(card)) : '',
            note: zone === 'battlefield' && !card.faceDown && pixiSummoningSick(card) ? labels.value.summoningSick : '',
        }
        : null;
}

function isLocalHandView(view) {
    return Boolean(view.inLocalHand);
}

// Lift (or drop) the card image of a hand slot; the slot itself never moves.
function tweenHandHover(view, hovered) {
    view.hoverFrom = { scale: view.visual.scale.x, y: view.visual.y };
    view.hoverTo = hovered ? { scale: handHover.scale, y: -handHover.lift } : { scale: 1, y: 0 };
    view.hoverStart = performance.now();
    view.hitArea = hovered ? handHoverHitArea : handSlotHitArea;
    hoverTweens.add(view);
}

function createCardView(model, options = {}) {
    const view = new Container();
    const visual = new Container();
    const width = options.width ?? cardWidth;
    const height = options.height ?? cardHeight;
    const showsBack = Boolean(options.back);
    const imageUrl = showsBack ? magicCardBackUrl : model.imageUrl;
    const retainedSprite = options.sprite ?? null;
    const cachedTexture = imageTextureCache.peek(imageUrl);
    const retainedTextureReady = Boolean(imageUrl && retainedSprite?.loadedImageUrl === imageUrl);
    const textureReady = retainedTextureReady || Boolean(cachedTexture);
    const placeholder = showsBack ? null : createFaceUpPlaceholder(model, width, height);
    const sprite = retainedSprite ?? new Sprite(
        cachedTexture ?? Texture.WHITE,
    );
    sprite.anchor.set(0.5);
    sprite.width = width;
    sprite.height = height;
    sprite.visible = textureReady;
    sprite.requestedImageUrl = imageUrl;
    sprite.imageLoadState = textureReady
        ? 'ready'
        : imageUrl
            ? 'loading'
            : 'missing';
    if (textureReady) {
        sprite.loadedImageUrl = imageUrl;
        if (cachedTexture) sprite.texture = cachedTexture;
        if (placeholder) {
            placeholder.visible = false;
        }
    } else if (imageUrl) {
        sprite.texture = Texture.WHITE;
        const showLoadedImage = () => {
            if (sprite.requestedImageUrl !== imageUrl) {
                return;
            }
            sprite.loadedImageUrl = imageUrl;
            sprite.imageLoadState = 'ready';
            sprite.visible = true;
            if (placeholder) {
                placeholder.visible = false;
            }
            refreshImageDiagnostics();
        };
        const stillWanted = () => !sprite.destroyed && sprite.requestedImageUrl === imageUrl;
        replaceSpriteTextureWhenReady(sprite, imageUrl, width, height, showLoadedImage, () => {
            if (!stillWanted()) return;
            sprite.imageLoadState = 'failed';
            refreshImageDiagnostics();
            // Retry once on its own: a table waiting on a decision draws no new
            // scene, so a card whose art failed during a cold start would keep
            // its placeholder until the next action.
            window.setTimeout(() => {
                if (disposed || !stillWanted() || sprite.imageLoadState !== 'failed') return;
                sprite.imageLoadState = 'loading';
                replaceSpriteTextureWhenReady(sprite, imageUrl, width, height, showLoadedImage, () => {
                    if (!stillWanted()) return;
                    sprite.imageLoadState = 'failed';
                    refreshImageDiagnostics();
                });
            }, imageTextureCache.retryDelayMs);
        });
    }
    if (placeholder) {
        visual.addChild(placeholder);
    }
    visual.addChild(sprite);
    const outlineColor = pixiCardOutlineColor({
        ...model,
        sceneZone: model.sceneZone || options.sceneZone,
    });
    if (outlineColor !== null) {
        const outline = new Graphics();
        const outlineWidth = model.targetable ? 5 : 4;
        const outlineInset = outlineWidth / 2;
        // A commander is yellow, castable or not: a brighter rim says it can be cast now.
        const castable = model.handZone === 'commandZone' && model.actionable && !model.targetable;
        outline.lineStyle(outlineWidth + 5, outlineColor, castable ? 0.75 : 0.24);
        outline.drawRoundedRect(
            -width / 2 - 4,
            -height / 2 - 4,
            width + 8,
            height + 8,
            11,
        );
        outline.lineStyle(outlineWidth, outlineColor, 1);
        outline.drawRoundedRect(
            -width / 2 + outlineInset,
            -height / 2 + outlineInset,
            width - outlineWidth,
            height - outlineWidth,
            7,
        );
        outline.eventMode = 'none';
        outline.label = 'card-action-outline';
        visual.addChild(outline);
        view.cardOutline = outline;
    }
    view.addChild(visual);
    view.visual = visual;
    view.model = model;
    view.cardSprite = sprite;
    view.targetX = 0;
    view.targetY = 0;
    view.targetRotation = 0;
    view.targetScale = 1;
    view.eventMode = options.interactive ? 'static' : 'none';
    view.cursor = options.interactive ? 'pointer' : 'default';
    view.hitArea = new Rectangle(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
    if (!showsBack || model.sceneZone === 'battlefield') {
        view.counterBadges = createCounterBadges(visual, model.counters, width, height);
    }
    if (model.marker) view.markerBadge = createMarkerBadge(visual, model.marker, width, height);
    if (Number(model.selectionOrder) > 0) {
        createSelectionOrderBadge(visual, model.selectionOrder, width, height);
    }
    if (model.knownToViewer) {
        view.knownBadge = createKnownCardBadge(visual, width, height);
    }
    if (!showsBack && model.castCost) {
        view.castCostBadge = createCastCostBadge(visual, model.castCost, width, height);
    }
    if (options.showStats && model.stats) {
        view.statsBadge = createStatsBadge(visual, model.stats);
        view.hoveredStatsBadge = createHoveredStatsBadge(visual, model.stats);
    }
    // Keyword icons on permanents only, from the engine's effective list.
    if (!showsBack && options.sceneZone === 'battlefield' && model.keywords?.length) {
        view.keywordRow = createKeywordRow(visual, model, width, height);
    }
    if (!showsBack && options.sceneZone === 'battlefield' && model.summoningSick) {
        view.summoningSickBadge = createSummoningSickBadge(visual);
    }
    if (!showsBack && options.sceneZone === 'battlefield' && model.choice) {
        view.choiceBadge = createChoiceBadge(visual, model.choice, width);
    }
    if (view.keywordRow || view.summoningSickBadge || view.choiceBadge) applyBadgeScale(view, 1);
    if (options.interactive && options.sceneCard) {
        view.sceneCard = options.sceneCard;
        view.scenePlayer = options.scenePlayer;
        view.sceneZone = options.sceneZone;
        const taps = pixiSandboxTapper();
        view.on('pointerover', () => {
            view.hovered = true;
            view.parent.sortableChildren = true;
            view.parent.zIndex = 100;
            view.zIndex = 1000;
            if (view.hoveredStatsBadge) {
                view.hoveredStatsBadge.visible = true;
                view.hoveredStatsBadge.scale.set(1 / Math.max(0.5, view.restScale ?? 1));
            }
            if (isLocalHandView(view)) {
                tweenHandHover(view, true);
            } else if (view.hangsFromTop) {
                // Opponent hands hang from the top edge: lean down into view.
                targetView(view, view.restX, view.restY + cardHeight * 0.18 * view.restScale, 0, view.restScale * 1.12);
            } else {
                targetView(view, view.restX, view.restY, view.restRotation, view.restScale * 1.06);
            }
            showPreview(view.sceneCard, view.sceneZone);
            emit('card-hover', {
                card: view.sceneCard.raw ?? view.sceneCard,
                player: view.scenePlayer.raw ?? view.scenePlayer,
            });
        });
        view.on('pointerout', () => {
            view.hovered = false;
            view.parent.zIndex = view.parent.restZIndex ?? 0;
            view.zIndex = view.restZIndex ?? view.handIndex ?? 10;
            if (view.hoveredStatsBadge) {
                view.hoveredStatsBadge.visible = false;
            }
            if (isLocalHandView(view)) {
                tweenHandHover(view, false);
            } else {
                targetView(view, view.restX, view.restY, view.restRotation, view.restScale);
            }
            previewCard.value = null;
            emit('card-leave');
        });
        view.on('pointerdown', event => pressSandboxView(view, event));
        view.on('pointertap', event => {
            // The end of a drag or of a long press is not a tap.
            if (sandboxBar.value && sandboxGesture.consumed) return;
            if (attackDefender(view.sceneCard.id)) return;
            // One of your creatures is sent alone: the question for all of them closes.
            // A click beside a defender leaves it open.
            if (view.sceneCard.actionable) attackChoiceRequested.value = false;
            const eventPayload = {
                card: view.sceneCard.raw ?? view.sceneCard,
                player: view.scenePlayer.raw ?? view.scenePlayer,
                zone: view.sceneZone,
            };
            emit('card-click', eventPayload);
            // A card of the hand or the battlefield picked for a sandbox ability (a discard).
            if (sandboxBar.value?.pick?.zone === view.sceneZone && sandboxBar.value.pick.pickable.includes(String(view.sceneCard.id))) {
                emitSandboxPick(view.sceneCard.id);
                return;
            }
            const point = canvasPoint(event?.global);
            // A finger taps once: a permanent's quick action, any other card's menu, at once.
            if (sandboxBar.value && sandboxTouch.value) {
                if (view.sceneCard.tapActs) {
                    closeSandboxMenu();
                    emit('card-double-click', eventPayload);
                } else openSandboxMenu(view.sceneCard, eventPayload, point);
                return;
            }
            // A double-click is the host's quick action: the menu waits it out.
            taps.tap(
                () => openSandboxMenu(view.sceneCard, eventPayload, point),
                () => {
                    closeSandboxMenu();
                    emit('card-double-click', eventPayload);
                },
            );
        });
    }
    return view;
}

// "Glimmerpost", "Elf", "blue": the values a permanent took as it entered.
function choiceText(card) {
    return pixiCardChoiceText(card, {
        labels: labels.value,
        playerName: id => activeScene.value.players?.find(player => player.id === id)?.name ?? '',
    });
}

function sceneCardModel(card, sceneZone = '') {
    const raw = card.raw ?? card;
    const power = card.currentPower ?? raw.currentPower ?? card.power ?? raw.power;
    const toughness = card.currentToughness ??
        raw.currentToughness ??
        card.toughness ??
        raw.toughness;
    return {
        accent: card.targetable ? '#dc2626' : (card.commander ? '#d4a72c' : '#667085'),
        actionable: Boolean(card.actionable),
        art: ['#344054', '#98a2b3'],
        castCost: card.castCost ?? raw.castCost ?? null,
        // What the permanent named or chose as it entered, in words.
        choice: card.faceDown ? '' : choiceText(card),
        commander: Boolean(card.commander),
        counters: card.counters ?? card.state?.counters ?? raw.state?.counters ?? raw.counters ?? {},
        // Effective keywords from the engine (null: none sent) and the ones
        // an effect granted (not printed), drawn with a blue glow.
        grantedKeywords: card.grantedKeywords ?? raw.grantedKeywords ?? null,
        // The zone a card shown with the hand really lies in.
        handZone: card.handZone ?? null,
        imageUrl: card.imageUrl ||
            card.urlFront ||
            card.selectedOption?.imageUrl ||
            card.selectedOption?.urlFront ||
            raw.imageUrl ||
            raw.urlFront ||
            raw.selectedOption?.imageUrl ||
            raw.selectedOption?.urlFront ||
            '',
        keywords: card.keywords ?? raw.keywords ?? null,
        knownToViewer: Boolean(card.knownToViewer ?? raw.knownToViewer),
        marker: card.marker ?? null,
        name: card.name ?? raw.name ?? 'Unknown card',
        rules: raw.oracleText ?? '',
        sceneZone: card.sourceZone || raw.sourceZone || sceneZone,
        selectionOrder: Number(card.selectionOrder ?? 0),
        // From the host's flags only (the engine's, or the playtest table's).
        summoningSick: pixiSummoningSick(card),
        stats: power !== null && power !== undefined
            ? `${power}/${toughness ?? 0}`
            : '',
        targetable: Boolean(card.targetable),
        type: raw.typeLine ?? card.typeLine ?? 'Card',
    };
}
function indexLiveSceneViews() {
    const indexedViews = new Map();
    for (const entry of livePlayerViews) {
        for (const view of [
            ...entry.permanentViews,
            ...entry.handViews,
        ]) {
            if (view.cardId) {
                liveCardPositions.set(view.cardId, {
                    rotation: view.rotation,
                    scale: view.scale.x,
                    x: view.x,
                    y: view.y,
                });
                indexedViews.set(view.cardId, view);
            }
        }
    }
    for (const view of [...linkedExileViews, ...freeViews]) {
        if (view.cardId) {
            liveCardPositions.set(view.cardId, {
                rotation: view.rotation,
                scale: view.scale.x,
                x: view.x,
                y: view.y,
            });
            indexedViews.set(view.cardId, view);
        }
    }
    return indexedViews;
}
function liveViewFingerprint(card, zone, options = {}) {
    const model = sceneCardModel(card, zone);
    return JSON.stringify([
        zone,
        Boolean(options.back),
        Boolean(options.showStats),
        options.zoneCount ?? null,
        model.accent,
        model.actionable,
        model.castCost,
        model.commander,
        model.counters,
        model.grantedKeywords,
        model.handZone,
        model.imageUrl,
        model.keywords,
        model.knownToViewer,
        model.marker,
        model.name,
        model.rules,
        model.selectionOrder,
        model.stats,
        model.summoningSick,
        model.targetable,
        model.type,
    ]);
}
function reuseLiveView(indexedViews, card, player, zone, fingerprint) {
    const view = indexedViews.get(card.id);
    const sprite = view?.cardSprite;
    const retryFailedImage = sprite?.imageLoadState === 'failed' &&
        imageTextureCache.canRetry(sprite.requestedImageUrl);
    if (!view || view.liveFingerprint !== fingerprint || retryFailedImage) {
        return null;
    }
    indexedViews.delete(card.id);
    view.model = sceneCardModel(card, zone);
    view.sceneCard = card;
    view.scenePlayer = player;
    view.sceneZone = zone;
    view.attachedTo = card.attachedTo ?? null;
    view.linkedTo = card.linkedTo ?? null;
    view.cardKind = card.kind ?? 'other';
    view.tapped = Boolean(card.tapped);
    return view;
}
function destroyStaleLiveViews(indexedViews) {
    for (const view of indexedViews.values()) {
        animatedViews.delete(view);
        view.parent?.removeChild(view);
        view.destroy({ children: true, texture: false, baseTexture: false });
    }
}
function resetLiveSceneIndexes() {
    handViews = [];
    livePlayerViews = [];
    linkedExileViews = [];
    freeViews = [];
    livePlayerAnchors = new Map();
}
function createLiveCardView(card, player, zone, indexedViews) {
    const model = sceneCardModel(card, zone);
    const fingerprint = liveViewFingerprint(card, zone, {
        back: Boolean(card.faceDown),
        showStats: zone === 'battlefield' && card.kind === 'creature',
    });
    const existingView = reuseLiveView(indexedViews, card, player, zone, fingerprint);
    if (existingView) {
        return existingView;
    }
    const previousView = indexedViews.get(card.id);
    // Rebuild badges when interaction changes, but keep the decoded sprite.
    // Privacy transitions must never retain the previously visible face.
    const previousSprite = previousView?.cardSprite;
    const imageUrl = card.faceDown ? magicCardBackUrl : model.imageUrl;
    const sprite = previousSprite?.loadedImageUrl === imageUrl
        ? previousSprite
        : null;
    if (sprite) sprite.parent?.removeChild(sprite);
    const view = createCardView(model, {
        back: Boolean(card.faceDown),
        interactive: true,
        sceneCard: card,
        scenePlayer: player,
        sceneZone: zone,
        showStats: zone === 'battlefield' && card.kind === 'creature',
        sprite,
    });
    view.cardId = card.id;
    view.liveFingerprint = fingerprint;
    view.attachedTo = card.attachedTo ?? null;
    view.linkedTo = card.linkedTo ?? null;
    view.cardKind = card.kind ?? 'other';
    view.tapped = Boolean(card.tapped);
    const previousPosition = liveCardPositions.get(view.cardId);
    if (previousPosition) {
        view.position.set(previousPosition.x, previousPosition.y);
        view.rotation = previousPosition.rotation;
        view.scale.set(previousPosition.scale);
    } else if (app) {
        view.position.set(app.screen.width / 2, app.screen.height / 2);
        view.scale.set(0.45);
    }
    return view;
}
function renderLiveScene() {
    const scene = activeScene.value;
    if (!app || !scene) {
        return;
    }
    const indexedViews = indexLiveSceneViews();
    resetLiveSceneIndexes();
    for (const player of displayPlayers.value) {
        // The dungeon, the initiative, the city's blessing sit after the permanents.
        const markers = player.markers ?? player.raw?.markers ?? [];
        const permanentViews = [...(player.battlefield ?? []), ...markers].map(card => {
            const view = createLiveCardView(card, player, 'battlefield', indexedViews);
            cardLayer.addChild(view);
            return view;
        });
        // Four-player spectators: a hand card without a face to show is a
        // card back, not a text placeholder.
        const hiddenAsBack = card => (spectatorMulti.value && !card.faceDown && !card.imageUrl ? { ...card, faceDown: true } : card);
        const playerHandViews = (player.hand ?? []).map(card => {
            const view = createLiveCardView(hiddenAsBack(card), player, 'hand', indexedViews);
            if (player.local) {
                handLayer.addChild(view);
            } else {
                opponentHandLayer.addChild(view);
            }
            return view;
        });
        // Cards of other zones shown with the hand, framed and named by zone. The
        // commander opens it while it is in the command zone; what the engine lets
        // the player play from a graveyard or an exile zone closes it, as linked
        // copies: a click sends the real card and its real zone.
        const addZoneView = (card, owner, zone) => {
            const view = createLiveCardView({ ...card, handZone: zone, raw: card.raw ?? card }, owner, zone, indexedViews);
            if (!view.handZoneBadge) view.handZoneBadge = createHandZoneBadge(view.visual, zone);
            (player.local ? handLayer : opponentHandLayer).addChild(view);
            return view;
        };
        const commandCards = (player.zones ?? []).find(zone => zone.id === 'commandZone')?.cards ?? [];
        playerHandViews.unshift(...commandCards.map(card => addZoneView(card, player, 'commandZone')));
        const watching = viewMode.value === 'spectator';
        if (layers.value.handCastables && (watching || player.local)) {
            const playable = pixiHandZoneCastables(allPlayers.value, watching ? { watchedPlayerId: player.id } : {});
            playerHandViews.push(...playable.map(({ card, player: owner, zone }) => (
                addZoneView({ ...card, id: `${card.id}:hand-${zone}` }, owner, zone)
            )));
        }
        for (const view of playerHandViews) {
            view.inLocalHand = Boolean(player.local) && layers.value.handFan;
            view.hangsFromTop = !player.local && !spectatorDuel.value && !spectatorMulti.value;
        }
        if (player.local) {
            handViews = playerHandViews;
        }
        livePlayerViews.push({
            handViews: playerHandViews,
            permanentViews,
            player,
        });
    }
    linkedExileViews = allPlayers.value.flatMap(player => {
        const exile = (player.zones ?? []).find(zone => zone.id === 'exile');
        return (exile?.cards ?? []).filter(card => card.linkedTo).map(card => {
            const linkedCard = {
                ...card,
                // The playtest lets every card act: only one it may play glows.
                actionable: sandboxBar.value ? Boolean(card.playable) : card.actionable,
                id: `${card.id}:linked-exile`,
            };
            const view = createLiveCardView(
                linkedCard,
                player,
                'linkedExile',
                indexedViews,
            );
            view.linkedCardId = card.id;
            view.linkedTo = card.linkedTo;
            // A click on it is a click on the exiled card itself.
            view.sceneCard = card;
            if (!view.linkedExileBadge) {
                view.linkedExileBadge = createZoneBadge(view.visual, 'linkedExile', 1);
            }
            cardLayer.addChild(view);
            return view;
        });
    });
    // The cards set aside around the board (a playtest), the last one dropped on top.
    freeViews = allPlayers.value.flatMap(player => freeZoneCards(player).map(card => {
        const view = createLiveCardView(card, player, PIXI_SANDBOX_FREE, indexedViews);
        cardLayer.addChild(view);
        return view;
    }));
    destroyStaleLiveViews(indexedViews);
    const currentIds = new Set([...livePlayerViews.flatMap(entry => [
        ...entry.permanentViews, ...entry.handViews,
    ]), ...linkedExileViews, ...freeViews].map(view => view.cardId));
    for (const id of liveCardPositions.keys()) {
        if (!currentIds.has(id)) liveCardPositions.delete(id);
    }
    refreshImageDiagnostics();
    layoutScene();
    // Complete the displayed scene on the actual animation ticker, not a guessed delay.
    // A superseding scene replaces this marker: cancelled transitions never emit audio.
    if (props.scene) visualSceneLatch.queue(props.scene);
}

function buildScene() {
    backgroundLayer = new Graphics();
    combatLayer = new Graphics();
    cardLayer = new Container();
    handLayer = new Container();
    opponentHandLayer = new Container();
    app.stage.sortableChildren = true;
    cardLayer.sortableChildren = true;
    handLayer.sortableChildren = true;
    opponentHandLayer.sortableChildren = true;
    backgroundLayer.restZIndex = 0;
    cardLayer.restZIndex = 20;
    opponentHandLayer.restZIndex = 25;
    combatLayer.restZIndex = 30;
    handLayer.restZIndex = 50;
    for (const layer of [
        backgroundLayer,
        cardLayer,
        opponentHandLayer,
        combatLayer,
        handLayer,
    ]) {
        layer.zIndex = layer.restZIndex;
    }
    app.stage.addChild(
        backgroundLayer,
        cardLayer,
        opponentHandLayer,
        combatLayer,
        handLayer,
    );
    renderLiveScene();
}

// Felt mats under each tilted board, rimmed in their player's seat colour,
// and the column dividers of a 4-player table.
function drawTable(layout, height, seatBoards = []) {
    backgroundLayer.clear();
    if (layout.multi) drawQuadrants(layout);
    const boards = seatBoards.length
        ? seatBoards
        : [layout.local.board, ...layout.opponents.map(opponent => opponent.board)].map(board => ({ board, seat: null }));
    for (const { board, seat } of boards) {
        const points = pixiBoardQuad(board).flatMap(point => [point.x, point.y]);
        const color = seat ? Number.parseInt(seat.color.slice(1), 16) : 0xc9a24a;
        if (seat) {
            // A soft outer glow under a thin tinted rim: a reminder, not a highlight.
            backgroundLayer.lineStyle(7, color, 0.045);
            backgroundLayer.drawPolygon(points);
        }
        backgroundLayer.lineStyle(seat ? 1.5 : 1, color, seat ? 0.26 : 0.13);
        backgroundLayer.beginFill(seat ? color : 0xffffff, seat ? 0.022 : 0.022);
        backgroundLayer.drawPolygon(points);
        backgroundLayer.endFill();
    }
    for (const x of displayOpponents.value.every(player => player.passive) ? [] : layout.dividers) {
        backgroundLayer.lineStyle(1, 0xc9a24a, 0.22);
        backgroundLayer.moveTo(x, height * 0.08);
        backgroundLayer.lineTo(x, height * 0.44);
    }
}

// Spectated table of three or four: each quadrant tinted in its seat
// colour; the active seat's rim glows, an eliminated seat is greyed, the
// leading threat gets a red outer rim.
function drawQuadrants(layout) {
    const colors = pixiSeatColors(allPlayers.value);
    for (const seat of layout.seats) {
        const player = playerById(seat.playerId);
        if (!player) continue;
        const color = Number.parseInt((colors.get(player.id)?.color ?? '#9aa3ad').slice(1), 16);
        const out = pixiPlayerEliminated(player);
        const { x0, x1, y0, y1 } = seat.rect;
        const radius = 16;
        if (out) {
            backgroundLayer.lineStyle(1.5, 0x5b6470, 0.45);
            backgroundLayer.beginFill(0x05070a, 0.55);
        } else {
            backgroundLayer.lineStyle(player.active ? 2.5 : 1.5, color, player.active ? 0.95 : 0.32);
            backgroundLayer.beginFill(color, player.active ? 0.07 : 0.035);
        }
        backgroundLayer.drawRoundedRect(x0, y0, x1 - x0, y1 - y0, radius);
        backgroundLayer.endFill();
        if (player.active && !out) {
            // A soft inner glow along the active rim.
            for (const [inset, alpha] of [[4, 0.16], [9, 0.08], [15, 0.04]]) {
                backgroundLayer.lineStyle(6, color, alpha);
                backgroundLayer.drawRoundedRect(x0 + inset, y0 + inset, x1 - x0 - 2 * inset, y1 - y0 - 2 * inset, Math.max(4, radius - inset));
            }
        }
        if (threatPlayerId.value === player.id && !out) {
            backgroundLayer.lineStyle(2, 0xff4d5e, 0.9);
            backgroundLayer.drawRoundedRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8, radius + 4);
        }
    }
}

// Even pixel widths keep card edges on whole pixels.
function crispScale(scale) {
    return Math.max(2, Math.round((cardWidth * scale) / 2) * 2) / cardWidth;
}

function placeLiveView(view, x, y, rotation, scale, zIndex) {
    const crisp = crispScale(scale);
    view.restX = Math.round(x);
    view.restY = Math.round(y);
    view.restRotation = rotation;
    view.restScale = crisp;
    view.restZIndex = zIndex;
    view.zIndex = view.hovered ? 1000 : zIndex;
    if (!view.hovered || isLocalHandView(view)) {
        targetView(view, view.restX, view.restY, rotation, crisp);
    }
}

const tappedRotation = view => view.tapped ? Math.PI / 2 : 0;

function combatCardIds() {
    return new Set((activeScene.value.combat ?? []).flatMap(link => {
        return [link.sourceCardId, link.targetCardId].filter(Boolean);
    }));
}

function attackingCardIds() {
    return new Set((activeScene.value.combat ?? [])
        .filter(link => link.kind === 'attack')
        .map(link => link.sourceCardId));
}

// Where each attacker is headed: the attacked player's portrait, or the
// portrait of the controller of the permanent it attacks.
function attackTargetPoints() {
    const controllers = new Map();
    for (const player of allPlayers.value) {
        for (const card of player.battlefield ?? []) controllers.set(card.id, player.id);
    }
    const points = new Map();
    for (const link of activeScene.value.combat ?? []) {
        if (link.kind !== 'attack' || !link.sourceCardId) continue;
        const playerId = link.targetPlayerId ?? controllers.get(link.targetCardId);
        const anchor = playerId ? livePlayerAnchors.get(playerId) : null;
        if (anchor) points.set(link.sourceCardId, anchor);
    }
    return points;
}

function viewGroupCard(view) {
    return {
        actionable: view.model.actionable,
        attachedTo: view.attachedTo,
        counters: view.model.counters,
        faceDown: Boolean(view.sceneCard?.faceDown),
        id: view.cardId,
        imageUrl: view.model.imageUrl,
        kind: view.cardKind,
        name: view.model.name,
        raw: view.sceneCard?.raw ?? view.sceneCard,
        selectionOrder: view.model.selectionOrder,
        stats: view.model.stats,
        tapped: view.tapped,
        targetable: view.model.targetable,
    };
}

// One row of a tilted board: piles laid out flat, then projected.
function layoutGroupsRow(groups, row, project, baseZIndex, { gap, forward, attacking, attackTargets, linkedCounts }) {
    if (!groups.length) return;
    const center = (row.y0 + row.y1) / 2;
    const bandHeight = row.cardHeight / 0.88;
    // Room beside a permanent for the cards exiled with it.
    const besides = groups.map(({ views: [view] }) => pixiLinkedExileFan({
        cardHeight, cardWidth, count: linkedCounts.get(view.cardId) ?? 0, tapped: view.tapped,
    }).beside);
    const slots = pixiRowSlots({
        band: { x0: row.x0, x1: row.x1, y0: center - bandHeight / 2, y1: center + bandHeight / 2 },
        cardHeight,
        cardWidth,
        cards: groups.map((group, index) => ({ beside: besides[index], sideways: group.views[0].tapped })),
        gap,
        maxScale: row.cardHeight / cardHeight,
        minScale: 0.16,
    });
    groups.forEach((group, index) => {
        const slot = slots[index];
        const point = project(slot.x - (besides[index] * slot.scale) / 2, slot.y);
        const scale = slot.scale * point.scale;
        const unit = Math.max(2, cardWidth * scale * 0.045);
        group.views.forEach((view, depth) => {
            const offset = pixiPileOffset(depth, unit);
            const lean = attacking.has(view.cardId)
                ? pixiAttackLean(point, attackTargets?.get(view.cardId), forward, cardHeight * scale * 0.12)
                : { x: 0, y: 0 };
            placeLiveView(
                view,
                point.x + offset.x + lean.x,
                point.y + offset.y + lean.y,
                tappedRotation(view),
                scale,
                baseZIndex + index * 4 + (3 - Math.min(depth, 3)),
            );
            view.visible = offset.visible;
            setGroupBadge(view, depth === 0 ? group.views.length : 0);
            applyBadgeScale(view, view.restScale);
        });
    });
}

function layoutBoard(entry, board, width) {
    const rows = pixiBoardRows(board);
    const project = pixiBoardProjection(board.projection);
    const viewsById = new Map(entry.permanentViews.map(view => [view.cardId, view]));
    const linkedCounts = new Map();
    for (const view of linkedExileViews) linkedCounts.set(view.linkedTo, (linkedCounts.get(view.linkedTo) ?? 0) + 1);
    const groups = pixiPermanentGroups(entry.permanentViews.map(viewGroupCard), {
        excludeIds: new Set([...combatCardIds(), ...linkedCounts.keys()]),
    })
        .filter(group => !group.cards[0].attachedTo)
        .map(group => ({ ...group, views: group.cards.map(card => viewsById.get(card.id)) }));
    const creatures = groups.filter(group => group.cards[0].kind === 'creature');
    const back = [
        ...groups.filter(group => group.cards[0].kind === 'land'),
        ...groups.filter(group => !['creature', 'land'].includes(group.cards[0].kind)),
    ];
    const options = {
        attackTargets: attackTargetPoints(),
        attacking: attackingCardIds(),
        // Without a known target, lean toward the table's middle.
        forward: board.side === 'local' ? -1 : 1,
        gap: (board.creatureHeight < 90 ? 0.005 : 0.01) * width,
        linkedCounts,
    };
    layoutGroupsRow(back, rows.lands, project, 20, options);
    layoutGroupsRow(creatures, rows.creatures, project, 200, options);
    const verticalDirection = entry.player.local ? 1 : -1;
    for (const attachment of entry.permanentViews.filter(view => view.attachedTo)) {
        const host = viewsById.get(attachment.attachedTo);
        attachment.visible = true;
        if (host) {
            placeLiveView(
                attachment,
                host.restX + 14 * host.restScale,
                host.restY + verticalDirection * 8 * host.restScale,
                host.restRotation - 0.04,
                host.restScale * 0.82,
                Math.max(1, host.restZIndex - 1),
            );
        } else {
            const point = project((board.x0 + board.x1) / 2, (rows.creatures.y0 + rows.creatures.y1) / 2);
            placeLiveView(attachment, point.x, point.y, 0, 0.5, 10);
        }
        applyBadgeScale(attachment, attachment.restScale);
    }
}

// The zone's name on a card drawn at `scale`, in screen pixels.
function zoneNameSize(view, scale) {
    const size = scale * badgeFactor(scale);
    return { height: view.handZoneBadge.boxSize.height * size, width: view.handZoneBadge.boxSize.width * size };
}

function layoutLocalHand(views, hand, width, height) {
    handViews = views;
    const fan = pixiHandFanB({
        bottom: height,
        cardWidth: hand.cardWidth,
        centerX: hand.centerX,
        count: views.length,
        maxWidth: width * 0.5,
        spacing: hand.spacing,
    });
    const scale = hand.cardWidth / cardWidth;
    // A crowded hand (a phone) leaves no room for a zone's name between two cards:
    // the cards of other zones then rise, one line above those that cover them.
    const step = fan.length > 1 ? fan[1].x - fan[0].x : Infinity;
    const lifts = pixiHandZoneLifts(views.map(view => (view.handZoneBadge ? zoneNameSize(view, scale) : null)), step);
    views.forEach((view, index) => {
        const slot = fan[index];
        view.handIndex = index;
        view.visible = handsVisible();
        placeLiveView(view, slot.x, slot.y - lifts[index], slot.rotation, scale, index);
        applyBadgeScale(view, view.restScale);
        if (!view.hovered) view.hitArea = view.inLocalHand ? handSlotHitArea : cardHitArea;
    });
}

// A spectator sees hands face up (when known), as small overlapping rows.
function layoutSpectatorHand(views, hand) {
    const scale = hand.cardWidth / cardWidth;
    const row = pixiSpectatorHandRow({
        ...hand,
        count: views.length,
        strips: views.map(view => (view.handZoneBadge ? zoneNameSize(view, scale).width : 0)),
    });
    views.forEach((view, index) => {
        const slot = row[index];
        view.handIndex = index;
        view.visible = handsVisible();
        view.hitArea = cardHitArea;
        placeLiveView(view, slot.x, slot.y, slot.rotation, scale, index);
        applyBadgeScale(view, view.restScale);
    });
}

function handsVisible() {
    if (portrait.value) return false;
    return viewMode.value === 'player' || handsShown.value;
}

function layoutOpponentHand(views, hand, rightLimit) {
    const cards = views.filter(view => !view.handZoneBadge);
    const others = views.filter(view => view.handZoneBadge);
    const fan = pixiOpponentHandFan({ backWidth: hand.backWidth, centerX: hand.centerX, count: cards.length });
    const scale = hand.backWidth / cardWidth;
    // The commander lies whole at the end of the fan of backs, which hangs half out of view.
    const end = Math.min((fan.at(-1)?.x ?? hand.centerX) + hand.backWidth * 0.8, rightLimit - hand.backWidth / 2);
    others.forEach((view, index) => {
        const left = others.length - 1 - index;
        view.visible = handsVisible();
        placeLiveView(view, end - left * zoneNameSize(view, scale).width, (cardHeight * scale) / 2 + 5, 0, scale, 100 + index);
        applyBadgeScale(view, view.restScale);
    });
    cards.forEach((view, index) => {
        const slot = fan[index];
        view.visible = handsVisible();
        placeLiveView(view, slot.x, slot.y, slot.rotation, scale, index);
    });
}

/** The bottom band a directed broadcast keeps for lower thirds and casters: 200 px at 1080p. */
const DIRECTED_BOTTOM_BAND = 200 / 1080;
function directedBottomInset(height) {
    return props.directed && !portrait.value ? Math.round(height * DIRECTED_BOTTOM_BAND) : 0;
}

/**
 * A permanent's bounds on the canvas, in CSS pixels of the canvas host, for
 * the broadcast camera; null when the card is not on the battlefield. The canvas size
 * and the directed bottom inset come along so the stage can frame the shot.
 */
function getCardBounds(cardId) {
    if (!app || !cardId) return null;
    const view = livePlayerViews
        // Permanents only: a card in hand is too small and too low to frame.
        .flatMap(entry => entry.permanentViews)
        .find(candidate => candidate.cardId === cardId && !candidate.destroyed);
    if (!view) return null;
    const bounds = view.getBounds();
    const { width, height } = app.screen;
    return {
        height: bounds.height,
        insets: { bottom: directedBottomInset(height), left: 0, right: 0, top: 0 },
        viewport: { height, width },
        width: bounds.width,
        x: bounds.x,
        y: bounds.y,
    };
}

function drawerCoverWidth(width) {
    return drawerVisible.value && drawerOpen.value ? Math.min(width * 0.22, 340) : 0;
}

function layoutScene() {
    if (!app) {
        return;
    }
    const { width, height: screenHeight } = app.screen;
    tableHostSize.value = { height: screenHeight, width };
    const localEntry = livePlayerViews.find(entry => entry.player.local) ?? livePlayerViews[0];
    const opponents = livePlayerViews.filter(entry => entry !== localEntry);
    const duel = spectatorDuel.value && opponents.length === 1;
    const multi = !portrait.value && spectatorMulti.value && opponents.length >= 2;
    const playerSeats = livePlayerViews.map(entry => ({ id: entry.player.id, local: entry === localEntry }));
    // A directed landscape spectator table ends above the overlay band;
    // the portrait layout has its own bands.
    const height = !portrait.value && (duel || multi) ? screenHeight - directedBottomInset(screenHeight) : screenHeight;
    const layout = portrait.value
        ? pixiPortraitLayout({ height, players: playerSeats, width })
        : duel
        ? pixiSpectatorLayout({ drawerWidth: drawerCoverWidth(width), height, topReserve: spectatorLinesReserve(height), width })
        : multi ? pixiSpectatorMultiLayout({
            drawerWidth: drawerCoverWidth(width),
            height,
            players: playerSeats,
            width,
        }) : pixiTableLayout({
            drawerWidth: drawerCoverWidth(width),
            height,
            opponentCount: opponents.length,
            passive: opponents.length > 0 && opponents.every(entry => entry.player.passive),
            topReserve: boardStrips.value.some(strip => strip.zone.id === 'sideboard' && strip.count) ? pixiTopRowReserve(height, TOP_ROW) : 0,
            width,
        });
    tableLayout.value = layout;
    livePlayerAnchors = new Map();
    // Every portrait first: attackers lean toward the player they attack.
    // A quadrant table aims at the defender's board instead of a corner.
    const anchorOf = seat => (multi || layout.grid ? boardCenterAnchor(seat.board) : seat.avatar);
    if (localEntry) livePlayerAnchors.set(localEntry.player.id, anchorOf(layout.local));
    opponents.forEach((entry, index) => {
        if (layout.opponents[index]) livePlayerAnchors.set(entry.player.id, anchorOf(layout.opponents[index]));
    });
    if (localEntry) {
        layoutBoard(localEntry, layout.local.board, width);
        if (duel || multi || layout.portrait) {
            layoutSpectatorHand(localEntry.handViews, layout.local.hand);
        } else {
            layoutLocalHand(localEntry.handViews, layout.local.hand, width, height);
        }
    }
    opponents.forEach((entry, index) => {
        const seat = layout.opponents[index];
        layoutBoard(entry, seat.board, width);
        if (duel || multi || layout.portrait) {
            layoutSpectatorHand(entry.handViews, seat.hand);
        } else {
            layoutOpponentHand(entry.handViews, seat.hand, seat.board.x1);
        }
    });
    layoutLinkedExileViews();
    const seatBoards = pixiSeatBoards([
        ...(localEntry ? [{ board: layout.local.board, player: localEntry.player }] : []),
        // A passive opponent puts nothing in play: no board to outline.
        ...opponents.map((entry, index) => ({ board: entry.player.passive ? null : layout.opponents[index]?.board, player: entry.player })),
    ], allPlayers.value);
    // The quadrant plates already name each seat.
    boardTags.value = multi ? [] : seatBoards.map(seat => seat.tag).filter(Boolean);
    livePlayerBoardEdges = new Map(seatBoards.map(({ board, player }) => {
        const quad = pixiBoardQuad(board);
        const ys = quad.map(point => point.y);
        const xs = quad.map(point => point.x);
        return [player.id, {
            x0: Math.min(...xs),
            x1: Math.max(...xs),
            y: board.side === 'local' ? Math.min(...ys) : Math.max(...ys),
            y0: Math.min(...ys),
            y1: Math.max(...ys),
        }];
    }));
    // An eliminated player's board stays visible, greyed out.
    for (const entry of livePlayerViews) {
        const out = multi && pixiPlayerEliminated(entry.player);
        for (const view of [...entry.permanentViews, ...entry.handViews]) {
            view.alpha = out ? 0.42 : 1;
            view.filters = out ? [eliminatedFilter()] : null;
        }
    }
    layoutFreeViews(width, height);
    drawTable(layout, height, seatBoards);
    drawCombat();
    measureBoardZones();
}

// Where a short table's top row starts: under the sandbox's notice.
const TOP_ROW = 28;
const freeZoneCards = player => (sandboxBar.value ? (player.zones ?? []).find(zone => zone.id === PIXI_SANDBOX_FREE)?.cards ?? [] : []);

// The open stack-and-log drawer: the edge it slides to, and the height its lines take now.
function drawerBox(width) {
    const covered = drawerShown.value ? drawerCoverWidth(width) : 0;
    if (!covered || !drawerElement.value) return [];
    const { bottom, top } = drawerElement.value.getBoundingClientRect();
    const table = tableRoot.value.getBoundingClientRect();
    return [{ x0: width - covered - 8, x1: width, y0: top - table.top, y1: bottom - table.top }];
}

// A card set aside lies exactly where it was dropped, at once: it does not glide there.
function layoutFreeViews(width, height) {
    const size = pixiAsideCardWidth(height, width);
    const cardSize = { height: size * (cardHeight / cardWidth), width: size };
    freeViews.forEach((view, index) => {
        const spot = pixiSandboxFreeSpot(view.sceneCard.place, cardSize, { height, width }, drawerBox(width));
        placeLiveView(view, spot.x, spot.y, 0, cardSize.width / cardWidth, 500 + index);
        if (view.hovered) return;
        view.position.set(view.restX, view.restY);
        view.rotation = 0;
        view.scale.set(view.restScale);
    });
}

const viewBox = view => ({
    x0: view.restX - (cardWidth * view.restScale) / 2,
    x1: view.restX + (cardWidth * view.restScale) / 2,
    y0: view.restY - (cardHeight * view.restScale) / 2,
    y1: view.restY + (cardHeight * view.restScale) / 2,
});

const boxAround = (xs, ys) => ({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });

function localBoardBox() {
    const quad = pixiBoardQuad(tableLayout.value.local.board);
    return boxAround(quad.map(point => point.x), quad.map(point => point.y));
}

// The hand's cards at rest; an empty hand keeps the room of a few, to drop one there.
function localHandBox(height) {
    const { cardWidth: size, centerX } = tableLayout.value.local.hand;
    const xs = handViews.filter(view => view.visible).map(view => view.restX);
    const half = size * 0.6;
    return { x0: Math.min(centerX - size, ...xs.map(x => x - half)), x1: Math.max(centerX + size, ...xs.map(x => x + half)), y0: height - size * 1.35, y1: height };
}

// What the canvas knows of the table around the board, for the unrolled zones (usePixiBoardZones.mjs).
function boardZoneGeometry() {
    if (!app || !boardStrips.value.length || !tableLayout.value || tableLayout.value.portrait) return null;
    const { height, width } = app.screen;
    const covered = drawerShown.value ? drawerCoverWidth(width) : 0;
    const board = localBoardBox();
    return {
        board,
        boxes: [...drawerBox(width), ...freeViews.map(viewBox)],
        counts: Object.fromEntries(boardStrips.value.map(({ count, zone }) => [zone.id, count])),
        hand: localHandBox(height),
        height,
        // The top row ends before the card preview and the stack's cards.
        right: width - covered - width * 0.025 - Math.min(height * 0.32, width * 0.24),
        ...(sandboxBar.value ? {} : { top: board.y0 }),
        width,
    };
}

function boardCenterAnchor(board) {
    const quad = pixiBoardQuad(board);
    return {
        radius: 0,
        x: quad.reduce((sum, point) => sum + point.x, 0) / quad.length,
        y: quad.reduce((sum, point) => sum + point.y, 0) / quad.length,
    };
}

let greyFilter = null;
function eliminatedFilter() {
    if (!greyFilter) {
        greyFilter = new ColorMatrixFilter();
        greyFilter.desaturate();
    }
    return greyFilter;
}

// The cards exiled with a permanent stay under it, tapped, showing beside it.
function layoutLinkedExileViews() {
    const sources = new Map(livePlayerViews.flatMap(entry => entry.permanentViews).map(view => [view.cardId, view]));
    const linked = new Map();
    for (const view of linkedExileViews) {
        const source = sources.get(view.linkedTo);
        view.visible = Boolean(source?.visible);
        if (view.visible) linked.set(source, [...(linked.get(source) ?? []), view]);
    }
    for (const [source, views] of linked) {
        const fan = pixiLinkedExileFan({ cardHeight, cardWidth, count: views.length, tapped: source.tapped });
        views.forEach((view, index) => placeLiveView(
            view,
            source.restX + fan.offsets[index] * source.restScale,
            source.restY,
            Math.PI / 2,
            source.restScale * fan.scale,
            source.restZIndex - 0.5 - index / 100,
        ));
    }
}
// A red (attack) or blue (block) glow around a card at its resting pose.
function drawCardGlow(view, color) {
    const halfWidth = (cardWidth * view.targetScale) / 2 + 3;
    const halfHeight = (cardHeight * view.targetScale) / 2 + 3;
    const cos = Math.cos(view.targetRotation);
    const sin = Math.sin(view.targetRotation);
    const corners = [[-halfWidth, -halfHeight], [halfWidth, -halfHeight], [halfWidth, halfHeight], [-halfWidth, halfHeight]]
        .flatMap(([x, y]) => [view.targetX + x * cos - y * sin, view.targetY + x * sin + y * cos]);
    combatLayer.lineStyle(12, color, 0.16);
    combatLayer.drawPolygon(corners);
    combatLayer.lineStyle(3, color, 0.95);
    combatLayer.drawPolygon(corners);
}

function viewHalfExtent(view) {
    return ((view.tapped ? cardWidth : cardHeight) * view.targetScale) / 2;
}

function drawCombat() {
    combatLayer.clear();
    const combat = activeScene.value.combat ?? [];
    if (!combat.length) {
        return;
    }
    const cardViews = new Map(
        livePlayerViews.flatMap(entry => entry.permanentViews.map(view => [view.cardId, view])),
    );
    for (const link of combat) {
        const source = cardViews.get(link.sourceCardId);
        if (!source) {
            continue;
        }
        const color = link.kind === 'block' ? 0x4aa8ff : 0xe0543c;
        drawCardGlow(source, color);
        const targetCard = cardViews.get(link.targetCardId);
        // Spectators: an attack on a player ends at the near edge of that
        // player's board, never across the board to a corner portrait.
        const edge = !targetCard && viewMode.value === 'spectator' ? livePlayerBoardEdges.get(link.targetPlayerId) : null;
        if (edge && tableLayout.value?.multi) {
            // Quadrants: to the defender's board edge, under the cards.
            drawQuadrantAttack(source, edge, tableLayout.value.middleY, color);
            continue;
        }
        const anchor = edge
            ? { radius: 0, x: Math.min(edge.x1, Math.max(edge.x0, source.targetX)), y: edge.y }
            : livePlayerAnchors.get(link.targetPlayerId);
        const to = targetCard ? { x: targetCard.targetX, y: targetCard.targetY } : anchor;
        if (!to) {
            continue;
        }
        const radius = targetCard ? viewHalfExtent(targetCard) / 1.64 : anchor.radius;
        const upward = to.y < source.targetY;
        const arrow = pixiAttackArrow({
            bend: { x: 40, y: upward ? 20 : -20 },
            from: { x: source.targetX, y: source.targetY + (upward ? -1 : 1) * viewHalfExtent(source) },
            targetRadius: radius,
            to,
        });
        combatLayer.lineStyle(4, color, 0.85);
        for (const dash of pixiDashedQuadratic(arrow)) {
            combatLayer.moveTo(dash[0].x, dash[0].y);
            for (const point of dash.slice(1)) combatLayer.lineTo(point.x, point.y);
        }
        const size = 16;
        const { angle, end } = arrow;
        combatLayer.lineStyle(0);
        combatLayer.beginFill(color, 0.92);
        combatLayer.drawPolygon([
            end.x + Math.cos(angle) * size * 0.6,
            end.y + Math.sin(angle) * size * 0.6,
            end.x + Math.cos(angle + 2.5) * size * 0.6,
            end.y + Math.sin(angle + 2.5) * size * 0.6,
            end.x + Math.cos(angle - 2.5) * size * 0.6,
            end.y + Math.sin(angle - 2.5) * size * 0.6,
        ]);
        combatLayer.endFill();
    }
}

// Quadrant table: an attack leaves the attacker's middle-facing edge and
// lands on the defender's board edge. Along the same row it dips through
// the gap between the boards, never across the cards in between.
function drawQuadrantAttack(source, rect, middleY, color) {
    const plan = pixiQuadrantAttackPath({
        from: { x: source.targetX, y: source.targetY },
        halfHeight: viewHalfExtent(source),
        middleY,
        rect,
    });
    if (!plan) return;
    combatLayer.lineStyle(4, color, 0.85);
    for (const dash of pixiDashedQuadratic(plan)) {
        combatLayer.moveTo(dash[0].x, dash[0].y);
        for (const point of dash.slice(1)) combatLayer.lineTo(point.x, point.y);
    }
    const size = 16;
    const { angle, end } = plan;
    combatLayer.lineStyle(0);
    combatLayer.beginFill(color, 0.92);
    combatLayer.drawPolygon([
        end.x + Math.cos(angle) * size * 0.6,
        end.y + Math.sin(angle) * size * 0.6,
        end.x + Math.cos(angle + 2.5) * size * 0.6,
        end.y + Math.sin(angle + 2.5) * size * 0.6,
        end.x + Math.cos(angle - 2.5) * size * 0.6,
        end.y + Math.sin(angle - 2.5) * size * 0.6,
    ]);
    combatLayer.endFill();
}

function updateAnimations() {
    const moving = animatedViews.size > 0;
    const easing = Math.min(1, 0.17 * app.ticker.deltaTime);
    for (const view of animatedViews) {
        if (view.destroyed) {
            animatedViews.delete(view);
            continue;
        }
        view.x += (view.targetX - view.x) * easing;
        view.y += (view.targetY - view.y) * easing;
        view.rotation += (view.targetRotation - view.rotation) * easing;
        const scale = view.scale.x + (view.targetScale - view.scale.x) * easing;
        view.scale.set(scale);
        if (
            Math.abs(view.x - view.targetX) < 0.2 &&
            Math.abs(view.y - view.targetY) < 0.2 &&
            Math.abs(view.scale.x - view.targetScale) < 0.002
        ) {
            view.position.set(view.targetX, view.targetY);
            view.rotation = view.targetRotation;
            view.scale.set(view.targetScale);
            animatedViews.delete(view);
        }
    }
    if (moving && !animatedViews.size) refreshHover();
    // Hand hover: a fixed 180 ms ease-out on the card image only.
    const now = performance.now();
    for (const view of hoverTweens) {
        if (view.destroyed || !view.visual || view.visual.destroyed) {
            hoverTweens.delete(view);
            continue;
        }
        const progress = Math.min(1, (now - view.hoverStart) / handHoverDurationMs);
        const eased = 1 - (1 - progress) ** 3;
        view.visual.y = view.hoverFrom.y + (view.hoverTo.y - view.hoverFrom.y) * eased;
        view.visual.scale.set(view.hoverFrom.scale + (view.hoverTo.scale - view.hoverFrom.scale) * eased);
        if (progress >= 1) {
            hoverTweens.delete(view);
        }
    }
    const settled = visualSceneLatch.settle(animatedViews.size > 0);
    if (settled) emit('visual-settled', settled);
    frameCounter += 1;
    elapsedFpsTime += app.ticker.deltaMS;
    if (elapsedFpsTime >= 500) {
        fps.value = Math.round((frameCounter * 1000) / elapsedFpsTime);
        frameCounter = 0;
        elapsedFpsTime = 0;
    }
}

function seatCompact(player) {
    return spectatorMulti.value || (!player.local && (multiOpponent.value || Boolean(player.passive)));
}

function multiSeat(player) {
    const layout = tableLayout.value;
    return layout?.multi ? layout.seats.find(seat => seat.playerId === player?.id) ?? null : null;
}

function seatClasses(player) {
    return {
        'pixi-player-hud-local': Boolean(player.local),
        'pixi-player-hud-opponent': !player.local,
        'pixi-player-hud-targetable': Boolean(player.targetable),
        'pixi-seat-compact': seatCompact(player),
        'pixi-seat-out': (spectatorMulti.value || player.passive) && pixiPlayerEliminated(player),
        'pixi-seat-passive': Boolean(player.passive),
        'pixi-seat-threat': threatPlayerId.value === player.id,
    };
}

function seatAvatar(player) {
    const layout = tableLayout.value;
    if (!layout) return null;
    if (player.id === localPlayer.value?.id) return layout.local.avatar;
    const index = displayOpponents.value.findIndex(candidate => candidate.id === player.id);
    return layout.opponents[index]?.avatar ?? null;
}

function seatStyle(player) {
    const avatar = seatAvatar(player);
    const index = allPlayers.value.indexOf(player);
    const seat = pixiSeatColors(allPlayers.value).get(player.id);
    const quadrant = multiSeat(player);
    const column = tableLayout.value?.opponents?.[displayOpponents.value.findIndex(candidate => candidate.id === player.id)]?.column;
    if (quadrant && avatar) {
        // A plate in the quadrant's outer column, against its outer edge.
        const { plate } = quadrant;
        const height = app?.screen.height ?? 0;
        return {
            '--pixi-player-accent': playerAccent(player, index),
            ...(seat ? { '--seat-color': seat.color } : {}),
            '--av': `${Math.round(avatar.radius * 2)}px`,
            bottom: plate.anchor === 'bottom' ? px(height - plate.y) : 'auto',
            left: px(plate.x),
            top: plate.anchor === 'top' ? px(plate.y) : 'auto',
            width: px(plate.width),
        };
    }
    return {
        '--pixi-player-accent': playerAccent(player, index),
        ...(seat ? { '--seat-color': seat.color } : {}),
        ...(avatar && player.passive && column ? { maxWidth: px(column.x1 - avatar.x + avatar.radius) } : {}),
        ...(avatar ? {
            '--av': `${Math.round(avatar.radius * 2)}px`,
            left: `${Math.round(avatar.x - avatar.radius)}px`,
            top: `${Math.round(avatar.y - avatar.radius)}px`,
            // Directed: the seat sits above the overlay band, not stretched to the bottom edge.
            ...(props.directed && !portrait.value ? { bottom: 'auto' } : {}),
        } : {}),
    };
}

// Seats are told apart by a glyph as well as a colour (colour-blind viewers).
function seatGlyph(player) {
    return pixiSeatColors(allPlayers.value).get(player.id)?.glyph ?? '';
}

function playerAvatarUrl(player) {
    return pixiPlayerAvatarUrl(player);
}

function avatarStyle(player) {
    const url = playerAvatarUrl(player);
    return url ? { backgroundImage: `url("${domImageUrl(url)}")` } : {};
}

// A percentage in the host's typography ('42 %' in French, '42%' in English).
function percentText(value) {
    return fillBroadcastLabel(labels.value.percent, { value });
}
function playerInitial(player) {
    return String(player?.name ?? '?').trim().charAt(0).toUpperCase() || '?';
}

/** Watching: the player whose decision the game waits for (PixiActivity). */
const thinkingPlayerId = ref(null);

function manaIcons(player) {
    return pixiManaIcons(player?.mana ?? [], undefined, props.manaSymbolBaseUrl);
}

// The seat's pool as counters with arrows, when its scene gives them (`manaCounters`). An Engine owns
// the pool of a real match: there it only shows.
function manaCounters(player) {
    if (!sandboxBar.value || !player?.local || !Array.isArray(player.manaCounters)) return [];
    const { manaAdd, manaColors, manaRemove } = labels.value;
    return player.manaCounters.map(counter => {
        const name = manaColors?.[counter.symbol] ?? counter.symbol;
        return {
            ...counter,
            name,
            add: String(manaAdd ?? '').replace('{color}', name),
            remove: String(manaRemove ?? '').replace('{color}', name),
            url: pixiManaSymbolUrl(counter.symbol, props.manaSymbolBaseUrl),
        };
    });
}

function handCount(player) {
    return Number(player?.handCount ?? player?.hand?.length ?? 0);
}

// Library, graveyard, exile (and a command zone holding cards) as seat chips.
function zoneChips(player) {
    const zones = player?.zones ?? [];
    const order = seatCompact(player) && !spectatorMulti.value
        ? [...(player.passive ? ['library'] : []), 'graveyard', 'exile', 'commandZone', 'sideboard', 'revealed']
        : ['library', 'graveyard', 'exile', 'commandZone', 'sideboard', 'revealed'];
    const shortLabels = {
        revealed: labels.value.revealedShort,
        sideboard: labels.value.sideboardShort,
        commandZone: labels.value.commandShort,
        exile: labels.value.exileShort,
        graveyard: labels.value.graveyardShort,
        library: labels.value.libraryShort,
    };
    return order.flatMap(id => {
        const zone = zones.find(candidate => candidate.id === id);
        if (!zone && (id !== 'library' || player.passive)) return [];
        const cards = zone?.cards ?? [];
        const count = Number(zone?.count ?? cards.length);
        if (['commandZone', 'sideboard', 'revealed'].includes(id) && !count) return [];
        const known = cards.some(card => !card.faceDown && (card.knownToViewer || card.actionable || card.targetable));
        return [{
            actionable: cards.some(card => card.actionable || card.targetable),
            count,
            id,
            label: shortLabels[id],
            // A pile that lies face down opens on what can be done with it.
            // A passive opponent's cards are only counted.
            openable: player.passive ? false : zone?.closed ? Boolean(zone.menu?.length) : id === 'library' ? known : true,
            zone: zone ?? { cards: [], count: 0, id },
        }];
    });
}

// Players' seats, and spectators in the Standard presentation; the Artistic
// broadcast keeps opening the shared viewer.
function zoneListed(player, zoneId) {
    if (viewMode.value !== 'player' && visualPreferences.value.spectatorPresentation !== 'standard') return false;
    return pixiZoneListed(zoneListSettings.value, player, zoneId, { sandbox: Boolean(sandboxBar.value) });
}

// The top card of a library this viewer may see: none or one.
function libraryTops(player) {
    const card = pixiLibraryTopCard(player);
    return card ? [{ card, zone: player.zones.find(zone => zone.id === 'library') }] : [];
}

// An empty pile takes no room.
function openZoneLists(player) {
    if (!layers.value.plates || player.local) return [];
    return zoneChips(player).filter(chip => chip.count > 0 && zoneListed(player, chip.id));
}

// My piles, unrolled as cards around the board. A match on a narrow table has no margin for them;
// a playtest keeps the empty ones too: a card can be dropped there.
const boardStrips = computed(() => {
    const player = displayPlayers.value.find(candidate => candidate.local);
    if (!player || !layers.value.plates || portrait.value) return [];
    if (!sandboxBar.value && tableHostSize.value.width && tableHostSize.value.width <= 700) return [];
    return (player.zones ?? [])
        .filter(zone => zoneListed(player, zone.id))
        .map(zone => ({ count: Math.max(zone.cards?.length ?? 0, Number(zone.count) || 0), player, zone }))
        .filter(strip => strip.count || sandboxBar.value);
});
const { measure: measureBoardZones, places: zonePlaces, seat: seatBox } = usePixiBoardZones({
    busy: () => Boolean(sandboxDrag.value),
    geometry: () => boardZoneGeometry(),
    tableRoot,
});
watch(() => boardStrips.value.map(strip => `${strip.zone.id}:${strip.count > 0}`).join(), () => layoutScene(), { flush: 'post' });

// The counts of a passive opponent, corrected one by one on its seat.
function seatSteppers(player) {
    const words = { life: labels.value.opponents.life, library: labels.value.libraryShort };
    // The life total itself is on the portrait.
    return sandboxBar.value && Array.isArray(player.steppers)
        ? player.steppers.map(stepper => ({ ...stepper, label: words[stepper.id], count: stepper.id === 'life' ? '' : stepper.count })) : [];
}

function changeSeat(player, stepper, delta) {
    emit('sandbox-opponents', { verb: 'change', id: player.id, key: stepper.id, delta });
}

// The spells cast this turn. One number for the whole table, so it shows once: by the turn on
// the scoreboard of a watched duel, on the seat whose turn it is with more players, else on mine.
const stormCounter = computed(() => {
    const counter = sandboxBar.value ? null : pixiStormCounter(activeScene.value, viewMode.value, labels.value.storm);
    return counter && { ...counter, title: labels.value.stormTitle };
});
function seatCounters(player) {
    const own = pixiSeatCounters(player);
    const here = viewMode.value === 'spectator' ? spectatorMulti.value && player.active : player.local;
    return here && stormCounter.value ? [...own, stormCounter.value] : own;
}

// A click on a name of a list is a click on its card, as in the viewer: its menu,
// the pick an ability waits for, or the host's action. A card with nothing to do
// shows itself instead (touch screens have no hover), and hides on a second tap.
function pickZoneListCard(card, inspected, event) {
    if (endsSandboxPress(event)) return;
    if (zonePick(inspected) || card.actionable || card.targetable || chosenOnTable(card) || pixiSandboxCardMenu(props.scene, card).length) {
        leaveCardHover();
        handleKnownZoneCardClick(card, inspected, event);
        return;
    }
    if (previewCard.value && previewCard.value.name === card?.name) leaveCardHover();
    else emitCardHover(card);
}

// A mouse already reads the library top large by hovering it: its click keeps the card there.
function pickLibraryTop(card, inspected, event) {
    const hovered = event?.pointerType === 'mouse' && previewCard.value?.name === card.name;
    if (hovered) leaveCardHover();
    pickZoneListCard(card, inspected, event);
}

// A visual preference changed in the settings menu, kept on this device.
function setVisualPreference({ key, value }) {
    savedVisualPreferences.value = { ...savePixiVisualPreference(key, value), [key]: value };
}

function zoneOperationLabel(item) {
    return String(item.label ?? '').replace('{count}', String(zoneCountNow.value));
}

// A sandbox zone operation (`zone.menu`): the host applies it to its game.
function emitZoneAction({ player, zone }, item) {
    if (item.disabled) return;
    const count = zoneCountNow.value;
    if (item.shows) {
        resetZoneFilters();
        if (zoneGrid.value) zoneGrid.value.scrollTop = 0;
        zoneTurnedUp.value = item.shows === 'all' ? 'all' : zone.cards.slice(0, count).map(card => String(card.id));
        // Search only turns the cards up: the host has nothing to do.
        if (item.shows === 'all') return;
    }
    emit('sandbox-zone-action', {
        actionId: item.id,
        count,
        playerId: player.id,
        zoneId: zone.id,
    });
}

function playerById(id) {
    return allPlayers.value.find(player => player.id === id) ?? null;
}

function zoneChipOpenable(chip) {
    return chip.openable;
}

function isZoneOpen(player, zoneId) {
    return inspectedZoneKey.value?.playerId === String(player.id) && inspectedZoneKey.value?.zoneId === zoneId;
}

function zoneHint(zone) {
    return zone.order === 'top-first' ? labels.value.zoneHintTop : labels.value.zoneHint;
}

function zoneTitle({ player, zone }) {
    const name = labels.value.zoneNames[zone.id] ?? zone.id;
    return player.local ? name : `${name} ${labels.value.zoneOf} ${player.name}`;
}

function resetZoneFilters() {
    zoneFilter.value = [];
    zoneSearch.value = '';
}

function playerAccent(player, playerIndex) {
    const colors = ['#2563eb', '#dc2626', '#16a34a', '#9333ea'];
    return player?.accent ?? colors[Math.max(0, playerIndex) % colors.length];
}
function permanentCount(player) {
    return Number(player?.battlefield?.length ?? 0);
}
async function openKnownZone(player, zone) {
    if (!player || !zone || !['graveyard', 'exile', 'library', 'commandZone', 'sideboard', 'revealed'].includes(zone.id)) {
        return;
    }
    inspectedZoneKey.value = pixiToggledZoneKey(
        inspectedZoneKey.value,
        player.id,
        zone.id,
    );
    resetZoneFilters();
    zoneTurnedUp.value = null;
    zoneOperationCount.value = 1;
    if (!inspectedZoneKey.value) {
        leaveCardHover();
        return;
    }
    await nextTick();
    zoneInspectorElement.value?.focus();
}

// A search opens the library, a choice among revealed cards or a pile opens them, picking
// mode; the viewer closes once the pick is made. A next step in the same zone is a new pick.
const PICK_VIEWER_ZONES = ['library', 'revealed', 'graveyard', 'exile', 'sideboard'];
watch([() => sandboxBar.value?.pick?.zone ?? null, () => sandboxBar.value?.pick?.step ?? ''], ([zone, step], [previous]) => {
    pickNumber.value = sandboxBar.value?.pick?.number?.start ?? 0;
    const me = allPlayers.value.find(player => player.local);
    if (!me) return;
    if (PICK_VIEWER_ZONES.includes(zone)) {
        inspectedZoneKey.value = pixiToggledZoneKey(null, me.id, zone);
        resetZoneFilters();
        zoneTurnedUp.value = null;
        pickDestination.value = 'hand';
        nextTick(() => zoneInspectorElement.value?.focus());
    } else if (PICK_VIEWER_ZONES.includes(previous) || (step && !zone)) {
        // A question without a zone sits in the dock, which an open viewer would cover.
        closeKnownZone();
    }
});

// Objects chosen on the table (`scene.tableChoice`): a choice that is only about piles opens
// the first one, and what it opened closes with it.
const tableChoice = computed(() => isLiveGame.value ? pixiTableChoiceBar(hostScene.value) : null);
const chosenOnTable = card => Boolean(tableChoice.value) && Number(card.selectionOrder) > 0;
const choicePileOpened = ref(false);
const tableChoicePiles = computed(() => tableChoice.value ? pixiTableChoicePiles(hostScene.value)
    .filter(pile => inspectedZone.value?.player.id !== pile.playerId || inspectedZone.value.zone.id !== pile.zone)
    .map(pile => ({ ...pile, label: `${zoneTitle({ player: { ...pile, name: pile.playerName }, zone: { id: pile.zone } })} (${pile.count})` })) : []);
function openChoicePile(pile) {
    choicePileOpened.value = true;
    inspectedZoneKey.value = pixiToggledZoneKey(null, pile.playerId, pile.zone);
    resetZoneFilters();
    zoneTurnedUp.value = null;
    nextTick(() => zoneInspectorElement.value?.focus());
}
watch(() => tableChoice.value?.step ?? null, step => {
    if (step !== null && pixiTableChoiceOnlyInPiles(hostScene.value)) openChoicePile(pixiTableChoicePiles(hostScene.value)[0]);
    else if (choicePileOpened.value) {
        choicePileOpened.value = false;
        closeKnownZone();
    }
}, { immediate: true });

// The random panel takes the place of an open zone window.
watch(() => Boolean(sandboxBar.value?.random), open => { if (open) closeKnownZone(); });

function closeKnownZone() {
    if (!inspectedZoneKey.value) return;
    inspectedZoneKey.value = null;
    leaveCardHover();
}

function handleKnownZoneCardClick(card, inspected, event) {
    if (endsSandboxPress(event)) return;
    if (zonePick(inspected)) {
        if (sandboxBar.value.pick.pickable.includes(String(card.id))) emitSandboxPick(card.id);
        return;
    }
    const payload = {
        card: card.raw ?? card,
        player: inspected.player.raw ?? inspected.player,
        zone: inspected.zone.id,
    };
    emit('card-click', payload);
    openSandboxMenu(card, payload, tablePoint(event));
}

// Canvas coordinates to table coordinates: the canvas may sit inset in the table.
function canvasPoint(point) {
    const table = tableRoot.value?.getBoundingClientRect?.();
    const canvas = canvasHost.value?.getBoundingClientRect?.();
    if (!point || !table || !canvas) return null;
    return { x: point.x + canvas.left - table.left, y: point.y + canvas.top - table.top };
}

function tablePoint(event) {
    const table = tableRoot.value?.getBoundingClientRect?.();
    if (!table || !Number.isFinite(event?.clientX)) return null;
    return { x: event.clientX - table.left, y: event.clientY - table.top };
}

async function openSandboxMenu(card, payload, point) {
    const items = pixiSandboxCardMenu(props.scene, card);
    if (!items.length) {
        closeSandboxMenu();
        return;
    }
    const table = tableRoot.value?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    sandboxMenu.value = {
        anchor: point ? { x: table.left + point.x, y: table.top + point.y } : { x: table.left, y: table.top },
        items,
        kind: 'card',
        payload,
        title: card?.name ?? card?.raw?.name ?? labels.value.card,
    };
}

function closeSandboxMenu() {
    sandboxMenu.value = null;
}

async function emitSandboxAction(action, event) {
    if (action.disabled) return;
    closeSandboxMenu();
    if (!action.items) {
        emit(sandboxBar.value ? 'sandbox-action' : 'dock-action', { id: action.id });
        return;
    }
    // An action with items opens them at its button.
    const button = event?.currentTarget?.getBoundingClientRect?.();
    openSandboxItems(action.label, action.items, button ? { x: button.left, y: button.top } : null);
}

function openSandboxItems(title, items, anchor) {
    sandboxMenu.value = { anchor: anchor ?? { x: 0, y: 0 }, items, kind: 'bar', title };
}

function chooseSandboxMenuEntry(entry) {
    const menu = sandboxMenu.value;
    if (menu?.kind === 'bar') {
        if (entry.disabled) return;
        closeSandboxMenu();
        emit('sandbox-action', { id: entry.id });
        return;
    }
    emitSandboxCardAction(entry);
}

// The sandbox's letters: the open menu's entries first, then the action bar's.
function handleSandboxShortcut(event) {
    if (!sandboxBar.value || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (pixiTypesText(event.target)) return;
    const menu = sandboxMenu.value;
    const entry = menu ? pixiSandboxShortcut(menu.items, event.key) : null;
    if (entry) {
        event.preventDefault();
        chooseSandboxMenuEntry(entry);
        return;
    }
    // With the pointer on a card, its menu's letters act on that card, before the bar's.
    const hovered = menu ? null : cardUnderPointer();
    const cardEntry = hovered && !answersPick(hovered) ? pixiSandboxCardShortcut(props.scene, hovered.card, event.key) : null;
    if (cardEntry) {
        event.preventDefault();
        emitCardAction(cardEntry, hovered.payload);
        return;
    }
    const action = menu ? null : pixiSandboxShortcut(sandboxBar.value.actions, event.key);
    if (action && !action.items) {
        event.preventDefault();
        emitSandboxAction(action);
    }
}

function emitSandboxCardAction(entry) {
    const menu = sandboxMenu.value;
    if (!menu) return;
    emitCardAction(entry, menu.payload);
}

function emitCardAction(entry, payload) {
    if (entry.disabled || !payload) return;
    closeSandboxMenu();
    emit('sandbox-card-action', {
        actionId: entry.id,
        card: payload.card,
        cardId: payload.card?.id,
        // How many, for an entry with its own number.
        ...(entry.counted ? { count: entry.count } : {}),
        player: payload.player,
        zone: payload.zone,
    });
}

// The click that ends a drag or a long press; a keyboard's click has no pointer (detail 0).
function endsSandboxPress(event) {
    return Boolean(sandboxBar.value) && sandboxGesture.consumed && event?.detail !== 0;
}

// Drag, long press or tap: every press on a sandbox card goes through one gesture.
const sandboxGesture = pixiSandboxGesture({
    onDrag: (subject, point) => {
        if (!sandboxDrag.value) return;
        const table = tableRoot.value?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
        sandboxDrag.value = {
            ...sandboxDrag.value,
            ...dropMeaning(subject, point),
            x: point.x - table.left,
            y: point.y - table.top,
        };
    },
    onDrop: (subject, point) => {
        const { aside, over: to } = dropMeaning(subject, point);
        if (to) emit('sandbox-drop', { cardId: String(subject.card.id), to, ...(aside ? asidePlace(point) : {}) });
    },
    onEnd: () => { sandboxDrag.value = null; },
    onLongPress: subject => {
        const table = tableRoot.value?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
        previewCard.value = null;
        openSandboxMenu(subject.card, subject.payload, { x: subject.point.x - table.left, y: subject.point.y - table.top });
    },
    onStart: (subject, point) => {
        closeSandboxMenu();
        previewCard.value = null;
        const table = tableRoot.value?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
        sandboxDrag.value = {
            aside: '',
            imageUrl: subject.card.imageUrl ?? '',
            name: subject.card.name ?? '',
            over: null,
            targets: subject.drops.filter(drop => drop.target).map(drop => ({ id: drop.id, style: sandboxTargetStyle(drop.target) })).filter(target => target.style),
            width: pixiAsideCardWidth(table.height || 0, table.width),
            x: point.x - table.left,
            y: point.y - table.top,
            ...dropBoxes(subject),
        };
    },
});

function sandboxTargetStyle(cardId) {
    const view = livePlayerViews.flatMap(entry => entry.permanentViews ?? []).find(entry => entry.cardId === cardId);
    if (!view || view.destroyed) return null;
    const corner = canvasPoint(view.getBounds());
    if (!corner) return null;
    const { height, width } = view.getBounds();
    return { height: `${height}px`, left: `${corner.x}px`, top: `${corner.y}px`, width: `${width}px` };
}

const boxStyle = ({ x0, x1, y0, y1 }) => ({ height: px(y1 - y0), left: px(x0), top: px(y0), width: px(x1 - x0) });

// Where a dragged card may go: the battlefield, the hand, the unrolled zones and the stack where they
// are, the other piles over the seat. A box the card does not take (no label) still is not the free area.
function dropBoxes({ drops, payload }) {
    const zones = drops.filter(drop => !drop.target && !drop.anywhere);
    const label = id => zones.find(drop => drop.id === id)?.label ?? '';
    const boxes = [];
    const add = (id, box) => boxes.push({ id, label: label(id), style: boxStyle(box) });
    if (app && tableLayout.value) {
        const { height } = app.screen;
        add('battlefield', localBoardBox());
        add('hand', localHandBox(height));
        for (const { zone } of boardStrips.value) {
            const place = zonePlaces.value[zone.id];
            if (place) add(zone.id, { x0: place.x - 4, x1: place.x + place.width + 4, y0: place.y - 4, y1: place.y + place.height + 4 });
        }
        // The stack takes a card as the battlefield does: it is played.
        const table = tableRoot.value.getBoundingClientRect();
        const stack = payload.zone === 'stack' ? null : tableRoot.value.querySelector('.pixi-stack-showcase')?.getBoundingClientRect();
        if (stack?.width) add('battlefield', { x0: stack.left - table.left, x1: stack.right - table.left, y0: stack.top - table.top, y1: stack.bottom - table.top });
    }
    return {
        boxes,
        piles: zones.filter(drop => !boxes.some(box => box.id === drop.id)),
        pilesStyle: seatBox.value ? boxStyle(seatBox.value) : null,
    };
}

// The zone under the pointer, or the free area around them all (`aside`, what the card says it does there).
function dropMeaning(subject, point) {
    const over = sandboxDropUnder(point, subject.drops);
    return { aside: subject.drops.find(drop => drop.anywhere && drop.id === over)?.label ?? '', over };
}

// Where the held card's centre is (it hangs a little above the pointer), in fractions of the table.
function asidePlace(point) {
    const table = tableRoot.value.getBoundingClientRect();
    const cardSize = pixiAsideCardWidth(table.height, table.width) * (cardHeight / cardWidth);
    return { x: (point.x - table.left) / table.width, y: (point.y - table.top - cardSize * 0.1) / table.height };
}

function sandboxDropUnder(point, drops) {
    const zones = [...sandboxDropLayer.value?.querySelectorAll('[data-drop]') ?? []]
        .map(element => ({ box: element.getBoundingClientRect(), id: element.dataset.drop }));
    const targets = [...sandboxDropLayer.value?.querySelectorAll('.pixi-sandbox-drop-target') ?? []]
        .map((element, index) => ({ box: element.getBoundingClientRect(), id: sandboxDrag.value?.targets[index]?.id }));
    return pixiSandboxDropMeaning(point, [...zones, ...targets], drops, pixiSandboxDropAt);
}

function pressSandboxCard(card, payload, event) {
    if (!sandboxBar.value || (event.button ?? 0) > 0) return;
    sandboxTouch.value = event.pointerType === 'touch' || event.pointerType === 'pen';
    const point = { x: event.clientX, y: event.clientY };
    const drops = pixiSandboxCardDrops(props.scene, card);
    // A card an ability waits for is picked with a tap, not dragged past it.
    const picking = sandboxBar.value.pick?.zone === payload.zone;
    sandboxGesture.press(event.pointerId, point, { card, drops, payload, point }, {
        draggable: drops.length > 0 && !picking,
        longPress: sandboxTouch.value && !picking,
    });
}

// A card on the canvas: the browser's own event has the page's coordinates.
function pressSandboxView(view, event) {
    const press = event?.nativeEvent ?? event;
    if (!view.sceneCard || !Number.isFinite(press?.clientX)) return;
    pressSandboxCard(view.sceneCard, sandboxCardPayload(view), press);
}

// A card on the stack, shown beside the board.
function pressStackItem(item, event) {
    if (!item.card) return;
    const player = allPlayers.value.find(entry => entry.local);
    pressSandboxCard(item.card, { card: item.card.raw ?? item.card, player: player?.raw ?? player, zone: 'stack' }, event);
}

// A card of the open zone viewer.
function pressZoneCard(card, { player, zone }, event) {
    pressSandboxCard(card, { card: card.raw ?? card, player: player.raw ?? player, zone: zone.id }, event);
}

function moveSandboxPress(event) {
    trackPointer(event);
    sandboxGesture.move(event.pointerId, { x: event.clientX, y: event.clientY });
}
const cancelSandboxPress = () => sandboxGesture.cancel();
function releaseSandboxPress(event) {
    const point = { x: event.clientX, y: event.clientY };
    // The drop zones leave with the drag: read what lies under the pointer first.
    sandboxGesture.move(event.pointerId, point);
    sandboxGesture.release(event.pointerId, point);
}

// Where the mouse is on the page (a finger leaves nothing behind), and the card its preview shows.
let pointerAt = null;
let previewedCardId = null;
let previewedOnCanvas = false;
// Below the priority Pixi renders at (UPDATE_PRIORITY.LOW).
const AFTER_RENDER = -50;
function trackPointer(event) {
    pointerAt = event.pointerType === 'touch' ? null : { id: event.pointerId, x: event.clientX, y: event.clientY };
}
function forgetPointer(event) {
    if (!event.relatedTarget) pointerAt = null;
}

function hitTestCanvas({ x, y }) {
    const events = app?.renderer.events;
    if (!events || !app.renderer.lastObjectRendered) return null;
    const local = { x: 0, y: 0 };
    events.mapPositionToPoint(local, x, y);
    events.rootBoundary.rootTarget = app.renderer.lastObjectRendered;
    return events.rootBoundary.hitTest(local.x, local.y);
}

// A card of the scene shown in the page, by its id: with its zone, as the canvas gives it.
function sceneCardById(id) {
    const wanted = card => String(card?.id) === id;
    for (const player of allPlayers.value) {
        for (const zone of [{ cards: player.hand, id: 'hand' }, { cards: player.battlefield, id: 'battlefield' }, ...player.zones ?? []]) {
            const card = zone.cards?.find(wanted);
            if (card) return { card, payload: { card: card.raw ?? card, player: player.raw ?? player, zone: zone.id } };
        }
    }
    const card = (activeScene.value.stack ?? []).map(item => item.card).find(wanted);
    const player = allPlayers.value.find(entry => entry.local);
    return card ? { card, payload: { card: card.raw ?? card, player: player?.raw ?? player, zone: 'stack' } } : null;
}

// The card really under the pointer, wherever it is shown: read from what is drawn now, since
// cards move under a pointer that does not.
function cardUnderPointer() {
    const found = pixiSandboxCardAt(pointerAt, {
        canvas: canvasHost.value,
        elementAt: ({ x, y }) => document.elementFromPoint(x, y),
        hitTest: hitTestCanvas,
    });
    if (!found) return null;
    return found.view ? { card: found.view.sceneCard, payload: sandboxCardPayload(found.view) } : sceneCardById(found.id);
}

// A click on this card answers what an ability asks: it opens no menu, so its letters do nothing.
function answersPick({ card, payload }) {
    const pick = sandboxBar.value?.pick;
    return pick?.zone === payload.zone && (PICK_VIEWER_ZONES.includes(pick.zone) || pick.pickable.includes(String(card.id)));
}

// The table was redrawn, or its cards came to rest: the hover follows, and the preview of a card
// that is no longer under a still pointer goes.
function refreshHover() {
    if (!pointerAt || sandboxDrag.value) return;
    // A real game's lists keep the preview they opened: only a card of the canvas can go without a word.
    if (!sandboxBar.value && !previewedOnCanvas) return;
    const under = cardUnderPointer();
    const id = under ? String(under.card.id) : null;
    // A card shown because the keyboard is on it stays.
    const focused = document.activeElement?.closest?.('[data-card-id]')?.dataset.cardId ?? null;
    if (previewCard.value && ![id, focused].includes(previewedCardId)) leaveCardHover();
    // The browser tells the page's elements what the pointer is over; Pixi finds it once told where the pointer is.
    if (app && canvasHost.value?.contains(document.elementFromPoint(pointerAt.x, pointerAt.y))) {
        app.renderer.events.onPointerMove(new PointerEvent('pointermove', {
            clientX: pointerAt.x, clientY: pointerAt.y, isPrimary: true, pointerId: pointerAt.id, pointerType: 'mouse',
        }));
    }
}

function sandboxCardPayload(view) {
    return {
        card: view.sceneCard.raw ?? view.sceneCard,
        player: view.scenePlayer?.raw ?? view.scenePlayer,
        zone: view.sceneZone,
    };
}
function focusOpponent(playerId) {
    if (!opponentPlayers.value.some(player => player.id === playerId)) {
        return;
    }
    focusedOpponentId.value = playerId;
    window.clearTimeout(mobileFocusTimer);
    mobileFocusTimer = window.setTimeout(() => {
        mobileFocusTimer = null;
        const active = opponentPlayers.value.find(player => player.active);
        if (active) {
            focusedOpponentId.value = active.id;
        }
    }, 8_000);
}
function focusAdjacentOpponent(direction) {
    const opponents = opponentPlayers.value;
    if (opponents.length === 0) {
        return;
    }
    const currentIndex = Math.max(
        0,
        opponents.findIndex(player => player.id === focusedOpponent.value?.id),
    );
    const nextIndex = (currentIndex + direction + opponents.length) % opponents.length;
    focusOpponent(opponents[nextIndex].id);
}
function beginMobilePlayerSwipe(event) {
    swipeStartX.value = mobileFocusEnabled.value
        ? event.changedTouches?.[0]?.clientX ?? null
        : null;
}
function endMobilePlayerSwipe(event) {
    if (swipeStartX.value === null || !mobileFocusEnabled.value) {
        return;
    }
    const endX = event.changedTouches?.[0]?.clientX ?? swipeStartX.value;
    const deltaX = endX - swipeStartX.value;
    swipeStartX.value = null;
    if (Math.abs(deltaX) >= 48) {
        focusAdjacentOpponent(deltaX < 0 ? 1 : -1);
    }
}
function updateCompactViewport() {
    compactViewport.value = window.innerWidth <= 700;
}

function handleWindowKeydown(event) {
    if (event.key === 'Escape') {
        closeKnownZone();
        settingsOpen.value = false;
        return;
    }
    handleSandboxShortcut(event);
}

function toggleDrawer() {
    drawerOpen.value = !drawerOpen.value;
}

const matchWinsNeeded = computed(() => {
    const needed = Number(props.scene?.match?.winsNeeded ?? 0);
    return Number.isInteger(needed) && needed >= 2 ? needed : 0;
});

function matchWins(player) {
    return Math.min(Math.max(Number(player?.matchWins) || 0, 0), matchWinsNeeded.value);
}
function matchScoreLabel(player) {
    return `${labels.value.matchScore} : ${matchWins(player)}/${matchWinsNeeded.value}`;
}
function commanderDamageEntries(player) {
    return Array.isArray(player?.commanderDamage)
        ? player.commanderDamage.filter(damage => Number(damage?.amount) > 0)
        : [];
}
function commanderDamageStyle(damage) {
    const ownerIndex = allPlayers.value.findIndex(player => player.id === damage?.ownerId);
    const owner = ownerIndex >= 0 ? allPlayers.value[ownerIndex] : null;
    return {
        color: playerAccent(owner, ownerIndex),
    };
}

function handlePlayerClick(player, event) {
    if (attackDefender(player.id)) return;
    if (isLiveGame.value && player.targetable) {
        emit('player-click', player.raw ?? player);
    }
    // A passive opponent: the one an ability asks for, else its own window.
    if (sandboxBar.value && player.passive) {
        if (player.targetable) emit('sandbox-action', { id: `pick-foe:${player.id}` });
        else emit('sandbox-opponents', { verb: 'open', panel: player.id });
        return;
    }
    // A sandbox seat's own menu: life and the deck's tokens.
    if (sandboxBar.value?.playerMenu.length && player.local) {
        openSandboxItems(player.name, sandboxBar.value.playerMenu, Number.isFinite(event?.clientX) ? { x: event.clientX, y: event.clientY } : null);
    }
}

// The pick a sandbox ability waits for, when it is in this viewer's zone.
const pickInViewer = computed(() => zonePick(inspectedZone.value));

function zonePick(inspected) {
    const pick = sandboxBar.value?.pick;
    return Boolean(pick && inspected?.player?.local && inspected.zone.id === pick.zone);
}

function emitSandboxPick(cardId, to = sandboxBar.value?.pick?.destinations.length ? pickDestination.value : undefined) {
    emit('sandbox-pick', { cardId: String(cardId), to });
}
function handleStackClick(item) {
    if (!isLiveGame.value || item.targetable) {
        emit('stack-click', item.raw ?? item);
    }
}
function emitCardHover(card) {
    if (card) {
        showPreview(card);
        emit('card-hover', { card: card.raw ?? card, player: null });
    }
}

function leaveCardHover() {
    previewCard.value = null;
    previewedCardId = null;
    emit('card-leave');
}

watch(
    () => [activeScene.value, focusedOpponentId.value, compactViewport.value],
    () => {
        playCinematics(activeScene.value);
        playCardMoves(activeScene.value);
        if (app) {
            renderLiveScene();
        }
        // In a real game, once the cards drawn again are where the table shows them (a playtest's letters cannot wait).
        if (app && !sandboxBar.value) app.ticker.addOnce(refreshHover, null, AFTER_RENDER);
        else refreshHover();
    },
    { deep: true, flush: 'post' },
);

watch([drawerOpen, handsShown, () => props.directed], () => layoutScene(), { flush: 'post' });

// --- Spectator layers -----------------------------------------------------
const px = value => `${Math.round(value)}px`;
const scoreboard = computed(() => (spectatorDuel.value
    ? pixiScoreboard(activeScene.value, { avatarUrl: pixiPlayerAvatarUrl, winsNeeded: matchWinsNeeded.value })
    : null));
// Spectator (undirected) with a ready matchup context: the director's
// momentum explains who leads and why, and feeds the win bar when the host
// gives no evaluation (or the game is over). A directed stage feeds its own.
const spectatorMomentum = computed(() => {
    if (props.directed || viewMode.value !== 'spectator' || !spectatorDuel.value) return null;
    if (!pixiMatchContextReady(props.matchContext)) return null;
    const scene = activeScene.value;
    const explanation = explainMomentum(scene, props.matchContext, { labels: labels.value });
    return { bar: broadcastWinBar(scene, props.matchContext), why: explanation.text || '' };
});
// "GG, name!" from the outcome's winner name, else the winner seat's name,
// else a neutral "GG!" (never "undefined").
const outcomeShout = computed(() => {
    const outcome = props.scene?.outcome;
    const name = String(outcome?.winnerName ?? '').trim() ||
        String(allPlayers.value.find(player => player.id === outcome?.winnerId)?.name ?? '').trim();
    return name ? `GG, ${name}!` : 'GG!';
});
const evaluation = computed(() => {
    const scene = activeScene.value;
    const bar = spectatorMomentum.value?.bar;
    const hostGave = scene.evaluation !== null && scene.evaluation !== undefined && Number.isFinite(Number(scene.evaluation));
    if (bar && (bar.final || !hostGave)) {
        const { a } = pixiSpectatorSeats(allPlayers.value);
        const share = a ? bar.byPlayer[a.id] : undefined;
        if (Number.isFinite(share)) return pixiEvaluation({ evaluation: share }, layers.value);
    }
    return pixiEvaluation(scene, layers.value);
});
// The why and coach lines never cover cards: while they can show (a ready
// context, Beginner level), the duel layout keeps their height free above
// seat B's board. Stable per view, so the board does not jump per event.
const spectatorLineSlots = computed(() => {
    if (props.directed || viewMode.value !== 'spectator' || !spectatorDuel.value) return 0;
    const why = pixiMatchContextReady(props.matchContext) ? 1 : 0;
    const coach = storyLevel.value === 'beginner' ? 1 : 0;
    return why + coach;
});
function spectatorLinesReserve(height) {
    const slots = spectatorLineSlots.value;
    if (!slots) return 0;
    const cq = height / 100;
    // One line: its font (with its px floor) × 1.3, plus 1cqh of padding;
    // the CSS below keeps each line on a single row.
    const line = Math.max(15, 1.67 * cq) * 1.3 + cq;
    return slots * line + (slots - 1) * 0.4 * cq + 1.2 * cq;
}
// Beginner coach: the rule for the object on top of the current stack;
// nothing once the stack is empty (never the last log event's rule).
const coachLine = computed(() => {
    if (props.directed || viewMode.value !== 'spectator' || storyLevel.value !== 'beginner') return '';
    return pixiCoachLine(activeScene.value.stack ?? [], labels.value.story);
});
function turnTag(player) {
    if (player.local && viewMode.value === 'player') return labels.value.yourTurn;
    return viewMode.value === 'spectator' ? labels.value.toPlay : labels.value.theirTurn;
}
// The bar is an estimate unless the host says an AI evaluation produced it.
const winChanceLabel = computed(() => (activeScene.value.evaluationSource === 'ai'
    ? labels.value.winChanceAi
    : labels.value.winChance));
const scoreboardStyle = computed(() => {
    const geometry = tableLayout.value?.scoreboard;
    return geometry ? {
        '--sb-mid': px(geometry.midWidth),
        '--sb-pad': px(geometry.pad),
        '--sb-portrait': px(geometry.portrait * 2),
        '--sb-side': px(geometry.sideWidth),
        height: px(geometry.height),
        left: px(geometry.x - geometry.midWidth / 2 - geometry.sideWidth),
        top: px(geometry.top),
    } : {};
});
const evaluationStyle = computed(() => {
    const geometry = tableLayout.value?.evaluation;
    return geometry ? { left: px(geometry.x - geometry.width / 2), top: px(geometry.top), width: px(geometry.width) } : {};
});
const spectatorHandLabels = computed(() => {
    const layout = tableLayout.value;
    if (props.directed || !spectatorDuel.value || !handsShown.value || !layout?.scoreboard) return [];
    const { a, b } = pixiSpectatorSeats(allPlayers.value);
    return [[a, layout.local.hand], [b, layout.opponents[0]?.hand]].flatMap(([player, hand]) => {
        if (!player || !hand || !(player.hand ?? []).length) return [];
        const cardHeightPx = hand.cardWidth * (88 / 63);
        return [{
            id: player.id,
            style: { left: px(hand.x), top: px(hand.bottom - cardHeightPx - 18) },
            text: `${labels.value.handOf} ${player.name}`,
        }];
    });
});
// A player's own seat colour (any number of seats), else the duel side's.
function seatGlow(playerId, side) {
    return (playerId && pixiSeatColors(allPlayers.value).get(playerId)?.color) || sideColor(side);
}
function sideColor(side) {
    return side === 'a' ? 'var(--seat-a)' : side === 'b' ? 'var(--seat-b)' : 'var(--gold)';
}
function toggleSpectatorHands() {
    spectatorHandsChoice.value = !handsShown.value;
}
const DOCK_STORAGE_KEY = 'deepdeck-pixi:watch-dock-collapsed';
function storedDockCollapsed() {
    try {
        const stored = window.localStorage?.getItem(DOCK_STORAGE_KEY);
        return stored === null || stored === undefined ? true : stored === 'true';
    } catch {
        return true;
    }
}
const dockCollapsed = ref(storedDockCollapsed());
const dockFolded = computed(() => Boolean(layers.value.spectatorControls) && dockCollapsed.value);
function setDockCollapsed(value) {
    dockCollapsed.value = Boolean(value);
    try {
        window.localStorage?.setItem(DOCK_STORAGE_KEY, String(dockCollapsed.value));
    } catch {
        // Private mode or storage disabled: the choice lasts for this page only.
    }
}

// --- Matchup context: deck panels by each spectator plate ----------------
// Data comes from helpers/broadcast/planProgress.mjs. The inline markup is
// a minimal version; each block carries `data-broadcast-slot` so the
// overlay components (DecklistDrawer, TopThree, PlanTracker) can replace it.
const deckPanels = computed(() => {
    if (!layers.value.matchContext || !(spectatorDuel.value || spectatorMulti.value) || !pixiMatchContextReady(props.matchContext)) return {};
    return Object.fromEntries(allPlayers.value.flatMap(player => {
        const panel = pixiDeckPanel(props.matchContext, activeScene.value, player.id);
        return panel ? [[player.id, panel]] : [];
    }));
});
// Quadrant plates carry their own compact deck block.
const deckPanelList = computed(() => (spectatorMulti.value ? [] : allPlayers.value)
    .filter(player => deckPanels.value[player.id])
    .map(player => ({ panel: deckPanels.value[player.id], player })));
function deckPanelStyle(player) {
    const avatar = seatAvatar(player);
    const height = tableLayout.value ? app?.screen.height ?? 0 : 0;
    if (!avatar || !height) return {};
    if (props.directed && !portrait.value) {
        // Both plates in the left column, clear of the overlay corners:
        // the opponent's at 120 px, ours at 420 px (1080p, scaled).
        const scale = height / 1080;
        return { left: px(avatar.x - avatar.radius), top: px((player.local ? 420 : 120) * scale), width: px(270 * scale) };
    }

    const gap = avatar.radius * 0.45;
    return player.local
        ? { bottom: px(height - (avatar.y - avatar.radius) + gap), left: px(avatar.x - avatar.radius) }
        : { left: px(avatar.x - avatar.radius), top: px(avatar.y + avatar.radius + gap) };
}
function planStateLabel(state) {
    const deck = labels.value.deck;
    return { assembled: deck.planAssembled, building: deck.planBuilding, cut: deck.planCut, waiting: deck.planWaiting }[state] ?? '';
}
function pieceStatusLabel(status) {
    const deck = labels.value.deck;
    return { gone: deck.pieceGone, inHand: deck.pieceInHand, inPlay: deck.pieceInPlay, missing: deck.pieceMissing }[status] ?? '';
}
const decklistPlayerId = ref(null);
const decklistOpen = computed(() => {
    const id = decklistPlayerId.value;
    const panel = id ? deckPanels.value[id] : null;
    return panel ? { panel, player: playerById(id) } : null;
});
function toggleDecklist(playerId) {
    decklistPlayerId.value = decklistPlayerId.value === playerId ? null : playerId;
}
function closeDecklist() {
    decklistPlayerId.value = null;
    previewCard.value = null;
}

// --- Story rail and the Beginner / Expert level ---------------------------
const LEVEL_STORAGE_KEY = 'deepdeck-pixi:spectator-level';
function storedLevel() {
    try {
        return pixiStoryLevel(window.localStorage?.getItem(LEVEL_STORAGE_KEY));
    } catch {
        return 'beginner';
    }
}
const levelChoice = ref(storedLevel());
const storyLevel = computed(() => pixiStoryLevel(props.level, levelChoice.value));
function setStoryLevel(value) {
    const level = pixiStoryLevel(value);
    levelChoice.value = level;
    try {
        window.localStorage?.setItem(LEVEL_STORAGE_KEY, level);
    } catch {
        // Storage disabled: the choice lasts for this page only.
    }
    emit('update:level', level);
}
// `{ id, playerId, cardName, imageUrl, text, detail, highlight }`, newest
// first. Read from the cinema events for now; the director's
// narrateTransition (Contract 3) will feed the same shape.
const storyEntries = ref([]);
watch(spectatorLineSlots, () => layoutScene(), { flush: 'post' });
// Beginner: each concept explanation once per game, on its first entry
// (the oldest); later entries show only the event line.
const storyRows = computed(() => {
    const list = storyEntries.value;
    const firstExplained = new Set();
    const seen = new Set();
    for (let index = list.length - 1; index >= 0; index -= 1) {
        const detail = list[index].detail;
        if (detail && !seen.has(detail)) {
            seen.add(detail);
            firstExplained.add(list[index].id);
        }
    }
    return list.map((entry, index) => {
        const previous = list[index - 1];
        return {
            entry,
            showDetail: firstExplained.has(entry.id),
            turnHeader: entry.turn && entry.turn !== previous?.turn ? entry.turn : null,
        };
    });
});
// Replays seek: rebuild the rail from the host's history when the shown
// frame does not follow the previous one (backward, or a jump forward).
const STORY_REBUILD_FRAMES = 160;
let storyHistoryLength = 0;
function storyHistoryJumped() {
    const history = props.history;
    return Array.isArray(history) && history.length !== storyHistoryLength + 1;
}
function rebuildStory(history) {
    const context = pixiMatchContextReady(props.matchContext) ? props.matchContext : null;
    let entries = [];
    for (let index = Math.max(1, history.length - STORY_REBUILD_FRAMES); index < history.length; index += 1) {
        const events = pixiSpectatorEvents(history[index - 1], history[index], { labels: labels.value.captions });
        entries = pixiAppendStory(entries, pixiStoryEntriesFromEvents(events, {
            choices: pixiSceneChoices(history[index - 1], history[index], { labels: labels.value }),
            context,
            labels: labels.value.story,
            next: history[index],
            serial: `h${index}`,
        }));
    }
    storyEntries.value = entries;
}
watch(() => props.history?.length, length => {
    if (storyHistoryJumped() && layers.value.story) rebuildStory(props.history);
    storyHistoryLength = Array.isArray(props.history) ? length : 0;
}, { flush: 'post', immediate: true });
function storyEntryStyle(entry) {
    // Each entry wears its player's own seat colour (any number of seats).
    const seat = entry.playerId ? pixiSeatColors(allPlayers.value).get(entry.playerId) : null;
    return { '--glow': seat?.color ?? sideColor('') };
}

// --- Three or four players: turn ring, eliminations, the threat ---------
const eliminationTurns = ref({});
watch(() => activeScene.value, scene => {
    eliminationTurns.value = pixiEliminationTurns(scene?.players ?? [], scene?.turn?.number, eliminationTurns.value);
}, { immediate: true });
// The player to watch: the clear leader of the director's momentum
// estimate (Contract 3), among the players still in.
const threatPlayerId = computed(() => {
    if (!spectatorMulti.value) return null;
    const context = pixiMatchContextReady(props.matchContext) ? props.matchContext : null;
    return pixiThreatPlayerId(estimateMomentum(activeScene.value, context).byPlayer, allPlayers.value);
});
const turnRing = computed(() => {
    const layout = tableLayout.value;
    if (!spectatorMulti.value || !layout?.multi) return null;
    const ring = pixiTurnRing(allPlayers.value, layout.seats, { turn: activeScene.value.turn?.number });
    const { radius, x, y } = layout.ring;
    return {
        ...ring,
        seats: ring.seats.map(seat => ({
            ...seat,
            style: {
                '--seat-color': seat.color,
                left: `${50 + Math.cos(seat.angle) * 41}%`,
                top: `${50 + Math.sin(seat.angle) * 41}%`,
            },
        })),
        style: { height: px(radius * 2), left: px(x - radius), top: px(y - radius), width: px(radius * 2) },
    };
});
/** The strongest creature of a player on the table: its centre x and visual top. */
function threatCardAnchor(playerId) {
    const entry = livePlayerViews.find(candidate => candidate.player.id === playerId);
    let best = null;
    let bestPower = -Infinity;
    for (const view of entry?.permanentViews ?? []) {
        const card = view.sceneCard ?? {};
        const raw = card.raw ?? card;
        const power = Number(card.currentPower ?? raw.currentPower ?? card.power ?? raw.power);
        if (!Number.isFinite(power) || !view.visible || power <= bestPower) continue;
        best = view;
        bestPower = power;
    }
    if (!best || !Number.isFinite(best.targetY)) return null;
    const scale = best.targetScale ?? 1;
    const halfHeight = ((best.tapped ? cardWidth : cardHeight) * scale) / 2;
    return { top: best.targetY - halfHeight, x: best.targetX };
}

// "Out · turn N" across each eliminated quadrant, and the threat tag.
const quadrantTags = computed(() => {
    const layout = tableLayout.value;
    if (!spectatorMulti.value || !layout?.multi) return [];
    return layout.seats.flatMap(seat => {
        const player = playerById(seat.playerId);
        if (!player) return [];
        const out = pixiPlayerEliminated(player);
        if (!out && threatPlayerId.value !== player.id) return [];
        const turn = eliminationTurns.value[player.id];
        const { x0, x1, y0, y1 } = seat.rect;
        // The threat tag sits on the top edge of that player's strongest
        // creature; without one, at the board's inner edge.
        const card = out ? null : threatCardAnchor(player.id);
        return [{
            id: player.id,
            kind: out ? 'out' : 'threat',
            style: out
                ? { left: px((x0 + x1) / 2), top: px((y0 + y1) / 2) }
                : card
                    ? { left: px(card.x), top: px(card.top - 4) }
                    : { left: px((seat.board.x0 + seat.board.x1) / 2), top: px(seat.slot.startsWith('t') ? y1 - 8 : y0 + 8) },
            corner: card || seat.slot.startsWith('t') ? 'upper' : 'lower',
            onCard: Boolean(card),
            text: out
                ? [labels.value.table.eliminated, turn ? `${labels.value.turn.toLowerCase()} ${turn}` : ''].filter(Boolean).join(' · ')
                : labels.value.table.threat,
        }];
    });
});
// The last life change of each player stays on their plate until the next one.
const lastLifeChange = ref({});

let previousEventScene = activeScene.value;
let cinematicSerial = 0;
let cameraKey = 0;
const cinematicTimers = new Set();
// Draws, mills, discards…: the cards that moved between two scenes fly from
// one zone to the other, the same in a match, a spectated game and a sandbox.
const MOVE_FLIGHTS_PER_STEP = 6;
const MOVE_FLIGHT_MS = 640;
const MOVE_FLIGHT_STAGGER_MS = 90;
let previousMoveScene = activeScene.value;
function playCardMoves(scene) {
    const previous = previousMoveScene;
    previousMoveScene = scene;
    if (!previous || previous === scene || !visualPreferences.value.animateCardMoves || prefersReducedMotion()) return;
    let shown = 0;
    const middle = (tableRoot.value?.getBoundingClientRect?.().height ?? 0) / 2;
    for (const move of zoneMoveEvents(previous, scene)) {
        const from = zoneAnchor(move.playerId, move.from);
        const to = zoneAnchor(move.playerId, move.to);
        if (!from || !to) continue;
        for (let index = 0; index < move.count && shown < MOVE_FLIGHTS_PER_STEP; index += 1, shown += 1) {
            const flight = {
                delay: index * MOVE_FLIGHT_STAGGER_MS,
                duration: MOVE_FLIGHT_MS,
                dx: to.x - from.x,
                dy: to.y - from.y,
                id: (cinematicSerial += 1),
                // A card's face only where the scene shows it to this viewer.
                imageUrl: move.cards[index]?.imageUrl ?? '',
                // The arc rises toward the middle of the table, wherever the seat is.
                lift: from.y < middle ? '9cqh' : '-9cqh',
                x: from.x,
                y: from.y,
            };
            moveFlights.value = [...moveFlights.value, flight];
            cinematicLater(() => {
                moveFlights.value = moveFlights.value.filter(entry => entry.id !== flight.id);
            }, flight.delay + flight.duration + 80);
        }
    }
}

// Where a zone sits on screen, in table pixels: its chip on the seat, the
// local hand at the bottom, anything else the player's portrait.
function zoneAnchor(playerId, zoneId) {
    const root = tableRoot.value;
    const table = root?.getBoundingClientRect?.();
    if (!root || !table) return null;
    const player = allPlayers.value.find(candidate => String(candidate.id) === String(playerId));
    if (zoneId === 'hand' && player?.local) return { x: table.width / 2, y: table.height * 0.93 };
    const id = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(playerId)) : String(playerId);
    const seat = root.querySelector(`.pixi-player-hud[data-player-id="${id}"]`);
    const newest = [...root.querySelectorAll(`.pixi-zone-strip[data-zone="${zoneId}"][data-player-id="${id}"] > *`)].at(-1);
    const element = newest ?? seat?.querySelector(`.pixi-zone-chip[data-zone="${zoneId}"]`) ?? seat?.querySelector('.pixi-avatar') ?? seat;
    const box = element?.getBoundingClientRect?.();
    if (!box || (!box.width && !box.height)) return null;
    return { x: box.left - table.left + box.width / 2, y: box.top - table.top + box.height / 2 };
}

function cinematicLater(callback, delay) {
    const timer = window.setTimeout(() => {
        cinematicTimers.delete(timer);
        callback();
    }, delay);
    cinematicTimers.add(timer);
}
function permanentRestPosition(cardId) {
    for (const entry of livePlayerViews) {
        const view = entry.permanentViews.find(candidate => candidate.cardId === cardId);
        if (view && view.restX !== undefined) return { x: view.restX, y: view.restY };
    }
    return null;
}
function addFloat(cardId, text, kind) {
    const position = permanentRestPosition(cardId);
    if (!position) return;
    const item = { id: (cinematicSerial += 1), kind, text, x: position.x, y: position.y };
    floats.value = [...floats.value, item];
    cinematicLater(() => {
        floats.value = floats.value.filter(entry => entry.id !== item.id);
    }, 1500);
}
const signed = value => (value >= 0 ? `+${value}` : `${value}`);

// Spotlight, lower third, camera emphasis and floating numbers, all read
// from what the engine's projection changed between two displayed scenes.
function prefersReducedMotion() {
    return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
function casterAvatarUrl(caster) {
    const player = allPlayers.value.find(candidate => candidate.id === caster?.id) ?? caster;
    return pixiPlayerAvatarUrl(player);
}
function casterPortraitStyle(caster) {
    const url = casterAvatarUrl(caster);
    return url ? { backgroundImage: `url("${domImageUrl(url)}")` } : {};
}
// The centre of a player's portrait on screen: the scoreboard portrait in a
// spectated duel, the seat avatar otherwise.
function portraitPosition(playerId) {
    const root = tableRoot.value;
    if (!root || !playerId) return null;
    const escaped = String(playerId).replace(/"/g, '\\"');
    const element = root.querySelector(`.pixi-sb-side[data-player-id="${escaped}"] .pixi-sb-portrait`) ??
        root.querySelector(`[data-player-id="${escaped}"] .pixi-avatar`);
    if (!element) return null;
    const box = element.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    return { x: box.left - origin.left + box.width / 2, y: box.top - origin.top + box.height / 2 };
}
// Where an effect on a player lands: the portrait table has no portraits,
// so a card or impact aimed at a player lands on the near edge of their
// board, never on the scorebug's life total.
function playerTargetPosition(playerId) {
    if (portrait.value) {
        const edge = livePlayerBoardEdges.get(playerId);
        return edge ? { x: (edge.x0 + edge.x1) / 2, y: edge.y } : null;
    }
    return portraitPosition(playerId);
}
function sceneCardImage(scene, cardId) {
    for (const player of scene?.players ?? []) {
        const card = (player.battlefield ?? []).find(candidate => candidate.id === cardId);
        if (card) return card.imageUrl ?? '';
    }
    return '';
}
function pixiLifeDropPosition(portrait, { width, height }) {
    if (!width || !height) return { x: portrait.x, y: portrait.y };
    // 9cqh orb plus its border, at the 1.12 peak of the pop-in.
    const radius = (height * 0.045 + height * 0.004) * 1.12;
    const deltaWidth = height * 0.08;
    const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));
    // A Short keeps it 48 px inside every edge; on 16:9 the top margin stays
    // small so the orb ends above the deck plate's title.
    const tall = height > width;
    const side = 48;
    const top = tall ? 48 : 12;
    return {
        x: clamp(portrait.x, side + radius, width - side - radius - deltaWidth),
        y: clamp(portrait.y, top + radius, height - top - radius),
    };
}
function showLifeDrop(delta, reduced) {
    const portrait = portraitPosition(delta.playerId);
    if (!portrait) return;
    // The big number sits on the portrait itself, its delta beside it on the
    // right (never below, over the deck plate); both stay 48 px inside the
    // edges (a Short's portrait can sit at the very edge).
    const box = tableRoot.value?.getBoundingClientRect();
    const position = pixiLifeDropPosition(portrait, { height: box?.height ?? 0, width: box?.width ?? 0 });
    const drop = { from: delta.from, id: (cinematicSerial += 1), playerId: delta.playerId, shown: reduced ? delta.to : delta.from, to: delta.to, ...position };
    lifeDrops.value = [...lifeDrops.value, drop];
    if (!reduced) {
        const steps = Math.min(12, Math.abs(delta.to - delta.from));
        for (let step = 1; step <= steps; step += 1) {
            cinematicLater(() => {
                const shown = Math.round(delta.from + ((delta.to - delta.from) * step) / steps);
                lifeDrops.value = lifeDrops.value.map(entry => (entry.id === drop.id ? { ...entry, shown } : entry));
            }, 120 + step * Math.round(600 / steps));
        }
    }
    cinematicLater(() => {
        lifeDrops.value = lifeDrops.value.filter(entry => entry.id !== drop.id);
    }, 1900);
}
function addImpact(position, kind) {
    const impact = { id: (cinematicSerial += 1), kind, ...position };
    snapImpacts.value = [...snapImpacts.value, impact];
    cinematicLater(() => {
        snapImpacts.value = snapImpacts.value.filter(entry => entry.id !== impact.id);
    }, 700);
}
// One outcome: the source flies onto its target, then the target reacts.
function playSnap(snap, previous, reduced, onImpact, exiledIds = new Set()) {
    const origin = tableRoot.value?.getBoundingClientRect();
    const from = snap.sourceCardId
        ? permanentRestPosition(snap.sourceCardId)
        : origin ? { x: origin.width / 2, y: origin.height / 2 } : null;
    const to = snap.targetPlayerId ? playerTargetPosition(snap.targetPlayerId) : permanentRestPosition(snap.targetCardId);
    const destroyed = snap.destroyedIds.map(id => ({ id, position: permanentRestPosition(id) })).filter(entry => entry.position);
    const duration = reduced ? 0 : 480;
    if (from && to && !reduced) {
        const flight = {
            duration,
            dx: to.x - from.x,
            dy: to.y - from.y,
            id: (cinematicSerial += 1),
            imageUrl: snap.sourceImageUrl || sceneCardImage(previous, snap.sourceCardId),
            kind: snap.kind,
            x: from.x,
            y: from.y,
        };
        snapFlights.value = [...snapFlights.value, flight];
        cinematicLater(() => {
            snapFlights.value = snapFlights.value.filter(entry => entry.id !== flight.id);
        }, duration + 260);
    }
    cinematicLater(() => {
        if (to) addImpact(to, snap.targetPlayerId ? 'player' : 'card');
        for (const entry of destroyed) {
            const exiled = exiledIds.has(entry.id);
            const item = {
                id: (cinematicSerial += 1),
                kind: exiled ? 'exile' : 'destroy',
                text: exiled ? labels.value.zoneNames.exile : '✕',
                x: entry.position.x,
                y: entry.position.y,
            };
            floats.value = [...floats.value, item];
            cinematicLater(() => {
                floats.value = floats.value.filter(candidate => candidate.id !== item.id);
            }, 1500);
        }
        onImpact?.();
    }, duration);
}

// Cinema beats, read from what the engine's projection changed between two
// displayed scenes: casts take the centre; combat and resolved spells snap
// onto their targets on the table.
function playCinematics(scene) {
    const previous = previousEventScene;
    previousEventScene = scene;
    if (!layers.value.cinematic || previous === scene) return;
    const events = pixiSpectatorEvents(previous, scene, { labels: labels.value.captions });
    const key = (cinematicSerial += 1);
    if (layers.value.story && !storyHistoryJumped()) {
        storyEntries.value = pixiAppendStory(storyEntries.value, pixiStoryEntriesFromEvents(events, {
            choices: pixiSceneChoices(previous, scene, { labels: labels.value }),
            context: pixiMatchContextReady(props.matchContext) ? props.matchContext : null,
            labels: labels.value.story,
            next: scene,
            serial: key,
        }));
    }
    for (const delta of events.lifeDeltas) {
        lastLifeChange.value = { ...lastLifeChange.value, [delta.playerId]: delta.delta };
    }
    const reduced = prefersReducedMotion();
    const interlude = pixiSideboardInterlude(previous, scene);
    if (interlude) {
        sideboardShow.value = { ...interlude, key };
        cinematicLater(() => {
            if (sideboardShow.value?.key === key) sideboardShow.value = null;
        }, 6500);
    }
    if (events.stackCast) {
        const depth = events.stackCast.cards.length;
        const size = Math.max(22, 34 - 3 * (depth - 1));
        castShow.value = {
            ...events.stackCast,
            key,
            olderSize: `${Math.round(size * 0.72)}cqh`,
            size: `${size}cqh`,
        };
        cinematicLater(() => {
            if (castShow.value?.key === key) castShow.value = null;
        }, 1900 + 250 * (depth - 1));
        const side = events.stackCast.cards.at(-1)?.side ?? '';
        if (side) {
            cameraSide.value = side;
            cameraKey = key;
            cinematicLater(() => {
                if (cameraKey === key) cameraSide.value = '';
            }, 2600);
        }
    }
    if (events.caption) {
        caption.value = { ...events.caption, key };
        cinematicLater(() => {
            if (caption.value?.key === key) caption.value = null;
        }, 2800);
    }
    const hitPlayers = new Set();
    const exiledIds = new Set(events.exiled.map(entry => entry.cardId));
    const snappedCards = new Set(events.snaps.flatMap(snap => snap.destroyedIds));
    events.snaps.forEach((snap, index) => {
        const start = () => playSnap(snap, previous, reduced, () => {
            if (snap.targetPlayerId && !hitPlayers.has(snap.targetPlayerId)) {
                hitPlayers.add(snap.targetPlayerId);
                const delta = events.lifeDeltas.find(entry => entry.playerId === snap.targetPlayerId);
                if (delta) showLifeDrop(delta, reduced);
            }
        }, exiledIds);
        if (index === 0 || reduced) start();
        else cinematicLater(start, index * 160);
    });
    const snappedPlayers = new Set(events.snaps.map(snap => snap.targetPlayerId).filter(Boolean));
    for (const delta of events.lifeDeltas) {
        if (!snappedPlayers.has(delta.playerId)) showLifeDrop(delta, reduced);
        lifeHits.value = { ...lifeHits.value, [delta.side]: { delta: delta.delta, key } };
        orbHits.value = { ...orbHits.value, [delta.playerId]: { delta: delta.delta, key } };
        cinematicLater(() => {
            if (orbHits.value[delta.playerId]?.key === key) {
                const { [delta.playerId]: _, ...rest } = orbHits.value;
                orbHits.value = rest;
            }
        }, 1600);
        cinematicLater(() => {
            if (lifeHits.value[delta.side]?.key === key) {
                const { [delta.side]: _, ...rest } = lifeHits.value;
                lifeHits.value = rest;
            }
        }, 1400);
    }
    for (const delta of events.statDeltas) {
        addFloat(delta.cardId, `${signed(delta.power)}/${signed(delta.toughness)}`, delta.power + delta.toughness >= 0 ? 'buff' : 'damage');
    }
    for (const exiled of events.exiled) {
        if (!snappedCards.has(exiled.cardId)) addFloat(exiled.cardId, labels.value.zoneNames.exile, 'exile');
    }
}

watch(
    () => opponentPlayers.value.find(player => player.active)?.id ?? '',
    activeOpponentId => {
        if (activeOpponentId && !mobileFocusTimer) {
            focusedOpponentId.value = activeOpponentId;
        }
    },
    { immediate: true },
);

const arenaAutoPass = ref(props.autoPassStops);
watch(() => props.autoPassStops, value => {
    arenaAutoPass.value = value;
});
const autoPassShown = computed(() => {
    return arenaAutoPass.value || Boolean(props.scene?.controls?.autoPassActive);
});
let autoPassSentKey = null;
let autoPassTimer = null;

function toggleAutoPass() {
    arenaAutoPass.value = !arenaAutoPass.value;
    emit('toggle-priority', { arenaAutoPass: arenaAutoPass.value });
}
function autoPassOptions() {
    return { enabled: isLiveGame.value && arenaAutoPass.value, stops: props.priorityStops };
}
// Send one pass per priority window; wait a beat so a stale scene that the
// host replaces right away is not passed.
watch(
    () => [props.scene, arenaAutoPass.value],
    ([scene]) => {
        window.clearTimeout(autoPassTimer);
        autoPassTimer = null;
        if (!pixiShouldAutoPass(scene, autoPassOptions())) {
            autoPassSentKey = null;
            return;
        }
        const key = pixiAutoPassKey(scene);
        if (key === autoPassSentKey) {
            return;
        }
        autoPassTimer = window.setTimeout(() => {
            autoPassTimer = null;
            if (props.scene === scene && pixiShouldAutoPass(scene, autoPassOptions())) {
                autoPassSentKey = key;
                emit('pass-priority', { automatic: true });
            }
        }, 120);
    },
    { flush: 'post', immediate: true },
);

onMounted(async () => {
    await nextTick();
    emit('controls-ready', extensionControls.value);
    window.addEventListener('resize', updateCompactViewport);
    window.addEventListener('keydown', handleWindowKeydown);
    window.addEventListener('pointermove', moveSandboxPress);
    window.addEventListener('pointerup', releaseSandboxPress);
    window.addEventListener('pointercancel', cancelSandboxPress);
    window.addEventListener('blur', cancelSandboxPress);
    document.addEventListener('pointerout', forgetPointer);
    updateCompactViewport();
    if (import.meta.env.MODE === 'test') {
        return;
    }
    app = new Application({
        antialias: true,
        autoDensity: true,
        backgroundAlpha: 0,
        powerPreference: 'high-performance',
        resizeTo: canvasHost.value,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    app.view.classList.add('pixi-game-webgl-view');
    app.view.setAttribute('aria-label', labels.value.table.canvas);
    canvasHost.value.appendChild(app.view);
    buildScene();
    app.ticker.add(updateAnimations);
    app.renderer.on('resize', layoutScene);
});

onBeforeUnmount(() => {
    window.clearTimeout(autoPassTimer);
    for (const timer of cinematicTimers) window.clearTimeout(timer);
    cinematicTimers.clear();
    visualSceneLatch.cancel();
    emit('controls-ready', null);
    emit('decision-host-ready', null);
    window.removeEventListener('resize', updateCompactViewport);
    window.removeEventListener('keydown', handleWindowKeydown);
    window.removeEventListener('pointermove', moveSandboxPress);
    window.removeEventListener('pointerup', releaseSandboxPress);
    window.removeEventListener('pointercancel', cancelSandboxPress);
    window.removeEventListener('blur', cancelSandboxPress);
    document.removeEventListener('pointerout', forgetPointer);
    sandboxGesture.cancel();
    window.clearTimeout(mobileFocusTimer);
    mobileFocusTimer = null;
    disposed = true;
    for (const cancel of cancelImageLoads) cancel();
    imageTextureCache.destroy();
    if (!app) {
        return;
    }
    app.renderer.off('resize', layoutScene);
    app.ticker.remove(updateAnimations);
    app.destroy(true, { children: true, texture: false, baseTexture: false });
    liveCardPositions.clear();
    app = null;
});

defineExpose({ getCardBounds });
</script>

<style scoped>
/* Direction B table (docs/design/table-b-mockup.html). Sizes follow the
   table, not the window: the table is a size container, so 1cqh is 1% of
   its height wherever a host mounts it. */
.pixi-game-prototype {
    --gold: #c9a24a;
    --gold-soft: #8d7434;
    --ink: #ece6d6;
    --muted: #9c968a;
    --panel: rgb(16 19 24 / 88%);
    --line: rgb(255 255 255 / 9%);
    --prio: #4aa8ff;
    --attack: #e0543c;
    --seat-a: #f5a623;
    --seat-b: #56b4e9;
    --info: #62b6ff;
    position: relative;
    container-type: size;
    width: 100%;
    height: 100%;
    min-height: 32rem;
    overflow: hidden;
    color: var(--ink);
    background: radial-gradient(ellipse 70% 60% at 50% 55%, #24303a 0%, #161d24 55%, #0b0e12 100%);
    font: 14px/1.3 system-ui, "Segoe UI", sans-serif;
    user-select: none;
    /* Dark scrollbars everywhere on the table (the colour is inherited). */
    scrollbar-color: rgb(255 255 255 / 22%) transparent;
}

/* Thin ones where cards and lines scroll. */
.pixi-drawer-inner,
.pixi-game-log ol,
.pixi-decklist,
.pixi-settings-menu,
.pixi-counter-list,
.pixi-sandbox-detail,
.pixi-zone-filters,
.pixi-zone-sort,
.pixi-zone-inspector-grid { scrollbar-width: thin; }

.pixi-game-prototype::before {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(ellipse 85% 75% at 50% 50%, transparent 60%, rgb(0 0 0 / 55%) 100%);
}

.pixi-game-canvas {
    position: absolute;
    inset: 0;
    z-index: 1;
}

.pixi-game-canvas :deep(canvas) {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
}

button {
    font: inherit;
}

/* Brand and diagnostics: a quiet corner, top right. */
.pixi-game-corner {
    position: absolute;
    z-index: 4;
    top: 1cqh;
    right: 1cqw;
    display: flex;
    align-items: center;
    gap: .8cqh;
    max-width: 40cqw;
    color: var(--muted);
    font-size: max(10px, 1.25cqh);
    pointer-events: none;
}

.pixi-game-brand {
    display: flex;
    align-items: center;
    gap: .6cqh;
    min-width: 0;
}

.pixi-game-brand-name {
    color: var(--ink);
    font-weight: 700;
    letter-spacing: .04em;
    white-space: nowrap;
}

.pixi-game-brand-logo {
    height: 2.2cqh;
    max-height: 22px;
}

.pixi-game-live-dot {
    width: .8cqh;
    height: .8cqh;
    border-radius: 50%;
    background: #3fbf6f;
    box-shadow: 0 0 .8cqh #3fbf6f;
}

.pixi-game-subtitle {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-game-mode,
.pixi-game-frame-rate {
    white-space: nowrap;
    opacity: .7;
}

/* Arena-like phase track: five icons on the left edge. */
.pixi-turn-track {
    position: absolute;
    z-index: 3;
    left: 1.6cqw;
    top: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: .5cqh;
    padding: 1cqh .6cqh;
    border: 1px solid var(--line);
    border-radius: 1.2cqh;
    background: var(--panel);
    transform: translateY(-50%);
}

.pixi-turn-track > strong {
    margin-bottom: .4cqh;
    color: var(--gold);
    font-size: max(10px, 1.25cqh);
    font-weight: 800;
}

.pixi-turn-track ol {
    display: flex;
    flex-direction: column;
    gap: .5cqh;
    margin: 0;
    padding: 0;
    list-style: none;
}

.pixi-phase-step {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 4.4cqh;
    height: 4.4cqh;
    border-radius: .9cqh;
    color: #8a857a;
    cursor: default;
}

.pixi-phase-step svg {
    width: 2.6cqh;
    height: 2.6cqh;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 2;
}

.pixi-phase-step.done { color: #4c4942; }

.pixi-phase-step.now {
    color: #241a06;
    background: var(--gold);
    box-shadow: 0 0 1.4cqh rgb(201 162 74 / 60%);
}

.pixi-phase-tip {
    position: absolute;
    top: 50%;
    left: calc(100% + 1cqh);
    padding: .3cqh .8cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
    background: #0d0f12;
    color: var(--ink);
    font-size: max(11px, 1.4cqh);
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transform: translate(-.5cqh, -50%);
    transition: opacity .12s, transform .12s;
}

.pixi-phase-step:hover .pixi-phase-tip,
.pixi-phase-step.now .pixi-phase-tip {
    opacity: 1;
    transform: translate(0, -50%);
}

.pixi-phase-step.now .pixi-phase-tip { border-color: var(--gold-soft); }

/* Player seats: round portrait, gold life medallion, name plate. */
.pixi-player-hud {
    --av: 9.5cqh;
    position: absolute;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 1cqw;
}

.pixi-player-hud-local { left: 1.6cqw; bottom: 2.2cqh; z-index: 7; }
.pixi-player-hud-opponent { left: 1.6cqw; top: 2.2cqh; }
.pixi-seat-compact { --av: 6.4cqh; gap: .7cqw; }

.pixi-avatar {
    position: relative;
    flex: none;
    width: var(--av);
    height: var(--av);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--pixi-player-accent, #445) 70%, white), var(--pixi-player-accent, #334) 70%);
    background-position: center;
    background-size: cover;
    box-shadow: 0 0 0 .3cqh var(--gold-soft), 0 .8cqh 2cqh rgb(0 0 0 / 60%);
    color: var(--ink);
    cursor: default;
}

.pixi-avatar:not(:disabled) { cursor: pointer; }
.pixi-avatar.turn { box-shadow: 0 0 0 .35cqh var(--gold), 0 0 3cqh rgb(201 162 74 / 60%); }

.pixi-avatar.targetable {
    box-shadow: 0 0 0 .4cqh #ff6b5a, 0 0 2.6cqh rgb(255 107 90 / 80%);
    animation: pixi-target 1.2s ease-in-out infinite;
}

.pixi-avatar.attacked { box-shadow: 0 0 0 .35cqh var(--attack), 0 0 2.6cqh rgb(224 84 60 / 70%); }

.pixi-avatar.attacked::before {
    content: "";
    position: absolute;
    inset: -1.2cqh;
    border: 2px dashed rgb(224 84 60 / 75%);
    border-radius: 50%;
    animation: pixi-spin 8s linear infinite;
    pointer-events: none;
}

.pixi-avatar-initial {
    font-size: calc(var(--av) * .42);
    font-weight: 800;
    text-shadow: 0 .2cqh .6cqh rgb(0 0 0 / 60%);
}

.pixi-life-orb {
    position: absolute;
    right: calc(var(--av) * -.14);
    bottom: calc(var(--av) * -.1);
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: calc(var(--av) * .56);
    height: calc(var(--av) * .56);
    padding: 0 .4cqh;
    border: .3cqh solid var(--gold);
    border-radius: 999px;
    background: #0f1215;
    color: var(--ink);
    font-size: calc(var(--av) * .27);
    font-variant-numeric: tabular-nums;
    font-weight: 800;
}

/* Spectators see each player's seat colour on their portrait, as on their board. */
.pixi-view-spectator .pixi-avatar { box-shadow: 0 0 0 .35cqh var(--seat-color, var(--gold-soft)), 0 0 2.4cqh color-mix(in srgb, var(--seat-color, transparent) 35%, transparent), 0 .8cqh 2cqh rgb(0 0 0 / 60%); }
.pixi-view-spectator .pixi-life-orb { border-color: var(--seat-color, var(--gold)); }

/* A life change flashes on the portrait's life orb. */
.pixi-life-orb.hit { color: #ff6b55; animation: pixi-orb-hit .7s ease-out; }
/* Life totals never shift width as they tick. */
.pixi-life-orb,
.pixi-sb-life,
.pixi-life-last { font-variant-numeric: tabular-nums; }
.pixi-life-orb.heal { color: #8fe39a; }

.pixi-orb-float {
    position: absolute;
    top: 105%;
    left: 50%;
    color: #ff6b55;
    font-size: .8em;
    font-style: normal;
    transform: translateX(-50%);
    animation: pixi-float-up 1.4s ease-out forwards;
    pointer-events: none;
}

.pixi-life-orb.heal .pixi-orb-float { color: #8fe39a; }

@keyframes pixi-orb-hit {
    30% { transform: scale(1.12); box-shadow: 0 0 8px #ff6b55; }
}

.pixi-player-identity {
    display: flex;
    flex-direction: column;
    gap: .5cqh;
    min-width: 0;
}

.pixi-plate {
    display: inline-flex;
    align-items: center;
    gap: 1cqh;
    width: max-content;
    max-width: 30cqw;
    padding: .35cqh 1.2cqh;
    border: 1px solid var(--line);
    border-radius: 2cqh;
    background: rgb(0 0 0 / 35%);
    font-size: max(12px, 1.8cqh);
    font-weight: 600;
}

.pixi-seat-compact .pixi-plate { font-size: max(11px, 1.5cqh); max-width: 14cqw; }

/* The country the host gives a player: its flag, before the name. */
.pixi-plate-flag {
    flex: none;
    width: auto;
    height: max(11px, 1.6cqh);
    border-radius: 1px;
}

.pixi-plate-name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-plate.turn {
    border-color: var(--gold);
    background: linear-gradient(90deg, rgb(201 162 74 / 28%), rgb(201 162 74 / 6%));
    box-shadow: 0 0 1.6cqh rgb(201 162 74 / 45%);
}
/* Watching: the player the game waits for. An outline moves nothing. */
.pixi-plate.thinking { outline: 2px solid #4aa8ff; outline-offset: 2px; }

.pixi-plate.prio {
    border-color: var(--prio);
    box-shadow: 0 0 1.6cqh rgb(74 168 255 / 55%);
    animation: pixi-pulse 1.6s ease-in-out infinite;
}

/* In a competition the rank and record take the place of the tags (the plate's
   glow says whose turn it is), and a long name gives way before the hand. */
.pixi-plate.ranked { max-width: 16cqw; }
.pixi-plate.ranked .pixi-tag { display: none; }
.pixi-plate.ranked .pixi-plate-name { flex: 0 1 auto; min-width: 0; }

.pixi-tag {
    padding: .1cqh .6cqh;
    border-radius: .6cqh;
    font-size: max(9px, 1.2cqh);
    font-weight: 700;
    letter-spacing: .06em;
    white-space: nowrap;
}

.pixi-tag-turn { background: var(--gold); color: #241a06; }
.pixi-tag-priority { background: var(--prio); color: #06223f; }

.pixi-standing {
    display: inline-flex;
    flex: none;
    align-items: baseline;
    gap: .7cqh;
    padding: .1cqh .9cqh;
    border: 1px solid var(--gold-soft);
    border-radius: .6cqh;
    background: rgb(0 0 0 / 45%);
    color: var(--ink);
    font-size: max(12px, 1.7cqh);
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    white-space: nowrap;
}

.pixi-standing b { color: var(--gold); font-weight: 900; }

.pixi-match-pips {
    display: inline-flex;
    gap: .5cqh;
}

.pixi-match-pips i {
    width: 1.3cqh;
    height: 1.3cqh;
    border: .2cqh solid var(--gold);
    border-radius: 50%;
}

.pixi-match-pips i.won { background: var(--gold); }

.pixi-commander-damages {
    display: flex;
    flex-wrap: wrap;
    gap: .5cqh;
    font-size: max(10px, 1.3cqh);
    font-weight: 700;
}

.pixi-commander-damage {
    padding: .1cqh .6cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
    background: rgb(0 0 0 / 35%);
}

.pixi-mana-pool {
    display: flex;
    align-items: center;
    gap: .5cqh;
    color: var(--muted);
    font-size: max(10px, 1.3cqh);
}

.pixi-mana-pool img {
    width: 2.4cqh;
    height: 2.4cqh;
    filter: drop-shadow(0 .2cqh .3cqh rgb(0 0 0 / 60%));
}

/* A passive opponent's counts, each with its two arrows. */
.pixi-seat-steppers { display: flex; flex-wrap: wrap; gap: .5cqh .8cqh; }
.pixi-seat-stepper { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: max(11px, 1.45cqh); white-space: nowrap; }
.pixi-seat-stepper b { min-width: 2ch; color: var(--ink); text-align: right; font-variant-numeric: tabular-nums; }
.pixi-seat-stepper button {
    min-width: max(24px, 2.4cqh);
    height: max(22px, 2.4cqh);
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: rgb(0 0 0 / 35%);
    color: inherit;
    font-size: max(11px, 1.4cqh);
    line-height: 1;
    cursor: pointer;
    touch-action: manipulation;
}
.pixi-seat-stepper button:hover:not(:disabled) { background: rgb(255 255 255 / 18%); }
.pixi-seat-stepper button:disabled { opacity: .35; cursor: default; }
/* The library has its arrows, but on a phone with several opponents: their window has them. */
.pixi-seat-passive .pixi-zone-chip[data-zone="library"] { display: none; }
.pixi-seat-note { margin: 0; color: #ffb4a8; font-size: max(11px, 1.45cqh); font-weight: 700; }
.pixi-seat-passive.pixi-seat-out .pixi-avatar { filter: grayscale(1) brightness(.6); }
.pixi-seat-passive.pixi-seat-out .pixi-plate-name { text-decoration: line-through; }

/* Three seats over the table: the notice leaves the middle one its name. */
.pixi-table-passive.pixi-table-multi .pixi-sandbox-bar { top: 34px; right: 14px; left: auto; max-width: min(260px, 20cqw); transform: none; }
.pixi-table-passive.pixi-table-multi .pixi-sandbox-notice { border-radius: 10px; }

/* A phone on its side: the opponents' seats take the row above the taller board, and the notice leaves it to them. */
@container (max-height: 520px) and (min-width: 701px) {
    .pixi-seat-passive .pixi-player-identity { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
    .pixi-seat-passive .pixi-seat-steppers { flex-wrap: nowrap; }
    .pixi-table-passive.pixi-table-multi .pixi-seat-steppers { display: none; }
    .pixi-table-passive.pixi-table-multi .pixi-zone-chip[data-zone="library"] { display: inline-flex; }
    /* One line for each seat: the library and the graveyard; their window has the hand. */
    .pixi-table-passive.pixi-table-multi .pixi-seat-passive .pixi-zone-chips { flex-wrap: nowrap; }
    .pixi-table-passive.pixi-table-multi .pixi-seat-passive .pixi-zone-chip:not([data-zone]) { display: none; }
    /* What killed it takes the place of its counts; its window has them all. */
    .pixi-table-passive.pixi-table-multi .pixi-seat-out .pixi-zone-chips,
    .pixi-table-passive.pixi-table-multi .pixi-seat-passive .pixi-commander-damages { display: none; }
    /* The notice, however long the host's is, wraps in the margin right of the board. */
    .pixi-table-passive .pixi-sandbox-bar,
    .pixi-table-passive.pixi-table-multi .pixi-sandbox-bar { top: 80px; right: 20px; left: auto; width: 98px; }
    .pixi-table-passive .pixi-sandbox-notice { border-radius: 10px; text-align: center; }
    .pixi-sandbox.pixi-table-passive .pixi-prompt { top: 48px; right: 26px; left: auto; transform: none; }
}

/* Symbol and number, with the two arrows beside them. */
.pixi-mana-counters {
    display: grid;
    grid-template-columns: repeat(3, max-content);
    gap: .5cqh .8cqh;
    width: max-content;
}

.pixi-mana-counter {
    display: grid;
    grid-template-columns: max(16px, 2.4cqh) 2ch max(20px, 2.4cqh);
    align-items: center;
    column-gap: .4cqh;
    font-size: max(12px, 1.7cqh);
    font-variant-numeric: tabular-nums;
}

.pixi-mana-counter img { grid-row: 1 / 3; width: 100%; filter: drop-shadow(0 .2cqh .3cqh rgb(0 0 0 / 60%)); }
.pixi-mana-counter b { grid-row: 1 / 3; text-align: center; }
.pixi-mana-counter.none img { opacity: .4; }
.pixi-mana-counter.none b { color: var(--muted); }

.pixi-mana-counter button {
    grid-column: 3;
    height: max(15px, 1.8cqh);
    padding: 0;
    border: 1px solid var(--line);
    background: rgb(0 0 0 / 35%);
    color: inherit;
    font-size: max(11px, 1.4cqh);
    line-height: 1;
    cursor: pointer;
    touch-action: manipulation;
}

.pixi-mana-counter .up { border-radius: 4px 4px 0 0; }
.pixi-mana-counter .down { border-top: 0; border-radius: 0 0 4px 4px; }
.pixi-mana-counter button:hover:not(:disabled) { background: rgb(255 255 255 / 18%); }
.pixi-mana-counter button:disabled { opacity: .35; cursor: default; }

.pixi-zone-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 1cqh;
    color: var(--muted);
    font-size: max(10px, 1.45cqh);
}

.pixi-seat-compact .pixi-zone-chips { gap: .6cqh; font-size: max(10px, 1.3cqh); }

.pixi-zone-chip {
    display: inline-flex;
    align-items: center;
    gap: .4cqh;
    padding: .15cqh .6cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
    background: rgb(0 0 0 / 35%);
    color: inherit;
    font-size: inherit;
}

.pixi-zone-chip b { color: var(--ink); }
.pixi-zone-chip.z { cursor: pointer; transition: border-color .12s, color .12s; }
.pixi-zone-chip.z:hover,
.pixi-zone-chip.z:focus-visible,
.pixi-zone-chip.open { border-color: var(--gold-soft); color: var(--ink); outline: none; }
.pixi-zone-chip.actionable { border-color: #59b3ff; box-shadow: 0 0 .8cqh rgb(89 179 255 / 45%); }

/* Zone lists, below an opponent's seat. */
.pixi-zone-lists {
    position: absolute;
    left: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: .6cqh;
    width: max-content;
    max-width: min(46cqw, 520px);
    pointer-events: auto;
}

.pixi-player-hud-opponent .pixi-zone-lists { top: calc(100% + .8cqh); align-items: flex-start; }

/* The zone viewer's operations on the whole pile (sandbox). */
.pixi-zone-ops {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .6cqh;
}

.pixi-zone-ops button,
.pixi-zone-ops input {
    padding: .35cqh 1cqh;
    border: 1px solid var(--line);
    border-radius: 1.4cqh;
    background: rgb(255 255 255 / 6%);
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.pixi-zone-ops input { cursor: text; }
.pixi-zone-ops button:disabled { opacity: .45; cursor: default; }


.pixi-hand-count {
    position: absolute;
    z-index: 3;
    padding: 0 .7cqh;
    border: 1px solid var(--line);
    border-radius: 1cqh;
    background: #0d0f12;
    color: var(--muted);
    font-size: max(10px, 1.3cqh);
    white-space: nowrap;
    pointer-events: none;
    transform: translateX(-50%);
}

/* The prompt pill between the two halves. */
.pixi-prompt {
    position: absolute;
    z-index: 5;
    top: 48.5%;
    left: 50%;
    max-width: 56cqw;
    overflow: hidden;
    padding: .6cqh 2cqh;
    border: 1px solid var(--line);
    border-radius: 2cqh;
    background: var(--panel);
    font-size: max(12px, 1.55cqh);
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
    transform: translate(-50%, -50%);
}

.pixi-prompt strong { font-weight: 500; }
.pixi-prompt-phase { color: var(--gold); font-weight: 700; }

.pixi-game-outcome {
    position: absolute;
    z-index: 30;
    top: 50%;
    left: 50%;
    display: grid;
    justify-items: center;
    gap: .6cqh;
    min-width: min(30rem, 80cqw);
    padding: 3cqh 4cqw;
    border: 1px solid var(--gold-soft);
    border-radius: 2cqh;
    background: rgb(12 14 18 / 92%);
    box-shadow: 0 3cqh 6cqh rgb(0 0 0 / 70%), 0 0 4cqh rgb(201 162 74 / 25%);
    text-align: center;
    transform: translate(-50%, -50%);
}

.pixi-game-outcome span { color: var(--gold); font-size: max(11px, 1.4cqh); font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
.pixi-game-outcome strong { font-size: max(22px, 4cqh); }
.pixi-game-outcome small { color: var(--muted); font-size: max(12px, 1.5cqh); }

/* Right drawer: stack and log, collapsible to its tab. */
.pixi-drawer {
    position: absolute;
    z-index: 6;
    top: 12cqh;
    right: 0;
    display: flex;
    width: min(22cqw, 340px);
    max-height: 62cqh;
    border: 1px solid var(--line);
    border-right: 0;
    border-radius: 1.2cqh 0 0 1.2cqh;
    background: var(--panel);
    transition: transform .2s;
}

.pixi-drawer.closed { transform: translateX(calc(100% - 3.2cqh)); }

.pixi-drawer-tab {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: .6cqh;
    width: 3.2cqh;
    padding: 1cqh 0;
    border: 0;
    border-right: 1px solid var(--line);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    font-size: max(10px, 1.3cqh);
    writing-mode: vertical-rl;
}

.pixi-drawer-tab:hover { color: var(--ink); }

.pixi-drawer-tab b {
    padding: .3cqh 0;
    border-radius: 1cqh;
    background: var(--gold);
    color: #241a06;
    writing-mode: horizontal-tb;
    min-width: 1.8cqh;
    text-align: center;
}

.pixi-drawer-inner {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: .6cqh;
    min-width: 0;
    padding: 1.2cqh 1cqw;
    overflow: auto;
}

.pixi-panel-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: .6cqh;
    margin: .2cqh 0 .4cqh;
}

.pixi-panel-title strong {
    color: var(--gold);
    font-size: max(10px, 1.4cqh);
    font-weight: 800;
    letter-spacing: .08em;
    text-transform: uppercase;
}

.pixi-panel-title span { color: var(--muted); font-size: max(10px, 1.25cqh); }
.pixi-stack-empty { margin: 0; color: var(--muted); font-size: max(11px, 1.35cqh); }

.pixi-stack-card-fan {
    display: flex;
    flex-direction: column;
    gap: .6cqh;
}

.pixi-stack-item {
    display: flex;
    align-items: center;
    gap: 1cqh;
    padding: .6cqh;
    border: 1px solid transparent;
    border-radius: .8cqh;
    background: rgb(255 255 255 / 4%);
    color: var(--ink);
    cursor: pointer;
    text-align: left;
}

.pixi-stack-item:hover { border-color: var(--gold-soft); }
.pixi-stack-item.top { background: rgb(201 162 74 / 10%); }
.pixi-stack-item.targetable { border-color: #ff6b5a; box-shadow: 0 0 1.2cqh rgb(255 107 90 / 50%); }
/* Its controller's colour down the left edge, and its name with a dot of that colour. */
.pixi-stack-item.controlled { border-left: .5cqh solid var(--stack-controller); }

.pixi-stack-owner {
    display: flex;
    align-items: center;
    gap: .5em;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    color: var(--ink);
    font-size: .88em;
    font-weight: 600;
}

.pixi-stack-text .pixi-stack-owner { color: var(--ink); }

.pixi-stack-owner i {
    flex: none;
    width: 1.15em;
    height: 1.15em;
    border-radius: 50%;
    background: var(--stack-controller) center / cover no-repeat;
    box-shadow: 0 0 0 .18em var(--stack-controller);
}

.pixi-stack-art {
    flex: none;
    width: 4.2cqh;
    aspect-ratio: 63 / 88;
    border-radius: .4cqh;
    object-fit: cover;
    box-shadow: 0 .4cqh 1cqh rgb(0 0 0 / 55%);
}

.pixi-stack-text {
    display: grid;
    min-width: 0;
    font-size: max(11px, 1.4cqh);
}

.pixi-stack-text strong,
.pixi-stack-text span,
.pixi-stack-text small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-stack-text span,
.pixi-stack-text small { color: var(--muted); font-size: .88em; }

.pixi-game-log ol {
    display: flex;
    flex-direction: column;
    gap: .5cqh;
    max-height: 24cqh;
    margin: 0;
    padding: 0;
    overflow: auto;
    color: var(--muted);
    font-size: max(11px, 1.35cqh);
    list-style: none;
}

.pixi-game-log li span { margin-right: .4cqh; color: var(--gold-soft); font-weight: 700; }
.pixi-decision-host:empty { display: none; }

/* Host-rendered choices in the action column, above its buttons. */
.pixi-actions .pixi-decision-host {
    display: grid;
    justify-items: end;
    gap: .8cqh;
    width: min(26rem, 34cqw);
    max-height: 46cqh;
    overflow-y: auto;
}

.pixi-actions-secondary button.armed { border-color: var(--gold); color: var(--gold); }

/* Large hover preview of any card, left of the drawer. */
.pixi-card-preview {
    position: absolute;
    z-index: 50;
    top: 12cqh;
    right: 2cqw;
    width: min(32cqh, 24cqw);
    /* Opaque: nothing under it (the stack list) shows through while it loads. */
    border-radius: 4.75% / 3.4%;
    background: #11151b;
    pointer-events: none;
    animation: pixi-fade-in .12s ease-out;
}

.pixi-drawer-open .pixi-card-preview { right: calc(min(22cqw, 340px) + 1.5cqw); }
/* Out of the way of the cards to choose (PixiPreviewSpot.mjs has the same numbers). */
.pixi-card-preview-raised,
.pixi-card-preview-left { top: 1cqh; }
.pixi-card-preview.pixi-card-preview-left { right: auto; left: 2cqw; }

/* The stack on the table: the top object at preview size, the rest below. */
.pixi-stack-showcase {
    position: absolute;
    z-index: 7;
    top: 13cqh;
    right: 2cqw;
    display: grid;
    justify-items: center;
    gap: 1cqh;
    width: min(26cqh, 18cqw);
    animation: pixi-fade-in .15s ease-out;
}

.pixi-drawer-open .pixi-stack-showcase { right: calc(min(22cqw, 340px) + 1.5cqw); }
/* Three opponent lanes leave less room: still hand-card size or more. */
.pixi-table-multi .pixi-stack-showcase { width: min(20cqh, 13cqw); }

.pixi-stack-showcase button {
    position: relative;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
}

.pixi-stack-showcase img,
.pixi-stack-showcase .pixi-card-art {
    display: block;
    width: 100%;
    aspect-ratio: 63 / 88;
    border-radius: 4.75% / 3.4%;
    object-fit: cover;
}

.pixi-stack-showcase-top { width: 100%; }

.pixi-stack-showcase-top .pixi-card-art { box-shadow: 0 1.6cqh 4cqh rgb(0 0 0 / 75%); }
.pixi-stack-showcase-top.resolving .pixi-card-art { box-shadow: 0 0 0 .3cqh var(--gold), 0 1.6cqh 4cqh rgb(0 0 0 / 75%); }
/* The controller's colour rings each card of the stack, outside the gold of the one resolving. */
.pixi-stack-showcase button.controlled .pixi-card-art { outline: .35cqh solid var(--stack-controller); outline-offset: .35cqh; }

.pixi-stack-showcase-top.targetable .pixi-card-art,
.pixi-stack-showcase-below button.targetable .pixi-card-art {
    box-shadow: 0 0 0 .35cqh #ff6b5a, 0 0 2cqh rgb(255 107 90 / 60%);
}

.pixi-stack-showcase-top .pixi-stack-count {
    position: absolute;
    top: 1cqh;
    right: 1cqh;
    background: var(--panel);
}

.pixi-stack-showcase-caption {
    display: grid;
    margin-top: .8cqh;
    padding: .5cqh 1cqh;
    border: 1px solid var(--line);
    border-radius: 1cqh;
    background: var(--panel);
    color: var(--ink);
    font-size: max(11px, 1.4cqh);
    text-align: center;
}

.pixi-stack-showcase-caption strong,
.pixi-stack-showcase-caption small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-stack-showcase-caption small { color: var(--muted); font-size: .88em; }

.pixi-stack-showcase-below {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: .6cqh;
}

.pixi-stack-showcase-below button { width: 6.4cqh; }
.pixi-stack-showcase-below .pixi-card-art { box-shadow: 0 .4cqh 1cqh rgb(0 0 0 / 60%); }
.pixi-stack-showcase-below button:hover .pixi-card-art { box-shadow: 0 0 0 .25cqh var(--gold-soft); }
.pixi-stack-showcase-more { color: var(--muted); font-size: max(11px, 1.4cqh); font-weight: 700; }

.pixi-card-preview-note {
    display: flex;
    align-items: center;
    gap: .6em;
    margin: 1cqh 0 0;
    padding: .6cqh .8cqh;
    border: 1px solid rgb(165 180 252 / 45%);
    border-radius: .8cqh;
    background: rgb(16 24 40 / 92%);
    color: #e0e7ff;
    font-size: clamp(10px, 1.6cqh, 14px);
    line-height: 1.25;
}

.pixi-card-preview-note span {
    flex: none;
    color: #c7d2fe;
    font-style: italic;
    font-weight: 800;
}

.pixi-card-preview img {
    display: block;
    width: 100%;
    aspect-ratio: 63 / 88;
    border-radius: 4.75% / 3.4%;
    box-shadow: 0 2cqh 5cqh rgb(0 0 0 / 80%);
    object-fit: cover;
}

/* Bottom right: the big contextual button, with small toggles above it. */
.pixi-actions {
    position: absolute;
    z-index: 8;
    right: 2cqw;
    bottom: 4cqh;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1.2cqh;
    max-width: 34cqw;
    /* The space between its controls belongs to the cards under it (the end of a full hand). */
    pointer-events: none;
}

/* What it shows takes the clicks: its buttons, and the boxes with a background of their own. */
.pixi-actions.pixi-spectator-controls,
.pixi-actions > button,
.pixi-actions-secondary button,
.pixi-extension-controls,
.pixi-settings,
.pixi-settings-menu,
.pixi-sandbox-prompt,
.pixi-decision-host > :deep(*) { pointer-events: auto; }

.pixi-extension-controls:empty { display: none; }
.pixi-extension-controls.settings-closed > :deep(.pixi-in-settings),
.pixi-extension-controls.settings-closed:not(:has(> :not(.pixi-in-settings))) { display: none !important; }

.pixi-extension-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: .8cqh;
    padding: .6cqh 1cqh;
    border: 1px solid var(--line);
    border-radius: 1.2cqh;
    background: var(--panel);
    color: var(--ink);
    font-size: max(11px, 1.35cqh);
}

.pixi-actions-secondary {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: .8cqh;
}

.pixi-attack-choice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    padding: .7cqh .7cqh .7cqh 1.6cqh;
    border: 1px solid var(--line);
    border-radius: 2.6cqh;
    background: #11151b;
    gap: .8cqh;
}

.pixi-attack-choice .pixi-attack-defender { border-color: #ff6b5a; }

.pixi-actions-secondary button,
.pixi-settings-menu button {
    padding: .9cqh 1.6cqh;
    border: 1px solid var(--line);
    border-radius: 2.2cqh;
    background: var(--panel);
    color: var(--ink);
    cursor: pointer;
    font-size: max(11px, 1.5cqh);
    white-space: nowrap;
}

.pixi-actions-secondary button:hover:not(:disabled),
.pixi-settings-menu button:hover { border-color: var(--gold-soft); }
.pixi-actions-secondary button.danger { border-color: var(--attack); color: #ffb3a8; }
.pixi-actions-secondary button:disabled { cursor: not-allowed; opacity: .45; }

/* The dock's ⚙ (sandbox, spectator, replay): its menu opens above it. */
.pixi-settings {
    position: relative;
    display: flex;
    pointer-events: auto;
}

.pixi-spectator-controls .pixi-settings { order: 5; }

.pixi-settings-dock-toggle {
    min-width: max(30px, 4cqh);
    min-height: max(30px, 4cqh);
    padding: 0 1.1cqh;
    border: 1px solid var(--line);
    border-radius: 2.2cqh;
    background: var(--panel, rgb(12 14 18 / 92%));
    color: var(--ink);
    cursor: pointer;
    font: inherit;
    font-size: max(13px, 1.6cqh);
}

.pixi-settings-dock-toggle:hover,
.pixi-settings-dock-toggle[aria-expanded='true'] { border-color: var(--gold-soft); }

.pixi-settings-popover {
    position: absolute;
    z-index: 40;
    right: 0;
    bottom: calc(100% + 1cqh);
    pointer-events: auto;
}

.pixi-settings-menu {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: .6cqh;
    padding: .8cqh;
    /* Never taller than the table: past that, it scrolls. */
    max-height: calc(100cqh - 12rem);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--line);
    border-radius: 1.2cqh;
    background: rgb(12 14 18 / 95%);
}

.pixi-settings-menu .pixi-auto-pass.active { border-color: var(--gold-soft); color: #f1d78d; }

.pixi-control-primary {
    min-width: 12rem;
    padding: 1.6cqh 3.2cqh;
    border: 0;
    border-radius: 4cqh;
    background: linear-gradient(#e7c66e, #b8892f);
    box-shadow: 0 .8cqh 2cqh rgb(0 0 0 / 55%), inset 0 .2cqh 0 rgb(255 255 255 / 40%);
    color: #2a1d05;
    cursor: pointer;
    font-size: max(14px, 2cqh);
    font-weight: 800;
}

.pixi-control-primary:hover:not(:disabled) { filter: brightness(1.08); }
.pixi-control-primary:disabled { cursor: not-allowed; filter: grayscale(.7) brightness(.7); }
.pixi-control-placeholder { visibility: hidden; }

.pixi-replay-label {
    padding: .5cqh 1.2cqh;
    border: 1px solid var(--line);
    border-radius: 1.6cqh;
    background: var(--panel);
    color: var(--muted);
    font-size: max(11px, 1.35cqh);
}

/* Graveyard / exile viewer. */
.pixi-zone-viewer {
    position: absolute;
    z-index: 40;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(5 7 9 / 62%);
    backdrop-filter: blur(2px);
}

.pixi-sandbox-bar {
    position: absolute;
    z-index: 30;
    top: 8px;
    left: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    max-width: min(96%, 980px);
    transform: translateX(-50%);
    pointer-events: none;
}

.pixi-sandbox-notice {
    margin: 0;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgb(120 20 30 / 85%);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    text-align: center;
}

.pixi-sandbox-prompt {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    max-width: min(520px, 92cqw);
    margin-bottom: 8px;
    padding: 8px;
    border: 1px solid var(--gold-soft);
    border-radius: 8px;
    background: var(--panel);
}

.pixi-sandbox-prompt p { flex-basis: 100%; margin: 0; font-weight: 700; text-align: right; }
.pixi-sandbox-prompt p.pixi-sandbox-text { font-weight: 400; }
.pixi-sandbox-prompt p.pixi-sandbox-detail { max-height: 8em; overflow-y: auto; font-weight: 400; font-size: 12px; opacity: 0.8; white-space: pre-line; }
.pixi-sandbox-prompt button:disabled { opacity: 0.5; cursor: default; }
/* In the viewer: under its header, on the left, so Stop is never under the veil. */
.pixi-zone-inspector > .pixi-zone-pick { justify-content: flex-start; margin: 0 0 1cqh; }
.pixi-zone-inspector > .pixi-zone-pick p { flex-basis: auto; text-align: left; }
.pixi-zone-inspector > .pixi-zone-pick p.pixi-sandbox-text { flex-basis: 100%; }

.pixi-zone-sort { display: flex; flex-wrap: wrap; gap: 1.6cqh; padding: .6cqh; overflow: auto; }
.pixi-zone-sort figure { display: grid; gap: 6px; align-content: start; width: max(120px, 24cqh); margin: 0; }
.pixi-zone-sort img { width: 100%; aspect-ratio: 63 / 88; border-radius: .55cqh; object-fit: cover; }
.pixi-zone-sort figcaption { overflow: hidden; font-size: max(11px, 1.4cqh); text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.pixi-zone-sort button {
    min-height: 40px;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
}
.pixi-zone-sort button:hover,
.pixi-zone-sort button:focus-visible { border-color: #e0b85c; }
/* A phone on its side: smaller cards, so the buttons stay on screen. */
@container (max-height: 520px) {
    .pixi-zone-sort figure { width: 84px; }
}

.pixi-sandbox-prompt button,
.pixi-sandbox-destinations button {
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #12161b;
    color: #f4f1ea;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
}

.pixi-sandbox-destinations { display: flex; flex-wrap: wrap; gap: 4px; }
.pixi-sandbox-destinations button.on { border-color: #f4f1ea; background: #f4f1ea; color: #12161b; }

.pixi-zone-inspector-grid > button.chosen img { box-shadow: 0 0 0 4px #4ade80, 0 0 1.6cqh rgb(74 222 128 / 55%); }
.pixi-zone-inspector-grid > button.pickable img { box-shadow: 0 0 0 3px #e0b85c, 0 0 1.6cqh rgb(224 184 92 / 55%); }

.pixi-sandbox-prompt button.suggested {
    border-color: #e0b85c;
    box-shadow: inset 0 0 0 1px rgb(224 184 92 / 45%);
    color: #f6dfa6;
}

/* No room for this one: its chip still opens it. */
.pixi-zone-strip-nowhere { display: none; }

/* Dragging a card: each zone where it is, the other piles over the seat, the free area around them. */
.pixi-sandbox-dragging .pixi-zone-viewer { opacity: 0; }
.pixi-sandbox .pixi-stack-showcase button { touch-action: none; }
/* A phone on its side is shorter than a match table's minimum: the hand must stay on screen. */
.pixi-sandbox.pixi-game-prototype { min-height: 0; }
.pixi-sandbox { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.pixi-sandbox .pixi-zone-inspector-grid > button { touch-action: pan-y; }
.pixi-sandbox-drops {
    position: absolute;
    z-index: 60;
    inset: 0;
    background: rgb(8 10 13 / 20%);
    pointer-events: none;
}
.pixi-sandbox-piles {
    position: absolute;
    bottom: 8px;
    left: 8px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(84px, 1fr));
    grid-auto-rows: 1fr;
    gap: 4px;
}
.pixi-sandbox-drop {
    position: absolute;
    box-sizing: border-box;
    display: grid;
    place-content: center;
    border: 2px dashed rgb(244 241 234 / 45%);
    border-radius: 10px;
    background: rgb(16 19 24 / 82%);
    color: #f4f1ea;
    font-size: 13px;
    font-weight: 700;
    text-align: center;
}
.pixi-sandbox-piles .pixi-sandbox-drop { position: static; line-height: 1.1; background: #101318; }
.pixi-sandbox-drop[data-drop="battlefield"] { background: rgb(16 19 24 / 30%); }
.pixi-sandbox-drop[data-drop="hand"] { background: rgb(16 19 24 / 55%); }
.pixi-sandbox-drop.shut { visibility: hidden; }
.pixi-sandbox-drop.over { border-color: #e0b85c; border-style: solid; background: rgb(224 184 92 / 34%); }
.pixi-sandbox-drop-target { position: absolute; border: 2px solid #59b3ff; border-radius: 6px; }
.pixi-sandbox-drop-target.over { border-color: #e0b85c; background: rgb(224 184 92 / 34%); }
.pixi-sandbox-ghost { position: absolute; top: 0; left: 0; margin: 0; opacity: .9; }
.pixi-sandbox-ghost.aside::after {
    content: attr(data-label);
    position: absolute;
    top: 100%;
    left: 50%;
    padding: 2px 8px;
    border-radius: 999px;
    background: #12161b;
    color: #f4f1ea;
    font-size: 12px;
    white-space: nowrap;
    transform: translate(-50%, 4px);
}
.pixi-sandbox-ghost img { display: block; width: 100%; border-radius: 5%; box-shadow: 0 8px 20px rgb(0 0 0 / 60%); }
.pixi-sandbox-ghost figcaption { padding: 8px; border-radius: 6px; background: #12161b; color: #f4f1ea; font-size: 12px; }

/* A phone on its side: the notice leaves the middle to the turn, and what a thumb taps is bigger. */
@container (max-height: 520px) {
    .pixi-sandbox-bar { top: 4px; left: 8px; transform: none; }
    .pixi-sandbox-notice { padding: 2px 8px; font-size: 10px; }
    .pixi-sandbox .pixi-actions-secondary { gap: 5px; }
    .pixi-sandbox .pixi-actions-secondary button { min-height: 34px; padding: 4px 10px; font-size: 12px; }
    .pixi-sandbox .pixi-control-primary { min-width: 9rem; min-height: 40px; }
    .pixi-sandbox .pixi-zone-chips { gap: 4px; }
    .pixi-sandbox .pixi-zone-chips .pixi-zone-chip { min-height: 24px; padding: 0 6px; }
    .pixi-sandbox .pixi-plate { padding-block: 0; }
    .pixi-sandbox .pixi-prompt { top: 16px; }
    .pixi-sandbox .pixi-actions { bottom: 8px; gap: 6px; max-width: 42cqw; }
}

/* The layout places the seat's top inline: without it the box is as tall as what it holds,
   so nothing placed around the seat covers its name, its mana or its chips. */
@container (min-width: 701px) {
    .pixi-sandbox .pixi-player-hud-local { top: auto !important; }
}

/* A phone on its side, or a window about as tall as wide: the hand takes the bottom middle, so the
   seat stays in the margin left of the battlefield, its portrait and name in the corner, its chips
   on their own lines above. */
@container ((min-width: 701px) and (max-height: 520px)) or ((min-width: 701px) and (max-aspect-ratio: 3/2)) {
    .pixi-sandbox .pixi-player-hud-local { --av: min(9.5cqh, 5cqw); flex-wrap: wrap-reverse; gap: 4px; width: 12.4cqw; }
    .pixi-sandbox .pixi-player-hud-local .pixi-player-identity { display: contents; }
    .pixi-sandbox .pixi-player-hud-local .pixi-plate { flex: 1 1 0; width: auto; min-width: 0; }
    .pixi-sandbox .pixi-player-hud-local .pixi-mana-pool { flex: 0 0 100%; flex-wrap: wrap; }
    /* Two rows of three; each arrow as wide as its counter, over and under it. */
    .pixi-sandbox .pixi-mana-counters { flex: 0 0 100%; grid-template-columns: repeat(3, 1fr); gap: 4px; }
    .pixi-sandbox .pixi-mana-counter { grid-template-columns: 1fr 1fr; column-gap: 1px; font-size: 12px; }
    .pixi-sandbox .pixi-mana-counter img { grid-row: 2; width: 14px; justify-self: end; }
    .pixi-sandbox .pixi-mana-counter b { grid-row: 2; }
    .pixi-sandbox .pixi-mana-counter button { grid-column: 1 / -1; height: 24px; font-size: 14px; }
    .pixi-sandbox .pixi-mana-counter .down { grid-row: 3; border-top: 1px solid var(--line); }
    .pixi-sandbox .pixi-player-hud-local .pixi-zone-chips { flex: 0 0 100%; }
}

/* A narrow sandbox table (a phone): the notice on one line, and the seat
   under it with its piles in view, since a playtest moves cards to the
   graveyard and exile all the time. */
@container (max-width: 700px) {
    /* Narrow: with the stack drawer open, its list (controllers named) stands for the
       large card, which would cover it. */
    .pixi-drawer-open .pixi-stack-showcase { display: none; }

    .pixi-sandbox-bar {
        top: 6px;
        right: 8px;
        left: 8px;
        max-width: none;
        transform: none;
    }

    .pixi-sandbox-notice {
        overflow: hidden;
        max-width: 100%;
        padding: 3px 8px;
        font-size: 11px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    /* One seat and no opponent: the seat moves up under the notice, clear of the hand. */
    /* (The layout places the seat inline: these win over it here only.) */
    .pixi-sandbox .pixi-player-hud-local { top: 40px !important; bottom: auto !important; }
    .pixi-sandbox .pixi-player-hud-local .pixi-zone-chips { display: flex; flex-wrap: wrap; }
    .pixi-sandbox .pixi-counter-inspector { top: calc(40px + 12cqh); }
}

.pixi-zone-inspector {
    display: flex;
    flex-direction: column;
    gap: 1.4cqh;
    width: min(78cqw, 1100px);
    max-height: 78cqh;
    padding: 2cqh 2.2cqw;
    border: 1px solid var(--line);
    border-radius: 1.6cqh;
    background: #12161b;
    box-shadow: 0 3cqh 6cqh rgb(0 0 0 / 70%);
    outline: none;
}

/* A pile face down: only what can be done with it, in a small window. */
.pixi-zone-inspector.pixi-zone-closed { width: auto; max-width: min(78cqw, 720px); }
.pixi-zone-closed .pixi-zone-ops button { min-height: 34px; }

.pixi-zone-inspector > header {
    display: flex;
    align-items: center;
    gap: 1.2cqw;
}

.pixi-zone-inspector h3 { margin: 0; font-size: max(15px, 2.2cqh); font-weight: 700; }
.pixi-zone-count { color: var(--muted); font-size: max(12px, 1.6cqh); }

.pixi-zone-close {
    margin-left: auto;
    padding: .5cqh 1.2cqh;
    border: 1px solid var(--line);
    border-radius: 1.4cqh;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
    font-size: max(12px, 1.5cqh);
}

.pixi-zone-filters input[type="search"] {
    flex: 1 1 9em;
    min-width: 7em;
    max-width: 18em;
    min-height: 28px;
    padding: 2px 9px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #14181d;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
}

/* What a finger taps in the viewer. */
@media (pointer: coarse) {
    .pixi-zone-ops button,
    .pixi-zone-ops input,
    .pixi-zone-filters input[type="search"] { min-height: 34px; padding-inline: 12px; }
}

.pixi-zone-inspector-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15cqh, 1fr));
    gap: 1.4cqh;
    padding: .6cqh;
    overflow: auto;
}

.pixi-zone-inspector-grid > button {
    position: relative;
    display: grid;
    gap: .4cqh;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
    text-align: center;
    transition: transform .12s, opacity .12s;
}

.pixi-zone-inspector-grid > button:hover { transform: translateY(-.6cqh); }
.pixi-zone-inspector-grid > button.out { opacity: .25; }

.pixi-zone-inspector-grid img {
    width: 100%;
    aspect-ratio: 63 / 88;
    border-radius: .55cqh;
    box-shadow: 0 .6cqh 1.4cqh rgb(0 0 0 / 55%), 0 0 0 1px rgb(0 0 0 / 60%);
    object-fit: cover;
}

.pixi-zone-inspector-grid > button.actionable img { box-shadow: 0 0 0 2px #59b3ff, 0 .6cqh 1.4cqh rgb(0 0 0 / 55%); }
.pixi-zone-inspector-grid > button.targetable img { box-shadow: 0 0 0 3px #ff6b5a, 0 0 1.6cqh rgb(255 107 90 / 60%); }
.pixi-zone-inspector-grid > button.linked img { box-shadow: 0 0 0 2px #0e7490; }
.pixi-zone-inspector-grid span { overflow: hidden; font-size: max(10px, 1.3cqh); text-overflow: ellipsis; white-space: nowrap; }
.pixi-zone-inspector-grid small { color: #5fc9dc; font-size: max(10px, 1.2cqh); font-weight: 800; }
.pixi-zone-top {
    position: absolute;
    top: .4cqh;
    left: .4cqh;
    min-width: 1.6em;
    padding: .1em .3em;
    border-radius: 1em;
    background: #c9a24a;
    color: #241a06;
    font-size: max(11px, 1.4cqh);
    text-align: center;
}
.pixi-zone-empty { grid-column: 1 / -1; padding: 3cqh 0; color: var(--muted); text-align: center; }
.pixi-zone-hint { margin: 0; color: #6e6a62; font-size: max(10px, 1.3cqh); }

/* A phone on its side: the viewer takes the whole table, its controls one line
   each (they scroll sideways), and the cards the rest. */
@container (max-height: 520px) {
    .pixi-zone-inspector { gap: 5px; width: 97cqw; max-height: 97cqh; box-sizing: border-box; padding: 6px 10px; }
    .pixi-zone-ops { flex: none; flex-wrap: nowrap; overflow-x: auto; }
    .pixi-zone-ops > * { flex: none; white-space: nowrap; }
    /* Without cards there is room for every button. */
    .pixi-zone-closed .pixi-zone-ops { flex-wrap: wrap; overflow: visible; }
    .pixi-zone-inspector-grid { grid-template-columns: repeat(auto-fill, minmax(74px, 1fr)); gap: 6px; }
    .pixi-zone-hint { display: none; }
}

/* Typed counters, readable with a keyboard or a touch. */
.pixi-counter-inspector {
    position: absolute;
    z-index: 6;
    top: 4cqh;
    right: 1cqw;
    max-width: min(18rem, 30cqw);
    border: 1px solid var(--line);
    border-radius: 1cqh;
    background: var(--panel);
    color: var(--ink);
    font-size: max(11px, 1.3cqh);
}

.pixi-drawer-open .pixi-counter-inspector { top: 76cqh; }
/* Above the playtest's dock (two rows) and the effects it offers; it opens upwards. */
.pixi-sandbox.pixi-drawer-open .pixi-counter-inspector { top: auto; bottom: 31cqh; }
.pixi-counter-inspector summary { padding: .55rem .8rem; cursor: pointer; }
.pixi-counter-inspector summary:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.pixi-counter-list { max-height: min(45cqh, 22rem); overflow-y: auto; padding: 0 .8rem .65rem; }
.pixi-counter-list section + section { padding-top: .55rem; border-top: 1px solid var(--line); }
.pixi-counter-list strong,
.pixi-counter-list small { display: block; overflow-wrap: anywhere; }
.pixi-counter-list small { color: var(--muted); }
.pixi-counter-list dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .2rem .75rem; }
.pixi-counter-list dt { overflow-wrap: anywhere; }
.pixi-counter-list dd { margin: 0; font-variant-numeric: tabular-nums; }

/* "×N" on a stack row that groups identical objects. */
.pixi-stack-count {
    align-self: flex-start;
    padding: 0 .5em;
    border: 1px solid var(--gold);
    border-radius: 999px;
    color: var(--gold);
    font-size: max(10px, 1.2cqh);
    font-style: normal;
    font-weight: 900;
}

.pixi-mobile-player-navigator { display: none; }

@keyframes pixi-pulse { 50% { box-shadow: 0 0 .6cqh rgb(74 168 255 / 25%); } }
@keyframes pixi-spin { to { transform: rotate(360deg); } }
@keyframes pixi-target { 50% { box-shadow: 0 0 0 .4cqh #ff6b5a, 0 0 .8cqh rgb(255 107 90 / 40%); } }
@keyframes pixi-fade-in { from { opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
    .pixi-plate.prio,
    .pixi-avatar.attacked::before,
    .pixi-avatar.targetable { animation: none; }
    .pixi-drawer { transition: none; }
}

/* Phones: one opponent at a time, smaller seats, the drawer as a tab. */
@media (max-width: 700px) {
    .pixi-game-corner { display: none; }
    .pixi-plate { max-width: 44cqw; }
    /* My piles are elsewhere on a phone, and the hand covers their row: the storm count alone sits over the portrait. */
    .pixi-game-prototype:not(.pixi-sandbox) .pixi-player-hud-local .pixi-zone-chips:not(:has(.pixi-seat-counter)),
    .pixi-game-prototype:not(.pixi-sandbox) .pixi-player-hud-local .pixi-zone-chip:not(.pixi-seat-counter) { display: none; }
    .pixi-game-prototype:not(.pixi-sandbox) .pixi-player-hud-local .pixi-zone-chips { position: absolute; bottom: calc(100% + .4cqh); left: 0; }
    /* This box lies over the hand: only what is pressed in it takes a tap, the cards under it get the rest. */
    .pixi-game-prototype:not(.pixi-sandbox) .pixi-player-hud-local { pointer-events: none; }
    .pixi-game-prototype:not(.pixi-sandbox) .pixi-player-hud-local :is(button, a, input, [role="button"]) { pointer-events: auto; }
    .pixi-actions { right: 2cqw; bottom: 2cqh; max-width: 60cqw; }
    .pixi-control-primary { min-width: 0; padding: 1.2cqh 2.4cqh; }
    .pixi-drawer { width: min(70cqw, 300px); }
    .pixi-card-preview { width: 40cqw; right: 2cqw !important; }

    .pixi-mobile-player-navigator {
        position: absolute;
        z-index: 7;
        top: 46cqh;
        left: 50%;
        display: flex;
        align-items: center;
        gap: .4rem;
        transform: translate(-50%, -50%);
    }

    .pixi-mobile-player-navigator > button,
    .pixi-mobile-player-summaries button {
        min-height: 2.25rem;
        border: 1px solid var(--line);
        border-radius: 1rem;
        background: var(--panel);
        color: var(--ink);
    }

    .pixi-mobile-player-summaries { display: flex; gap: .3rem; }
    .pixi-mobile-player-summaries button { display: grid; padding: .2rem .6rem; font-size: .62rem; }
    .pixi-game-mobile-focus .pixi-prompt { top: 52cqh; }
}
/* ---- Spectator view (docs/design/spectator-mockup.html) ---------------- */
.pixi-view-spectator .pixi-game-canvas {
    transition: transform .8s cubic-bezier(.2, .8, .2, 1);
}
.pixi-directed .pixi-game-canvas {
    transition: transform .8s cubic-bezier(.2, .8, .2, 1), clip-path .8s cubic-bezier(.2, .8, .2, 1);
}

/* Camera emphasis: lean gently toward the side that acts. */
.pixi-game-canvas.pixi-camera-a {
    transform: scale(1.035);
    transform-origin: 50% 78%;
}

.pixi-game-canvas.pixi-camera-b {
    transform: scale(1.035);
    transform-origin: 50% 22%;
}

.pixi-scoreboard {
    position: absolute;
    z-index: 20;
    display: grid;
    grid-template-columns: var(--sb-side) var(--sb-mid) var(--sb-side);
    filter: drop-shadow(0 1cqh 2cqh rgb(0 0 0 / 60%));
    transition: top .6s;
}

.pixi-sb-side {
    display: flex;
    align-items: center;
    gap: 1cqw;
    min-width: 0;
    padding: 0 var(--sb-pad);
    border: 1px solid var(--line);
    background: var(--panel);
}

.pixi-sb-a {
    grid-row: 1;
    grid-column: 1;
    border-right: 0;
    border-radius: 1.4cqh 0 0 1.4cqh;
}

.pixi-sb-b {
    grid-row: 1;
    grid-column: 3;
    flex-direction: row-reverse;
    border-left: 0;
    border-radius: 0 1.4cqh 1.4cqh 0;
    text-align: right;
}

.pixi-sb-a.active { box-shadow: inset .4cqh 0 0 var(--seat-a); }
.pixi-sb-b.active { box-shadow: inset -.4cqh 0 0 var(--seat-b); }

.pixi-sb-portrait {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sb-portrait);
    height: var(--sb-portrait);
    border-radius: 50%;
    background: #1b2027 center / cover;
    font-weight: 800;
}

.pixi-sb-a .pixi-sb-portrait { box-shadow: 0 0 0 .3cqh var(--seat-a); }
.pixi-sb-b .pixi-sb-portrait { box-shadow: 0 0 0 .3cqh var(--seat-b); }

.pixi-sb-who {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: .4cqh;
    min-width: 0;
}

.pixi-sb-name {
    display: flex;
    align-items: center;
    gap: .8cqh;
    overflow: hidden;
    font-size: max(12px, 1.9cqh);
    font-weight: 800;
    letter-spacing: .02em;
    white-space: nowrap;
}

.pixi-sb-b .pixi-sb-name,
.pixi-sb-b .pixi-sb-sub { flex-direction: row-reverse; }

.pixi-sb-zone {
    flex: none;
    border: 1px solid var(--line);
    border-radius: .8cqh;
    padding: 0 .7cqh;
    background: rgb(255 255 255 / 5%);
    color: var(--muted);
    font-size: inherit;
    cursor: pointer;
}

.pixi-sb-zone b { color: var(--ink); }
.pixi-sb-zone:hover,
.pixi-sb-zone.open { border-color: var(--gold-soft); color: var(--gold); }

.pixi-sb-sub {
    display: flex;
    gap: .8cqh;
    align-items: center;
    overflow: hidden;
    color: var(--muted);
    font-size: max(10px, 1.3cqh);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-sb-lifebar {
    height: .8cqh;
    overflow: hidden;
    border-radius: .4cqh;
    background: rgb(255 255 255 / 8%);
}

.pixi-sb-lifebar i {
    display: block;
    height: 100%;
    transition: width .6s;
}

.pixi-sb-a .pixi-sb-lifebar i { background: linear-gradient(90deg, #9c3d1c, var(--seat-a)); }
.pixi-sb-b .pixi-sb-lifebar i { margin-left: auto; background: linear-gradient(270deg, #1b4f86, var(--seat-b)); }

.pixi-sb-life {
    position: relative;
    min-width: 6cqh;
    font-size: max(20px, 4.2cqh);
    font-weight: 900;
    text-align: center;
    transition: color .3s;
}

.pixi-sb-life-value { font-variant-numeric: tabular-nums; }
.pixi-sb-life.hit { color: #ff6b55; }
.pixi-sb-life.heal { color: #8fe39a; }

.pixi-sb-float {
    position: absolute;
    top: 100%;
    left: 50%;
    color: #ff6b55;
    font-size: .8em;
    font-style: normal;
    text-shadow: 0 .4cqh 1cqh rgb(0 0 0 / 80%);
    animation: pixi-float-up 1.4s ease-out forwards;
}

.pixi-sb-life.heal .pixi-sb-float { color: #8fe39a; }

.pixi-sb-mid {
    grid-row: 1;
    grid-column: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    background: #0b0d10;
    text-align: center;
}

/* With the players' portraits by their boards, the scoreboard is a small
   centre chip: turn, phase and match score. */
.pixi-scoreboard.pixi-scoreboard-compact {
    left: 50% !important;
    grid-template-columns: max-content;
    height: auto !important;
    transform: translateX(-50%);
}

.pixi-scoreboard-compact .pixi-sb-mid {
    grid-column: 1;
    flex-direction: row;
    gap: 1.2cqh;
    padding: .7cqh 1.8cqh;
    border: 1px solid rgb(201 162 74 / 30%);
    border-radius: 99px;
    background: rgb(11 13 16 / 88%);
}

.pixi-scoreboard-compact .pixi-sb-phase { margin-top: 0; }
/* A phone held sideways: the count adds no height, so the win bar below stays clear of it. */
@container (max-height: 520px) {
    .pixi-scoreboard-compact .pixi-sb-counter { padding: 0; border: 0; background: none; font-size: 11px; line-height: inherit; }
}

.pixi-sb-score {
    padding-left: 1.2cqh;
    border-left: 1px solid var(--line);
    color: var(--ink);
    font-size: max(11px, 1.5cqh);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
}

.pixi-sb-turn {
    color: var(--gold);
    font-size: max(10px, 1.3cqh);
    font-weight: 800;
    letter-spacing: .1em;
}

.pixi-sb-phase {
    margin-top: .3cqh;
    font-size: max(11px, 1.6cqh);
    font-weight: 700;
}

/* Spectator: who leads and why, and the Beginner coach, under the phase rail. */
.pixi-spectator-why {
    position: absolute;
    z-index: 19;
    top: 16cqh;
    left: 50%;
    display: grid;
    justify-items: center;
    gap: .4cqh;
    max-width: 60cqw;
    transform: translateX(-50%);
    pointer-events: none;
}
.pixi-spectator-why p {
    max-width: 100%;
    margin: 0;
    overflow: hidden;
    padding: .5cqh 1.2cqh;
    text-overflow: ellipsis;
    white-space: nowrap;
    border-radius: 1.2cqh;
    background: rgb(8 10 13 / 88%);
    color: var(--ink);
    text-align: center;
}
.pixi-why-line { font-size: max(15px, 1.6cqh); font-weight: 600; }
/* 18 px at 1080p, at most 90 characters. */
.pixi-coach-line { color: var(--gold-soft, #e6cf8f); font-size: max(15px, 1.67cqh); }
.pixi-coach-rail {
    margin: 0 0 .6cqh;
    padding: .6cqh 1cqh;
    border-left: 3px solid var(--gold);
    border-radius: .6cqh;
    background: rgb(201 162 74 / 10%);
    font-size: max(14px, 1.5cqh);
}

.pixi-evaluation {
    position: absolute;
    z-index: 20;
    transition: top .6s;
}

.pixi-evaluation-bar {
    display: flex;
    height: 1cqh;
    overflow: hidden;
    border-radius: .5cqh;
    background: var(--seat-b);
}

.pixi-evaluation-bar i {
    display: block;
    background: var(--seat-a);
    /* One tween per new value: the bar follows the momentum series. */
    transition: width 400ms cubic-bezier(.2, .8, .2, 1);
}

.pixi-evaluation-labels {
    display: flex;
    justify-content: space-between;
    margin-top: .4cqh;
    color: var(--muted);
    font-size: max(10px, 1.3cqh);
}

.pixi-evaluation-labels b { color: var(--ink); }

.pixi-spectator-hand-label {
    position: absolute;
    z-index: 8;
    color: var(--muted);
    font-size: max(10px, 1.25cqh);
    white-space: nowrap;
    pointer-events: none;
}

.pixi-spectator-duel .pixi-actions.pixi-spectator-controls {
    right: auto;
    bottom: 1.6cqh;
    left: 50%;
    z-index: 31;
    flex-direction: row;
    align-items: center;
    max-width: 96cqw;
    transform: translateX(-50%);
}

/* Board name tags: small, in the seat colour, at the board's outer corner. */
.pixi-board-head {
    position: absolute;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: .8cqh;
    font-size: max(12px, 1.5cqh);
    pointer-events: none;
}

.pixi-board-tag {
    display: inline-flex;
    align-items: center;
    gap: .6cqh;
    max-width: 18cqw;
    padding: .25cqh .9cqh;
    border: 1px solid color-mix(in srgb, var(--seat-color) 45%, transparent);
    border-radius: 1cqh;
    background: rgb(12 14 18 / 72%);
    color: var(--seat-color);
    font-size: max(12px, 1.25cqh);
    font-weight: 700;
    letter-spacing: .03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    opacity: .85;
    pointer-events: none;
}


/* Bottom board: just under its near-left corner; the others: just above their far-left corner. */
.pixi-board-head-local { transform: translate(0, 35%); }
.pixi-board-head-opponent { transform: translate(0, -115%); }

/* The watch dock: one dark-glass bar, every control the same height. */
.pixi-actions.pixi-spectator-controls {
    --dock-h: max(30px, 4cqh);
    /* Centred with left: 50%, a shrink-to-fit width would stop at half the
       table: size to the content and wrap only past the cap. */
    width: max-content;
    max-width: 62cqw;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: .6cqh .8cqh;
    padding: .6cqh .9cqh;
    border: 1px solid rgb(201 162 74 / 28%);
    border-radius: calc(var(--dock-h) / 2 + .6cqh);
    background: linear-gradient(rgb(22 26 32 / 92%), rgb(12 14 18 / 92%));
    box-shadow: 0 1cqh 3cqh rgb(0 0 0 / 55%), inset 0 1px 0 rgb(255 255 255 / 6%);
    backdrop-filter: blur(6px);
}

/* Host controls join the dock's own row, so groups can be ordered across
   host and table: handle -1, summary 0, playback 1, view 2–3, audio 4. */
.pixi-spectator-controls .pixi-extension-controls { display: contents; }

.pixi-spectator-controls .pixi-spectator-toggle { order: 3; }

.pixi-dock-handle,
.pixi-spectator-toggle {
    display: inline-flex;
    align-items: center;
    gap: .7cqh;
    height: var(--dock-h);
    border: 1px solid var(--line);
    border-radius: calc(var(--dock-h) / 2);
    padding: 0 1.3cqh;
    background: rgb(255 255 255 / 4%);
    color: var(--ink);
    font: inherit;
    font-size: max(12px, 1.45cqh);
    white-space: nowrap;
    cursor: pointer;
    transition: border-color .15s, background .15s, color .15s;
}

.pixi-dock-handle {
    justify-content: center;
    width: var(--dock-h);
    padding: 0;
    color: var(--gold);
    order: -1;
}

.pixi-spectator-toggle::before {
    content: '';
    width: 1.1cqh;
    min-width: 7px;
    aspect-ratio: 1;
    border-radius: 50%;
    background: rgb(255 255 255 / 22%);
    transition: background .15s, box-shadow .15s;
}

.pixi-dock-handle:hover,
.pixi-spectator-toggle:hover { border-color: var(--gold-soft); background: rgb(201 162 74 / 10%); }

.pixi-dock-handle:focus-visible,
.pixi-spectator-toggle:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

.pixi-spectator-toggle.on {
    border-color: var(--gold-soft);
    color: var(--gold);
}

.pixi-spectator-toggle.on::before { background: var(--gold); box-shadow: 0 0 .8cqh var(--gold); }

/* Folded: a small pill (host summary + handle), clear of the boards. */
.pixi-actions.pixi-dock-collapsed {
    gap: .6cqh;
    padding: .4cqh .5cqh .4cqh 1.2cqh;
    cursor: pointer;
}

.pixi-dock-collapsed .pixi-extension-controls > :deep(:not(.pixi-dock-summary)) { display: none; }

.pixi-spectator-controls:not(.pixi-dock-collapsed) .pixi-extension-controls > :deep(.pixi-dock-summary) { display: none; }

@media (prefers-reduced-motion: reduce) {
    .pixi-dock-handle,
    .pixi-spectator-toggle,
    .pixi-spectator-toggle::before { transition: none; }
}


/* Between-games sideboard interlude (cinema only). */
.pixi-sbi {
  position: absolute;
  inset: 16cqh 6cqw 11cqh;
  z-index: 46;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2.4cqh;
  padding: 2.4cqh 2cqw;
  border-radius: 2cqh;
  background: radial-gradient(ellipse 80% 70% at 50% 40%, rgba(34, 44, 53, 0.96), rgba(10, 13, 16, 0.96));
  box-shadow: 0 3cqh 8cqh rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(201, 162, 74, 0.25);
  pointer-events: none;
  animation: pixi-sbi-in 420ms cubic-bezier(0.2, 0.9, 0.3, 1.1) both;
}
.pixi-sbi-head { display: flex; align-items: baseline; gap: 1.2cqw; }
.pixi-sbi-kicker { font-size: 1.9cqh; font-weight: 800; letter-spacing: 0.16em; color: var(--gold); }
.pixi-sbi-head b { font-size: 3.4cqh; font-weight: 800; color: #ece6d6; }
.pixi-sbi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2cqh 2.4cqw;
  width: 100%;
  min-height: 0;
  flex: 1;
}
.pixi-sbi.players-1 .pixi-sbi-grid { grid-template-columns: minmax(0, 1fr); max-width: 60cqw; }
.pixi-sbi-player {
  display: flex;
  flex-direction: column;
  gap: 1.4cqh;
  min-height: 0;
  padding: 1.6cqh 1.4cqw;
  border-radius: 1.6cqh;
  background: rgba(16, 19, 24, 0.86);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08), 0 0 0 0.25cqh color-mix(in srgb, var(--glow) 55%, transparent);
  animation: pixi-sbi-player-in 520ms ease-out both;
}
.pixi-sbi-player:nth-child(2) { animation-delay: 180ms; }
.pixi-sbi-player:nth-child(3) { animation-delay: 360ms; }
.pixi-sbi-player:nth-child(4) { animation-delay: 540ms; }
.pixi-sbi-plate { display: flex; align-items: center; gap: 1cqw; }
.pixi-sbi-portrait {
  display: grid;
  place-items: center;
  width: 6cqh;
  height: 6cqh;
  border-radius: 50%;
  background: #2a2f36 center / cover no-repeat;
  box-shadow: 0 0 0 0.3cqh var(--glow);
  font-style: normal;
  font-weight: 800;
  font-size: 2.6cqh;
  color: #ece6d6;
}
.pixi-sbi-plate b { font-size: 2.6cqh; color: #ece6d6; }
.pixi-sbi-none { margin: 0; font-size: 2.2cqh; color: #9c968a; }
.pixi-sbi-row { display: flex; align-items: flex-start; gap: 1cqw; flex-wrap: wrap; }
.pixi-sbi-label {
  flex: none;
  width: 8cqw;
  padding-top: 0.6cqh;
  font-size: 1.7cqh;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.pixi-sbi-row.out .pixi-sbi-label { color: #e0543c; }
.pixi-sbi-row.in .pixi-sbi-label { color: #59c97a; }
.pixi-sbi-card { display: flex; flex-direction: column; align-items: center; gap: 0.5cqh; width: 11cqh; margin: 0; }
.pixi-sbi-card img {
  width: 100%;
  aspect-ratio: 63 / 88;
  border-radius: 0.6cqh;
  object-fit: cover;
  box-shadow: 0 0.6cqh 1.4cqh rgba(0, 0, 0, 0.6);
}
.pixi-sbi-row.out .pixi-sbi-card img { box-shadow: 0 0 0 0.3cqh #e0543c, 0 0.6cqh 1.4cqh rgba(0, 0, 0, 0.6); filter: saturate(0.7); }
.pixi-sbi-row.in .pixi-sbi-card img { box-shadow: 0 0 0 0.3cqh #59c97a, 0 0.6cqh 1.4cqh rgba(0, 0, 0, 0.6); }
.pixi-sbi-card figcaption { font-size: 1.5cqh; font-weight: 700; line-height: 1.15; text-align: center; color: #ece6d6; }
.pixi-sbi-row.out figcaption { color: #f08a76; }
.pixi-sbi-row.in figcaption { color: #8ee0a6; }
.pixi-sbi.players-1 .pixi-sbi-card,
.pixi-sbi.players-2 .pixi-sbi-card { width: 16cqh; }
/* Three or four players: a 2×2 grid, outs and ins side by side per player. */
.pixi-sbi.players-3 .pixi-sbi-grid,
.pixi-sbi.players-4 .pixi-sbi-grid { grid-auto-rows: minmax(0, 1fr); }
.pixi-sbi.players-3 .pixi-sbi-player,
.pixi-sbi.players-4 .pixi-sbi-player {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: auto 1fr;
  align-content: start;
  gap: 1cqh 1.2cqw;
  overflow: hidden;
}
.pixi-sbi.players-3 .pixi-sbi-plate,
.pixi-sbi.players-4 .pixi-sbi-plate,
.pixi-sbi.players-3 .pixi-sbi-none,
.pixi-sbi.players-4 .pixi-sbi-none { grid-column: 1 / -1; }
.pixi-sbi.players-3 .pixi-sbi-row,
.pixi-sbi.players-4 .pixi-sbi-row { gap: 0.6cqh 0.6cqw; }
.pixi-sbi.players-3 .pixi-sbi-label,
.pixi-sbi.players-4 .pixi-sbi-label { width: 100%; padding: 0; }
.pixi-sbi.players-3 .pixi-sbi-portrait,
.pixi-sbi.players-4 .pixi-sbi-portrait { width: 4.6cqh; height: 4.6cqh; }
.pixi-sbi.players-3 .pixi-sbi-card,
.pixi-sbi.players-4 .pixi-sbi-card { width: 9cqh; }
.pixi-sbi.players-3 .pixi-sbi-card figcaption,
.pixi-sbi.players-4 .pixi-sbi-card figcaption { font-size: 1.3cqh; }
@keyframes pixi-sbi-in {
  from { opacity: 0; transform: scale(0.94); }
  to { opacity: 1; transform: none; }
}
@keyframes pixi-sbi-player-in {
  from { opacity: 0; transform: translateY(2cqh); }
  to { opacity: 1; transform: none; }
}

.pixi-cast-stage {
    position: absolute;
    z-index: 25;
    pointer-events: none;
}

/* Casts play in a rail on the right, beside the boards, never over them:
   the newest cast large with its caster, its target under it, then the
   rest of the stack as small cards, each with its own caster. */
.pixi-cast-rail {
    top: 12cqh;
    right: 1cqw;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-content: start;
    justify-items: center;
    gap: 2.6cqh .8cqw;
    width: 19cqw;
    max-height: 76cqh;
    padding: 1.6cqh 1cqw 3.2cqh;
    border: 1px solid rgb(201 162 74 / 22%);
    border-radius: 1.6cqh;
    background: linear-gradient(rgb(12 14 18 / 90%), rgb(12 14 18 / 78%));
    box-shadow: 0 2cqh 5cqh rgb(0 0 0 / 60%);
    animation: pixi-rail-in .35s ease-out;
    overflow: hidden;
}


.pixi-cast-card {
    position: relative;
    display: grid;
    justify-items: center;
    order: 2;
    width: 100%;
}

.pixi-cast-card.newest { grid-column: 1 / -1; order: 0; }

.pixi-cast-art {
    width: min(var(--cast-size, 34cqh), 100%);
    aspect-ratio: 63 / 88;
    border-radius: 1cqh;
    box-shadow: 0 0 0 .2cqh var(--glow), 0 1cqh 2cqh rgb(0 0 0 / 80%);
    opacity: .85;
}

.pixi-cast-card.newest .pixi-cast-art {
    width: min(var(--cast-size, 34cqh), 17cqw);
    border-radius: 1.4cqh;
    box-shadow: 0 0 0 .3cqh var(--glow), 0 0 4cqh var(--glow), 0 2cqh 4cqh rgb(0 0 0 / 80%);
    opacity: 1;
}

.pixi-cast-card.fresh .pixi-cast-art { animation: pixi-cast-in .45s cubic-bezier(.2, 1.3, .4, 1); }

/* The caster's portrait, pinned to the corner of the card they cast. */
.pixi-cast-caster {
    position: absolute;
    bottom: -2cqh;
    left: -.6cqh;
    display: flex;
    align-items: center;
    gap: .8cqh;
    max-width: 100%;
    padding: .4cqh 1.4cqh .4cqh .4cqh;
    border: 1px solid var(--glow);
    border-radius: 99px;
    background: var(--panel);
    color: var(--ink);
    font-size: max(11px, 1.5cqh);
    white-space: nowrap;
    box-shadow: 0 1cqh 2cqh rgb(0 0 0 / 60%);
}

.pixi-cast-caster b { overflow: hidden; text-overflow: ellipsis; }

.pixi-cast-card:not(.newest) .pixi-cast-caster { left: -.4cqh; bottom: -1.6cqh; padding: .2cqh; }
.pixi-cast-card:not(.newest) .pixi-cast-caster b { display: none; }

.pixi-cast-portrait {
    display: grid;
    flex: none;
    place-items: center;
    width: 5.6cqh;
    height: 5.6cqh;
    border: .25cqh solid var(--glow);
    border-radius: 50%;
    background: #1b1f26 center / cover no-repeat;
    color: var(--ink);
    font-size: 2.4cqh;
    font-style: normal;
    font-weight: 900;
}

.pixi-cast-card:not(.newest) .pixi-cast-portrait { width: 3.6cqh; height: 3.6cqh; font-size: 1.6cqh; }

.pixi-cast-more { order: 3; align-self: center; color: var(--muted); font-size: 2.2cqh; font-weight: 800; }

/* Target row, right under the newest cast. */
.pixi-cast-arrow { order: 1; align-self: center; grid-column: 1; font-size: 4.4cqh; opacity: .9; transform: rotate(90deg); }

.pixi-cast-target {
    order: 1;
    grid-column: 2 / -1;
    justify-self: start;
    width: min(16cqh, 100%);
    aspect-ratio: 63 / 88;
    border-radius: 1cqh;
    box-shadow: 0 0 0 .3cqh #ff6b55, 0 2cqh 4cqh rgb(0 0 0 / 80%);
    filter: saturate(.8);
}

.pixi-cast-target-player {
    order: 1;
    grid-column: 2 / -1;
    justify-self: start;
    align-self: center;
    padding: 1cqh 1.6cqh;
    border: .3cqh solid #ff6b55;
    border-radius: 2cqh;
    background: var(--panel);
    font-size: 2cqh;
    font-weight: 800;
}

@keyframes pixi-rail-in {
    from { opacity: 0; transform: translateX(3cqw); }
}

/* A combat attacker or a resolved spell flying onto its target. */
.pixi-snap {
    position: absolute;
    z-index: 28;
    width: 9cqh;
    aspect-ratio: 63 / 88;
    border-radius: .8cqh;
    box-shadow: 0 0 0 .25cqh var(--gold), 0 1.4cqh 3cqh rgb(0 0 0 / 75%);
    transform: translate(-50%, -50%);
    animation: pixi-snap var(--snap-ms, 480ms) cubic-bezier(.5, 0, .9, .5) forwards;
    pointer-events: none;
}

.pixi-move-flight {
    position: absolute;
    z-index: 27;
    --lift: -9cqh;
    width: 9cqh;
    min-width: 44px;
    aspect-ratio: 63 / 88;
    border-radius: .6cqh;
    box-shadow: 0 .8cqh 2cqh rgb(0 0 0 / 70%);
    opacity: 0;
    transform: translate(-50%, -50%);
    animation: pixi-move var(--move-ms, 640ms) cubic-bezier(.3, .7, .4, 1) var(--move-delay, 0ms) forwards;
    pointer-events: none;
}

.pixi-snap-hit,
.pixi-snap-clash { box-shadow: 0 0 0 .25cqh var(--attack), 0 1.4cqh 3cqh rgb(0 0 0 / 75%); }

.pixi-impact {
    position: absolute;
    z-index: 29;
    width: 14cqh;
    height: 14cqh;
    border: .5cqh solid var(--attack);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    animation: pixi-impact .6s ease-out forwards;
    pointer-events: none;
}

.pixi-impact-player { border-color: #ff6b55; box-shadow: 0 0 4cqh rgb(255 107 85 / 70%); }

/* The life total of a hit player, big on their portrait, ticking down. */
.pixi-life-drop {
    position: absolute;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: .8cqh;
    /* The number's centre on the portrait, the delta in its own slot to the right. */
    transform: translate(-4.5cqh, -50%);
    font-variant-numeric: tabular-nums;
    transform-origin: 4.5cqh 50%;
    color: #fff;
    text-shadow: 0 .4cqh 1.4cqh rgb(0 0 0 / 90%);
    animation: pixi-life-drop 1.9s ease-out forwards;
    pointer-events: none;
}

.pixi-life-drop b {
    display: grid;
    place-items: center;
    min-width: 9cqh;
    height: 9cqh;
    border: .4cqh solid #ff6b55;
    border-radius: 50%;
    background: rgb(40 8 6 / 88%);
    font-size: 5cqh;
    font-variant-numeric: tabular-nums;
    box-shadow: 0 0 4cqh rgb(255 107 85 / 75%);
}

.pixi-life-drop em { color: #ff8a75; font-size: 3cqh; font-style: normal; font-weight: 900; }
.pixi-life-drop.heal b { border-color: #8fe39a; background: rgb(8 32 14 / 88%); box-shadow: 0 0 4cqh rgb(143 227 154 / 70%); }
.pixi-life-drop.heal em { color: #8fe39a; }

.pixi-float-destroy { color: #ff6b55; font-size: max(22px, 6cqh); }

.pixi-lower-third {
    position: absolute;
    bottom: 9cqh;
    left: 50%;
    z-index: 26;
    display: flex;
    align-items: stretch;
    transform: translateX(-50%);
    animation: pixi-lower-in .4s ease-out;
}


.pixi-lower-tag {
    display: flex;
    align-items: center;
    padding: .9cqh 1.2cqw;
    border-radius: 1cqh 0 0 1cqh;
    background: var(--glow);
    color: #1a1206;
    font-size: max(11px, 1.5cqh);
    font-weight: 900;
    letter-spacing: .1em;
}

.pixi-lower-text {
    padding: .9cqh 1.6cqw;
    border: 1px solid var(--line);
    border-left: 0;
    border-radius: 0 1cqh 1cqh 0;
    background: var(--panel);
    font-size: max(13px, 2cqh);
    font-weight: 700;
    white-space: nowrap;
}

.pixi-float {
    position: absolute;
    z-index: 27;
    color: #ff6b55;
    font-size: max(18px, 4cqh);
    font-weight: 900;
    text-shadow: 0 .4cqh 1cqh rgb(0 0 0 / 80%);
    transform: translate(-50%, -50%);
    animation: pixi-float-up 1.4s ease-out forwards;
    pointer-events: none;
}

.pixi-float-buff { color: #8fe39a; }

.pixi-float-exile {
    padding: 1cqh 2cqh;
    border-radius: 50%;
    background: radial-gradient(circle, rgb(255 255 255 / 85%) 0, rgb(255 255 255 / 0%) 70%);
    color: #fff;
    font-size: max(14px, 2.4cqh);
}

.pixi-commentator-slot {
    position: absolute;
    top: 22cqh;
    left: 1.5cqw;
    z-index: 22;
    width: 21cqw;
    max-width: 330px;
}

@keyframes pixi-float-up {
    0% { opacity: 0; translate: 0 1cqh; scale: .6; }
    20% { opacity: 1; translate: 0 -1cqh; scale: 1.15; }
    100% { opacity: 0; translate: 0 -8cqh; scale: 1; }
}

@keyframes pixi-cast-in {
    from { transform: scale(.7) translateY(4cqh); }
}

/* A card lifts off its pile, arcs above the table, and drops onto the other one:
   two piles side by side on a seat still read as a move. */
@keyframes pixi-move {
    0% { opacity: 0; transform: translate(-50%, -50%) scale(.6); }
    12% { opacity: 1; }
    45% { transform: translate(-50%, -50%) translate(calc(var(--dx) * .4), calc(var(--dy) * .4 + var(--lift))) scale(1.2); }
    88% { opacity: 1; }
    100% { opacity: 0; transform: translate(-50%, -50%) translate(var(--dx), var(--dy)) scale(.75); }
}

@keyframes pixi-snap {
    0% { transform: translate(-50%, -50%) scale(1); }
    25% { transform: translate(-50%, -50%) translate(calc(var(--dx) * -.06), calc(var(--dy) * -.06 - 2cqh)) scale(1.25); }
    100% { transform: translate(-50%, -50%) translate(var(--dx), var(--dy)) scale(.85); }
}

@keyframes pixi-impact {
    from { opacity: 1; scale: .3; }
    to { opacity: 0; scale: 1.4; }
}

@keyframes pixi-life-drop {
    0% { opacity: 0; scale: .5; }
    12% { opacity: 1; scale: 1.12; }
    22% { scale: 1; }
    80% { opacity: 1; }
    100% { opacity: 0; }
}

@keyframes pixi-lower-in {
    from { opacity: 0; transform: translate(-50%, 3cqh); }
}

/* ---- Spectator broadcast panels: dark glass, seat-coloured accents ------ */
.pixi-life-last {
    padding: .1cqh .6cqh;
    border-radius: 1cqh;
    font-size: max(12px, 1.35cqh);
    font-variant-numeric: tabular-nums;
    font-weight: 800;
}

.pixi-life-last.hit { background: rgb(255 107 85 / 16%); color: #ff8a75; }
.pixi-life-last.heal { background: rgb(143 227 154 / 14%); color: #8fe39a; }

.pixi-deck-panel {
    position: absolute;
    z-index: 6;
    display: flex;
    flex-direction: column;
    gap: .9cqh;
    width: min(13cqw, 250px);
    padding: 1.1cqh .8cqw 1.2cqh;
    border: 1px solid color-mix(in srgb, var(--seat-color, var(--gold)) 30%, var(--line));
    border-radius: 1.4cqh;
    background: linear-gradient(160deg, rgb(22 26 33 / 86%), rgb(10 12 16 / 82%));
    box-shadow: inset .35cqh 0 0 var(--seat-color, var(--gold)), 0 1.2cqh 3cqh rgb(0 0 0 / 45%);
    backdrop-filter: blur(6px);
    font-size: max(12px, 1.3cqh);
}

.pixi-deck-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: .6cqw;
}

.pixi-deck-id { display: grid; min-width: 0; }

.pixi-deck-name {
    overflow: hidden;
    /* HUD type tokens (critique 2, item 11): 20 px at 1080p. */
    font-size: max(16px, 1.85cqh);
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-deck-sub,
.pixi-deck-kicker {
    overflow: hidden;
    color: var(--muted);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-deck-sub { font-size: max(13px, 1.3cqh); }

/* 13 px caps at 1080p. */
.pixi-deck-kicker {
    font-size: max(12px, 1.2cqh);
    font-weight: 800;
    letter-spacing: .08em;
    text-transform: uppercase;
}

.pixi-deck-list-button,
.pixi-decklist-close,
.pixi-level-toggle button {
    flex: none;
    padding: .3cqh .9cqh;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: rgb(255 255 255 / 5%);
    color: var(--ink);
    cursor: pointer;
    font-size: max(12px, 1.2cqh);
    font-weight: 700;
}

.pixi-deck-list-button:hover,
.pixi-decklist-close:hover,
.pixi-level-toggle button:hover { border-color: var(--gold-soft); }

.pixi-deck-list-button[aria-expanded="true"],
.pixi-level-toggle button.on { border-color: var(--gold); background: var(--gold); color: #241a06; }

.pixi-deck-list-button:focus-visible,
.pixi-decklist-close:focus-visible,
.pixi-level-toggle button:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

.pixi-deck-top {
    display: grid;
    grid-template-columns: auto repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: .4cqw;
}

.pixi-deck-thumb {
    position: relative;
    margin: 0;
    aspect-ratio: 63 / 88;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: .5cqh;
}

.pixi-deck-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }

.pixi-deck-thumb b {
    position: absolute;
    top: .2cqh;
    left: .2cqh;
    min-width: 1.6cqh;
    border-radius: .4cqh;
    background: rgb(0 0 0 / 75%);
    color: var(--gold);
    font-size: max(12px, 1.1cqh);
    text-align: center;
}

.pixi-deck-thumb.status-inPlay { border-color: var(--gold); box-shadow: 0 0 1cqh rgb(201 162 74 / 55%); }
.pixi-deck-thumb.status-missing img { filter: grayscale(.7) brightness(.6); }
.pixi-deck-thumb.status-gone img { filter: grayscale(1) brightness(.45); }

.pixi-deck-plan { display: grid; gap: .5cqh; }
.pixi-deck-plan-head { display: flex; justify-content: space-between; gap: .4cqw; }
.pixi-deck-plan-state { color: var(--gold); font-weight: 700; white-space: nowrap; }
.pixi-deck-plan.plan-cut .pixi-deck-plan-state { color: #ff8a75; }
.pixi-deck-plan.plan-assembled .pixi-deck-plan-state { color: #8fe39a; }
/* At most two lines, each its own line box: a long plan name never runs
   into the piece chips (QA N-13). */
.pixi-deck-plan-label {
    display: -webkit-box;
    overflow: hidden;
    font-size: max(12px, 1.4cqh);
    line-height: 1.25;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
}
.pixi-deck-plan.plan-cut .pixi-deck-plan-label { color: var(--muted); text-decoration: line-through; }
.pixi-deck-pieces { display: flex; flex-wrap: wrap; gap: .4cqh; }

.pixi-deck-piece {
    max-width: 100%;
    overflow: hidden;
    padding: .15cqh .6cqh;
    border: 1px solid var(--line);
    border-radius: .6cqh;
    color: var(--muted);
    font-size: max(13px, 1.3cqh);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pixi-deck-piece.status-inPlay { border-color: var(--gold); background: rgb(201 162 74 / 18%); color: var(--ink); }
.pixi-deck-piece.status-inHand { border-color: var(--gold-soft); color: var(--ink); }
.pixi-deck-piece.status-gone { text-decoration: line-through; opacity: .6; }
.pixi-deck-cut { color: #ff8a75; font-weight: 700; }

.pixi-decklist {
    position: absolute;
    z-index: 40;
    top: 4cqh;
    max-height: 92cqh;
    left: calc(min(13cqw, 250px) + 3cqw);
    display: flex;
    flex-direction: column;
    gap: 1cqh;
    width: min(30cqw, 460px);
    padding: 1.6cqh 1.2cqw;
    overflow: auto;
    border: 1px solid rgb(201 162 74 / 28%);
    border-radius: 1.6cqh;
    background: #11151b;
    box-shadow: 0 2cqh 6cqh rgb(0 0 0 / 65%);
    animation: pixi-rail-in .25s ease-out;
}

.pixi-decklist header { display: flex; align-items: flex-start; justify-content: space-between; gap: 1cqw; }
.pixi-decklist header span { display: grid; }
.pixi-decklist header strong { font-size: max(14px, 2.2cqh); }
.pixi-decklist header small { color: var(--muted); }

.pixi-decklist h4 {
    margin: .6cqh 0 .4cqh;
    color: var(--gold);
    font-size: max(12px, 1.3cqh);
    letter-spacing: .08em;
    text-transform: uppercase;
}

.pixi-decklist h4 b { color: var(--muted); }
.pixi-decklist ul { display: grid; gap: .2cqh; margin: 0; padding: 0; list-style: none; }

.pixi-decklist li {
    display: grid;
    grid-template-columns: 2.6cqh 1fr auto;
    align-items: center;
    gap: .6cqw;
    padding: .35cqh .6cqh;
    border-radius: .6cqh;
    font-size: max(12px, 1.45cqh);
}

.pixi-decklist li:hover { background: rgb(255 255 255 / 6%); }
.pixi-decklist li b { color: var(--gold); text-align: right; }
.pixi-decklist li.tone-good { box-shadow: inset .3cqh 0 0 #8fe39a; }
.pixi-decklist li.tone-bad { box-shadow: inset .3cqh 0 0 #ff8a75; }
.pixi-decklist li.status-gone span { color: var(--muted); text-decoration: line-through; }
.pixi-decklist-rank { color: var(--muted); font-size: .85em; font-style: normal; }

.pixi-keyword-tip {
    position: absolute;
    z-index: 45;
    display: grid;
    gap: .6cqh;
    max-width: min(26cqw, 320px);
    padding: .9cqh 1cqh;
    border: 1px solid rgb(201 162 74 / 35%);
    border-radius: 1cqh;
    background: rgb(10 12 16 / 96%);
    box-shadow: 0 1cqh 3cqh rgb(0 0 0 / 60%);
    pointer-events: none;
    transform: translate(-1.4cqh, calc(-100% - 2.2cqh));
}

.pixi-keyword-tip.below { transform: translate(-1.4cqh, 2.2cqh); }

.pixi-keyword-tip p { display: flex; gap: .8cqh; margin: 0; }
.pixi-keyword-tip svg { flex: none; width: 2.4cqh; height: 2.4cqh; color: var(--gold); }
.pixi-keyword-tip span { display: grid; gap: .2cqh; }
.pixi-keyword-tip strong { font-size: max(12px, 1.5cqh); }
.pixi-keyword-tip em { color: var(--prio); font-style: normal; }
.pixi-keyword-tip small { color: var(--muted); font-size: max(12px, 1.35cqh); line-height: 1.3; }

/* The story rail, in the side panel of the spectator view. */
.pixi-view-spectator .pixi-drawer {
    top: 5cqh;
    height: 88cqh;
    max-height: 88cqh;
}
/* The rail's last 56 px are the Counters button's: it never covers an entry. */
.pixi-view-spectator .pixi-drawer-inner { margin-bottom: 56px; }
.pixi-view-spectator.pixi-drawer-open .pixi-counter-inspector {
    top: auto;
    bottom: calc(7cqh + 10px);
}
.pixi-view-spectator .pixi-drawer {
    background: linear-gradient(160deg, rgb(20 24 30 / 90%), rgb(9 11 14 / 86%));
    backdrop-filter: blur(6px);
}

.pixi-story { display: flex; flex: 1; flex-direction: column; min-height: 0; }
.pixi-story .pixi-panel-title { flex-wrap: wrap; align-items: center; }
.pixi-story .pixi-panel-title strong { white-space: nowrap; }
.pixi-level-toggle { display: inline-flex; gap: .3cqh; }

.pixi-story ol {
    display: flex;
    flex-direction: column;
    gap: .6cqh;
    margin: 0;
    padding: 0;
    list-style: none;
}

.pixi-story-turn {
    margin-top: .4cqh;
    color: var(--muted);
    font-size: max(12px, 1.15cqh);
    font-weight: 800;
    letter-spacing: .08em;
    text-transform: uppercase;
}

.pixi-story-entry {
    display: grid;
    grid-template-columns: 3.4cqh minmax(0, 1fr);
    gap: .7cqw;
    padding: .7cqh .6cqw;
    border: 1px solid var(--line);
    border-radius: 1cqh;
    background: rgb(255 255 255 / 3%);
    box-shadow: inset .3cqh 0 0 var(--glow, var(--gold));
    animation: pixi-rail-in .3s ease-out;
}

.pixi-story-thumb {
    width: 3.4cqh;
    aspect-ratio: 63 / 88;
    border-radius: .4cqh;
    object-fit: cover;
}

.pixi-story-thumb-empty { background: radial-gradient(circle, rgb(255 107 85 / 45%), transparent 70%); }
.pixi-story-text { display: grid; gap: .25cqh; min-width: 0; overflow-wrap: anywhere; }
.pixi-story-text strong { font-size: max(12px, 1.4cqh); font-weight: 600; line-height: 1.25; }
.pixi-story-detail { color: var(--muted); font-size: max(12px, 1.25cqh); line-height: 1.3; }
.pixi-story-expert .pixi-story-entry { padding-block: .4cqh; }

.pixi-story-highlight {
    width: fit-content;
    max-width: 100%;
    padding: .15cqh .6cqh;
    border-radius: .6cqh;
    background: rgb(201 162 74 / 18%);
    color: var(--gold);
    font-size: max(12px, 1.2cqh);
    font-style: normal;
    font-weight: 700;
}

.pixi-story-entry.highlight-keyCard { border-color: rgb(201 162 74 / 55%); }
.pixi-story-entry.highlight-lineCut { border-color: rgb(255 107 85 / 55%); }
.pixi-story-entry.highlight-lineCut .pixi-story-highlight { background: rgb(255 107 85 / 16%); color: #ff8a75; }

/* Spectated duel: the phase track becomes a row of pills under the
   scoreboard, the current phase named; the left column holds the decks. */
@container (min-width: 901px) {
    .pixi-spectator-duel .pixi-turn-track {
        top: 11.2cqh;
        left: 50%;
        flex-direction: row;
        gap: .8cqh;
        padding: .4cqh .6cqh;
        border-radius: 999px;
        background: rgb(12 14 18 / 72%);
        transform: translateX(-50%);
    }

    .pixi-spectator-duel .pixi-turn-track > strong { margin: 0 .4cqh; }
    .pixi-spectator-duel .pixi-turn-track ol { flex-direction: row; gap: .4cqh; }

    .pixi-spectator-duel .pixi-phase-step {
        width: auto;
        min-width: 3.2cqh;
        height: 3.2cqh;
        padding: 0 .9cqh;
        gap: .5cqh;
        border-radius: 999px;
    }

    .pixi-spectator-duel .pixi-phase-step svg { width: 1.9cqh; height: 1.9cqh; }

    .pixi-spectator-duel .pixi-phase-step .pixi-phase-tip {
        position: static;
        display: none;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font-size: max(12px, 1.3cqh);
        font-weight: 800;
        opacity: 1;
        transform: none;
    }

    .pixi-spectator-duel .pixi-phase-step.now .pixi-phase-tip { display: inline; }
}

/* Narrow tables (phones) keep the board: no deck panels. */
@container (max-width: 900px) {
    .pixi-deck-panel,
    .pixi-decklist { display: none; }
}

/* Life changes: a crisper flyout with the seat's glow. */
.pixi-view-spectator .pixi-life-drop b { backdrop-filter: blur(4px); }
/* The flyout and the plate's last change already show the delta: no second
   float under the portrait orb. */
.pixi-view-spectator .pixi-orb-float { display: none; }

/* The cast rail is opaque: nothing on the side panel bleeds through. */
.pixi-view-spectator .pixi-cast-rail { background: #11151b; }
.pixi-cast-target { background: #11151b; }

.pixi-seat-glyph {
    color: var(--seat-color, var(--gold));
    font-style: normal;
    /* 16 px at 1080p. */
    font-size: max(14px, 1.48cqh);
}
.pixi-view-spectator .pixi-life-drop em {
    margin-top: .4cqh;
    padding: .1cqh 1cqh;
    border-radius: 999px;
    background: rgb(0 0 0 / 55%);
}

/* ---- Three or four spectated players: quadrants, plates, turn ring ---- */
.pixi-spectator-multi .pixi-player-hud {
    display: grid;
    grid-template-columns: var(--av) minmax(0, 1fr);
    align-items: center;
    gap: .8cqh 1.2cqh;
    box-sizing: border-box;
    padding: 1cqh 1.1cqh 1.1cqh;
    border: 1px solid color-mix(in srgb, var(--seat-color, var(--gold)) 30%, var(--line));
    border-radius: 16px;
    background: linear-gradient(160deg, rgb(22 27 34 / 92%), rgb(14 17 22 / 90%));
    box-shadow: inset .35cqh 0 0 var(--seat-color, var(--gold)), 0 8px 24px rgb(0 0 0 / 45%);
}

.pixi-spectator-multi .pixi-player-identity { display: contents; }
.pixi-spectator-multi .pixi-seat-out { opacity: .6; filter: grayscale(.85); }
.pixi-spectator-multi .pixi-seat-threat { box-shadow: inset .35cqh 0 0 var(--seat-color, var(--gold)), 0 0 0 2px #ff4d5e, 0 8px 24px rgb(0 0 0 / 45%); }

.pixi-spectator-multi .pixi-plate,
.pixi-spectator-multi .pixi-plate.turn,
.pixi-spectator-multi .pixi-plate.prio {
    flex-wrap: wrap;
    gap: .5cqh .8cqh;
    width: auto;
    max-width: none;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    animation: none;
}

.pixi-spectator-multi .pixi-plate-name {
    flex: 1 1 auto;
    min-width: 0;
    font-size: max(14px, 2cqh);
    font-weight: 700;
    line-height: 1.15;
    white-space: normal;
    overflow-wrap: anywhere;
}

.pixi-spectator-multi .pixi-tag { font-size: max(11px, 1.2cqh); }

.pixi-spectator-multi .pixi-zone-chips,
.pixi-spectator-multi .pixi-mana-pool,
.pixi-spectator-multi .pixi-commander-damages { grid-column: 1 / -1; }

.pixi-spectator-multi .pixi-zone-chips { gap: .5cqh; font-size: max(12px, 1.35cqh); }

.pixi-seat-deck {
    display: grid;
    grid-column: 1 / -1;
    gap: .7cqh;
    padding-top: .8cqh;
    border-top: 1px solid var(--line);
}

.pixi-seat-deck .pixi-deck-head { align-items: center; }

.pixi-seat-deck .pixi-deck-name {
    min-width: 0;
    font-size: max(13px, 1.6cqh);
    line-height: 1.15;
    white-space: normal;
}

.pixi-seat-deck-top {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: .6cqh;
}

.pixi-turn-ring {
    position: absolute;
    z-index: 6;
    border-radius: 50%;
    background: radial-gradient(circle, #161b22 0 60%, rgb(14 17 22 / 94%) 61% 100%);
    box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgb(0 0 0 / 55%);
    pointer-events: none;
}

.pixi-turn-ring-track { position: absolute; inset: 0; width: 100%; height: 100%; }
.pixi-turn-ring-track circle { fill: none; stroke: rgb(255 255 255 / 10%); stroke-width: 1.2; }

.pixi-turn-ring-track path {
    fill: none;
    stroke: rgb(255 255 255 / 30%);
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.4;
}

.pixi-turn-ring-seat {
    position: absolute;
    display: grid;
    place-items: center;
    width: 3.4cqh;
    min-width: 22px;
    height: 3.4cqh;
    min-height: 22px;
    border: 2px solid var(--seat-color);
    border-radius: 50%;
    background: #0e1116;
    color: var(--seat-color);
    font-size: max(12px, 1.6cqh);
    font-weight: 800;
    line-height: 1;
    transform: translate(-50%, -50%);
}

.pixi-turn-ring-seat.active {
    width: 4.8cqh;
    height: 4.8cqh;
    background: var(--seat-color);
    color: #0e1116;
    font-size: max(15px, 2.2cqh);
    box-shadow: 0 0 0 3px #0e1116, 0 0 2cqh var(--seat-color);
}

.pixi-turn-ring-seat.active::after {
    content: "";
    position: absolute;
    inset: -8px;
    border: 2px solid transparent;
    border-top-color: var(--seat-color);
    border-radius: 50%;
    animation: pixi-spin 2.4s linear infinite;
}

.pixi-turn-ring-seat.out { opacity: .35; filter: grayscale(1); }

.pixi-turn-ring-center {
    position: absolute;
    inset: 24%;
    display: grid;
    place-content: center;
    gap: .3cqh;
    text-align: center;
}

.pixi-turn-ring-center small {
    color: var(--muted);
    font-size: max(12px, 1.4cqh);
    font-weight: 800;
    letter-spacing: .08em;
    text-transform: uppercase;
}

.pixi-turn-ring-center strong {
    overflow: hidden;
    font-size: max(14px, 2cqh);
    font-weight: 800;
    line-height: 1.1;
    overflow-wrap: anywhere;
}

.pixi-quadrant-tag {
    position: absolute;
    z-index: 8;
    font-weight: 800;
    letter-spacing: .06em;
    white-space: nowrap;
    pointer-events: none;
}

.pixi-quadrant-tag-out {
    padding: .7cqh 1.8cqh;
    border-radius: 8px;
    background: #d6324a;
    box-shadow: 0 8px 24px rgb(0 0 0 / 55%);
    color: #fff;
    font-size: max(18px, 2.6cqh);
    text-transform: uppercase;
    transform: translate(-50%, -50%) rotate(-8deg);
}

.pixi-quadrant-tag-threat {
    padding: .35cqh 1.2cqh;
    border: 1px solid #ff4d5e;
    border-radius: 8px;
    background: rgb(40 10 16 / 92%);
    color: #ff8a96;
    font-size: max(13px, 1.5cqh);
    text-transform: uppercase;
}

.pixi-quadrant-tag-threat::before { content: "⚠ "; }
.pixi-quadrant-tag-threat.corner-upper { transform: translate(-50%, -100%); }
.pixi-quadrant-tag-threat.corner-lower { transform: translate(-50%, 0); }


/* Portrait (9:16) spectator table for Shorts, on the bands of
   pixiPortraitLayout (1080x1920 frame: 1cqh = 19.2 px, 1cqw = 10.8 px).
   0-150 scorebug, 150-710 opponent board, 710-1010 focus card, 1010-1480
   our board, 1480-1650 the broadcast lower third, 1650-1920 the strip of a
   Shorts player's title. Both sides keep the same 40 px margin. */
.pixi-portrait .pixi-game-corner,
.pixi-portrait .pixi-turn-track,
.pixi-portrait .pixi-counter-inspector,
.pixi-portrait .pixi-lower-third,
.pixi-portrait .pixi-sb-portrait,
.pixi-portrait .pixi-sb-lifebar,
.pixi-portrait .pixi-sb-score,
.pixi-portrait .pixi-evaluation-labels,
.pixi-portrait .pixi-stack-showcase-below,
.pixi-portrait .pixi-stack-showcase-caption,
.pixi-portrait .pixi-spectator-hand-label,
.pixi-portrait .pixi-mobile-player-navigator,
.pixi-portrait .pixi-mobile-player-summaries,
.pixi-portrait .pixi-decklist { display: none; }

/* One scorebug row: the opponent on the left, us on the right, lives at 56 px. */
.pixi-portrait .pixi-scoreboard { filter: drop-shadow(0 .6cqh 1.2cqh rgb(0 0 0 / 60%)); }
.pixi-portrait .pixi-sb-side { gap: 1.2cqw; padding: 0 1.6cqw; }
/* Only the rank and record stay under a Short's name, beside the life total. */
.pixi-portrait .pixi-sb-sub > :not(.pixi-standing) { display: none; }
.pixi-portrait .pixi-sb-sub { position: absolute; bottom: .9cqh; }
.pixi-portrait .pixi-sb-a .pixi-sb-sub { left: 1.6cqw; }
.pixi-portrait .pixi-sb-b .pixi-sb-sub { right: 1.6cqw; }
.pixi-portrait .pixi-standing { font-size: 1.45cqh; }
.pixi-portrait .pixi-sb-b {
    grid-column: 1;
    flex-direction: row;
    border-right: 0;
    border-left: 1px solid var(--line);
    border-radius: 1.4cqh 0 0 1.4cqh;
    text-align: left;
}
.pixi-portrait .pixi-sb-a {
    grid-column: 3;
    flex-direction: row-reverse;
    border-right: 1px solid var(--line);
    border-left: 0;
    border-radius: 0 1.4cqh 1.4cqh 0;
    text-align: right;
}
.pixi-portrait .pixi-sb-a .pixi-sb-name { justify-content: flex-end; }
/* Name over life, so the name gets the side's whole width; a long name is
   cut on the right only (the clipping never eats its start). */
.pixi-portrait .pixi-sb-b,
.pixi-portrait .pixi-sb-a { flex-direction: column; justify-content: center; gap: .2cqh; }
.pixi-portrait .pixi-sb-b { align-items: flex-start; }
.pixi-portrait .pixi-sb-a { align-items: flex-end; }
.pixi-portrait .pixi-sb-side { position: relative; }
.pixi-portrait .pixi-sb-who { flex: none; max-width: 100%; }
.pixi-portrait .pixi-sb-name { max-width: 100%; gap: .5cqh; font-size: 1.35cqh; }
.pixi-portrait .pixi-sb-name .pixi-match-pips { flex: none; gap: .3cqh; }
.pixi-portrait .pixi-sb-name .pixi-match-pips i { width: .75cqh; height: .75cqh; border-width: .15cqh; }
.pixi-sb-name-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pixi-portrait .pixi-sb-b.active { box-shadow: inset .4cqh 0 0 var(--seat-b); }
.pixi-portrait .pixi-sb-a.active { box-shadow: inset -.4cqh 0 0 var(--seat-a); }
.pixi-portrait .pixi-sb-name { font-size: 1.45cqh; }
.pixi-portrait .pixi-sb-life { min-width: 4cqh; font-size: 2.92cqh; }
.pixi-portrait .pixi-sb-mid { justify-content: flex-start; padding-top: 1.2cqh; }
.pixi-portrait .pixi-sb-turn { font-size: 1.05cqh; }
.pixi-portrait .pixi-sb-phase { font-size: 1.25cqh; }
/* Under the win bar, without its frame: the scorebug has one line left. */
.pixi-portrait .pixi-sb-counter { margin-top: .6cqh; padding: 0; border: 0; background: none; font-size: max(10px, 1.25cqh); line-height: 1; }
/* The life change has its own slot right of a fixed-width number, so
   "−7" never prints over "7"; the big life-drop orb would cover the
   scorebug, so the scorebug carries the change alone. */
.pixi-portrait .pixi-sb-life { display: inline-flex; align-items: flex-start; justify-content: center; }
.pixi-portrait .pixi-sb-life-value { min-width: 2ch; }
.pixi-portrait .pixi-sb-float {
    position: static;
    margin-left: .75cqw;
    font-size: .5em;
    line-height: 1;
    animation: pixi-sb-delta 1.6s ease-out forwards;
}
.pixi-portrait .pixi-life-drop { display: none; }
@keyframes pixi-sb-delta {
    0% { opacity: 0; }
    15%, 75% { opacity: 1; }
    100% { opacity: 0; }
}
/* The win bar, 12 px, between the two lives. */
.pixi-portrait .pixi-evaluation-bar { height: .625cqh; border-radius: .3125cqh; }

/* The focus card: 290 px tall at the left of the focus band (y 715). */
.pixi-portrait .pixi-stack-showcase,
.pixi-portrait .pixi-cast-rail {
    top: 37.24cqh;
    right: auto;
    left: 3.704cqw;
    width: 10.81cqh;
}
.pixi-portrait .pixi-cast-rail {
    grid-template-columns: 1fr;
    max-height: none;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    overflow: visible;
}
.pixi-portrait .pixi-cast-card:not(.newest),
.pixi-portrait .pixi-cast-more,
.pixi-portrait .pixi-cast-arrow,
.pixi-portrait .pixi-cast-target,
.pixi-portrait .pixi-cast-target-player,
.pixi-portrait .pixi-stack-showcase ~ .pixi-cast-rail { display: none; }
.pixi-portrait .pixi-cast-card.newest .pixi-cast-art { width: 100%; }

/* Board names stay left; a grid table shows each life on its tag. */
.pixi-portrait .pixi-board-tag { max-width: 38cqw; font-size: 1.15cqh; opacity: 1; }
/* A phone held sideways, in broadcast: the plate already names the seat where the tag would sit, so only the mana stays, past the plate. */
@container (max-height: 520px) and (min-width: 701px) {
    .pixi-directed.pixi-spectator-duel .pixi-board-tag { display: none; }
    .pixi-directed.pixi-spectator-duel .pixi-board-head { margin-left: 22cqw; }
    /* The words under the win bar would print over that mana; the bar stays. */
    .pixi-directed.pixi-spectator-duel .pixi-evaluation-labels { display: none; }
}
.pixi-portrait .pixi-board-head { font-size: 1.3cqh; }
/* The lower third sits just below our board: the mana goes above the name, beside the lands. */
.pixi-portrait .pixi-board-head-local { flex-direction: column-reverse; align-items: flex-start; transform: translate(0, -105%); }
.pixi-board-tag-life { margin-left: .6cqh; color: var(--ink); font-size: 1.4cqh; font-weight: 900; }

/* The watch dock stays usable but out of the recorded frame. */
.pixi-portrait .pixi-actions { transition: opacity .2s; }
.pixi-portrait .pixi-actions:not(:hover, :focus-within) { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
    .pixi-game-canvas.pixi-camera-a,
    .pixi-game-canvas.pixi-camera-b { transform: none; }
    .pixi-cast-art,
    .pixi-cast-rail,
    .pixi-life-orb.hit,
    .pixi-orb-float,
    .pixi-snap,
    .pixi-move-flight,
    .pixi-impact,
    .pixi-life-drop,
    .pixi-lower-third,
    .pixi-float,
    .pixi-sb-float,
    .pixi-sbi,
    .pixi-sbi-player,
    .pixi-decklist,
    .pixi-turn-ring-seat.active::after,
    .pixi-story-entry { animation: none; }
}

/* The top card of a library: beside its seat, or where that seat has free room. */
.pixi-sb-side { position: relative; }
.pixi-sb-side .pixi-library-top { --w: 40px; position: absolute; top: calc(100% + 6px); left: 6px; }
.pixi-sb-a .pixi-library-top { right: 6px; left: auto; }
/* A watched duel: between the deck panel and the board, clear of the open hands. */
.pixi-spectator-duel .pixi-player-hud .pixi-library-top { --w: max(34px, 5cqh); position: absolute; left: 15.3cqw; }
.pixi-spectator-duel .pixi-player-hud-opponent .pixi-library-top { top: calc(100% + .6cqh); }
.pixi-spectator-duel .pixi-player-hud-local .pixi-library-top { bottom: calc(100% + .6cqh); }
.pixi-spectator-multi .pixi-player-hud .pixi-library-top { position: absolute; top: 0; left: calc(100% + 6px); }
/* A phone held upright: along the edge, clear of the hand, the buttons and the drawer's tab. */
@container (max-width: 700px) {
    .pixi-game-prototype .pixi-player-hud .pixi-library-top { --w: 42px; position: absolute; left: 0; }
    .pixi-game-prototype .pixi-player-hud-opponent .pixi-library-top { top: calc(100% + 6px); bottom: auto; }
    .pixi-game-prototype .pixi-player-hud-local .pixi-library-top { top: auto; bottom: calc(100% + 28px); }
    .pixi-sandbox .pixi-player-hud-local .pixi-library-top { top: 60cqh; bottom: auto; }
}
</style>
