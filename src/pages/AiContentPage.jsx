import { useEffect, useState } from 'react'
import { CircleCheck, FileText, Film, HardDrive, Images, Pencil, Plus, Sparkles } from 'lucide-react'
import { invokeDesktop, isDesktop, localAssetUrl } from '../tauri.js'
import { SuggestInput } from '../components/SuggestInput.jsx'
import { ImagePreviewDialog } from '../components/ImagePreviewDialog.jsx'
import { DEFAULT_IMAGE_STYLE_ID, STYLE_WARN_CHARS, charCount, distinctSortedLabels } from '../utils/format.js'

const LAST_TOPIC_KEY = 'flowpost-ai:last-topic-id'

export function AiContentPage() {
  const desktop = isDesktop()
  const [prompt, setPrompt] = useState('')
  const [activeProvider, setActiveProvider] = useState(null)
  const [model, setModel] = useState('')
  const [styles, setStyles] = useState([])
  const [selectedStyleId, setSelectedStyleId] = useState('')
  const [styleDraft, setStyleDraft] = useState({ id: '', name: '', content: '', builtin: false })
  const [creatingStyle, setCreatingStyle] = useState(false)
  const [styleBusy, setStyleBusy] = useState(false)
  const [styleModalOpen, setStyleModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [mediaIds, setMediaIds] = useState([])
  const [mediaOptions, setMediaOptions] = useState([])
  const [showPicker, setShowPicker] = useState(false)
  const [topics, setTopics] = useState([])
  const [selectedTopicId, setSelectedTopicId] = useState(() => window.localStorage.getItem(LAST_TOPIC_KEY) || '')
  const [freePrompt, setFreePrompt] = useState('')
  const [topicDraft, setTopicDraft] = useState({ id: '', name: '', template: '', lists: [] })
  const [creatingTopic, setCreatingTopic] = useState(false)
  const [topicBusy, setTopicBusy] = useState(false)
  const [topicModalOpen, setTopicModalOpen] = useState(false)
  const [promptUsed, setPromptUsed] = useState('')
  const [styleWarn, setStyleWarn] = useState('')
  const [imageStyles, setImageStyles] = useState([])
  const [selectedImageStyleId, setSelectedImageStyleId] = useState('')
  const [imageStyleDraft, setImageStyleDraft] = useState({ id: '', name: '', content: '', builtin: false })
  const [creatingImageStyle, setCreatingImageStyle] = useState(false)
  const [imageStyleBusy, setImageStyleBusy] = useState(false)
  const [imageStyleModalOpen, setImageStyleModalOpen] = useState(false)
  const [autoImage, setAutoImage] = useState(false)
  const [imageConfig, setImageConfig] = useState({ providerId: '', model: '', saveDir: '', styleId: '', size: '1024x1024' })
  const [imageProviders, setImageProviders] = useState([])
  const [imageBusy, setImageBusy] = useState(false)
  const [imageErr, setImageErr] = useState('')
  const [imageResult, setImageResult] = useState(null)
  const [previewImage, setPreviewImage] = useState(null)

  const loadMediaOptions = async () => {
    if (!desktop) return
    try {
      const list = await invokeDesktop('list_media')
      const withUrls = await Promise.all(list.map(async item => ({ ...item, url: await localAssetUrl(item.path) })))
      setMediaOptions(withUrls)
    } catch (e) { setErr(String(e)) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (showPicker) loadMediaOptions() }, [showPicker]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadStyles = async () => {
    if (!desktop) return
    try {
      const list = await invokeDesktop('list_styles')
      setStyles(list)
      if (!selectedStyleId || !list.some(s => s.id === selectedStyleId)) {
        if (list.length) {
          setSelectedStyleId(list[0].id)
          setStyleDraft({ id: list[0].id, name: list[0].name, content: list[0].content, builtin: !!list[0].builtin })
        }
      }
    } catch (e) { setErr(String(e)) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadStyles() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loadImageSetup = async () => {
    if (!desktop) return
    try {
      const [list, cfg, provs] = await Promise.all([
        invokeDesktop('list_image_styles'),
        invokeDesktop('get_image_config').catch(() => null),
        invokeDesktop('list_providers').catch(() => []),
      ])
      const nextStyles = Array.isArray(list) ? list : []
      const config = cfg || {}
      const provsList = Array.isArray(provs) ? provs : []
      setImageStyles(nextStyles)
      setImageProviders(provsList)
      setImageConfig({
        providerId: config.providerId || '',
        model: config.model || '',
        saveDir: config.saveDir || '',
        styleId: config.styleId || '',
        size: config.size || '1024x1024',
      })
      const preferred = (config.styleId && nextStyles.some(s => s.id === config.styleId))
        ? config.styleId
        : (nextStyles.find(s => s.id === DEFAULT_IMAGE_STYLE_ID)?.id || nextStyles[0]?.id || '')
      setSelectedImageStyleId(preferred)
      const draft = nextStyles.find(s => s.id === preferred)
      if (draft) setImageStyleDraft({ id: draft.id, name: draft.name, content: draft.content, builtin: !!draft.builtin })
    } catch (e) { setErr(String(e)) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadImageSetup() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loadTopics = async () => {
    if (!desktop) return
    try {
      const list = await invokeDesktop('list_topics')
      setTopics(list)
      if (selectedTopicId && !list.some(t => t.id === selectedTopicId)) {
        setSelectedTopicId('')
        window.localStorage.removeItem(LAST_TOPIC_KEY)
      } else if (selectedTopicId) {
        const lastTopic = list.find(t => t.id === selectedTopicId)
        if (lastTopic) setPrompt(current => current.trim() ? current : lastTopic.template)
      }
    } catch (e) { setErr(String(e)) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadTopics() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loadActiveProvider = async () => {
    if (!desktop) return
    try {
      const active = await invokeDesktop('get_active_provider')
      setActiveProvider(active || null)
    } catch (_e) { void _e }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadActiveProvider() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectTopic = (id) => {
    if (id === selectedTopicId) return
    if (!id) {
      setSelectedTopicId('')
      window.localStorage.removeItem(LAST_TOPIC_KEY)
      setPrompt(freePrompt)
    } else {
      if (!selectedTopicId) setFreePrompt(prompt)
      const t = topics.find(x => x.id === id)
      setSelectedTopicId(id)
      window.localStorage.setItem(LAST_TOPIC_KEY, id)
      setPrompt(t ? t.template : '')
    }
    setErr(''); setMsg('')
  }

  const handleSelectStyle = (id) => {
    const s = styles.find(x => x.id === id)
    if (!s) return
    setSelectedStyleId(id)
    setStyleDraft({ id: s.id, name: s.name, content: s.content, builtin: !!s.builtin })
    setCreatingStyle(false)
    setErr(''); setMsg('')
  }

  const applyStyleResult = (res) => {
    setSelectedStyleId(res.id)
    setStyleDraft({ id: res.id, name: res.name, content: res.content, builtin: !!res.builtin })
    setCreatingStyle(false)
  }

  const selectedStyle = styles.find(s => s.id === selectedStyleId) || null
  const stylePreview = ((selectedStyle && selectedStyle.content) || '').replace(/\s+/g, ' ').trim()

  const selectedTopic = topics.find(t => t.id === selectedTopicId) || null
  const topicPreview = selectedTopic ? (selectedTopic.template || '').replace(/\s+/g, ' ').trim() : 'Chế độ Tự do: không dùng danh sách random.'

  const providerModels = (activeProvider && activeProvider.models) || []
  const providerDefault = ((activeProvider && activeProvider.defaultModel) || '').trim()
  const effectiveDefaultModel = providerDefault || providerModels.map(m => String(m || '').trim()).find(Boolean) || ''
  const modelOptions = distinctSortedLabels([...providerModels, ...(providerDefault ? [providerDefault] : [])])
  const modelPlaceholder = effectiveDefaultModel ? `Mặc định: ${effectiveDefaultModel}` : 'Mặc định của provider'
  const selectedImageStyle = imageStyles.find(s => s.id === selectedImageStyleId) || null
  const imageStylePreview = ((selectedImageStyle && selectedImageStyle.content) || '').replace(/\s+/g, ' ').trim()
  const hasDraft = !!(title.trim() || body.trim())
  const activeImageProviderId = imageConfig.providerId || (activeProvider && activeProvider.id) || ''
  const imageProvider = imageProviders.find(p => p.id === activeImageProviderId) || null

  const startCreateStyle = () => {
    setCreatingStyle(true)
    setStyleDraft({ id: '', name: '', content: '', builtin: false })
    setErr(''); setMsg('')
  }

  const openCreateStyleModal = () => {
    startCreateStyle()
    setErr('')
    setStyleModalOpen(true)
  }

  const openEditStyleModal = () => {
    if (!selectedStyle) return
    setCreatingStyle(false)
    setStyleDraft({ id: selectedStyle.id, name: selectedStyle.name, content: selectedStyle.content, builtin: !!selectedStyle.builtin })
    setErr('')
    setStyleModalOpen(true)
  }

  const closeStyleModal = () => {
    if (creatingStyle) {
      setStyleDraft({ id: '', name: '', content: '', builtin: false })
    } else {
      const s = styles.find(x => x.id === selectedStyleId)
      if (s) setStyleDraft({ id: s.id, name: s.name, content: s.content, builtin: !!s.builtin })
    }
    setErr('')
    setStyleModalOpen(false)
  }

  const saveStyle = async () => {
    setStyleBusy(true); setErr(''); setMsg('')
    try {
      const res = creatingStyle
        ? await invokeDesktop('create_style', { payload: { name: styleDraft.name, content: styleDraft.content } })
        : await invokeDesktop('update_style', { payload: { id: styleDraft.id, name: styleDraft.name, content: styleDraft.content } })
      await loadStyles()
      applyStyleResult(res)
      setMsg(creatingStyle ? 'Đã thêm style mới' : 'Đã cập nhật style')
      setStyleModalOpen(false)
    } catch (e) { setErr(String(e)) } finally { setStyleBusy(false) }
  }

  const duplicateStyle = async () => {
    setStyleBusy(true); setErr(''); setMsg('')
    try {
      const res = await invokeDesktop('duplicate_style', { id: styleDraft.id })
      await loadStyles()
      applyStyleResult(res)
      setMsg('Đã nhân bản style')
    } catch (e) { setErr(String(e)) } finally { setStyleBusy(false) }
  }

  const deleteStyle = async () => {
    if (!window.confirm(`Xóa style "${styleDraft.name}"?`)) return
    setStyleBusy(true); setErr(''); setMsg('')
    try {
      await invokeDesktop('delete_style', { id: styleDraft.id })
      await loadStyles()
      setMsg('Đã xóa style')
      setStyleModalOpen(false)
    } catch (e) { setErr(String(e)) } finally { setStyleBusy(false) }
  }

  const resetStyle = async () => {
    setStyleBusy(true); setErr(''); setMsg('')
    try {
      const res = await invokeDesktop('reset_style', { id: styleDraft.id })
      await loadStyles()
      applyStyleResult(res)
      setMsg('Đã khôi phục style mặc định')
    } catch (e) { setErr(String(e)) } finally { setStyleBusy(false) }
  }

  const openCreateTopicModal = () => {
    setCreatingTopic(true)
    setTopicDraft({ id: '', name: '', template: '', lists: [] })
    setErr(''); setMsg('')
    setTopicModalOpen(true)
  }

  const openEditTopicModal = () => {
    const t = topics.find(x => x.id === selectedTopicId)
    if (!t) return
    setCreatingTopic(false)
    setTopicDraft({
      id: t.id,
      name: t.name,
      template: t.template,
      lists: (t.lists || []).map(l => ({ name: l.name, variantsText: (l.variants || []).join('\n') }))
    })
    setErr('')
    setTopicModalOpen(true)
  }

  const closeTopicModal = () => {
    setErr('')
    setTopicModalOpen(false)
  }

  const saveTopic = async () => {
    setTopicBusy(true); setErr(''); setMsg('')
    try {
      const lists = topicDraft.lists
        .map(l => ({ name: l.name.trim(), variants: l.variantsText.split('\n').map(s => s.trim()).filter(Boolean) }))
        .filter(l => l.name || l.variants.length)
      const payload = { name: topicDraft.name, template: topicDraft.template, lists }
      const res = creatingTopic
        ? await invokeDesktop('create_topic', { payload })
        : await invokeDesktop('update_topic', { payload: { id: topicDraft.id, ...payload } })
      await loadTopics()
      setSelectedTopicId(res.id)
      setPrompt(res.template || '')
      setCreatingTopic(false)
      setMsg(creatingTopic ? 'Đã thêm chủ đề' : 'Đã cập nhật chủ đề')
      setTopicModalOpen(false)
    } catch (e) { setErr(String(e)) } finally { setTopicBusy(false) }
  }

  const deleteTopic = async () => {
    if (!window.confirm(`Xóa chủ đề "${topicDraft.name}"?`)) return
    setTopicBusy(true); setErr(''); setMsg('')
    try {
      await invokeDesktop('delete_topic', { id: topicDraft.id })
      setSelectedTopicId('')
      setFreePrompt(prompt)
      await loadTopics()
      setMsg('Đã xóa chủ đề')
      setTopicModalOpen(false)
    } catch (e) { setErr(String(e)) } finally { setTopicBusy(false) }
  }

  const generate = async (force = false) => {
    if (!prompt.trim()) { setErr('Vui lòng nhập prompt'); return }
    if (!styleDraft.content.trim()) { setErr('Nội dung style không được để trống'); return }
    const styleLen = charCount(styleDraft.content)
    if (!force && styleLen > STYLE_WARN_CHARS) {
      setStyleWarn(`Nội dung style dài ${styleLen} ký tự. Style này được gửi kèm mọi yêu cầu AI nên có thể tốn token và chậm hơn.`)
      return
    }
    setStyleWarn('')
    setBusy(true); setErr(''); setMsg(''); setPromptUsed(''); setImageErr('')
    try {
      const topicLists = (topics.find(t => t.id === selectedTopicId)?.lists) || []
      const chosenModel = model.trim()
      const payload = { prompt, style: styleDraft.name.trim(), styleContent: styleDraft.content.trim(), topicLists }
      if (chosenModel) payload.model = chosenModel
      const res = await invokeDesktop('generate_content', { payload })
      setTitle(res.title || '')
      setBody(res.body || '')
      setPromptUsed(res.promptUsed || res.prompt || '')
      setMsg('Đã tạo nội dung')
      if (autoImage) {
        if (imageResult && imageResult.mediaId) {
          setMediaIds(prev => prev.filter(x => x !== imageResult.mediaId))
        }
        setImageResult(null)
        await generateImageFor(res.title || '', res.body || '')
      }
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const save = async () => {
    if (!title.trim() && !body.trim()) { setErr('Tiêu đề hoặc nội dung không được để trống'); return }
    if (!prompt.trim()) { setErr('Prompt không được để trống'); return }
    setBusy(true); setErr(''); setMsg('')
    try {
      await invokeDesktop('save_content', { payload: { title, body, prompt, style: styleDraft.name.trim(), customStyle: null, mediaIds, topic: (topics.find(t => t.id === selectedTopicId)?.name) || null } })
      setMsg('Đã lưu vào Kho nội dung')
      const lastTopic = topics.find(t => t.id === selectedTopicId)
      setPrompt(lastTopic ? lastTopic.template : ''); setTitle(''); setBody(''); setMediaIds([]); setFreePrompt(''); setPromptUsed('')
      setImageResult(null); setImageErr('')
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const toggleMedia = (id) => setMediaIds(prev => prev.includes(id) ? prev.filter(x => x!==id) : [...prev, id])

  const persistImageConfig = async (patch) => {
    const next = { ...imageConfig, ...patch }
    setImageConfig(next)
    if (!desktop) return
    try { await invokeDesktop('set_image_config', { config: next }) } catch (e) { setImageErr(String(e)) }
  }

  const handleSelectImageStyle = (id) => {
    const s = imageStyles.find(x => x.id === id)
    if (!s) return
    setSelectedImageStyleId(id)
    setImageStyleDraft({ id: s.id, name: s.name, content: s.content, builtin: !!s.builtin })
    setCreatingImageStyle(false)
    setImageErr('')
    persistImageConfig({ styleId: id })
  }

  const applyImageStyleResult = (res) => {
    setSelectedImageStyleId(res.id)
    setImageStyleDraft({ id: res.id, name: res.name, content: res.content, builtin: !!res.builtin })
    setCreatingImageStyle(false)
    persistImageConfig({ styleId: res.id })
  }

  const openCreateImageStyleModal = () => {
    setCreatingImageStyle(true)
    setImageStyleDraft({ id: '', name: '', content: '', builtin: false })
    setImageErr('')
    setImageStyleModalOpen(true)
  }

  const openEditImageStyleModal = () => {
    if (!selectedImageStyle) return
    setCreatingImageStyle(false)
    setImageStyleDraft({ id: selectedImageStyle.id, name: selectedImageStyle.name, content: selectedImageStyle.content, builtin: !!selectedImageStyle.builtin })
    setImageErr('')
    setImageStyleModalOpen(true)
  }

  const closeImageStyleModal = () => {
    if (creatingImageStyle) {
      setImageStyleDraft({ id: '', name: '', content: '', builtin: false })
    } else {
      const s = imageStyles.find(x => x.id === selectedImageStyleId)
      if (s) setImageStyleDraft({ id: s.id, name: s.name, content: s.content, builtin: !!s.builtin })
    }
    setImageStyleModalOpen(false)
  }

  const saveImageStyle = async () => {
    setImageStyleBusy(true); setImageErr('')
    try {
      const res = creatingImageStyle
        ? await invokeDesktop('create_image_style', { payload: { name: imageStyleDraft.name, content: imageStyleDraft.content } })
        : await invokeDesktop('update_image_style', { payload: { id: imageStyleDraft.id, name: imageStyleDraft.name, content: imageStyleDraft.content } })
      const list = await invokeDesktop('list_image_styles')
      setImageStyles(list)
      applyImageStyleResult(res)
      setMsg(creatingImageStyle ? 'Đã thêm style ảnh mới' : 'Đã cập nhật style ảnh')
      setImageStyleModalOpen(false)
    } catch (e) { setImageErr(String(e)) } finally { setImageStyleBusy(false) }
  }

  const duplicateImageStyle = async () => {
    setImageStyleBusy(true); setImageErr('')
    try {
      const res = await invokeDesktop('duplicate_image_style', { id: imageStyleDraft.id })
      const list = await invokeDesktop('list_image_styles')
      setImageStyles(list)
      applyImageStyleResult(res)
      setMsg('Đã nhân bản style ảnh')
    } catch (e) { setImageErr(String(e)) } finally { setImageStyleBusy(false) }
  }

  const deleteImageStyle = async () => {
    if (!window.confirm(`Xóa style ảnh "${imageStyleDraft.name}"?`)) return
    setImageStyleBusy(true); setImageErr('')
    try {
      await invokeDesktop('delete_image_style', { id: imageStyleDraft.id })
      const list = await invokeDesktop('list_image_styles')
      setImageStyles(list)
      const next = list.find(s => s.id === DEFAULT_IMAGE_STYLE_ID) || list[0]
      if (next) {
        setSelectedImageStyleId(next.id)
        setImageStyleDraft({ id: next.id, name: next.name, content: next.content, builtin: !!next.builtin })
        persistImageConfig({ styleId: next.id })
      }
      setMsg('Đã xóa style ảnh')
      setImageStyleModalOpen(false)
    } catch (e) { setImageErr(String(e)) } finally { setImageStyleBusy(false) }
  }

  const resetImageStyle = async () => {
    setImageStyleBusy(true); setImageErr('')
    try {
      const res = await invokeDesktop('reset_image_style', { id: imageStyleDraft.id })
      const list = await invokeDesktop('list_image_styles')
      setImageStyles(list)
      applyImageStyleResult(res)
      setMsg('Đã khôi phục style ảnh mặc định')
    } catch (e) { setImageErr(String(e)) } finally { setImageStyleBusy(false) }
  }

  const generateImageFor = async (titleText, bodyText) => {
    if (!desktop) return
    const t = String(titleText ?? title ?? '').trim()
    const b = String(bodyText ?? body ?? '').trim()
    if (!t && !b) { setImageErr('Chưa có nội dung bài viết để tạo ảnh.'); return }
    setImageBusy(true); setImageErr('')
    try {
      const payload = { title: t, body: b }
      if (selectedImageStyleId) payload.styleId = selectedImageStyleId
      if (imageConfig.providerId) payload.providerId = imageConfig.providerId
      if (imageConfig.model.trim()) payload.model = imageConfig.model.trim()
      if (imageConfig.size) payload.size = imageConfig.size
      if (imageConfig.saveDir) payload.saveDir = imageConfig.saveDir
      const res = await invokeDesktop('generate_image', { payload })
      let url = ''
      try { url = await localAssetUrl(res.path) } catch { url = '' }
      setImageResult({ ...res, url })
      setMediaIds(prev => {
        const oldId = imageResult && imageResult.mediaId
        const withoutOld = oldId ? prev.filter(x => x !== oldId) : prev
        return withoutOld.includes(res.mediaId) ? withoutOld : [...withoutOld, res.mediaId]
      })
      setMsg('Đã tạo ảnh minh hoạ')
    } catch (e) { setImageErr(String(e)) } finally { setImageBusy(false) }
  }

  return <section className="media-page">
    <div className="page-heading"><div><p>AI CONTENT</p><h1>Tạo nội dung với AI</h1><span>Nhập prompt để AI viết bài; bật tuỳ chọn ảnh nếu bạn muốn có ảnh minh hoạ.</span></div></div>
    {!desktop && <div className="desktop-notice"><HardDrive size={23}/><div><strong>Hãy mở bằng ứng dụng FlowPost AI Desktop</strong><span>Chức năng AI chỉ hoạt động trong bản Tauri.</span></div></div>}
    {err && <div className="error-box">{err}</div>}
    {styleWarn && <div className="error-box" style={{background:'#fff3cd', borderColor:'#ffc107', color:'#664d03'}}>
      <span>{styleWarn}</span>
      <div style={{display:'flex', gap:8, marginTop:8}}>
        <button className="btn btn-ghost" title="Hủy thao tác tạo nội dung để rút gọn style" onClick={() => setStyleWarn('')}>Hủy</button>
        <button className="btn btn-primary" title="Bỏ qua cảnh báo độ dài style và tiếp tục gửi AI" onClick={() => generate(true)}>Vẫn tạo</button>
      </div>
    </div>}
    {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
    <div className="panel" style={{padding:20, display:'flex', flexDirection:'column', gap:16}}>
      <div className="ai-grid">
        <div className="ai-compose">
          <div>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap'}}>
              <label style={{fontSize:14, fontWeight:700}}>Chủ đề</label>
              <div style={{display:'flex', gap:8}}>
                <button className="outline" title="Chỉnh sửa tên, prompt mẫu và danh sách random của chủ đề đang chọn" onClick={openEditTopicModal} disabled={!desktop || busy || topicBusy || !selectedTopicId} style={{height:32}}><Pencil size={14}/> Sửa</button>
                <button className="outline" title="Tạo chủ đề mới kèm prompt mẫu và danh sách từ random" onClick={openCreateTopicModal} disabled={!desktop || busy || topicBusy} style={{height:32}}><Plus size={14}/> Thêm chủ đề</button>
              </div>
            </div>
            <select value={selectedTopicId} onChange={e=>handleSelectTopic(e.target.value)} disabled={!desktop || busy || topicBusy} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', marginTop:6}}>
              <option value="">Tự do (nhập prompt trực tiếp)</option>
              {topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div style={{display:'flex', alignItems:'center', gap:6, marginTop:6, color:'#6b6b76', fontSize:13, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis'}}><FileText size={14}/><span style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{topicPreview}</span></div>
            <div style={{fontSize:12, color:'#999', marginTop:4}}>Chỉnh sửa prompt bên dưới không tự lưu vào chủ đề; dùng nút Sửa để cập nhật chủ đề.</div>
          </div>
          <div>
            <label style={{fontSize:14, fontWeight:700}}>Prompt *</label>
            <textarea spellCheck={false} placeholder="VD: Bí quyết năng lượng buổi sáng cho dân văn phòng..." value={prompt} onChange={e=>setPrompt(e.target.value)} disabled={!desktop || busy} style={{width:'100%', minHeight:90, border:'1px solid #e2e1e7', borderRadius:8, padding:12, fontSize:14, marginTop:6, resize:'vertical'}}/>
            <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{prompt.length} ký tự</div>
            {promptUsed && promptUsed !== prompt && <div style={{fontSize:12, color:'#999', overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis'}}>Đã dùng: {promptUsed}</div>}
          </div>
          <div style={{border:'1px solid #e8e8ed', borderRadius:10, padding:'10px 12px', background:'#fafaff'}}>
            <label style={{display:'flex', alignItems:'center', gap:8, fontSize:14, fontWeight:700, cursor:'pointer'}}>
              <input type="checkbox" checked={autoImage} onChange={e=>setAutoImage(e.target.checked)} disabled={!desktop || busy} />
              Tạo ảnh minh hoạ bằng AI
            </label>
            <div style={{fontSize:12, color:'#777', marginTop:4}}>Bật để nút “Tạo nội dung” đổi thành “Tạo nội dung + Ảnh AI”: một lần bấm tạo cả bài viết và 1 ảnh minh hoạ từ nội dung đó.</div>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr 160px', gap:12}}>
            <div>
              <label style={{fontSize:14, fontWeight:700}}>Style</label>
              <select value={selectedStyleId} onChange={e=>handleSelectStyle(e.target.value)} disabled={!desktop || busy || styleBusy} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', marginTop:6}}>
                {styles.length ? styles.map(s => <option key={s.id} value={s.id}>{s.name}</option>) : <option value="">Mở app desktop để tải style</option>}
              </select>
              {!desktop && <div style={{fontSize:12, color:'#999', marginTop:4}}>Mở app desktop để tải style</div>}
            </div>
            <div>
              <label style={{fontSize:14, fontWeight:700}}>Model</label>
              <div style={{marginTop:6}}>
                <SuggestInput ariaLabel="Model" placeholder={modelPlaceholder} value={model} onChange={setModel} options={modelOptions}/>
              </div>
              <div style={{fontSize:12, color:'#999', marginTop:4}}>Để trống để dùng model mặc định của provider.</div>
            </div>
            <div style={{display:'flex', alignItems:'flex-end'}}>
              <button className="primary" title={autoImage ? 'Gọi AI viết bài từ prompt rồi tự động tạo ngay 1 ảnh minh hoạ' : 'Gọi AI viết tiêu đề và nội dung từ prompt và style đã chọn'} onClick={() => generate()} disabled={!desktop || busy || !prompt.trim()} style={{width:'100%', height:36, justifyContent:'center'}}><Sparkles size={16}/> {busy
                ? (autoImage ? 'Đang tạo nội dung + ảnh...' : 'Đang tạo...')
                : (autoImage ? 'Tạo nội dung + Ảnh AI' : 'Tạo nội dung')}</button>
            </div>
          </div>
          <div style={{border:'1px solid #e8e8ed', borderRadius:10, padding:12, display:'flex', flexDirection:'column', gap:4, background:'#fafaff'}}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap'}}>
              <div style={{display:'flex', alignItems:'center', gap:8}}>
                <span style={{fontSize:13, fontWeight:700}}>Cấu hình style</span>
                <span style={{fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:999, background: selectedStyle && selectedStyle.builtin ? '#efeeff' : '#eef7ee', color: selectedStyle && selectedStyle.builtin ? '#6558d6' : '#2e6b2e'}}>{selectedStyle && selectedStyle.builtin ? 'Mặc định' : 'Tùy chỉnh'}</span>
              </div>
              <div style={{display:'flex', gap:8}}>
                <button className="outline" title="Xem hoặc chỉnh sửa hướng dẫn giọng văn của style đang chọn" onClick={openEditStyleModal} disabled={!desktop || busy || styleBusy || !selectedStyleId} style={{height:32}}><Pencil size={14}/> Sửa</button>
                <button className="outline" title="Tạo phong cách viết tùy chỉnh mới" onClick={openCreateStyleModal} disabled={!desktop || busy || styleBusy} style={{height:32}}><Plus size={14}/> Thêm style</button>
              </div>
            </div>
            <div style={{display:'flex', alignItems:'center', gap:6, marginTop:6, color:'#6b6b76', fontSize:13, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis'}}><FileText size={14}/><span style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{stylePreview || 'Chưa có nội dung style'}</span></div>
          </div>
          <div style={{height:1, background:'#eee'}}/>
          <div>
            <label style={{fontSize:14, fontWeight:700}}>Tiêu đề</label>
            <input spellCheck={false} placeholder="Tiêu đề sẽ hiện sau khi Tạo..." value={title} onChange={e=>setTitle(e.target.value)} disabled={busy} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
          </div>
          <div>
            <label style={{fontSize:14, fontWeight:700}}>Nội dung</label>
            <textarea spellCheck={false} placeholder="Nội dung sẽ hiện sau khi Tạo — bạn có thể chỉnh sửa..." value={body} onChange={e=>setBody(e.target.value)} disabled={busy} style={{width:'100%', minHeight:300, border:'1px solid #e2e1e7', borderRadius:8, padding:12, marginTop:6, fontSize:14, resize:'vertical'}}/>
            <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{charCount(body)} ký tự</div>
          </div>
        </div>
        <div className="ai-image-col">
          <div style={{display:'flex',alignItems:'center',gap:8}}>
            <div style={{fontSize:14,fontWeight:700}}>Ảnh minh hoạ AI</div>
            <span style={{fontSize:11,fontWeight:600,color:'#6b6b76',background:'#f1f0f6',borderRadius:999,padding:'2px 8px'}}>Tuỳ chọn</span>
          </div>
          <div className="ai-guide">
            <p>Nguồn tạo ảnh: <strong>Tiêu đề + Nội dung</strong> bài viết và phong cách ảnh bên dưới.</p>
            <p><strong>Bạn không cần viết prompt ảnh riêng.</strong></p>
            <ol>
              <li><strong>Cách 1 — Tự động:</strong> tick “Tạo ảnh minh hoạ bằng AI” ở cột trái rồi bấm “Tạo nội dung + Ảnh AI”; ảnh tạo ngay sau nội dung.</li>
              <li><strong>Cách 2 — Thủ công:</strong> đã có Tiêu đề/Nội dung thì bấm “Tạo ảnh” bên dưới — dùng khi muốn tạo lại ảnh sau khi sửa bài.</li>
            </ol>
            <p>Ảnh tự lưu vào <strong>Thư viện media</strong> và tự gắn vào bài.</p>
          </div>
          <div>
            <label style={{fontSize:13,fontWeight:700}}>Phong cách ảnh</label>
            <div style={{fontSize:12,color:'#777',marginTop:2,marginBottom:6}}>Quyết định màu sắc, ánh sáng, không khí của ảnh — không phải nội dung bài viết.</div>
            <div style={{display:'flex', gap:6, maxWidth:560}}>
              <select value={selectedImageStyleId} onChange={e=>handleSelectImageStyle(e.target.value)} disabled={!desktop || imageBusy || imageStyleBusy} style={{flex:1, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px'}}>
                {imageStyles.length ? imageStyles.map(s => <option key={s.id} value={s.id}>{s.name}</option>) : <option value="">Mở app desktop để tải style ảnh</option>}
              </select>
              <button className="outline" title="Chỉnh sửa phong cách ảnh đang chọn" onClick={openEditImageStyleModal} disabled={!desktop || imageBusy || imageStyleBusy || !selectedImageStyleId} style={{height:36}}><Pencil size={14}/> Sửa</button>
              <button className="outline" title="Thêm phong cách ảnh tùy chỉnh mới" onClick={openCreateImageStyleModal} disabled={!desktop || imageBusy || imageStyleBusy} style={{height:36}}><Plus size={14}/> Thêm</button>
            </div>
            <div style={{fontSize:12, color:'#999', marginTop:4, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis'}}>{imageStylePreview || 'Chưa chọn phong cách ảnh'}</div>
          </div>
          <div style={{fontSize:12,color:'#777',marginTop:6}}>
            Đang dùng: <b>{imageProvider?.displayName || 'Theo provider AI content'}</b> · <b>{imageConfig.model.trim() || imageProvider?.defaultImageModel || 'model mặc định'}</b> · {imageConfig.size}. Đổi trong Cài đặt → Model AI.
          </div>
          <div style={{display:'flex', gap:8, alignItems:'center', flexWrap:'wrap'}}>
            <button className="primary" title={hasDraft ? 'Tạo 1 ảnh minh hoạ bằng AI từ Tiêu đề + Nội dung hiện tại và tự gắn vào bài' : 'Hãy nhập Tiêu đề hoặc Nội dung trước khi tạo ảnh'} onClick={()=>generateImageFor(title, body)} disabled={!desktop || imageBusy || busy || !hasDraft} style={{height:36}}><Sparkles size={16}/> {imageBusy ? 'Đang tạo ảnh...' : (imageErr ? 'Thử tạo lại ảnh' : 'Tạo ảnh')}</button>
          </div>
          <div style={{fontSize:12,color:'#777',marginTop:6}}>
            {!hasDraft
              ? 'Nhập Tiêu đề hoặc Nội dung ở cột trái để bật nút này.'
              : autoImage
                ? 'Ảnh sẽ tự tạo sau khi bấm “Tạo nội dung + Ảnh AI”. Nút này dùng để tạo lại ảnh.'
                : 'Tạo 1 ảnh từ Tiêu đề + Nội dung hiện tại.'}
          </div>
          <div style={{fontSize:12,color:'#999',marginTop:2}}>Ảnh PNG/JPEG/WEBP/GIF, tối đa 10MB.</div>
          {imageErr && <div className="error-box">{imageErr}</div>}
          {imageResult && <div style={{display:'flex', gap:12, alignItems:'center', border:'1px solid #e8e8ed', borderRadius:10, padding:10, background:'#fff'}}>
            {imageResult.url ? (
              <button type="button" className="warehouse-media-thumbnail" aria-label={`Xem ảnh ${imageResult.name}`}
                aria-haspopup="dialog" style={{width:96, height:96, borderRadius:8, border:'1px solid #eee'}}
                onClick={() => setPreviewImage({ ...imageResult, id: imageResult.mediaId })}>
                <img src={imageResult.url} alt={imageResult.name} />
              </button>
            ) : <div style={{width:96, height:96, borderRadius:8, background:'#f1f0f6', display:'grid', placeItems:'center', fontSize:12, color:'#777'}}>Đã tạo</div>}
            <div style={{display:'flex', flexDirection:'column', gap:2, minWidth:0}}>
              <strong style={{fontSize:13}}>Đã gắn vào bài viết</strong>
              <span style={{fontSize:12, color:'#555', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{imageResult.name}</span>
              <span style={{fontSize:12, color:'#777'}}>Model: {imageResult.model}</span>
              {imageResult.savedCopyPath && <span style={{fontSize:12, color:'#2e6b2e'}}>Bản sao: {imageResult.savedCopyPath}</span>}
              {imageResult.copyWarning && <span style={{fontSize:12, color:'#b55041'}}>{imageResult.copyWarning}</span>}
              <div style={{fontSize:12,color:'#999',marginTop:4}}>Ảnh đã lưu trong Thư viện media.</div>
            </div>
          </div>}
          <div>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <label style={{fontSize:14, fontWeight:700}}>Gắn media ({mediaIds.length})</label>
              <button className="outline" title={showPicker ? 'Ẩn danh sách media' : 'Mở thư viện cục bộ để chọn ảnh hoặc video đính kèm vào bài viết'} onClick={()=>setShowPicker(!showPicker)} disabled={!desktop} style={{height:32}}><Images size={14}/> {showPicker ? 'Ẩn' : 'Chọn'} media</button>
            </div>
            <div style={{fontSize:12,color:'#777',marginTop:4}}>
              Ảnh AI tự gắn vào đây. Bấm “Chọn media” để thêm ảnh/video có sẵn trong thư viện.
            </div>
            {showPicker && <div className="media-grid" style={{marginTop:10, gridTemplateColumns:'repeat(3,1fr)'}}>{mediaOptions.length ? mediaOptions.map(m => <article key={m.id} className="media-card" style={{border: mediaIds.includes(m.id) ? '2px solid #6558d6' : '1px solid #e8e8ed', cursor:'pointer'}} onClick={()=>toggleMedia(m.id)}><div className="media-preview" style={{aspectRatio:1}}>{m.mediaType==='image'?<img src={m.url} alt={m.name}/>:<><video src={m.url}/><div className="video-badge"><Film size={12}/> VIDEO</div></>}</div><div className="media-info" style={{padding:8}}><strong style={{fontSize:13}}>{m.name}</strong><span style={{fontSize:12}}>{mediaIds.includes(m.id) ? '✓ Đã chọn' : m.extension.toUpperCase()}</span></div></article>) : <span style={{fontSize:13, color:'#777'}}>Thư viện trống — hãy nhập media trước</span>}</div>}
            {mediaIds.length>0 && <div style={{fontSize:13, color:'#6558d6', marginTop:6}}>Đã chọn {mediaIds.length} media</div>}
          </div>
        </div>
      </div>
      <div style={{display:'flex', gap:8, justifyContent:'flex-end'}}>
        <button className="outline" title="Xóa trắng toàn bộ prompt, tiêu đề, nội dung và ảnh đang soạn" onClick={()=>{setPrompt(''); setTitle(''); setBody(''); setMediaIds([]); setFreePrompt(''); setSelectedTopicId(''); setPromptUsed(''); setMsg(''); setErr(''); setStyleWarn(''); setImageResult(null); setImageErr(''); setAutoImage(false)}} disabled={busy} style={{height:36}}>Xóa form</button>
        <button className="primary" title="Lưu bài viết cùng media đính kèm vào Kho nội dung (trạng thái Nháp)" onClick={save} disabled={!desktop || busy} style={{height:36}}><FileText size={16}/> Lưu vào kho</button>
      </div>
    </div>
    {styleModalOpen && (
      <div onClick={e=>{ if (e.target === e.currentTarget) closeStyleModal() }} style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:50}}>
        <div role="dialog" aria-modal="true" aria-label={creatingStyle ? 'Thêm style mới' : 'Sửa style'} tabIndex={-1} className="panel" onKeyDown={e=>{ if (e.key === 'Escape') closeStyleModal() }} style={{width:'min(560px, 92vw)', maxHeight:'86vh', overflow:'auto', background:'#fff', borderRadius:12, padding:16, display:'grid', gap:10}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8}}>
            <label style={{fontSize:14, fontWeight:700}}>{creatingStyle ? 'Thêm style mới' : 'Sửa style'}</label>
            <div style={{display:'flex', alignItems:'center', gap:8}}>
              {!creatingStyle && <span style={{fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:999, background: styleDraft.builtin ? '#efeeff' : '#eef7ee', color: styleDraft.builtin ? '#6558d6' : '#2e6b2e'}}>{styleDraft.builtin ? 'Mặc định' : 'Tùy chỉnh'}</span>}
              <button className="outline" title="Đóng cửa sổ chỉnh sửa style mà không lưu" onClick={closeStyleModal} style={{height:32}}>Đóng</button>
            </div>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Tên style</label>
            <input spellCheck={false} autoFocus value={styleDraft.name} onChange={e=>setStyleDraft(d=>({...d, name:e.target.value}))} maxLength={60} disabled={busy || styleBusy} placeholder="VD: Hài hước GenZ" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Nội dung style</label>
            <textarea spellCheck={false} value={styleDraft.content} onChange={e=>setStyleDraft(d=>({...d, content:e.target.value}))} rows={12} disabled={busy || styleBusy} placeholder="Mô tả đầy đủ giọng văn và cấu trúc bài viết cho style này..." style={{width:'100%', minHeight:140, border:'1px solid #e2e1e7', borderRadius:8, padding:12, marginTop:6, fontSize:14, resize:'vertical', fontFamily:'inherit'}}/>
            <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{charCount(styleDraft.content)} ký tự</div>
            {charCount(styleDraft.content) > STYLE_WARN_CHARS && <div className="error-box" style={{background:'#fff3cd', borderColor:'#ffc107', color:'#664d03'}}>Nội dung style đang dài ({charCount(styleDraft.content)} ký tự). Style được gửi kèm mọi yêu cầu AI nên có thể làm tăng chi phí và độ trễ.</div>}
          </div>
          {err && <div className="error-box">{err}</div>}
          {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
          <div style={{display:'flex', gap:8, flexWrap:'wrap', justifyContent:'flex-end'}}>
            <button className="primary" title="Lưu thay đổi phong cách viết vào kho cục bộ" onClick={saveStyle} disabled={busy || styleBusy} style={{height:32}}><FileText size={14}/> Lưu thay đổi</button>
            <button className="outline" title="Tạo một bản sao tùy chỉnh từ style này" onClick={duplicateStyle} disabled={creatingStyle || !styleDraft.id || styleBusy} style={{height:32}}>Nhân bản</button>
            <button className="outline" title="Khôi phục nội dung gốc của style mặc định" onClick={resetStyle} disabled={!styleDraft.builtin || styleBusy} style={{height:32}}>Khôi phục mặc định</button>
            <button className="outline" title={styleDraft.builtin ? 'Không thể xóa style mặc định' : 'Xóa style tùy chỉnh này'} onClick={deleteStyle} disabled={styleDraft.builtin || !styleDraft.id || styleBusy} style={{height:32, color:'#b55041'}}>Xóa</button>
            <button className="outline" title="Đóng hộp thoại mà không lưu" onClick={closeStyleModal} style={{height:32}}>Đóng</button>
          </div>
        </div>
      </div>
    )}
    {imageStyleModalOpen && (
      <div onClick={e=>{ if (e.target === e.currentTarget) closeImageStyleModal() }} style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:50}}>
        <div role="dialog" aria-modal="true" aria-label={creatingImageStyle ? 'Thêm style ảnh mới' : 'Sửa style ảnh'} tabIndex={-1} className="panel" onKeyDown={e=>{ if (e.key === 'Escape') closeImageStyleModal() }} style={{width:'min(560px, 92vw)', maxHeight:'86vh', overflow:'auto', background:'#fff', borderRadius:12, padding:16, display:'grid', gap:10}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8}}>
            <label style={{fontSize:14, fontWeight:700}}>{creatingImageStyle ? 'Thêm style ảnh mới' : 'Sửa style ảnh'}</label>
            <div style={{display:'flex', alignItems:'center', gap:8}}>
              {!creatingImageStyle && <span style={{fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:999, background: imageStyleDraft.builtin ? '#efeeff' : '#eef7ee', color: imageStyleDraft.builtin ? '#6558d6' : '#2e6b2e'}}>{imageStyleDraft.builtin ? 'Mặc định' : 'Tùy chỉnh'}</span>}
              <button className="outline" title="Đóng cửa sổ chỉnh sửa style ảnh mà không lưu" onClick={closeImageStyleModal} style={{height:32}}>Đóng</button>
            </div>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Tên style ảnh</label>
            <input spellCheck={false} autoFocus value={imageStyleDraft.name} onChange={e=>setImageStyleDraft(d=>({...d, name:e.target.value}))} maxLength={60} disabled={busy || imageStyleBusy} placeholder="VD: Điện ảnh ấm áp" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Nội dung style ảnh</label>
            <textarea spellCheck={false} value={imageStyleDraft.content} onChange={e=>setImageStyleDraft(d=>({...d, content:e.target.value}))} rows={10} disabled={busy || imageStyleBusy} placeholder="Mô tả phong cách ảnh: ánh sáng, bố cục, màu sắc, chất liệu, tâm trạng... Không có chữ trong ảnh." style={{width:'100%', minHeight:140, border:'1px solid #e2e1e7', borderRadius:8, padding:12, marginTop:6, fontSize:14, resize:'vertical', fontFamily:'inherit'}}/>
            <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{charCount(imageStyleDraft.content)} ký tự</div>
          </div>
          {imageErr && <div className="error-box">{imageErr}</div>}
          <div style={{display:'flex', gap:8, flexWrap:'wrap', justifyContent:'flex-end'}}>
            <button className="primary" title="Lưu thay đổi phong cách ảnh" onClick={saveImageStyle} disabled={busy || imageStyleBusy} style={{height:32}}><FileText size={14}/> Lưu thay đổi</button>
            <button className="outline" title="Tạo một bản sao tùy chỉnh từ phong cách ảnh này" onClick={duplicateImageStyle} disabled={creatingImageStyle || !imageStyleDraft.id || imageStyleBusy} style={{height:32}}>Nhân bản</button>
            <button className="outline" title="Khôi phục nội dung gốc của phong cách ảnh mặc định" onClick={resetImageStyle} disabled={!imageStyleDraft.builtin || imageStyleBusy} style={{height:32}}>Khôi phục mặc định</button>
            <button className="outline" title={imageStyleDraft.builtin ? 'Không thể xóa phong cách ảnh mặc định' : 'Xóa phong cách ảnh tùy chỉnh này'} onClick={deleteImageStyle} disabled={imageStyleDraft.builtin || !imageStyleDraft.id || imageStyleBusy} style={{height:32, color:'#b55041'}}>Xóa</button>
            <button className="outline" title="Đóng hộp thoại mà không lưu" onClick={closeImageStyleModal} style={{height:32}}>Đóng</button>
          </div>
        </div>
      </div>
    )}
    {topicModalOpen && (
      <div onClick={e=>{ if (e.target === e.currentTarget) closeTopicModal() }} style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:50}}>
        <div role="dialog" aria-modal="true" aria-label={creatingTopic ? 'Thêm chủ đề' : 'Sửa chủ đề'} tabIndex={-1} className="panel" onKeyDown={e=>{ if (e.key === 'Escape') closeTopicModal() }} style={{width:'min(640px, 92vw)', maxHeight:'86vh', overflow:'auto', background:'#fff', borderRadius:12, padding:16, display:'grid', gap:10}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8}}>
            <label style={{fontSize:14, fontWeight:700}}>{creatingTopic ? 'Thêm chủ đề' : 'Sửa chủ đề'}</label>
            <button className="outline" title="Đóng cửa sổ chủ đề mà không lưu" onClick={closeTopicModal} style={{height:32}}>Đóng</button>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Tên chủ đề</label>
            <input spellCheck={false} autoFocus value={topicDraft.name} onChange={e=>setTopicDraft(d=>({...d, name:e.target.value}))} maxLength={60} disabled={busy || topicBusy} placeholder="VD: Nhân quả trong phật giáo" style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}/>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Prompt mẫu</label>
            <textarea spellCheck={false} value={topicDraft.template} onChange={e=>setTopicDraft(d=>({...d, template:e.target.value}))} rows={8} disabled={busy || topicBusy} placeholder="VD: viết 1 đoạn văn theo phong cách [phong cách] về chủ đề Nhân quả trong phật giáo" style={{width:'100%', minHeight:120, border:'1px solid #e2e1e7', borderRadius:8, padding:12, marginTop:6, fontSize:14, resize:'vertical', fontFamily:'inherit'}}/>
            <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{topicDraft.template.length} ký tự</div>
          </div>
          <div>
            <label style={{fontSize:13, fontWeight:600}}>Danh sách từ/cụm từ</label>
            <div style={{fontSize:12, color:'#999', marginTop:4}}>Dùng [tên danh sách] trong prompt mẫu để random.</div>
            <div style={{display:'grid', gap:10, marginTop:8}}>
              {topicDraft.lists.map((l, i) => (
                <div key={i} style={{border:'1px solid #e8e8ed', borderRadius:10, padding:10, display:'grid', gap:8}}>
                  <div style={{display:'flex', gap:8, alignItems:'center'}}>
                    <input spellCheck={false} value={l.name} onChange={e=>setTopicDraft(d=>({...d, lists: d.lists.map((x,j)=>j===i?{...x,name:e.target.value}:x)}))} maxLength={60} placeholder="VD: phong cách" style={{flex:1, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', fontSize:14}}/>
                    <button className="outline" title="Xóa danh sách từ/cụm từ này" onClick={()=>setTopicDraft(d=>({...d, lists: d.lists.filter((_,j)=>j!==i)}))} style={{height:32, color:'#b55041'}}>Xóa</button>
                  </div>
                  <textarea spellCheck={false} value={l.variantsText} onChange={e=>setTopicDraft(d=>({...d, lists: d.lists.map((x,j)=>j===i?{...x,variantsText:e.target.value}:x)}))} rows={4} placeholder="Mỗi dòng 1 cụm từ" style={{width:'100%', border:'1px solid #e2e1e7', borderRadius:8, padding:12, fontSize:14, resize:'vertical', fontFamily:'inherit'}}/>
                </div>
              ))}
            </div>
            <button className="outline" title="Thêm một danh sách biến thể mới để dùng với cú pháp [tên danh sách]" onClick={()=>setTopicDraft(d=>({...d, lists:[...d.lists, {name:'', variantsText:''}]}))} style={{height:32, marginTop:8}}><Plus size={14}/> Thêm danh sách</button>
          </div>
          {err && <div className="error-box">{err}</div>}
          {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
          <div style={{display:'flex', gap:8, flexWrap:'wrap', justifyContent:'flex-end'}}>
            <button className="primary" title="Lưu chủ đề và danh sách biến thể" onClick={saveTopic} disabled={busy || topicBusy} style={{height:32}}><FileText size={14}/> Lưu thay đổi</button>
            <button className="outline" title="Xóa vĩnh viễn chủ đề này" onClick={deleteTopic} disabled={creatingTopic || !topicDraft.id || topicBusy} style={{height:32, color:'#b55041'}}>Xóa</button>
            <button className="outline" title="Đóng hộp thoại mà không lưu" onClick={closeTopicModal} style={{height:32}}>Đóng</button>
          </div>
        </div>
      </div>
    )}
    <ImagePreviewDialog images={previewImage ? [previewImage] : []} open={!!previewImage} onClose={() => setPreviewImage(null)} />
  </section>
}
