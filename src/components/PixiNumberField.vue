<template>
  <div class="pixi-number-field" role="group" :aria-label="label">
    <label>
      <span v-if="label">{{ label }}</span>
      <input
        ref="field"
        type="number"
        step="1"
        inputmode="numeric"
        :min="minimum ?? undefined"
        :max="maximum ?? undefined"
        :value="modelValue"
        :aria-invalid="reason ? 'true' : 'false'"
        @input="typed($event.target.value)"
        @change="clamp && set(whole($event.target.value))"
        @keydown.enter.prevent="confirm"
      >
    </label>
    <span class="pixi-number-steps">
      <button type="button" data-step="down" :aria-label="labels.zoneCountLess" :disabled="minimum != null && current <= minimum" @click="set(current - 1)">
        ▼
      </button>
      <button type="button" data-step="up" :aria-label="labels.zoneCountMore" :disabled="maximum != null && current >= maximum" @click="set(current + 1)">
        ▲
      </button>
    </span>
    <template v-if="shortcuts">
      <button v-if="minimum != null" type="button" data-shortcut="minimum" @click="set(minimum)">
        {{ labels.numberMinimum }}
      </button>
      <button v-if="maximum != null" type="button" data-shortcut="maximum" @click="set(maximum)">
        {{ labels.numberMaximum }}
      </button>
    </template>
    <button v-if="action" type="button" class="suggested" data-confirm :disabled="busy || Boolean(outside)" @click="confirm">
      {{ action.replace('{count}', String(current)) }}
    </button>
    <p v-if="reason" class="pixi-number-reason" role="alert">
      {{ reason }}
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';

/**
 * The table's one field for a whole number: typed, or one step up and down.
 * Neither end needs to be known. `shortcuts` adds a button for each end that
 * is; `clamp` brings a number typed past an end back to it, otherwise what was
 * typed stays, with the reason it does not fit (`error`: the host's own, for
 * the number it refused). `action` ("Cast with X = {count}") adds the button
 * that sends it, as Enter does.
 */
const props = defineProps({
    modelValue: { required: true, type: [Number, String] },
    labels: { required: true, type: Object },
    label: { default: '', type: String },
    minimum: { default: null, type: Number },
    maximum: { default: null, type: Number },
    shortcuts: { default: false, type: Boolean },
    clamp: { default: false, type: Boolean },
    action: { default: '', type: String },
    error: { default: '', type: String },
    busy: { default: false, type: Boolean },
    focused: { default: false, type: Boolean },
});
const emit = defineEmits(['update:modelValue', 'confirm']);

const field = ref(null);
const within = value => Math.max(props.minimum ?? -Infinity, Math.min(props.maximum ?? Infinity, value));
const whole = typed => {
    const value = Math.floor(Number(typed));
    return Number.isFinite(value) && typed !== '' ? value : props.minimum ?? 0;
};
const current = computed(() => within(whole(props.modelValue)));
const outside = computed(() => {
    if (props.clamp) return '';
    const value = Number(props.modelValue);
    if (props.modelValue === '' || !Number.isInteger(value)) return props.labels.numberWhole;
    if (props.minimum != null && value < props.minimum) return props.labels.numberTooLow.replace('{count}', String(props.minimum));
    if (props.maximum != null && value > props.maximum) return props.labels.numberTooHigh.replace('{count}', String(props.maximum));
    return '';
});
const reason = computed(() => outside.value || props.error);

const set = value => emit('update:modelValue', within(value));
const typed = text => emit('update:modelValue', text === '' ? '' : Number(text));
function confirm() {
    if (props.busy || outside.value) return;
    emit('confirm', current.value);
}

onMounted(() => {
    if (!props.focused) return;
    field.value.focus();
    field.value.select();
});
</script>

<style scoped>
.pixi-number-field,
.pixi-number-field label { display: inline-flex; flex-wrap: wrap; align-items: center; gap: .6em; }
.pixi-number-field input { width: 4.5em; font-variant-numeric: tabular-nums; }
.pixi-number-field input::-webkit-inner-spin-button { appearance: none; }
.pixi-number-field input { appearance: textfield; }
.pixi-number-steps { display: inline-flex; gap: .3em; }
.pixi-number-field .pixi-number-steps button { min-width: 2.4em; min-height: 2.4em; padding: 0; line-height: 1; }
.pixi-number-reason { flex-basis: 100%; margin: 0; color: #f4b8a8; }
</style>
