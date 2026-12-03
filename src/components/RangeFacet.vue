<template>
  <div v-if="filterKey">
    <div class="w-full flex items-center justify-between mb-5 gap-2">
      <input 
        :value="draftBounds.min ?? min"
        type="text" 
        class="small"
        @input="trackBoundDraft('min', $event)"
        @change="updateBound('min', $event)"
        @blur="delete draftBounds.min"
      > - 
      <input
        :value="draftBounds.max ?? max"
        type="text"
        class="small"
        @input="trackBoundDraft('max', $event)"
        @change="updateBound('max', $event)"
        @blur="delete draftBounds.max"
      >
    </div>
    <div 
      v-if="facet.available?.value"
      class="px-1"
    >
      <Slider 
        :model-value="sliderModel"
        :tooltips="false"
        :max="facet.available?.value.upperBoundInclusive"
        :min="facet.available?.value.lowerBoundInclusive"
        @update:model-value="updateSlider"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DataObjectDoubleRangeFacetResult, PriceRangeFacetResult, ProductDataDoubleRangeFacetResult } from '@relewise/client';
import { computed, reactive, ref, toRefs, watch, type PropType } from 'vue';
import Slider from '@vueform/slider';

const props = defineProps({
    facet: { type: Object as PropType<PriceRangeFacetResult | ProductDataDoubleRangeFacetResult | DataObjectDoubleRangeFacetResult>, required: true },
    filterKey: String,
    filters: { type: Object as PropType<Record<string, string | string[]>>, required: true },
});

const min = ref<number | string>(0);
const max = ref<number | string>(0);
// Facet responses can refresh the applied range while the shopper is typing in another field.
const draftBounds = reactive<{ min?: string; max?: string }>({});

const sliderModel = ref<number[]>([0, 0]);

const { facet, filters } = toRefs(props);

const emit = defineEmits(['search']);

const availableMin = computed(() => facet.value.available?.value?.lowerBoundInclusive ?? 0);
const availableMax = computed(() => facet.value.available?.value?.upperBoundInclusive ?? 0);
const selectedRange = computed(() => props.filterKey ? filters.value[props.filterKey] : undefined);

// Reset the controls as soon as the selection clears, even before new facet data arrives.
// Only user edits submit changes, so restoring the controls does not issue another search.
watch([facet, () => !selectedRange.value], () => {
    const range = selectedRange.value;
    min.value = range ? Math.max(availableMin.value, Number(range[0])) : availableMin.value;
    max.value = range ? Math.min(availableMax.value, Number(range[1])) : availableMax.value;
    sliderModel.value = [min.value, max.value];
}, { immediate: true, deep: true });

function applyRange() {
    const filterKey = props.filterKey;
    if (!filterKey) return;

    const lower = Math.max(availableMin.value, Number(min.value));
    const upper = Math.min(availableMax.value, Number(max.value));
    if (!Number.isFinite(lower) || !Number.isFinite(upper)) return;

    if (lower === availableMin.value && upper === availableMax.value) {
        delete filters.value[filterKey];
    } else {
        filters.value[filterKey] = [String(lower), String(upper)];
    }

    emit('search', { name: facet.value.field, value: null });
}

function trackBoundDraft(name: 'min' | 'max', event: Event) {
    draftBounds[name] = (event.target as HTMLInputElement).value;
}

function updateBound(name: 'min' | 'max', event: Event) {
    const bound = name === 'min' ? min : max;
    bound.value = (event.target as HTMLInputElement).value;
    delete draftBounds[name];
    applyRange();
}

function updateSlider(value: number[]) {
    sliderModel.value = value;
    min.value = value[0] ?? 0;
    max.value = value[1] ?? 0;
    applyRange();
}

</script>
