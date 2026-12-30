<template>
  <template v-for="(part, index) in parts" :key="index">
    <img v-if="part.url" class="pixi-mana-text" :src="part.url" :alt="part.text" :title="part.text">
    <template v-else>{{ part.text }}</template>
  </template>
</template>

<script setup>
import { computed } from 'vue';
import { pixiManaTextParts } from '../helpers/PixiTableChoice.mjs';

/** A sentence whose `{G}` are drawn as mana symbols. */
const props = defineProps({
    manaSymbolBaseUrl: { default: '', type: String },
    text: { default: '', type: String },
});
const parts = computed(() => pixiManaTextParts(props.text, props.manaSymbolBaseUrl));
</script>

<style scoped>
.pixi-mana-text { width: 1.15em; height: 1.15em; margin: 0 1px; vertical-align: -0.2em; }
</style>
