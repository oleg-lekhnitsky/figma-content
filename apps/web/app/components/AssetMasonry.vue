<script setup lang="ts" generic="T extends AssetMasonryItem">
import type { RouteLocationRaw } from 'vue-router'
import { Heart, Plus } from 'reicon-vue'
// import { Figma } from 'reicon-vue'
import type { BoardViewSettings } from '@content-library/shared'
import type { AssetMasonryItem } from '../types/asset-masonry'
import { boardViewStyle } from '../utils/board-view-style'

defineSlots<{
  details(props: { asset: T }): unknown
  previewActions(props: { asset: T }): unknown
  actions(props: { asset: T }): unknown
}>()

const props = withDefaults(defineProps<{
  assets: T[]
  interactive?: boolean
  hidden?: boolean
  label?: string
  headingTag?: 'h2' | 'h3' | 'h4'
  layout?: 'masonry' | 'column'
  selectable?: boolean
  selectedIds?: string[]
  reorderable?: boolean
  rowFlow?: boolean
  stableColumns?: boolean
  animateChanges?: boolean
  canApprove?: boolean
  canAdd?: boolean | ((asset: T) => boolean)
  editableTitles?: boolean
  playVideos?: boolean
  instantOpen?: boolean
  instantCards?: boolean
  viewSettings?: BoardViewSettings
}>(), {
  interactive: false,
  hidden: false,
  label: 'Assets',
  headingTag: 'h2',
  layout: 'masonry',
  selectable: false,
  selectedIds: () => [],
  reorderable: false,
  rowFlow: false,
  stableColumns: false,
  animateChanges: false,
  canApprove: false,
  canAdd: false,
  editableTitles: false,
  playVideos: true,
  instantOpen: false,
  instantCards: false
})
const emit = defineEmits<{
  ready: []
  toggleSelection: [asset: T]
  reorder: [fromIndex: number, toIndex: number]
  toggleApproval: [asset: T]
  addToBoard: [asset: T]
  rename: [asset: T, title: string]
  open: [id: string]
}>()
const inheritedViewSettings = inject<Ref<BoardViewSettings> | undefined>('boardViewSettings', undefined)
const effectiveViewSettings = computed(() => props.viewSettings ?? inheritedViewSettings?.value)
const previewSizes = computed(() => props.layout === 'column' ? 'min(760px, 100vw)' : '(max-width: 900px) 33vw, 320px')
const mediaSource = (asset: T) => props.layout === 'column'
  ? asset.preview2xUrl ?? asset.originalUrl ?? asset.previewUrl
  : asset.previewUrl
const mediaFallbacks = (asset: T) => {
  const source = mediaSource(asset)
  const fallbacks = props.layout === 'column'
    ? [asset.originalUrl, asset.previewUrl]
    : [asset.originalUrl]
  return [...new Set(fallbacks.filter((fallback): fallback is string => Boolean(fallback) && fallback !== source))]
}
const mediaLoading = (index: number): 'eager' | 'lazy' => index < (props.instantCards ? 24 : 7) ? 'eager' : 'lazy'
const mediaFetchPriority = (index: number): 'high' | 'auto' => index < (props.instantCards ? 12 : 7) ? 'high' : 'auto'

const route = useRoute()
const loadedImages = reactive(new Set<string>())
const selectedIdSet = computed(() => new Set(props.selectedIds))
const isSelected = (id: string) => selectedIdSet.value.has(id)
const canAddAsset = (asset: T) => typeof props.canAdd === 'function' ? props.canAdd(asset) : props.canAdd
// Open in Figma is temporarily hidden from masonry-card quick actions.
const hasQuickActions = (asset: T) => Boolean(props.canApprove || canAddAsset(asset))
const masonry = ref<HTMLElement | null>(null)
const layoutReady = ref(false)
const renderedAssets = shallowRef<T[]>([...props.assets])
const draggedId = ref<string | null>(null)
const draggedOriginalIndex = ref<number | null>(null)
const dropIndex = ref<number | null>(null)
const pointerDragging = ref(false)
let resizeObserver: ResizeObserver | undefined
let measureFrame = 0
let revealFrame = 0
let mediaRevealFrame = 0
let layoutLocked = false
const pendingLoadedImages = new Set<string>()
let touchPointerId: number | undefined
const quickActionsAssetId = ref<string | null>(null)
let quickActionsTimer: ReturnType<typeof setTimeout> | undefined
let quickActionsPointerId: number | undefined
let quickActionsStartX = 0
let quickActionsStartY = 0
let suppressNextOpenId: string | null = null
let suppressNextOpenTimer: ReturnType<typeof setTimeout> | undefined
let activeViewTransition: { finished: Promise<void>; skipTransition?: () => void } | undefined
const assetLink = (id: string): RouteLocationRaw => ({ path: '/library', query: { ...route.query, asset: id } })
const openAsset = (event: MouseEvent, id: string) => {
  if (suppressNextOpenId === id) {
    event.preventDefault()
    event.stopPropagation()
    clearTimeout(suppressNextOpenTimer)
    suppressNextOpenId = null
    return
  }
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (!props.instantOpen) return
  event.preventDefault()
  const transitionDocument = document as Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void>; skipTransition?: () => void } }
  if (!transitionDocument.startViewTransition || !window.matchMedia('(max-width: 760px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    emit('open', id)
    return
  }
  const media = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('img,video')
  if (!media) {
    emit('open', id)
    return
  }
  media.style.viewTransitionName = 'asset-preview'
  try {
    activeViewTransition?.skipTransition?.()
    const transition = transitionDocument.startViewTransition(async () => {
      emit('open', id)
      media.style.viewTransitionName = ''
      await nextTick()
    })
    activeViewTransition = transition
    transition.finished.catch(() => undefined).finally(() => {
      media.style.viewTransitionName = ''
      if (activeViewTransition === transition) activeViewTransition = undefined
    })
  } catch {
    media.style.viewTransitionName = ''
    activeViewTransition = undefined
    emit('open', id)
  }
}
const cancelQuickActionsHold = () => {
  clearTimeout(quickActionsTimer)
  quickActionsTimer = undefined
  quickActionsPointerId = undefined
}
const suppressNextOpen = (id: string) => {
  clearTimeout(suppressNextOpenTimer)
  suppressNextOpenId = id
  suppressNextOpenTimer = setTimeout(() => { suppressNextOpenId = null }, 800)
}
const startQuickActionsHold = (event: PointerEvent, asset: T) => {
  if (event.pointerType !== 'touch' || !event.isPrimary || event.button !== 0 || !props.interactive || !hasQuickActions(asset) || props.reorderable) return
  cancelQuickActionsHold()
  if (quickActionsAssetId.value !== asset.id) quickActionsAssetId.value = null
  quickActionsPointerId = event.pointerId
  quickActionsStartX = event.clientX
  quickActionsStartY = event.clientY
  quickActionsTimer = setTimeout(() => {
    quickActionsTimer = undefined
    quickActionsAssetId.value = asset.id
    suppressNextOpen(asset.id)
  }, 500)
}
const openQuickActionsContextMenu = (event: MouseEvent, asset: T) => {
  if (!props.interactive || !hasQuickActions(asset) || props.reorderable) return
  event.preventDefault()
  cancelQuickActionsHold()
  quickActionsAssetId.value = asset.id
  suppressNextOpen(asset.id)
}
const moveQuickActionsHold = (event: PointerEvent) => {
  if (event.pointerId !== quickActionsPointerId) return
  if (Math.hypot(event.clientX - quickActionsStartX, event.clientY - quickActionsStartY) > 10) cancelQuickActionsHold()
}
const finishQuickActionsHold = (event: PointerEvent) => {
  if (event.pointerId !== quickActionsPointerId) return
  cancelQuickActionsHold()
}
const preventNativeCardSelection = (event: Event) => {
  if (!window.matchMedia('(hover: none), (pointer: coarse)').matches) return
  if ((event.target as HTMLElement).closest('input,textarea,[contenteditable="true"]')) return
  event.preventDefault()
}
const commitTitle = (asset: T, event: Event) => {
  const input = event.currentTarget as HTMLInputElement
  const title = input.value.trim()
  if (!title) {
    input.value = asset.title
    return
  }
  if (title !== asset.title) emit('rename', asset, title)
}
const handleTitleKeydown = (asset: T, event: KeyboardEvent) => {
  const input = event.currentTarget as HTMLInputElement
  if (event.key === 'Escape') {
    event.preventDefault()
    input.value = asset.title
    input.blur()
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    input.blur()
  }
}
const moveDraggedTo = (index: number) => {
  if (!draggedId.value) return
  const fromIndex = renderedAssets.value.findIndex(asset => asset.id === draggedId.value)
  if (fromIndex < 0 || fromIndex === index) return
  const next = [...renderedAssets.value]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return
  next.splice(index, 0, moved)
  renderedAssets.value = next
  dropIndex.value = index
  nextTick(measureCards)
}
const finishDrag = (restore = true) => {
  if (restore) renderedAssets.value = [...props.assets]
  pointerDragging.value = false
  draggedId.value = null
  draggedOriginalIndex.value = null
  dropIndex.value = null
}
const commitReorder = () => {
  if (!draggedId.value || draggedOriginalIndex.value === null) return
  const fromIndex = draggedOriginalIndex.value
  const toIndex = renderedAssets.value.findIndex(asset => asset.id === draggedId.value)
  finishDrag(false)
  if (toIndex >= 0 && fromIndex !== toIndex) emit('reorder', fromIndex, toIndex)
}
const startPointerDrag = (event: PointerEvent, index: number) => {
  if (!props.reorderable || event.button !== 0) return
  event.preventDefault()
  touchPointerId = event.pointerId
  draggedId.value = renderedAssets.value[index]?.id ?? null
  if (!draggedId.value) return
  pointerDragging.value = true
  draggedOriginalIndex.value = props.assets.findIndex(item => item.id === draggedId.value)
  dropIndex.value = index
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
const startMouseDrag = (event: PointerEvent, index: number) => {
  if (event.pointerType !== 'mouse' || (event.target as HTMLElement).closest('button,a,input,select,textarea')) return
  startPointerDrag(event, index)
}
const startTouchDrag = (event: PointerEvent, index: number) => {
  if (event.pointerType === 'mouse') return
  startPointerDrag(event, index)
}
const movePointerDrag = (event: PointerEvent) => {
  if (event.pointerId !== touchPointerId || !draggedId.value) return
  event.preventDefault()
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.asset-card[data-asset-id]')
  if (!target || !masonry.value?.contains(target)) return
  const targetIndex = renderedAssets.value.findIndex(asset => asset.id === target.dataset.assetId)
  if (targetIndex >= 0) moveDraggedTo(targetIndex)
}
const finishPointerDrag = (event: PointerEvent) => {
  if (event.pointerId !== touchPointerId) return
  touchPointerId = undefined
  pointerDragging.value = false
  commitReorder()
}
const cancelPointerDrag = (event: PointerEvent) => {
  if (event.pointerId !== touchPointerId) return
  touchPointerId = undefined
  pointerDragging.value = false
  commitReorder()
}
const handlePointerCaptureLost = (event: PointerEvent) => {
  if (event.pointerId !== touchPointerId) return
  touchPointerId = undefined
  pointerDragging.value = false
  commitReorder()
}
const revealLayout = () => {
  layoutReady.value = true
  emit('ready')
}
const measureCards = () => {
  if (layoutLocked) return
  cancelAnimationFrame(measureFrame)
  cancelAnimationFrame(revealFrame)
  measureFrame = requestAnimationFrame(() => {
    const root = masonry.value
    if (!root) return
    if (props.rowFlow) {
      root.classList.remove('is-masonry')
      revealFrame = requestAnimationFrame(revealLayout)
      return
    }
    const styles = getComputedStyle(root)
    const rowHeight = Number.parseFloat(styles.gridAutoRows) || 1
    const rowGap = Number.parseFloat(styles.rowGap) || 0
    const seamless = effectiveViewSettings.value?.gap === 'none'
    for (const card of root.querySelectorAll<HTMLElement>('.asset-card')) {
      const exactRows = (card.getBoundingClientRect().height + rowGap) / (rowHeight + rowGap)
      const rows = String(Math.max(1, seamless ? Math.floor(exactRows) : Math.ceil(exactRows)))
      if (card.style.getPropertyValue('--card-rows') !== rows) card.style.setProperty('--card-rows', rows)
    }
    root.classList.add('is-masonry')
    revealFrame = requestAnimationFrame(revealLayout)
  })
}
const syncLoadedImages = () => {
  const root = masonry.value
  if (!root) return
  for (const media of root.querySelectorAll<HTMLImageElement | HTMLVideoElement>('.preview :is(img,video)[data-asset-id]')) {
    const id = media.dataset.assetId
    const ready = media instanceof HTMLVideoElement ? media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA : media.complete && media.naturalWidth > 0
    if (id && ready) markImageLoaded(id)
  }
}
const observeCards = () => {
  resizeObserver?.disconnect()
  if (!masonry.value) return
  resizeObserver = new ResizeObserver(measureCards)
  resizeObserver.observe(masonry.value)
  for (const card of masonry.value.querySelectorAll('.asset-card')) resizeObserver.observe(card)
  syncLoadedImages()
  measureCards()
}
const freezeCardsForLeave = () => {
  const root = masonry.value
  if (!root) return
  const rootRect = root.getBoundingClientRect()
  const cards = [...root.querySelectorAll<HTMLElement>('.asset-card')]
  const cardRects = cards.map(card => card.getBoundingClientRect())
  root.style.position = 'relative'
  root.style.height = `${rootRect.height}px`
  cards.forEach((card, index) => {
    const styles = getComputedStyle(card)
    const rect = cardRects[index]
    if (!rect) return
    card.style.position = 'absolute'
    card.style.left = `${rect.left - rootRect.left}px`
    card.style.top = `${rect.top - rootRect.top}px`
    card.style.width = `${rect.width}px`
    card.style.height = `${rect.height}px`
    card.style.boxSizing = 'border-box'
    card.style.transform = 'none'
    card.style.opacity = styles.opacity
    card.style.transition = 'none'
  })
}
const releaseFrozenCards = () => {
  const root = masonry.value
  if (!root) return
  root.style.removeProperty('position')
  root.style.removeProperty('height')
  for (const card of root.querySelectorAll<HTMLElement>('.asset-card')) {
    card.style.removeProperty('position')
    card.style.removeProperty('left')
    card.style.removeProperty('top')
    card.style.removeProperty('width')
    card.style.removeProperty('height')
    card.style.removeProperty('box-sizing')
    card.style.removeProperty('transform')
    card.style.removeProperty('opacity')
    card.style.removeProperty('transition')
  }
}
watch(() => props.hidden, async hidden => {
  if (hidden && layoutReady.value) {
    layoutLocked = true
    cancelAnimationFrame(measureFrame)
    cancelAnimationFrame(revealFrame)
    resizeObserver?.disconnect()
    freezeCardsForLeave()
    return
  }
  if (!hidden) {
    releaseFrozenCards()
    if (!draggedId.value) renderedAssets.value = [...props.assets]
    layoutLocked = false
    await nextTick()
    observeCards()
  }
}, { flush: 'sync' })
const markImageLoaded = (id: string) => {
  if (loadedImages.has(id) || pendingLoadedImages.has(id)) return
  pendingLoadedImages.add(id)
  if (mediaRevealFrame) return
  mediaRevealFrame = requestAnimationFrame(() => {
    mediaRevealFrame = requestAnimationFrame(() => {
      for (const loadedId of pendingLoadedImages) loadedImages.add(loadedId)
      pendingLoadedImages.clear()
      mediaRevealFrame = 0
      nextTick(measureCards)
    })
  })
}
const projectAndTags = (asset: AssetMasonryItem) => {
  const tags = (asset.asset_tags ?? []).slice(0, 2).map(link => link.tags?.name).filter(Boolean)
  return `${asset.projects?.name ?? 'No project'}${tags.length ? ` · ${tags.join(', ')}` : ''}`
}
const viewStyle = computed(() => {
  const view = effectiveViewSettings.value
  if (!view) return undefined
  return boardViewStyle(view)
})
watch([() => props.assets, () => props.rowFlow], async () => {
  if (props.hidden || layoutLocked) return
  if (!draggedId.value) renderedAssets.value = [...props.assets]
  await nextTick()
  observeCards()
})
onMounted(() => {
  observeCards()
})
onBeforeUnmount(() => {
  cancelQuickActionsHold()
  clearTimeout(suppressNextOpenTimer)
  cancelAnimationFrame(measureFrame)
  cancelAnimationFrame(revealFrame)
  cancelAnimationFrame(mediaRevealFrame)
  activeViewTransition?.skipTransition?.()
  resizeObserver?.disconnect()
})
</script>

<template>
  <section ref="masonry" class="asset-masonry" :class="{ 'cards-hidden': !layoutReady, 'cards-leaving': hidden, 'instant-cards': instantCards, 'column-layout': layout === 'column', 'stable-columns': stableColumns, 'custom-view': effectiveViewSettings, 'hide-text': effectiveViewSettings && !effectiveViewSettings.showText, 'is-arranging': reorderable }" :style="viewStyle" :aria-label="label">
    <article
      v-for="(asset, index) in renderedAssets" :key="asset.id" class="asset-card"
      :class="{ 'is-priority': index < 7, 'is-selected': isSelected(asset.id), 'is-dragging': draggedId === asset.id, 'is-pointer-dragging': pointerDragging && draggedId === asset.id, 'is-drop-target': dropIndex === index && draggedId !== asset.id, 'has-quick-actions': quickActionsAssetId === asset.id, 'can-add': canAddAsset(asset) }"
      :data-asset-id="asset.id"
      :style="{ '--media-stagger': instantCards ? '0ms' : `${Math.min(index * 35, 280)}ms` }"
      @pointerdown="startMouseDrag($event, index)" @pointermove="movePointerDrag" @pointerup="finishPointerDrag"
      @pointercancel="cancelPointerDrag" @lostpointercapture="handlePointerCaptureLost"
      @selectstart="preventNativeCardSelection" @dragstart="preventNativeCardSelection">
      <div
        class="preview" :class="{ 'is-loading': !instantCards && !loadedImages.has(asset.id), 'has-context-actions': interactive && !reorderable && hasQuickActions(asset) }"
        :style="{ aspectRatio: `${asset.width} / ${asset.height}` }"
        @pointerdown="startQuickActionsHold($event, asset)" @pointermove="moveQuickActionsHold"
        @pointerup="finishQuickActionsHold" @pointercancel="cancelQuickActionsHold"
        @contextmenu="openQuickActionsContextMenu($event, asset)">
        <NuxtLink v-if="interactive" class="preview-link" :to="assetLink(asset.id)" :aria-label="`View ${asset.title}`" @click="openAsset($event, asset.id)">
          <AssetMedia :class="{ 'is-loaded': instantCards || loadedImages.has(asset.id) }" :data-asset-id="asset.id" :src="mediaSource(asset)" :fallback-srcs="mediaFallbacks(asset)" :sizes="previewSizes" :mime-type="asset.mime_type" :width="asset.width" :height="asset.height" :alt="`Preview of ${asset.title}`" :loading="mediaLoading(index)" :fetchpriority="mediaFetchPriority(index)" :autoplay="playVideos" @load="markImageLoaded(asset.id)" />
        </NuxtLink>
        <AssetMedia v-else :class="{ 'is-loaded': instantCards || loadedImages.has(asset.id) }" :data-asset-id="asset.id" :src="mediaSource(asset)" :fallback-srcs="mediaFallbacks(asset)" :sizes="previewSizes" :mime-type="asset.mime_type" :width="asset.width" :height="asset.height" :alt="asset.title" :loading="mediaLoading(index)" :fetchpriority="mediaFetchPriority(index)" :autoplay="playVideos" @load="markImageLoaded(asset.id)" />
        <div v-if="interactive && hasQuickActions(asset)" class="card-quick-actions" role="group" :aria-label="`Actions for ${asset.title}`"><button v-if="canAddAsset(asset)" class="card-add-button" type="button" :aria-label="`Add ${asset.title} to a board`" title="Add to board" @pointerdown.stop @click.stop="emit('addToBoard', asset)"><Plus :size="17" aria-hidden="true" /></button><!-- Open in Figma is temporarily hidden from masonry cards.
        <a v-if="asset.figma_url" class="figma-button" :href="asset.figma_url" target="_blank" rel="noopener noreferrer" aria-label="Open in Figma" title="Open in Figma" @pointerdown.stop><Figma :size="16" aria-hidden="true" /></a>
        --><button v-if="canApprove" class="card-approval-toggle" type="button" :aria-pressed="asset.status === 'approved'" :aria-label="asset.status === 'approved' ? `Unlike ${asset.title}` : `Like ${asset.title}`" :title="asset.status === 'approved' ? 'Unlike' : 'Like'" @pointerdown.stop @click.stop="emit('toggleApproval', asset)"><Heart :size="16" :weight="asset.status === 'approved' ? 'Filled' : 'Outline'" aria-hidden="true" /></button></div>
        <div class="preview-actions"><slot name="previewActions" :asset="asset" /></div>
        <button v-if="selectable" class="selection-control" type="button" :class="{ active: isSelected(asset.id) }" :aria-label="`${isSelected(asset.id) ? 'Deselect' : 'Select'} ${asset.title}`" :aria-pressed="isSelected(asset.id)" @click="emit('toggleSelection', asset)" />
        <button
          v-if="reorderable" class="touch-reorder-handle" type="button" :aria-label="`Drag to reorder ${asset.title}`"
          @pointerdown.stop="startTouchDrag($event, index)" @pointermove.stop="movePointerDrag" @pointerup.stop="finishPointerDrag"
          @pointercancel.stop="cancelPointerDrag" @lostpointercapture="handlePointerCaptureLost" @click.prevent>
          <span aria-hidden="true" />
        </button>
      </div>
      <div class="card-body">
        <div>
          <component :is="headingTag" class="card-title" :title="asset.title">
            <input v-if="editableTitles" class="card-title-input" type="text" :value="asset.title" maxlength="160" :aria-label="`Rename ${asset.title}`" @click.stop @pointerdown.stop @change="commitTitle(asset, $event)" @keydown="handleTitleKeydown(asset, $event)">
            <NuxtLink v-else-if="interactive" :to="assetLink(asset.id)">{{ asset.title }}</NuxtLink><template v-else>{{ asset.title }}</template>
          </component>
          <slot name="details" :asset="asset"><p v-if="interactive">{{ projectAndTags(asset) }}</p><p v-else-if="asset.description">{{ asset.description }}</p></slot>
        </div>
        <slot name="actions" :asset="asset"><span v-if="interactive" class="card-meta card-status">{{ asset.status === 'approved' ? 'liked' : asset.status }}</span></slot>
      </div>
    </article>
  </section>
</template>

<style scoped>
.asset-masonry{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));column-gap:var(--space);align-items:start;opacity:1;transform:translateY(0);transition-property:opacity,transform;transition-duration:.18s,.22s;transition-timing-function:ease-out,cubic-bezier(.2,0,0,1)}.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,7),7),minmax(0,1fr));column-gap:var(--board-gap,var(--space))}.asset-masonry.is-masonry{grid-auto-flow:dense;grid-auto-rows:1px;row-gap:0}
.asset-masonry.stable-columns .asset-card:nth-child(7n + 1){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(7n + 2){grid-column:2}.asset-masonry.stable-columns .asset-card:nth-child(7n + 3){grid-column:3}.asset-masonry.stable-columns .asset-card:nth-child(7n + 4){grid-column:4}.asset-masonry.stable-columns .asset-card:nth-child(7n + 5){grid-column:5}.asset-masonry.stable-columns .asset-card:nth-child(7n + 6){grid-column:6}.asset-masonry.stable-columns .asset-card:nth-child(7n){grid-column:7}
.asset-masonry.column-layout{--column-viewport-margin:clamp(24px,6vh,64px);width:min(760px,100%);margin-inline:auto;grid-template-columns:minmax(0,1fr);row-gap:0}.asset-masonry.column-layout .asset-card{padding-bottom:var(--section-gap)}.asset-masonry.column-layout .preview{height:auto;max-height:calc(100vh - var(--column-viewport-margin)*2);max-height:calc(100dvh - var(--column-viewport-margin)*2);overflow:visible;clip-path:none;background:transparent}.asset-masonry.column-layout .preview:not(.is-loading){aspect-ratio:auto!important}.asset-masonry.column-layout .preview :is(img,video){width:auto;height:auto;max-width:100%;max-height:calc(100vh - var(--column-viewport-margin)*2);max-height:calc(100dvh - var(--column-viewport-margin)*2);margin-inline:auto;border-radius:var(--radius);object-fit:contain}.asset-masonry.column-layout .card-body{flex-direction:column;align-items:center;justify-content:center;text-align:center}
.asset-masonry.column-layout .preview :deep(.asset-media-picture img){width:auto;height:auto;max-width:100%;max-height:calc(100vh - var(--column-viewport-margin)*2);max-height:calc(100dvh - var(--column-viewport-margin)*2);margin-inline:auto;border-radius:var(--radius);object-fit:contain}
.asset-card{position:relative;min-width:0;padding-bottom:calc(var(--space)*2);color:inherit;background:transparent;opacity:0;transform:translateY(16px);transition-property:opacity,transform;transition-duration:.18s,.22s;transition-delay:var(--media-stagger,0ms);transition-timing-function:ease-out,cubic-bezier(.2,0,0,1)}.asset-masonry:not(.cards-hidden) .asset-card{opacity:1;transform:translateY(0)}.asset-masonry.is-masonry .asset-card{grid-row-end:span var(--card-rows)}
.asset-masonry.instant-cards .asset-card{opacity:1;transform:none;transition:none}
.asset-masonry.is-arranging .asset-card{cursor:grab}.asset-masonry.is-arranging .asset-card:active{cursor:grabbing}.asset-card.is-dragging{opacity:.35}.asset-card.is-pointer-dragging{pointer-events:none}.asset-card.is-drop-target .preview{box-shadow:0 0 0 3px var(--color-accent)}
.asset-masonry.is-arranging .preview :is(img,video){-webkit-user-drag:none;-webkit-user-select:none;user-select:none}
.asset-masonry.is-arranging .asset-card .preview{animation:arrange-wiggle 170ms ease-in-out infinite alternate;transform-origin:50% 45%}.asset-masonry.is-arranging .asset-card:nth-child(2n) .preview{animation-duration:190ms;animation-delay:-85ms;animation-direction:alternate-reverse}.asset-masonry.is-arranging .asset-card:nth-child(3n) .preview{animation-duration:155ms;animation-delay:-130ms}.asset-masonry.is-arranging .asset-card.is-dragging .preview{animation:none;rotate:0deg}@keyframes arrange-wiggle{from{rotate:-.7deg}to{rotate:.7deg}}
.preview{position:relative;overflow:hidden;border-radius:var(--board-radius,var(--radius));background:transparent;clip-path:inset(0 round var(--board-radius,var(--radius)))}.preview.is-loading{background:var(--color-surface)}
.asset-masonry.custom-view .card-status{display:none}.asset-masonry.hide-text .card-body{display:none}.asset-masonry.custom-view .asset-card{padding-bottom:var(--board-gap,var(--space))}
.preview-link,.preview picture{display:block;width:100%;height:100%}.preview-link:hover,.card-body a:hover{opacity:1}
.preview :is(img,video){display:block;width:100%;height:100%;object-fit:cover;opacity:1;transform:none}
.preview :deep(.asset-media-picture img){display:block;width:100%;height:100%;object-fit:cover;opacity:1;transform:none}
.card-body{display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space);padding-top:8px}.card-body>div{min-width:0;flex:1}.card-body .card-title,.card-body :deep(p){margin:0;font:inherit;letter-spacing:inherit}.card-title{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.card-title a{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.card-body a{text-decoration:none}.card-body :deep(p),.card-meta{opacity:.3}.card-meta{white-space:nowrap}.card-status{text-transform:capitalize}
.card-title-input{box-sizing:border-box;display:block;width:100%;min-width:0;overflow:hidden;padding:0;border:0;border-bottom:1px solid transparent;border-radius:0;color:inherit;background:transparent;font:inherit;font-weight:inherit;letter-spacing:inherit;line-height:inherit;text-overflow:ellipsis;white-space:nowrap}.card-title-input:focus{border-bottom-color:currentColor;outline:0;text-overflow:clip}.card-title-input:focus-visible{outline:0}
.card-quick-actions{position:absolute;z-index:2;left:50%;bottom:10px;display:flex;align-items:center;gap:calc(var(--space)/4);visibility:hidden;transform:translate(-50%,8px) scale(.96);pointer-events:none;transition:transform 150ms cubic-bezier(.2,0,0,1);transition-behavior:allow-discrete}
.figma-button,.card-approval-toggle,.card-add-button{width:32px;min-width:32px;min-height:32px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:999px;color:var(--material-tinted-fg);background:var(--material-tinted-bg);font-size:var(--font-size-label);text-decoration:none;white-space:nowrap;box-shadow:none;-webkit-backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation));backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation));transition:scale 150ms,background-color 150ms cubic-bezier(.2,0,0,1)}
.preview-actions{position:absolute;z-index:3;right:10px;bottom:10px;left:10px;display:flex;justify-content:center;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity 150ms,transform 150ms cubic-bezier(.2,0,0,1)}
.selection-control.selection-control{position:absolute;z-index:3;top:10px;right:10px;width:24px;height:24px;min-height:24px;padding:0;border:1px solid rgb(0 0 0/.35);border-radius:50%;background:rgb(255 255 255/.9);box-shadow:0 1px 4px rgb(0 0 0/.12);opacity:0;transition:opacity 120ms,scale 150ms,background-color 150ms,border-color 150ms}.selection-control.active{border-color:var(--color-fg);background:var(--color-fg);opacity:1}.selection-control:hover{border-color:var(--color-fg)}.selection-control:active{scale:.9}
.touch-reorder-handle{position:absolute;z-index:4;top:10px;left:10px;width:36px;height:36px;min-height:36px;display:none;place-items:center;padding:0;border-radius:50%;color:var(--material-tinted-fg);background:var(--material-tinted-bg);font-size:23px;line-height:1;touch-action:none;-webkit-appearance:none;appearance:none;-webkit-user-select:none;user-select:none;-webkit-backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation));backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation))}.touch-reorder-handle span{display:block;width:12px;height:18px;background:radial-gradient(circle,currentColor 2px,transparent 2.5px) center/6px 6px;pointer-events:none}
.figma-button:is(:hover,:focus-visible),.card-approval-toggle:is(:hover,:focus-visible),.card-add-button:is(:hover,:focus-visible){opacity:1;background:var(--material-tinted-hover-bg);-webkit-backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation));backdrop-filter:blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation))}.figma-button:active,.card-approval-toggle:active,.card-add-button:active{scale:.96}.figma-button:focus-visible,.card-approval-toggle:focus-visible,.card-add-button:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
@media(hover:hover) and (pointer:fine){.asset-card:hover .selection-control,.asset-card:focus-within .selection-control{opacity:1}.asset-card:hover .card-quick-actions,.asset-card:focus-within .card-quick-actions{visibility:visible;transform:translate(-50%,0) scale(1);pointer-events:auto}.asset-card:hover .preview-actions,.asset-card:focus-within .preview-actions{opacity:1;transform:translateY(0);pointer-events:auto}}
.asset-masonry.cards-hidden .asset-card{visibility:hidden}
.asset-masonry.cards-leaving:not(.cards-hidden){opacity:0;transform:translateY(16px);pointer-events:none}.asset-masonry.cards-leaving:not(.cards-hidden) .asset-card{transition-delay:0ms}
@media(max-width:2200px){.asset-masonry,.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,6),6),minmax(0,1fr))}.asset-masonry.stable-columns .asset-card:nth-child(n){grid-column:auto}.asset-masonry.stable-columns .asset-card:nth-child(6n + 1){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(6n + 2){grid-column:2}.asset-masonry.stable-columns .asset-card:nth-child(6n + 3){grid-column:3}.asset-masonry.stable-columns .asset-card:nth-child(6n + 4){grid-column:4}.asset-masonry.stable-columns .asset-card:nth-child(6n + 5){grid-column:5}.asset-masonry.stable-columns .asset-card:nth-child(6n){grid-column:6}}
@media(max-width:1680px){.asset-masonry,.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,5),5),minmax(0,1fr))}.asset-masonry.stable-columns .asset-card:nth-child(n){grid-column:auto}.asset-masonry.stable-columns .asset-card:nth-child(5n + 1){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(5n + 2){grid-column:2}.asset-masonry.stable-columns .asset-card:nth-child(5n + 3){grid-column:3}.asset-masonry.stable-columns .asset-card:nth-child(5n + 4){grid-column:4}.asset-masonry.stable-columns .asset-card:nth-child(5n){grid-column:5}}
@media(max-width:1280px){.asset-masonry,.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,4),4),minmax(0,1fr))}.asset-masonry.stable-columns .asset-card:nth-child(n){grid-column:auto}.asset-masonry.stable-columns .asset-card:nth-child(4n + 1){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(4n + 2){grid-column:2}.asset-masonry.stable-columns .asset-card:nth-child(4n + 3){grid-column:3}.asset-masonry.stable-columns .asset-card:nth-child(4n){grid-column:4}}
@media(max-width:900px){.asset-masonry,.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,3),3),minmax(0,1fr))}.asset-masonry.stable-columns .asset-card:nth-child(n){grid-column:auto}.asset-masonry.stable-columns .asset-card:nth-child(3n + 1){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(3n + 2){grid-column:2}.asset-masonry.stable-columns .asset-card:nth-child(3n){grid-column:3}}
@media(max-width:520px){.asset-masonry{--board-default-gap:var(--masonry-mobile-column-gap);width:calc(100% + var(--masonry-mobile-inline-bleed)*2);margin-inline:calc(var(--masonry-mobile-inline-bleed)*-1);grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--masonry-mobile-column-gap)}.asset-masonry,.asset-masonry.is-masonry{row-gap:var(--masonry-mobile-row-gap)}.asset-masonry.custom-view,.asset-masonry.custom-view.is-masonry{row-gap:0}.asset-card{padding-bottom:0}.preview{border-radius:var(--board-radius,var(--radius-mobile));clip-path:inset(0 round var(--board-radius,var(--radius-mobile)))}.asset-masonry.stable-columns .asset-card:nth-child(n){grid-column:auto}.asset-masonry.stable-columns .asset-card:nth-child(odd){grid-column:1}.asset-masonry.stable-columns .asset-card:nth-child(even){grid-column:2}.card-body{padding-top:var(--masonry-mobile-row-gap);padding-left:calc(var(--space)/4);font-size:var(--font-size-body-compact)}}
.asset-masonry.custom-view .preview{border-radius:var(--board-radius,var(--radius));clip-path:inset(0 round var(--board-radius,var(--radius)))}
.asset-masonry.custom-view.hide-text.is-masonry{overflow:hidden;border-radius:var(--board-radius,var(--radius));clip-path:inset(0 round var(--board-radius,var(--radius)))}
@media(max-width:520px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(min(var(--board-columns,2),2),minmax(0,1fr));column-gap:var(--board-gap,var(--space))}}
.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(7 + var(--board-column-offset,0)),9),minmax(0,1fr))}
@media(max-width:2200px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(6 + var(--board-column-offset,0)),8),minmax(0,1fr))}}
@media(max-width:1680px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(5 + var(--board-column-offset,0)),7),minmax(0,1fr))}}
@media(max-width:1280px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(4 + var(--board-column-offset,0)),6),minmax(0,1fr))}}
@media(max-width:900px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(3 + var(--board-column-offset,0)),5),minmax(0,1fr))}}
@media(max-width:520px){.asset-masonry.custom-view:not(.column-layout){grid-template-columns:repeat(clamp(1,calc(2 + var(--board-column-offset,0)),4),minmax(0,1fr))}}
@media(hover:none),(pointer:coarse){.selection-control.selection-control{opacity:1}.asset-card{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}.asset-card :is(input,textarea,[contenteditable="true"]){-webkit-user-select:text;user-select:text}.preview,.preview *{-webkit-touch-callout:none}.preview :is(img,video),.preview :deep(.asset-media-picture img){-webkit-user-drag:none}.asset-card:is(.has-quick-actions,:focus-within) .card-quick-actions{visibility:visible;transform:translate(-50%,0) scale(1);pointer-events:auto}.asset-card.can-add:not(.has-quick-actions):not(:focus-within) .card-quick-actions>:not(.card-add-button){display:none}.figma-button,.card-approval-toggle,.card-add-button{width:44px;min-width:44px;min-height:44px}.preview-actions{opacity:1;transform:none;pointer-events:auto}.touch-reorder-handle{display:grid}.preview-link,.preview-link:hover,.preview-link:active,.preview-link:focus{opacity:1}.preview :is(img,video){filter:none}}
@media(prefers-reduced-motion:reduce){.asset-masonry{transition:none}.asset-masonry.is-arranging .asset-card .preview{animation:none}.asset-card{opacity:1;transform:none;transition:none}.asset-masonry:is(.cards-hidden,.cards-leaving) .asset-card{visibility:hidden}.preview :is(img,video),.preview :deep(.asset-media-picture img){opacity:1;transform:none;transition:none}.figma-button,.card-approval-toggle,.card-add-button{transition-duration:.01ms}.preview-actions{transition:none}.figma-button:active,.card-approval-toggle:active,.card-add-button:active{scale:1}}

@supports (corner-shape: squircle) {
  .preview,
  .asset-masonry.custom-view .preview,
  .asset-masonry.custom-view.hide-text.is-masonry {
    border-radius: calc(var(--board-radius, var(--radius)) * var(--squircle-radius-compensation));
    corner-shape: squircle;
    clip-path: none;
  }

  .asset-masonry.column-layout .preview :is(img, video),
  .asset-masonry.column-layout .preview :deep(.asset-media-picture img) {
    border-radius: calc(var(--radius) * var(--squircle-radius-compensation));
    corner-shape: squircle;
  }

  @media (max-width: 520px) {
    .preview {
      border-radius: calc(var(--board-radius, var(--radius-mobile)) * var(--squircle-radius-compensation));
    }
  }
}
</style>
