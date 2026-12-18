<template>
  <fieldset class="pixi-zone-list-settings">
    <legend>{{ labels.zoneLists }}</legend>
    <label v-for="zoneId in PIXI_ZONE_LIST_ZONES" :key="zoneId">
      <input
        type="checkbox"
        :checked="settings.zones.includes(zoneId)"
        @change="toggleZone(zoneId, $event.target.checked)"
      >
      {{ labels.zoneNames?.[zoneId] ?? zoneId }}
    </label>
    <label>
      <input
        type="checkbox"
        :checked="settings.pinned"
        @change="emit('change', { ...settings, pinned: $event.target.checked })"
      >
      {{ labels.zoneListsPinned }}
    </label>
  </fieldset>
</template>

<script setup>
// The zone-list options of the table's settings menu: which piles unroll, and
// whether they stay open (see PixiZoneLists.mjs). The same in a sandbox and a match.
import { PIXI_ZONE_LIST_ZONES } from '../helpers/PixiZoneLists.mjs';

const props = defineProps({
    settings: { required: true, type: Object },
    labels: { required: true, type: Object },
});
const emit = defineEmits(['change']);

function toggleZone(zoneId, listed) {
    const zones = listed
        ? [...props.settings.zones, zoneId]
        : props.settings.zones.filter(zone => zone !== zoneId);
    emit('change', { ...props.settings, zones });
}
</script>

<style scoped>
.pixi-zone-list-settings {
    display: flex;
    flex-direction: column;
    gap: .4cqh;
    margin: 0;
    padding: .6cqh .8cqh;
    border: 1px solid var(--line);
    border-radius: .8cqh;
    color: var(--ink, #f4f1ea);
    font-size: max(12px, 1.3cqh);
}

.pixi-zone-list-settings label { display: flex; align-items: center; gap: .6cqh; cursor: pointer; }
</style>
