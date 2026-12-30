import { useEffect, useRef, useState } from 'react'
import { CircleCheck, Plus, RefreshCw, WandSparkles, X } from 'lucide-react'
import { invokeDesktop } from '../tauri.js'
import { DEFAULT_LOCAL_BASE_URL, PROVIDER_PRESETS, isDefaultLocalBase } from '../providerPresets'

export function ProvidersPanel({ desktop, providers, activeId, onChanged }) {
  const [form, setForm] = useState({ id: '', displayName: '', baseUrl: DEFAULT_LOCAL_BASE_URL, apiKey: '', models: [] })
  const [presetKey, setPresetKey] = useState('')
  const [hasApiKey, setHasApiKey] = useState(false)
  const [modelInput, setModelInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [mode, setMode] = useState('create')
  const skipAutoFill = useRef(false)

  const emptyForm = () => ({ id: '', displayName: '', baseUrl: DEFAULT_LOCAL_BASE_URL, apiKey: '', models: [] })
  const fillForm = (p) => ({ id: p.id, displayName: p.displayName || p.id, baseUrl: p.baseUrl, apiKey: '', models: p.models || [] })

  // Follow the shared provider list without discarding unsaved edits for the provider being edited.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (providers.length === 0) { setMode('create'); return }
    if (skipAutoFill.current) { skipAutoFill.current = false; return }
    const selected = providers.find(p => p.id === form.id)
    if (selected) {
      setHasApiKey(!!selected.hasApiKey)
      return
    }
    const next = providers.find(p => p.id === activeId) || providers[0]
    if (!next) return
    setForm(fillForm(next))
    setHasApiKey(!!next.hasApiKey)
    setMode('edit')
    setPresetKey('')
  }, [providers]) // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  const selectProvider = (id) => {
    const p = providers.find(x => x.id === id)
    if (!p) return
    setForm(fillForm(p))
    setHasApiKey(!!p.hasApiKey)
    setMode('edit')
    setPresetKey('')
    setErr(''); setMsg('')
  }

  const handleAddNew = () => {
    setForm({ id: '', displayName: '', baseUrl: DEFAULT_LOCAL_BASE_URL, apiKey: '', models: [] })
    setHasApiKey(false)
    setMode('create')
    setPresetKey('custom')
    setErr(''); setMsg('')
  }

  const applyPreset = (key) => {
    setPresetKey(key)
    const preset = PROVIDER_PRESETS.find(p => p.key === key)
    if (!preset) return
    setForm(f => {
      const next = { ...f }
      if (!next.id.trim() && preset.id) next.id = preset.id
      if (!next.displayName.trim() && preset.displayName) next.displayName = preset.displayName
      next.baseUrl = preset.baseUrl
      next.models = [...preset.models]
      return next
    })
    setMsg(`Đã áp mẫu ${preset.label}`)
    setErr('')
  }

  const handleSave = async () => {
    if (!form.id.trim()) { setErr('Provider ID không được để trống'); return }
    if (!form.baseUrl.trim()) { setErr('Base URL không được để trống'); return }
    if (!isDefaultLocalBase(form.baseUrl) && form.models.length < 1) { setErr('Cần ít nhất 1 model cho provider'); return }
    setBusy(true); setErr(''); setMsg('')
    try {
      if (mode === 'create') {
        const payload = { id: form.id.trim().toLowerCase(), displayName: form.displayName || null, baseUrl: form.baseUrl.trim(), protocol: 'openai-completions', models: form.models, apiKey: form.apiKey || null }
        const res = await invokeDesktop('create_provider', { payload })
        setForm(f => ({ ...f, id: res.id, apiKey: '' }))
        setHasApiKey(!!res.hasApiKey)
        setMode('edit')
        setMsg('Đã tạo provider')
      } else {
        const payload = { displayName: form.displayName || null, baseUrl: form.baseUrl.trim(), protocol: 'openai-completions', models: form.models, apiKey: form.apiKey || null }
        await invokeDesktop('update_provider', { id: form.id, payload })
        setForm(f => ({ ...f, apiKey: '' }))
        setMsg('Đã cập nhật provider')
      }
      await onChanged()
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const handleFetch = async () => {
    if (!form.id.trim()) { setErr('Chưa có Provider ID'); return }
    if (mode === 'create') { setErr('Hãy lưu provider trước khi fetch models'); return }
    setBusy(true); setErr(''); setMsg('')
    try {
      const models = await invokeDesktop('fetch_provider_models', { id: form.id })
      const changed = form.models.length !== models.length || form.models.some(m => !models.includes(m))
      if (form.models.length && changed) {
        if (!window.confirm(`Thay thế ${form.models.length} model hiện tại bằng ${models.length} model từ provider?`)) return
      }
      setForm(f => ({ ...f, models }))
      setMsg(`Đã thay thế bằng ${models.length} models`)
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const addModel = () => {
    const m = modelInput.trim()
    if (!m) return
    if (form.models.includes(m)) { setModelInput(''); return }
    setForm(f => ({ ...f, models: [...f.models, m] })); setModelInput('')
  }
  const removeModel = (m) => setForm(f => ({ ...f, models: f.models.filter(x => x !== m) }))
  const currentPreset = PROVIDER_PRESETS.find(p => p.key === presetKey)

  return <div style={{display:'flex', flexDirection:'column', gap:14}}>
    {err && <div className="error-box">{err}</div>}
    {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
    {providers.length>0 && <div className="panel" style={{padding:12, display:'flex', flexDirection:'column', gap:8}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}><strong style={{fontSize:14}}>Danh sách Providers ({providers.length})</strong><button className="outline" title="Mở biểu mẫu để cấu hình thêm một nhà cung cấp AI mới" onClick={handleAddNew} disabled={!desktop||busy} style={{height:30, fontSize:13}}><Plus size={12}/> Thêm Provider</button></div>
      <div style={{display:'flex', flexDirection:'column', gap:6}}>
        {providers.map(p=> <div key={p.id} onClick={()=>selectProvider(p.id)} style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 10px', border: p.id===form.id ? '2px solid #6558d6' : '1px solid #e8e8ed', borderRadius:8, background: p.id===activeId ? '#f0eefc' : '#fff', cursor:'pointer'}}>
          <div style={{display:'flex', alignItems:'center', gap:8}}><strong style={{fontSize:13}}>{p.displayName || p.id}</strong><span style={{width:8, height:8, borderRadius:8, background: p.hasApiKey ? '#4caf50' : '#ccc', display:'inline-block'}} title={p.hasApiKey ? 'Đã lưu API key' : 'Chưa có key'}/><span style={{fontSize:11, color:'#777'}}>{p.id}</span></div>
          <div style={{display:'flex', alignItems:'center', gap:8}}>
            <span style={{fontSize:11, color: p.id===activeId ? '#6558d6' : '#999'}}>{p.id===activeId ? '● provider AI content' : ''} {p.id===form.id && mode==='edit' ? '● đang sửa' : ''}</span>
          </div>
        </div>)}
      </div>
    </div>}
    <div className="panel" style={{padding:16, display:'flex', flexDirection:'column', gap:12}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
        <div style={{display:'flex', alignItems:'center', gap:8}}><strong style={{fontSize:14}}>{form.displayName || form.id || 'Custom provider'}</strong><span style={{fontSize:12, background:'#f0eefc', color:'#6558d6', padding:'2px 7px', borderRadius:10, fontWeight:700}}>{mode==='create' ? 'Mới' : 'Đang sửa'}</span><span style={{width:8, height:8, borderRadius:8, background: hasApiKey ? '#4caf50' : '#ccc', display:'inline-block'}}/></div>
        <div style={{display:'flex', gap:6}}>
          <button className="outline" onClick={async()=>{ if(!window.confirm('Xóa provider này?')) return; try{ await invokeDesktop('delete_provider',{id:form.id}); skipAutoFill.current = true; setForm(emptyForm()); setHasApiKey(false); setPresetKey(''); setMode('create'); setMsg('Đã xóa provider'); await onChanged() }catch(e){setErr(String(e))} }} disabled={!desktop || busy || providers.length<=1} title={providers.length<=1 ? 'Không thể xóa provider cuối cùng' : 'Xóa nhà cung cấp AI này cùng API key đã lưu'} style={{height:32, fontSize:13, color: providers.length<=1 ? '#aaa' : '#b55041', borderColor: providers.length<=1 ? '#eee' : '#f6d4cd'}}>Delete</button>
        </div>
      </div>
      <div style={{height:1, background:'#eee'}}/>
      <div style={{display:'flex', flexDirection:'column', gap:10}}>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Mẫu provider nhanh</label>
          <div style={{display:'flex', alignItems:'center', gap:10, marginTop:6}}>
            <select value={presetKey} onChange={e=>applyPreset(e.target.value)} disabled={busy} style={{height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', fontSize:14, background:'#fff'}}>
              <option value="">-- Chọn mẫu --</option>
              {PROVIDER_PRESETS.map(p=> <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
            {currentPreset?.docsUrl && <a href={currentPreset.docsUrl} target="_blank" rel="noreferrer" style={{fontSize:12, color:'#777'}}>Lấy API key</a>}
          </div>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Provider ID</label>
          <input spellCheck={false} value={form.id} onChange={e=>setForm(f=>({...f, id:e.target.value}))} disabled={mode==='edit' || busy} placeholder="acme-gateway" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14, background: mode==='edit' ? '#f9fafb' : '#fff'}}/>
          <div style={{fontSize:12, color:'#777', marginTop:4}}>Lowercase identifier, starting with a letter, that uniquely names this provider in requests and as its credential name.</div>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Display name</label>
          <input spellCheck={false} value={form.displayName} onChange={e=>setForm(f=>({...f, displayName:e.target.value}))} disabled={busy} placeholder="Display name" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Base URL</label>
          <input spellCheck={false} value={form.baseUrl} onChange={e=>setForm(f=>({...f, baseUrl:e.target.value}))} disabled={busy} placeholder="Full endpoint URL e.g. https://api.example.com/v1/chat/completions" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>API key</label>
          <input type="password" value={form.apiKey} onChange={e=>setForm(f=>({...f, apiKey:e.target.value}))} disabled={busy} placeholder={hasApiKey ? 'Đã lưu ●●●● — nhập mới để ghi đè' : 'Enter your API key'} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
        </div>
        <div style={{height:1, background:'#eee', margin:'6px 0'}}/>
        <div>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
            <label style={{fontSize:13, fontWeight:700}}>Models</label>
            <button className="outline" title="Gọi API của provider để tự động tải danh sách model khả dụng" onClick={handleFetch} disabled={!desktop || busy} style={{height:30, fontSize:13}}><RefreshCw size={12}/> Fetch available models</button>
          </div>
          <div style={{border:'1px dashed #e2e1e7', borderRadius:8, padding:12, marginTop:6, textAlign:'center', fontSize:13, color:'#777', background:'#fafafa'}}>
            {form.models.length ? <div style={{display:'flex', flexWrap:'wrap', gap:6, justifyContent:'flex-start'}}>{form.models.map(m=> <span key={m} style={{background:'#fff', border:'1px solid #e2e1e7', borderRadius:16, padding:'4px 10px', fontSize:13, display:'flex', alignItems:'center', gap:6}}>{m} <button title={`Xóa model ${m} khỏi danh sách`} aria-label={`Xóa model ${m}`} onClick={()=>removeModel(m)} style={{border:0, background:'transparent', cursor:'pointer', padding:0}}><X size={12}/></button></span>)}</div> : 'No models will be shown in the selector. Unlisted IDs still be sent directly.'}
          </div>
          <div style={{display:'flex', gap:8, marginTop:8}}>
            <input spellCheck={false} value={modelInput} onChange={e=>setModelInput(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter'){e.preventDefault(); addModel()} }} disabled={busy} placeholder="model-id, ví dụ xoay-vong-worker-web-128k" style={{flex:1, height:32, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', fontSize:14}}/>
            <button className="outline" title="Thêm mã model đã nhập vào danh sách gợi ý của provider" onClick={addModel} disabled={busy || !modelInput.trim()} style={{height:32, fontSize:13}}>Add model</button>
          </div>
        </div>
      </div>
      <div style={{display:'flex', justifyContent:'flex-end', gap:8, marginTop:6}}>
        <button className="outline" title="Hoàn tác các thay đổi chưa lưu của provider đang chọn" onClick={()=>{ setErr(''); setMsg(''); const p = providers.find(x => x.id === form.id); if (p) { setForm(fillForm(p)); setHasApiKey(!!p.hasApiKey) } }} disabled={busy} style={{height:36}}>Cancel</button>
        <button className="primary" title={mode==='create' ? 'Lưu nhà cung cấp AI mới cùng API key vào kho bảo mật' : 'Lưu các thay đổi cấu hình của nhà cung cấp AI'} onClick={handleSave} disabled={!desktop || busy} style={{height:36}}><WandSparkles size={14}/> {mode==='create' ? 'Tạo provider' : 'Cập nhật provider'}</button>
      </div>
    </div>
  </div>
}
