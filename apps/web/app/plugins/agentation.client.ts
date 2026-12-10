export default defineNuxtPlugin((nuxtApp) => {
  if (!import.meta.dev) return

  let dispose: (() => void) | undefined
  let cancelled = false

  nuxtApp.hook('app:mounted', async () => {
    const [{ createElement }, { createRoot }, { Agentation }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('agentation')
    ])
    if (cancelled) return

    const host = document.createElement('div')
    host.id = 'agentation-dev-toolbar'
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement<AgentationProps>(Agentation, { endpoint: 'http://localhost:4747' }))
    dispose = () => {
      root.unmount()
      host.remove()
    }
  })

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      cancelled = true
      dispose?.()
    })
  }
})
import type { AgentationProps } from 'agentation'

