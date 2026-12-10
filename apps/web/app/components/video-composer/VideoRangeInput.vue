<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { snapVideoRange } from '~/utils/video-range-snap'

const props = withDefaults(defineProps<{
  value?: number
  min?: number | string
  max?: number | string
  step?: number | string
  snapStep?: number
  snapPoints?: number[]
}>(), { value: 0, min: 0, max: 100, step: 1 })

const minimum = computed(() => Number(props.min))
const maximum = computed(() => Number(props.max))
const emit = defineEmits<{ input: [event: Event] }>()
const pointerInput = ref(false)
const bypassSnap = ref(false)
const handleInput = (event: Event) => {
  const input = event.target as HTMLInputElement
  if (pointerInput.value && !bypassSnap.value) {
    input.value = String(snapVideoRange(Number(input.value), minimum.value, maximum.value, Number(props.step) || 1, props.snapStep, props.snapPoints))
  }
  emit('input', event)
}
const position = computed(() => Math.max(0, Math.min(100, (props.value - minimum.value) / Math.max(.000001, maximum.value - minimum.value) * 100)))
const zero = computed(() => Math.max(0, Math.min(100, (0 - minimum.value) / Math.max(.000001, maximum.value - minimum.value) * 100)))
const style = computed<CSSProperties>(() => ({
  '--video-range-start': `${Math.min(position.value, zero.value)}%`,
  '--video-range-end': `${Math.max(position.value, zero.value)}%`
} as CSSProperties))
</script>

<template>
  <input
    class="video-range-input" type="range" :min="min" :max="max" :step="step" :value="value"
    :style="style"
    @pointerdown="pointerInput = true; bypassSnap = $event.altKey"
    @pointermove="bypassSnap = $event.altKey"
    @keydown="pointerInput = false"
    @blur="pointerInput = false"
    @input="handleInput">
</template>

<style scoped>
.video-range-input {
  --video-range-track: color-mix(in srgb, var(--filter-overlay-panel-color) 7%, transparent);
  --video-range-fill: color-mix(in srgb, var(--filter-overlay-panel-color) 14%, transparent);
  --video-range-fill-hover: color-mix(in srgb, var(--filter-overlay-panel-color) 20%, transparent);
  --video-range-handle: color-mix(in srgb, var(--filter-overlay-panel-color) 32%, transparent);
  --video-range-handle-hover: color-mix(in srgb, var(--filter-overlay-panel-color) 46%, transparent);
  display: block;
  width: 100%;
  height: var(--video-control-height, 40px);
  margin: 0;
  border: 0;
  border-radius: calc(var(--radius)*1.5);
  appearance: none;
  -webkit-appearance: none;
  cursor: ew-resize;
  outline: 0;
  background: linear-gradient(to right, var(--video-range-track) 0 var(--video-range-start), var(--video-range-fill) var(--video-range-start) var(--video-range-end), var(--video-range-track) var(--video-range-end) 100%);
  transition-property: background-color;
  transition-duration: .12s
}

.video-range-input:hover {
  background: linear-gradient(to right, var(--video-range-track) 0 var(--video-range-start), var(--video-range-fill-hover) var(--video-range-start) var(--video-range-end), var(--video-range-track) var(--video-range-end) 100%)
}

.video-range-input::-webkit-slider-runnable-track {
  height: 100%;
  background: transparent
}

.video-range-input::-moz-range-track {
  height: 100%;
  background: transparent
}

.video-range-input::-webkit-slider-thumb {
  width: 2px;
  height: 16px;
  margin-top: calc((var(--video-control-height, 40px) - 16px) / 2);
  border: 0;
  border-radius: 1px;
  appearance: none;
  -webkit-appearance: none;
  background: var(--video-range-handle);
  opacity: 0;
  transition-property: background-color, opacity;
  transition-duration: .12s
}

.video-range-input::-moz-range-thumb {
  width: 2px;
  height: 16px;
  border: 0;
  border-radius: 1px;
  background: var(--video-range-handle);
  opacity: 0;
  transition-property: background-color, opacity;
  transition-duration: .12s
}

.video-range-input:hover::-webkit-slider-thumb {
  background: var(--video-range-handle-hover);
  opacity: 1
}

.video-range-input:hover::-moz-range-thumb {
  background: var(--video-range-handle-hover);
  opacity: 1
}

.video-range-input:focus-visible {
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--filter-overlay-panel-color) 62%, transparent)
}

.video-range-input:disabled {
  cursor: not-allowed;
  opacity: .4
}

@media (hover: none), (pointer: coarse) {
  .video-range-input {
    
    height: var(--range-control-height-mobile);
    min-height: max-content;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    
  }

  .video-range-input::-webkit-slider-thumb {
    width: 28px;
    height: 28px;
    margin-top: calc((var(--range-control-height-mobile) - 28px) / 2);
    border-radius: 14px;
    background: transparent;
    opacity: 1
  }

  .video-range-input::-moz-range-thumb {
    width: 28px;
    height: 28px;
    border-radius: 14px;
    background: transparent;
    opacity: 1
  }
}


/* Preserve the rounded fallback; compensate squircle corners optically. */
@supports (corner-shape: squircle) {
.video-range-input {
  border-radius: calc(calc(var(--radius)*1.5) * var(--squircle-radius-compensation));
  corner-shape: squircle;
}

.video-range-input::-webkit-slider-thumb {
  border-radius: calc(1px * var(--squircle-radius-compensation));
  corner-shape: squircle;
}

.video-range-input::-moz-range-thumb {
  border-radius: calc(1px * var(--squircle-radius-compensation));
  corner-shape: squircle;
}

@media (hover: none), (pointer: coarse) {
.video-range-input::-webkit-slider-thumb {
  border-radius: calc(14px * var(--squircle-radius-compensation));
  corner-shape: squircle;
}
.video-range-input::-moz-range-thumb {
  border-radius: calc(14px * var(--squircle-radius-compensation));
  corner-shape: squircle;
}
}
}
</style>
