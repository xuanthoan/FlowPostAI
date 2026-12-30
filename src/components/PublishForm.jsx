import { useEffect, useRef, useState } from 'react'
import { CircleCheck, FileText, Film, Images, RefreshCw, Search, Send, X } from 'lucide-react'
import { invokeDesktop, isDesktop, localAssetUrl } from '../tauri.js'
import { MAX_PUBLISH_IMAGES, charCount, contentStatusLabel, normalizeSearchText } from '../utils/format.js'

export function PublishForm({ initialPages = [], onSuccess, onCancel, layout = 'modal' }) {
  const isPage = layout === 'page'
  const desktop = isDesktop()
  const [pages, setPages] = useState(initialPages)
  const [pagesLoading, setPagesLoading] = useState(false)
  const [pagesLoaded, setPagesLoaded] = useState(initialPages.length > 0)
  const [pageId, setPageId] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [mediaItems, setMediaItems] = useState([])
  const [selectedMediaIds, setSelectedMediaIds] = useState([])
  const [showPicker, setShowPicker] = useState(isPage)
  const mediaLoadedRef = useRef(false)
  const [mediaLoading, setMediaLoading] = useState(false)
  const [contentItems, setContentItems] = useState([])
  const [contentQuery, setContentQuery] = useState('')
  const [showContent, setShowContent] = useState(false)
  const [contentLoaded, setContentLoaded] = useState(false)

  const loadMedia = async (force = false) => {
    if (!desktop) return
    if (mediaLoadedRef.current && !force) return
    mediaLoadedRef.current = true
    setMediaLoading(true)
    try {
      const list = await invokeDesktop('list_media')
      const withUrls = await Promise.all(list.map(async item => ({ ...item, url: await localAssetUrl(item.path) })))
      setMediaItems(withUrls)
    } catch (e) { setErr(String(e)) } finally { setMediaLoading(false) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { if (showPicker) loadMedia() }, [showPicker])

  const loadPages = async () => {
    if (!desktop || pagesLoading) return
    setPagesLoading(true); setErr('')
    try {
      const list = await invokeDesktop('list_facebook_pages', { token: '' })
      setPages(Array.isArray(list) ? list : []); setPagesLoaded(true)
    } catch (e) { setErr(String(e)) } finally { setPagesLoading(false) }
  }

  const toggleContentPicker = async () => {
    const next = !showContent
    setShowContent(next)
    if (!next || contentLoaded) return
    try {
      const list = await invokeDesktop('list_content')
      setContentItems(Array.isArray(list) ? list : []); setContentLoaded(true)
    } catch (e) { setErr(String(e)) }
  }

  const applyContent = (c) => { setMessage(String(c.body ?? '')); setErr(''); setMsg(''); setShowContent(false); setContentQuery('') }

  const togglePublishMedia = (m) => {
    setErr('')
    if (m.mediaType !== 'image') { setErr('Chỉ hỗ trợ ảnh (jpg/jpeg/png/webp/gif)'); return }
    if (selectedMediaIds.includes(m.id)) { setSelectedMediaIds(selectedMediaIds.filter(x => x !== m.id)); return }
    if (selectedMediaIds.length >= MAX_PUBLISH_IMAGES) { setErr(`Chỉ chọn tối đa ${MAX_PUBLISH_IMAGES} ảnh mỗi bài`); return }
    setSelectedMediaIds([...selectedMediaIds, m.id])
  }

  const handlePublish = async () => {
    if (busyRef.current || !pageId || !message.trim()) return
    busyRef.current = true; setBusy(true); setErr(''); setMsg('')
    try {
      const paths = selectedMediaIds.map(id => mediaItems.find(m => m.id === id)).filter(Boolean).map(m => m.path)
      const res = await invokeDesktop('publish_content', { pageId, message, imagePath: paths[0] ?? null, imagePaths: paths })
      setMsg(`Đã đăng thành công (post ID: ${res.id || 'unknown'})`)
      onSuccess && onSuccess(res)
    } catch (e) { setErr(String(e)) } finally { busyRef.current = false; setBusy(false) }
  }

  const selectedImages = selectedMediaIds.map(id => mediaItems.find(m => m.id === id)).filter(Boolean)
  const contentNeedle = normalizeSearchText(contentQuery)
  const filteredContentItems = contentNeedle
    ? contentItems.filter(c => normalizeSearchText(c.title).includes(contentNeedle))
    : contentItems

  const composeNodes = <>
    <div className="publish-content-source">
      <button className="outline" title="Chọn bài viết có sẵn từ Kho nội dung để điền nhanh vào khung soạn" onClick={toggleContentPicker} aria-label="Chọn từ Kho nội dung" disabled={!desktop || busy} style={{height:30, fontSize:13}}><FileText size={12}/> Chọn từ Kho nội dung</button>
      {showContent && <div className="publish-picker">
        {contentItems.length ? <>
          <div className="publish-picker-search">
            <Search size={14} className="publish-picker-search-icon" />
            <input
              type="text"
              autoFocus
              spellCheck={false}
              aria-label="Tìm tiêu đề bài viết"
              placeholder="Tìm theo tiêu đề bài viết (có dấu hoặc không dấu)..."
              value={contentQuery}
              onChange={e => setContentQuery(e.target.value)}
            />
            {contentQuery && <button type="button" className="publish-picker-clear" aria-label="Xóa tìm kiếm" title="Xóa từ khóa tìm kiếm" onClick={() => setContentQuery('')}><X size={13}/></button>}
            <span className="publish-picker-count">{filteredContentItems.length}/{contentItems.length}</span>
          </div>
          {filteredContentItems.length ? <div className="publish-content-list">
            {filteredContentItems.map(c => <button key={c.id} className="outline" title="Điền nội dung bài viết này vào khung soạn" onClick={()=>applyContent(c)} style={{height:'auto', padding:'8px 10px', justifyContent:'space-between', textAlign:'left'}}><span style={{fontSize:13, fontWeight:600}}>{c.title || 'Chưa có tiêu đề'}</span><span style={{fontSize:11, color:'#8e8c96', flexShrink:0}}>{contentStatusLabel(c.status)}</span></button>)}
          </div> : <div className="publish-picker-empty">Không tìm thấy bài viết nào khớp với &ldquo;{contentQuery.trim()}&rdquo;</div>}
        </> : <span style={{fontSize:13, color:'#777'}}>Kho nội dung trống</span>}
      </div>}
    </div>
    <textarea className="publish-textarea" aria-label="Nội dung bài đăng" spellCheck={false} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Nội dung bài đăng..." disabled={busy} />
    <div className="publish-charcount">{charCount(message)} ký tự</div>
  </>

  const mediaBox = (
    <div className="publish-media">
      <div className="publish-media-head">
        <label>Ảnh đính kèm (tùy chọn, tối đa 10 ảnh)</label>
        {isPage
          ? <button className="outline" title="Tải lại danh sách ảnh từ Thư viện media cục bộ" onClick={() => loadMedia(true)} disabled={!desktop || busy || mediaLoading} aria-label="Làm mới thư viện media"><RefreshCw size={12}/> {mediaLoading ? 'Đang tải...' : 'Làm mới'}</button>
          : <button className="outline" title={showPicker ? 'Ẩn danh sách ảnh đính kèm' : 'Mở thư viện media để chọn tối đa 10 ảnh đính kèm'} onClick={() => setShowPicker(v => !v)} disabled={!desktop || busy} style={{height:30, fontSize:13}}><Images size={12}/> {showPicker ? 'Ẩn' : 'Chọn ảnh'}</button>}
      </div>
      {!desktop && (isPage || showPicker) && <div className="publish-media-note">Chọn ảnh chỉ hoạt động trong bản Tauri Desktop</div>}
      {(isPage || showPicker) && <div className="publish-media-grid">
        {mediaItems.length
          ? <div className="publish-media-tiles">
            {mediaItems.map(m => <div key={m.id} onClick={()=>togglePublishMedia(m)} title={m.mediaType==='image' ? undefined : 'Chỉ hỗ trợ ảnh'} style={{border: selectedMediaIds.includes(m.id) ? '2px solid #6558d6' : '1px solid #e8e8ed', borderRadius:8, overflow:'hidden', cursor: m.mediaType==='image' ? 'pointer' : 'not-allowed', opacity: m.mediaType==='image' ? 1 : 0.55, background:'#fff'}}>
              <div style={{aspectRatio:1, overflow:'hidden', background:'#f5f5f5', display:'grid', placeItems:'center'}}>{m.mediaType==='image' ? <img src={m.url} alt={m.name} style={{width:'100%', height:'100%', objectFit:'cover'}}/> : <><video src={m.url} style={{width:'100%', height:'100%', objectFit:'cover'}}/><div style={{fontSize:11, color:'#777'}}><Film size={10}/> VIDEO</div></>}</div>
              <div style={{padding:4, fontSize:11, textAlign:'center', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', background: selectedMediaIds.includes(m.id) ? '#f0eefc' : '#fff', color: selectedMediaIds.includes(m.id) ? '#6558d6' : '#333'}}>{selectedMediaIds.includes(m.id) ? '✓ ' : ''}{m.name}</div>
            </div>)}
          </div>
          : <span className="publish-media-empty">Thư viện trống — hãy nhập media trước</span>}
      </div>}
      {selectedMediaIds.length > 0 && <div className="publish-media-selected">
        <span>Đã chọn {selectedMediaIds.length} ảnh để đăng kèm</span>
        {selectedImages.slice(0,4).map(m => <img key={m.id} src={m.url} alt={m.name} style={{width:28, height:28, objectFit:'cover', borderRadius:4, border:'1px solid #e8e8ed'}}/>)}
        {selectedImages.length > 4 && <span>+{selectedImages.length - 4}</span>}
      </div>}
    </div>
  )

  return (
    <div className={`publish-form publish-form--${layout}`}>
      <div className="publish-toolbar">
        <div className="publish-pages">
          <div className="publish-form-row">
            <button className="outline" title="Gọi Facebook Graph API để tải danh sách Trang có thể đăng bài" onClick={loadPages} aria-label="Tải danh sách Trang" disabled={!desktop || pagesLoading || busy} style={{height:32, fontSize:13}}><RefreshCw size={12}/> {pagesLoading ? 'Đang tải...' : 'Tải danh sách Trang'}</button>
          </div>
          {pages.length === 0 && !pagesLoaded && <p className="publish-hint">Bấm &quot;Tải danh sách Trang&quot; để tải danh sách Trang từ Facebook.</p>}
          {pages.length === 0 && pagesLoaded && <p className="publish-hint">Chưa có Trang nào. Hãy vào Cài đặt → Kết nối → Tải Trang.</p>}
        </div>
        <select className="publish-page-select" aria-label="Chọn Trang" value={pageId} onChange={e=>setPageId(e.target.value)} disabled={busy || pagesLoading}>
          <option value="">-- Chọn Trang --</option>
          {pages.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
        </select>
      </div>

      {isPage
        ? <div className="publish-grid">
            <div className="publish-compose">{composeNodes}</div>
            {mediaBox}
          </div>
        : <>{composeNodes}{mediaBox}</>}

      {err && <div className="error-box publish-alert">{err}</div>}
      {msg && <div className="desktop-notice publish-alert" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e', marginTop:8, padding:8}}><CircleCheck size={14}/><span>{msg}</span></div>}
      <div className="publish-footer">
        {onCancel && <button className="outline" title="Đóng cửa sổ đăng bài" onClick={onCancel} disabled={busy} style={{height:36}}><X size={14}/> Đóng</button>}
        <button className="primary" title={!pageId ? 'Hãy chọn Trang đích trước khi đăng' : !message.trim() ? 'Hãy nhập nội dung bài đăng' : 'Đăng bài viết (kèm ảnh đã chọn) lên Trang Facebook ngay'} onClick={handlePublish} disabled={busy || !pageId || !message.trim()} style={{height:36}}><Send size={14}/> Đăng ngay</button>
      </div>
    </div>
  )
}
