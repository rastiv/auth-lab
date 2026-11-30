import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Mounts a morphico layer (`icon`, `face` …) into `hostRef` and destroys it on
 * unmount. Drive it through `layerRef.current` (`to()`, `look()`, `react()`).
 */
export function useMorphLayer<L extends { destroy(): void }, E extends HTMLElement = HTMLDivElement>(
  create: (element: E) => L,
) {
  const hostRef = useRef<E>(null)
  const layerRef = useRef<L | null>(null)
  const createRef = useRef(create)

  useLayoutEffect(() => {
    createRef.current = create
  })

  useEffect(() => {
    const layer = createRef.current(hostRef.current!)
    layerRef.current = layer
    return () => {
      layer.destroy()
      layerRef.current = null
    }
  }, [])

  return { hostRef, layerRef }
}
