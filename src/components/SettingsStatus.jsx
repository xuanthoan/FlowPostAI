import { useEffect, useState } from 'react'
import { Zap } from 'lucide-react'
import { invokeDesktop, isDesktop } from '../tauri.js'
import { useVisiblePolling } from '../hooks/useVisiblePolling.js'
import { VISIBLE_POLL_MS } from '../utils/format.js'

export function SettingsStatus() {
  const [status, setStatus] = useState({ hasFacebookToken: false, hasAiProviderKey: false })
  const desktop = isDesktop()
  const load = async () => {
    try {
      const s = await invokeDesktop('credential_status')
      let hasAi = false
      try { const active = await invokeDesktop('get_active_provider'); hasAi = !!active.hasApiKey } catch (_e) { void _e }
      setStatus({ hasFacebookToken: s.hasFacebookToken, hasAiProviderKey: hasAi })
    } catch (_e) { void _e }
  }
  useEffect(() => {
    if (!desktop) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [desktop])
  useVisiblePolling(load, VISIBLE_POLL_MS, desktop)
  const hasAny = status.hasFacebookToken || status.hasAiProviderKey
  return <div className="token-box"><div className="token-title"><span><Zap size={14}/> Bảo mật</span><b style={{color: hasAny ? '#2e7d32' : '#d87642'}}>{hasAny ? 'Đã lưu' : 'Chưa lưu'}</b></div><div className="progress"><i style={{width: status.hasFacebookToken && status.hasAiProviderKey ? '100%' : status.hasFacebookToken || status.hasAiProviderKey ? '50%' : '0%', background: hasAny ? '#4caf50' : '#e4a263'}}/></div><p>{status.hasFacebookToken ? 'FB Token ●●●●' : 'FB Token chưa lưu'} • {status.hasAiProviderKey ? 'AI Provider ●●●●' : 'AI Provider chưa lưu'}</p></div>
}
