import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { Provider, ProviderCatalog } from '../types'

export default function useModelCatalog(onChange: (provider: Provider) => void, enabled = true) {
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState('')
  const requestVersion = useRef(0)

  const acceptCatalog = useCallback((value: ProviderCatalog) => {
    requestVersion.current += 1
    setCatalog(value)
    setLoading(false)
    setError('')
    onChange(value.active)
  }, [onChange])

  const reload = useCallback(async (refresh = false) => {
    const version = ++requestVersion.current
    setLoading(true)
    setError('')
    try {
      const result = await api.providerCatalog(refresh)
      if (version === requestVersion.current) {
        setCatalog(result)
        onChange(result.active)
      }
    } catch (reason) {
      if (version === requestVersion.current) {
        setError(reason instanceof Error ? reason.message : 'Models could not be loaded. Please try again.')
      }
      throw reason
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [onChange])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    void reload().catch(() => undefined)
    return () => { requestVersion.current += 1 }
  }, [reload, enabled])

  return { catalog, loading, error, setError, acceptCatalog, reload }
}

export type ModelCatalogState = ReturnType<typeof useModelCatalog>
