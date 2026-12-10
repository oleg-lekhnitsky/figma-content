<script setup lang="ts">
import type { AssetMasonryItem } from '~/types/asset-masonry'
import type { VideoTemplate } from '~/types/video-composer'

const props = defineProps<{ template: VideoTemplate; assets: AssetMasonryItem[] }>()
const emit = defineEmits<{ ready: [value: string] }>()
const canvas = ref<HTMLCanvasElement>()
const assetRef = computed(() => props.assets)
const previewTitle = ref('Preset frame')
const { settings, setCanvas, drawAt } = useVideoComposer(assetRef,previewTitle,props.template.id,{ maxPreviewDimension:360,preserveDrawingBuffer:true,transparentBackground:true,reactive:false,autoplay:false,strictErrors:true })
let cancelled=false
const queueHost=globalThis as typeof globalThis & { __videoPreviewQueue?: Promise<void> }

const firstVisibleTime=()=>{
  if(props.template.collection==='scale')return Math.max(.05,Math.min(
    settings.value.visibleCount*settings.value.staggerSeconds-.001,
    settings.value.secondsPerSlide*.6+settings.value.staggerSeconds
  ))
  if(props.template.collection==='flicker')return Math.max(.01,settings.value.secondsPerSlide/Math.max(1,settings.value.visibleCount)*(props.template.preset?.flickerEffect==='flip' ? .85 : .5))
  return .001
}

onMounted(() => {
  const previewQueue=(queueHost.__videoPreviewQueue||Promise.resolve()).then(async()=>{
    if(cancelled||!canvas.value)return
    settings.value.format='portrait-3-4'
    setCanvas(canvas.value)
    if(cancelled)return
    await drawAt(firstVisibleTime())
    if(!cancelled&&canvas.value)emit('ready',canvas.value.toDataURL('image/jpeg',.72))
  }).catch(()=>{})
  queueHost.__videoPreviewQueue=previewQueue
})
onBeforeUnmount(()=>{cancelled=true})
</script>

<template><canvas ref="canvas" class="video-preset-frame-canvas" /></template>
<style scoped>.video-preset-frame-canvas{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}</style>
