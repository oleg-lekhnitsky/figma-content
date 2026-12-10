<script setup lang="ts">
export interface RolePickerOption {
  value: string
  label: string
  description: string
  separated?: boolean
}

const props = withDefaults(defineProps<{
  modelValue: string
  options: readonly RolePickerOption[]
  open?: boolean
  ariaLabel?: string
  menuWidth?: number | 'content'
  teleportTo?: string | HTMLElement
}>(), {
  open: false,
  ariaLabel: 'Role',
  menuWidth: 'content'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:open': [value: boolean]
}>()

const selectedOption = computed(() => props.options.find(option => option.value === props.modelValue) ?? props.options[0])
</script>

<template>
  <AppDropdownMenu
    :open="open"
    :width="menuWidth"
    :teleport-to="teleportTo"
    content-class="app-role-picker-menu"
    @update:open="emit('update:open', $event)"
  >
    <template #trigger="{ triggerProps }">
      <button v-bind="triggerProps" class="panel-field panel-dropdown-trigger app-role-picker-trigger" type="button" :aria-label="ariaLabel">
        <span>{{ selectedOption?.label }}</span>
        <span class="filter-dropdown-chevron" aria-hidden="true" />
      </button>
    </template>
    <template #default>
      <button
        v-for="option in options"
        :key="option.value"
        class="app-role-picker-option"
        :class="{ 'is-separated': option.separated }"
        role="menuitemradio"
        type="button"
        :aria-checked="modelValue === option.value"
        @click="emit('update:modelValue', option.value)"
      >
        <span class="app-role-picker-copy">
          <strong>{{ option.label }}</strong>
          <small v-if="option.description">{{ option.description }}</small>
        </span>
      </button>
    </template>
  </AppDropdownMenu>
</template>

<style scoped>
.app-role-picker-trigger { width: 100%; }

.app-role-picker-option {
  --menu-row-height: auto;
  --menu-inset: var(--filter-option-padding);
  --menu-item-padding-inline: calc(var(--filter-option-padding) * 1.5);
}

.app-role-picker-option.is-separated {
  margin-top: calc(var(--filter-option-gap) / 2);
  border-top: var(--filter-hairline) solid var(--filter-overlay-border-color);
}

.app-role-picker-copy {
  min-width: 0;
  width: 100%;
  display: grid;
  gap: calc(var(--filter-option-gap) / 2);
  white-space: normal;
  overflow-wrap: anywhere;
}

.app-role-picker-copy strong {
  font: inherit;
  font-weight: 500;
  line-height: 1.1;
}

.app-role-picker-copy small {
  color: inherit;
  opacity: .62;
  font-size: var(--font-size-caption);
  font-weight: 400;
  letter-spacing: var(--letter-spacing-caption);
  line-height: 1.2;
}
</style>
