import type { Slide, SlideLayer } from '../../shared/domain'

interface SlideRendererProps {
  slide: Slide | null
  clearText?: boolean
  clearBackground?: boolean
  clearMedia?: boolean
  blackout?: boolean
  className?: string
  revision?: number
  selectedLayerIds?: Set<string>
  onLayerPointerDown?: (layer: SlideLayer, event: React.PointerEvent) => void
  onLayerSelect?: (layer: SlideLayer, event: React.MouseEvent) => void
}

export function mediaUrl(id: string): string {
  return `worshipsync-media://asset/${id}`
}

export function SlideRenderer({
  slide,
  clearText = false,
  clearBackground = false,
  clearMedia = false,
  blackout = false,
  className = '',
  revision = 0,
  selectedLayerIds,
  onLayerPointerDown,
  onLayerSelect
}: SlideRendererProps): React.JSX.Element {
  const transition = slide?.transition ?? 'cut'
  const duration = slide?.transitionDurationMs ?? 0
  const layers = [...(slide?.layers ?? [])].filter((layer) => layer.visible).sort((a, b) => a.position - b.position)

  return <div
    key={`${slide?.id ?? 'empty'}-${revision}`}
    className={`shared-slide-renderer transition-${transition} ${className}`}
    style={{ background: blackout || clearBackground ? '#000000' : slide?.background ?? '#05070d', color: slide?.foreground ?? '#ffffff', animationDuration: `${duration}ms` }}
  >
    {slide && !blackout && <>
      {!clearText && slide.body && <div className="legacy-slide-text">{slide.body}</div>}
      {layers.map((layer) => {
        if (clearText && layer.type === 'text') return null
        if (clearMedia && (layer.type === 'image' || layer.type === 'video')) return null
        const style: React.CSSProperties = {
          left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.width}%`, height: `${layer.height}%`,
          opacity: layer.opacity, transform: `rotate(${layer.rotation}deg)`, zIndex: layer.position + 1,
          borderRadius: `${layer.borderRadius}px`
        }
        const selected = selectedLayerIds?.has(layer.id)
        return <div
          key={layer.id}
          className={`rendered-layer layer-${layer.type} ${selected ? 'selected' : ''} ${layer.locked ? 'locked' : ''}`}
          style={style}
          onPointerDown={(event) => onLayerPointerDown?.(layer, event)}
          onClick={(event) => onLayerSelect?.(layer, event)}
        >
          {layer.type === 'text' && <div style={{ color: layer.color, fontFamily: layer.fontFamily, fontSize: `${layer.fontSize / 10.8}cqh`, fontWeight: layer.fontWeight, textAlign: layer.textAlign, lineHeight: layer.lineHeight, letterSpacing: `${layer.letterSpacing}px` }}>{layer.content}</div>}
          {layer.type === 'shape' && <div className="shape-fill" style={{ background: layer.fill }} />}
          {layer.type === 'image' && layer.mediaAssetId && <img src={mediaUrl(layer.mediaAssetId)} alt="" draggable={false} />}
          {layer.type === 'video' && layer.mediaAssetId && <video src={mediaUrl(layer.mediaAssetId)} autoPlay muted loop playsInline />}
        </div>
      })}
    </>}
    {(!slide || blackout) && <span className="shared-slide-empty">{blackout ? '' : 'NO CONTENT'}</span>}
  </div>
}
