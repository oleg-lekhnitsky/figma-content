/** Clip the visible media rectangle, excluding the empty space introduced by Fit. */
export const paintRoundedMedia = (
  context: CanvasRenderingContext2D, source: CanvasImageSource,
  sourceWidth: number, sourceHeight: number, width: number, height: number,
  fit: 'contain' | 'cover', radius: number,
) => {
  const scale = fit === 'cover'
    ? Math.max(width / sourceWidth, height / sourceHeight)
    : Math.min(width / sourceWidth, height / sourceHeight)
  const drawWidth = sourceWidth * scale, drawHeight = sourceHeight * scale
  const x = (width - drawWidth) / 2, y = (height - drawHeight) / 2
  const clipX = fit === 'contain' ? x : 0, clipY = fit === 'contain' ? y : 0
  const clipWidth = fit === 'contain' ? drawWidth : width, clipHeight = fit === 'contain' ? drawHeight : height
  context.save()
  context.beginPath()
  context.roundRect(clipX, clipY, clipWidth, clipHeight, Math.max(0, Math.min(radius, clipWidth / 2, clipHeight / 2)))
  context.clip()
  context.drawImage(source, x, y, drawWidth, drawHeight)
  context.restore()
}
