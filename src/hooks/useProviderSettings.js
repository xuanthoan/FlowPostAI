import { useEffect, useRef, useState } from 'react'
import { invokeDesktop } from '../tauri.js'

export function useProviderSettings(desktop) {
  const [providers, setProviders] = useState([])
  const [activeId, setActiveId] = useState('')
  const [imageConfig, setImageConfig] = useState({ providerId: '', model: '', saveDir: '', styleId: '', size: '1024x1024' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const imageConfigRef = useRef(imageConfig)

  useEffect(() => { imageConfigRef.current = imageConfig }, [imageConfig])

  const loadAll = async () => {
    if (!desktop) { setLoading(false); return }
    try {
      const [list, active, cfg] = await Promise.all([
        invokeDesktop('list_providers'),
        invokeDesktop('get_active_provider').catch(() => null),
        invokeDesktop('get_image_config').catch(() => null),
      ])
      const nextProviders = Array.isArray(list) ? list : []
      const nextConfig = cfg || {}
      setProviders(nextProviders)
      setActiveId((active && active.id) || nextProviders[0]?.id || '')
      setImageConfig({
        providerId: nextConfig.providerId || '',
        model: nextConfig.model || '',
        saveDir: nextConfig.saveDir || '',
        styleId: nextConfig.styleId || '',
        size: nextConfig.size || '1024x1024',
      })
      setError('')
    } catch (e) { setError(String(e)) } finally { setLoading(false) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadAll() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const selectContentProvider = async (id) => {
    try {
      await invokeDesktop('set_active_provider', { id })
      setActiveId(id)
      setError('')
    } catch (e) { setError(String(e)) }
  }

  const saveImageConfig = async (patch) => {
    const next = { ...imageConfigRef.current, ...patch }
    imageConfigRef.current = next
    setImageConfig(next)
    if (!desktop) return next
    try {
      await invokeDesktop('set_image_config', { config: next })
      setError('')
    } catch (e) { setError(String(e)) }
    return next
  }

  const saveContentModel = async (model) => {
    if (!desktop || !activeId) return
    try {
      await invokeDesktop('update_provider', { id: activeId, payload: { defaultModel: model || '' } })
      await loadAll()
      setError('')
    } catch (e) { setError(String(e)) }
  }

  return { providers, activeId, imageConfig, setImageConfig, loading, error, imageConfigRef, loadAll, selectContentProvider, saveImageConfig, saveContentModel }
}
