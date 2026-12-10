import { createVideoComposerEngine, type VideoComposerRuntimeOptions } from '~/utils/video-composer-engine'
import type { AssetMasonryItem } from '~/types/asset-masonry'

/** Vue owns the lifetime; rendering sessions can also run without a mounted UI. */
export const useVideoComposer = (assets: Ref<AssetMasonryItem[]>, boardTitle: Ref<string>, initialTemplateId = 'flicker-01', options: VideoComposerRuntimeOptions = {}) => {
  const engine = createVideoComposerEngine(assets, boardTitle, initialTemplateId, options)
  onBeforeUnmount(engine.dispose)
  return engine
}
