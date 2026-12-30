import { useEffect, useRef, useState } from 'react'
import { CalendarDays, CircleCheck, FileText, HardDrive, Pencil, RefreshCw, Sparkles, Trash2, X, Zap } from 'lucide-react'
import { invokeDesktop, isDesktop, localAssetUrl } from '../tauri.js'
import { SuggestInput } from '../components/SuggestInput.jsx'
import { ScheduleModal } from '../components/ScheduleModal.jsx'
import {
  CONTENT_PREVIEW_LIMITS,
  DEFAULT_IMAGE_STYLE_ID,
  MAX_PUBLISH_IMAGES,
  charCount,
  contentStatusLabel,
  distinctSortedLabels,
  previewText,
} from '../utils/format.js'

export function ContentWarehousePage({ resolveStyleName }) {
  const desktop = isDesktop()
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [scheduleFor, setScheduleFor] = useState(null)
  const [editing, setEditing] = useState(null)
  const [topicQuery, setTopicQuery] = useState('')
  const [styleQuery, setStyleQuery] = useState('')
  const [mediaById, setMediaById] = useState({})
  const [msg, setMsg] = useState('')
  const [imageStyles, setImageStyles] = useState([])
  const [imageProviders, setImageProviders] = useState([])
  const [imageConfig, setImageConfig] = useState({ providerId: '', model: '', saveDir: '', styleId: '', size: '1024x1024' })
  const [imageStyleId, setImageStyleId] = useState('')
  const [imageBusyId, setImageBusyId] = useState(null)
  const [imageConfirm, setImageConfirm] = useState(null)
  const [removeConfirm, setRemoveConfirm] = useState(null)
  const imagePreviewDialog = useRef(null)
  const [preview, setPreview] = useState(null)
  const previewImage = preview?.images[preview.index]

  const openImagePreview = (item, image) => {
    const images = attachedMedia(item).filter(media => media.mediaType !== 'video')
    const index = images.findIndex(media => media.id === image.id)
    setPreview({ images, index, failed: false })
    imagePreviewDialog.current.showModal()
  }

  const moveImagePreview = (event) => {
    if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || !event.currentTarget.open) return
    event.preventDefault()
    const offset = event.key === 'ArrowLeft' ? -1 : 1
    setPreview(current => {
      if (!current) return current
      const index = current.index + offset
      if (index < 0 || index >= current.images.length) return current
      return { ...current, index, failed: false }
    })
  }

  const refresh = async () => {
    if (!desktop) return
    setBusy(true)
    try {
      const list = await invokeDesktop('list_content')
      setItems(list)
      setErr('')
      try {
        const stored = await invokeDesktop('list_media')
        const withUrls = await Promise.all((stored || []).map(async item => ({
          ...item,
          url: await localAssetUrl(item.path),
        })))
        const map = {}
        for (const m of withUrls) if (m && m.id) map[m.id] = m
        setMediaById(map)
      } catch (_e) {
        void _e
        setMediaById({})
      }
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loadImageSetup = async () => {
    if (!desktop) return
    try {
      const [list, cfg, provs] = await Promise.all([
        invokeDesktop('list_image_styles'),
        invokeDesktop('get_image_config').catch(() => null),
        invokeDesktop('list_providers').catch(() => []),
      ])
      const styles = Array.isArray(list) ? list : []
      const config = cfg || {}
      setImageStyles(styles)
      setImageProviders(Array.isArray(provs) ? provs : [])
      setImageConfig({
        providerId: config.providerId || '',
        model: config.model || '',
        saveDir: config.saveDir || '',
        styleId: config.styleId || '',
        size: config.size || '1024x1024',
      })
      setImageStyleId((config.styleId && styles.some(s => s.id === config.styleId))
        ? config.styleId
        : (styles.find(s => s.id === DEFAULT_IMAGE_STYLE_ID)?.id || styles[0]?.id || ''))
    } catch (e) { setErr(String(e)) }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadImageSetup() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!imageConfirm) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !imageBusyId) setImageConfirm(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [imageConfirm, imageBusyId])

  useEffect(() => {
    if (!removeConfirm) return undefined
    const onKey = (event) => { if (event.key === 'Escape' && !busy) setRemoveConfirm(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [removeConfirm, busy])

  const remove = async (id) => {
    if (!window.confirm('Xóa nội dung này?')) return
    try { await invokeDesktop('delete_content', { id }); await refresh() } catch (e) { setErr(String(e)) }
  }
  const approve = async (id) => {
    try { await invokeDesktop('update_content_status', { id, status: 'approved' }); await refresh() } catch (e) { setErr(String(e)) }
  }

  const removeAttachedMedia = async (item, mediaId) => {
    if (!desktop || busy || imageBusy) return
    setBusy(true); setErr(''); setMsg('')
    try {
      await invokeDesktop('update_content', {
        payload: {
          contentId: item.id,
          title: item.title || '',
          body: item.body || '',
          prompt: item.prompt || '',
          style: item.style,
          customStyle: item.customStyle ?? null,
          topic: item.topic ?? null,
          mediaIds: (item.mediaIds || []).filter(id => id !== mediaId),
        },
      })
      await refresh()
      setMsg('Đã gỡ ảnh khỏi bài viết')
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const startImage = (it) => {
    if (!desktop || imageBusy) return
    setErr(''); setMsg('')
    if (!String(it.prompt || '').trim()) {
      setErr('Bài viết chưa có prompt. Bấm Sửa để thêm prompt rồi tạo ảnh AI.')
      return
    }
    if (!String(it.title || '').trim() && !String(it.body || '').trim()) {
      setErr('Bài viết chưa có tiêu đề hoặc nội dung để tạo ảnh.')
      return
    }
    if ((it.mediaIds || []).length === 0) { runImageFor(it, 'replace'); return }
    setImageConfirm({ ...it })
  }

  const runImageFor = async (it, mode) => {
    if (!desktop || imageBusy) return
    const existing = Array.isArray(it.mediaIds) ? it.mediaIds.filter(Boolean) : []
    if (mode === 'append' && existing.length >= MAX_PUBLISH_IMAGES) {
      setImageConfirm(null)
      setErr(`Bài viết đã có tối đa ${MAX_PUBLISH_IMAGES} ảnh. Hãy chọn "Thay ảnh".`)
      return
    }
    setImageConfirm(null)
    setImageBusyId(it.id); setErr(''); setMsg('')
    try {
      const payload = { title: it.title || '', body: it.body || '' }
      if (imageStyleId) payload.styleId = imageStyleId
      if (imageConfig.providerId) payload.providerId = imageConfig.providerId
      if (imageConfig.model) payload.model = imageConfig.model
      if (imageConfig.size) payload.size = imageConfig.size
      if (imageConfig.saveDir) payload.saveDir = imageConfig.saveDir
      const res = await invokeDesktop('generate_image', { payload })
      const newId = res && res.mediaId
      if (!newId) throw new Error('Không nhận được mediaId từ generate_image')
      const mediaIds = mode === 'append'
        ? [...existing.filter(id => id !== newId), newId].slice(0, MAX_PUBLISH_IMAGES)
        : [newId]
      await invokeDesktop('update_content', {
        payload: {
          contentId: it.id,
          title: it.title || '',
          body: it.body || '',
          prompt: it.prompt || '',
          style: it.style,
          customStyle: it.customStyle ?? null,
          topic: it.topic ?? null,
          mediaIds,
        },
      })
      await refresh()
      setMsg(mode === 'append' ? 'Đã thêm ảnh AI vào bài viết' : 'Đã tạo ảnh AI và cập nhật bài viết')
    } catch (e) { setErr(String(e)) } finally { setImageBusyId(null) }
  }

  const topicOptions = distinctSortedLabels(items.map(it => it.topic))
  const styleOptions = distinctSortedLabels(items.map(it => resolveStyleName(it.style)))

  const queryNeedle = query.trim().toLowerCase()
  const topicNeedle = topicQuery.trim().toLowerCase()
  const styleNeedle = styleQuery.trim().toLowerCase()

  const filtered = items.filter(it => {
    if (filter !== 'all' && it.status !== filter) return false
    if (queryNeedle && !`${it.title} ${it.body} ${it.prompt}`.toLowerCase().includes(queryNeedle)) return false
    if (topicNeedle && !String(it.topic == null ? '' : it.topic).toLowerCase().includes(topicNeedle)) return false
    if (styleNeedle && !`${resolveStyleName(it.style)} ${it.customStyle || ''}`.toLowerCase().includes(styleNeedle)) return false
    return true
  })

  const attachedMedia = (it) => (it.mediaIds || [])
    .map(id => mediaById[id])
    .filter(Boolean)

  const imageBusy = !!imageBusyId
  const imageProvider = imageProviders.find(p => p.id === imageConfig.providerId) || null
  const imageProviderLabel = imageConfig.providerId ? (imageProvider ? (imageProvider.displayName || imageProvider.id) : imageConfig.providerId) : 'Mặc định'

  const formatDate = (iso) => {
    try { return new Intl.DateTimeFormat('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}).format(new Date(iso)) } catch { return iso }
  }

  return <section className="media-page">
    <div className="page-heading"><div><p>KHO NỘI DUNG</p><h1>Kho nội dung</h1><span>Lưu trữ nội dung đã tạo, gắn media, duyệt và chuẩn bị lịch đăng.</span></div><div className="media-actions"><button className="outline" title="Tải lại danh sách bài viết và media từ kho cục bộ" onClick={refresh} disabled={!desktop || busy}><RefreshCw size={16}/> Làm mới</button></div></div>
    {!desktop && <div className="desktop-notice"><HardDrive size={23}/><div><strong>Hãy mở bằng ứng dụng FlowPost AI Desktop</strong><span>Chỉ bản Tauri mới đọc được kho cục bộ.</span></div></div>}
    {err && <div className="error-box">{err}</div>}
    {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
    <div className="media-summary" style={{flexWrap:'wrap'}}>
      <div><FileText size={18}/><span><b>{items.length}</b> tổng</span></div>
      <div><CircleCheck size={18}/><span><b>{items.filter(i=>i.status==='draft').length}</b> nháp</span></div>
      <div><Zap size={18}/><span><b>{items.filter(i=>i.status==='approved').length}</b> đã duyệt</span></div>
      <div style={{flex:1, minWidth:0, display:'flex', gap:8, padding:0, border:'none', background:'transparent'}}>
        <input spellCheck={false} aria-label="Tìm theo tiêu đề hoặc nội dung" placeholder="Tiêu đề, nội dung" value={query} onChange={e=>setQuery(e.target.value)} style={{flex:'1 1 0', minWidth:0, height:32, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 10px', fontSize:13}}/>
        <SuggestInput ariaLabel="Tìm theo chủ đề" placeholder="Chủ đề" value={topicQuery} onChange={setTopicQuery} options={topicOptions}/>
        <SuggestInput ariaLabel="Tìm theo style" placeholder="Style" value={styleQuery} onChange={setStyleQuery} options={styleOptions}/>
      </div>
    </div>
    <div style={{display:'flex', gap:8, marginBottom:14}}>
      {[['all','Tất cả','Hiển thị toàn bộ bài viết ở mọi trạng thái'],['draft','Draft','Lọc các bài viết ở trạng thái Nháp'],['approved','Approved','Lọc các bài viết đã duyệt và sẵn sàng lên lịch'],['archived','Archived','Lọc các bài viết đã lưu trữ']].map(([value,label,tip]) => <button key={value} title={tip} onClick={()=>setFilter(value)} className={filter===value ? 'primary' : 'outline'} style={{height:32, fontSize:14}}>{label}</button>)}
    </div>
    {filtered.length ? <div className="panel" style={{padding:0}}>{filtered.map((it, index) => <article key={it.id} style={{padding:'12px 16px', display:'flex', gap:16, alignItems:'flex-start', borderBottom: index === filtered.length - 1 ? 'none' : '1px solid #f0f0f4'}}>
      <div style={{flex:1, minWidth:0, display:'flex', flexDirection:'column', gap:6}}>
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8}}>
          <span style={{fontSize:12, fontWeight:800, color: it.style==='Custom' ? '#d87642' : '#6558d6', background: it.style==='Custom' ? '#fff0e6' : '#f0eefc', padding:'3px 7px', borderRadius:10}}>{resolveStyleName(it.style)}{it.customStyle ? `:${it.customStyle}` : ''}</span>
          <span style={{fontSize:12, color: it.status==='approved' ? '#2e7d32' : '#777', background: it.status==='approved' ? '#e8f5e9' : '#f5f5f5', padding:'3px 7px', borderRadius:10}}>{contentStatusLabel(it.status)}</span>
        </div>
        <strong title={it.title?.trim() ? it.title : undefined} style={{fontSize:14, lineHeight:1.4, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden', whiteSpace:'pre-line', wordBreak:'break-word'}}>{it.title?.trim() ? it.title : 'Chưa có tiêu đề'}</strong>
        <span style={{fontSize:13, color:'#555', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden', whiteSpace:'pre-line', wordBreak:'break-word'}}>{previewText(it.body, CONTENT_PREVIEW_LIMITS.body)}</span>
        <div style={{display:'flex', alignItems:'center', minWidth:0, fontSize:12, color:'#888', whiteSpace:'nowrap'}}>
          <span style={{flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{it.topic ? `Chủ đề: ${previewText(it.topic, CONTENT_PREVIEW_LIMITS.topic)} • ` : ''}Prompt: {previewText(it.prompt, CONTENT_PREVIEW_LIMITS.prompt)}</span>
          <span style={{flexShrink:0}}> • {formatDate(it.createdAt)} • {attachedMedia(it).length} media</span>
        </div>
      {attachedMedia(it).length > 0 && (
        <div style={{display:'flex', gap:6, flexWrap:'wrap', marginTop:2}}>
          {attachedMedia(it).slice(0, 4).map(m => <div key={m.id} title={m.name} className="warehouse-media-thumbnail">
            <button type="button" className="warehouse-media-thumbnail-preview" aria-label={`Xem ${m.mediaType === 'video' ? 'video' : 'ảnh'} ${m.name}`} aria-haspopup={m.mediaType === 'image' ? 'dialog' : undefined} onClick={() => m.mediaType === 'image' && openImagePreview(it, m)}>
              {m.mediaType === 'video' ? <><video src={m.url} muted preload="metadata" playsInline /><span style={{position:'absolute', left:4, bottom:4, background:'#000000cc', color:'#fff', borderRadius:4, padding:'2px 5px', fontSize:10, fontWeight:700, lineHeight:1}}>▶</span></> : <img src={m.url} alt="" loading="lazy" />}
            </button>
            <button type="button" className="warehouse-media-remove" aria-label={`Gỡ ${m.name} khỏi bài viết`} title={`Gỡ ${m.name} khỏi bài viết`} onClick={() => setRemoveConfirm({ item: it, media: m })} disabled={busy || imageBusy}>×</button>
          </div>)}
          {attachedMedia(it).length > 4 && (
            <div style={{width:56, height:56, borderRadius:6, background:'#eee', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:700, color:'#555', flexShrink:0}}>
              +{attachedMedia(it).length - 4}
            </div>
          )}
        </div>
      )}
      </div>
      <div style={{display:'flex', gap:8, flexWrap:'wrap', flexShrink:0}}>
        <button className="outline" title={it.status==='approved' ? 'Bài viết này đã được duyệt' : 'Duyệt bài viết để có thể lên lịch đăng'} onClick={()=>approve(it.id)} disabled={it.status==='approved' || busy} style={{height:30, fontSize:13}}><CircleCheck size={12}/> Duyệt</button>
        <button className="primary" onClick={()=>setScheduleFor(it.id)} disabled={it.status!=='approved' || busy} title={it.status!=='approved' ? 'Hãy duyệt trước' : 'Chọn ngày giờ và Trang Facebook để lên lịch đăng bài này'} style={{height:30, fontSize:13}}><CalendarDays size={12}/> Lên lịch</button>
        <button className="outline" onClick={()=>startImage(it)} disabled={!desktop || busy || imageBusy} title={attachedMedia(it).length ? 'Tạo ảnh AI mới để thay hoặc thêm vào bài' : 'Tạo ảnh AI từ tiêu đề và nội dung bài'} style={{height:30, fontSize:13}}><Sparkles size={12}/> {imageBusyId === it.id ? 'Đang tạo ảnh...' : (attachedMedia(it).length ? 'Đổi ảnh AI' : 'Tạo ảnh AI')}</button>
        <button className="outline" title="Xóa vĩnh viễn bài viết này khỏi Kho nội dung" onClick={()=>remove(it.id)} disabled={busy} style={{height:30, fontSize:13}}><Trash2 size={12}/> Xóa</button>
        <button className="outline" title="Chỉnh sửa tiêu đề, nội dung hoặc prompt của bài viết" onClick={()=>setEditing({...it})} disabled={busy} style={{height:30, fontSize:13}}><Pencil size={12}/> Sửa</button>
      </div>
    </article>)}</div> : <div className="media-empty"><div><FileText size={34}/></div><h2>{items.length===0 ? 'Kho nội dung đang trống' : 'Không có kết quả'}</h2><p>{items.length===0 ? 'Hãy tạo nội dung ở AI Content và Lưu vào kho.' : 'Thử đổi bộ lọc hoặc từ khóa.'}</p></div>}
    <dialog ref={imagePreviewDialog} className="warehouse-image-preview" aria-label="Xem ảnh đính kèm"
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      onKeyDown={moveImagePreview}
      onClose={() => setPreview(null)}>
      <div className="warehouse-image-preview-content">
        <button type="button" className="outline" aria-label="Đóng ảnh" title="Đóng ảnh"
          onClick={() => imagePreviewDialog.current.close()}><X size={18} aria-hidden="true" /></button>
        {previewImage && (preview.failed
          ? <p role="status">Không thể tải ảnh.</p>
          : <img key={previewImage.id} src={previewImage.url} alt={previewImage.name}
              onError={() => setPreview(current => current?.images[current.index] === previewImage
                ? { ...current, failed: true }
                : current)} />)}
      </div>
    </dialog>
    {removeConfirm && <div className="modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setRemoveConfirm(null) }} style={{position:'fixed', inset:0, background:'#0008', display:'grid', placeItems:'center', zIndex:60}}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Xác nhận gỡ ảnh" onClick={event => event.stopPropagation()} style={{maxWidth:420, width:'90%', background:'#fff', borderRadius:12, padding:20, boxShadow:'0 8px 30px rgba(0,0,0,.2)'}}>
        <h2 style={{margin:0, fontSize:17}}>Gỡ ảnh khỏi bài viết?</h2>
        <p style={{margin:'10px 0 0', fontSize:13, color:'#555', lineHeight:1.5}}>Ảnh “{removeConfirm.media.name}” sẽ được gỡ khỏi bài viết. Tệp vẫn giữ trong Thư viện media.</p>
        <div style={{display:'flex', gap:8, justifyContent:'flex-end', marginTop:16}}>
          <button type="button" className="outline" onClick={() => setRemoveConfirm(null)} disabled={busy} style={{height:34}}>Hủy</button>
          <button type="button" className="primary" autoFocus onClick={() => { const { item, media } = removeConfirm; setRemoveConfirm(null); removeAttachedMedia(item, media.id) }} disabled={busy} style={{height:34}}>Đồng ý</button>
        </div>
      </div>
    </div>}
    {scheduleFor && <ScheduleModal contentId={scheduleFor} onClose={()=>setScheduleFor(null)} onCreated={refresh} />}
    {imageConfirm && <div className="modal-overlay" onMouseDown={e=>{ if (e.target === e.currentTarget && !imageBusy) setImageConfirm(null) }} style={{position:'fixed', inset:0, background:'#0008', display:'grid', placeItems:'center', zIndex:50}}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Đổi ảnh AI" onClick={e=>e.stopPropagation()} style={{maxWidth:460, width:'90%', background:'#fff', borderRadius:12, padding:20, boxShadow:'0 8px 30px rgba(0,0,0,.2)'}}>
        <h2 style={{margin:0, fontSize:17}}>Đổi ảnh AI</h2>
        <p style={{margin:'10px 0 0', fontSize:13, color:'#555', lineHeight:1.5}}>Nội dung đã có {(imageConfirm.mediaIds || []).length} ảnh. Bạn muốn thay toàn bộ bằng ảnh AI mới hay thêm ảnh mới?</p>
        <div style={{marginTop:12, fontSize:12, color:'#888', lineHeight:1.6}}>
          <label style={{display:'flex', alignItems:'center', gap:8, color:'#555'}}>
            <span style={{flexShrink:0}}>Style:</span>
            <select aria-label="Style ảnh mới" value={imageStyleId} onChange={e=>setImageStyleId(e.target.value)} disabled={imageBusy || !imageStyles.length}
              style={{flex:1, height:32, border:'1px solid #e2e1e7', borderRadius:7, padding:'0 8px', color:'#555', background:'#fff'}}>
              {imageStyles.length ? imageStyles.map(style => <option key={style.id} value={style.id}>{style.name}</option>) : <option value="">Mặc định</option>}
            </select>
          </label>
          <div>Provider: <b style={{color:'#555'}}>{imageProviderLabel}</b></div>
          <div style={{marginTop:4}}>Chọn nhanh phong cách cho ảnh mới. Provider và model đổi trong Cài đặt → Model AI.</div>
        </div>
        <div style={{display:'flex', gap:8, justifyContent:'flex-end', marginTop:16, flexWrap:'wrap'}}>
          <button className="outline" title="Đóng hộp thoại mà không tạo ảnh" onClick={()=>setImageConfirm(null)} disabled={imageBusy} style={{height:34}}>Hủy</button>
          <button className="outline" title="Tạo 1 ảnh AI mới và nối thêm vào sau các ảnh hiện có (tối đa 10 ảnh)" onClick={()=>runImageFor(imageConfirm, 'append')} disabled={imageBusy} style={{height:34}}>Thêm ảnh</button>
          <button className="primary" title="Tạo 1 ảnh AI mới và thay thế toàn bộ ảnh hiện có của bài viết" onClick={()=>runImageFor(imageConfirm, 'replace')} disabled={imageBusy} style={{height:34}}>Thay ảnh</button>
        </div>
      </div>
    </div>}
    {editing && <div className="modal-overlay" onMouseDown={e=>{ if (e.target === e.currentTarget) setEditing(null) }} style={{position:'fixed', inset:0, background:'#0008', display:'grid', placeItems:'center', zIndex:50}}>
      <div className="modal" onClick={e=>e.stopPropagation()} style={{maxWidth:600, width:'90%', background:'#fff', borderRadius:12, padding:20, boxShadow:'0 8px 30px rgba(0,0,0,.2)'}}>
        <h2 style={{margin:0, fontSize:17}}>Sửa nội dung</h2>
        <div style={{display:'flex', flexDirection:'column', gap:10, marginTop:14}}>
          <input spellCheck={false} value={editing.title} onChange={e=>setEditing({...editing, title:e.target.value})} placeholder="Tiêu đề" style={{padding:'8px 10px', border:'1px solid #e2e1e7', borderRadius:8, fontSize:14}}/>
          <textarea spellCheck={false} value={editing.body} onChange={e=>setEditing({...editing, body:e.target.value})} placeholder="Nội dung" rows={5} style={{padding:'8px 10px', border:'1px solid #e2e1e7', borderRadius:8, fontSize:14, resize:'vertical'}}/>
          <div style={{fontSize:12, color:'#999', textAlign:'right'}}>{charCount(editing.body)} ký tự</div>
          <input spellCheck={false} value={editing.prompt} onChange={e=>setEditing({...editing, prompt:e.target.value})} placeholder="Prompt" style={{padding:'8px 10px', border:'1px solid #e2e1e7', borderRadius:8, fontSize:14}}/>
          <div style={{display:'flex', gap:8, justifyContent:'flex-end', marginTop:10}}>
            <button className="outline" title="Hủy chỉnh sửa và đóng cửa sổ" onClick={()=>setEditing(null)} style={{height:34}}>Hủy</button>
            <button className="primary" title="Lưu các thay đổi của bài viết vào Kho nội dung" onClick={async () => {
              if (!editing.title.trim() && !editing.body.trim()) { setErr('Tiêu đề hoặc nội dung không được để trống'); return }
              if (!editing.prompt.trim()) { setErr('Prompt không được để trống'); return }
              setBusy(true); setErr('')
              try {
                await invokeDesktop('update_content', {
                  payload: {
                    contentId: editing.id, title: editing.title, body: editing.body,
                    prompt: editing.prompt, style: resolveStyleName(editing.style), customStyle: editing.customStyle || null,
                    mediaIds: editing.mediaIds || [], topic: editing.topic || null
                  }
                })
                setEditing(null); await refresh()
              } catch (e) { setErr(String(e)) } finally { setBusy(false) }
            }} style={{height:34}}>Lưu</button>
          </div>
        </div>
      </div>
    </div>}
  </section>
}
