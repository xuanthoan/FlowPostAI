import { useEffect, useState } from 'react'
import { BarChart3, CalendarDays, CircleCheck, FileText, HardDrive, Images, Info, Search, Send, ShieldCheck, Sparkles, Trash2, WandSparkles, Zap } from 'lucide-react'
import { invokeDesktop, isDesktop } from '../tauri.js'
import { useProviderSettings } from '../hooks/useProviderSettings.js'
import { ProvidersPanel } from '../components/ProvidersPanel.jsx'
import { PublishModal } from '../components/PublishModal.jsx'
import { IMAGE_SIZES, distinctSortedLabels } from '../utils/format.js'

const APP_VERSION = '0.4.0'

export function SettingsPage() {
  const desktop = isDesktop()
  const {
    providers, activeId, imageConfig, loading,
    error: providerErr, loadAll, selectContentProvider, saveImageConfig, saveContentModel,
  } = useProviderSettings(desktop)
  const [fbInput, setFbInput] = useState('')
  const [status, setStatus] = useState({ hasFacebookToken: false })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [showPublish, setShowPublish] = useState(false)
  const [imageFolderErr, setImageFolderErr] = useState('')
  const [subTab, setSubTab] = useState('ket-noi')

  const [pages, setPages] = useState([])
  const [selectedPageId, setSelectedPageId] = useState('')
  const [mediaDir, setMediaDir] = useState('')

  const activeProvider = providers.find(p => p.id === activeId) || null
  const imgProvider = providers.find(p => p.id === (imageConfig.providerId || activeId)) || null

  useEffect(() => {
    if (!desktop || subTab !== 'gioi-thieu' || mediaDir) return
    let cancelled = false
    invokeDesktop('media_location')
      .then(loc => { if (!cancelled && loc) setMediaDir(String(loc)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [desktop, subTab, mediaDir])

  const refresh = async () => {
    if (!desktop) return
    try {
      const s = await invokeDesktop('credential_status')
      setStatus(s)
    } catch (e) { setErr(String(e)) }
    try {
      const cfg = await invokeDesktop('get_scheduler_config')
      setSelectedPageId(cfg.selectedPageId || '')
    } catch (_e) { void _e }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleImageProviderChange = async (value) => {
    await saveImageConfig({ providerId: value, model: '' })
  }

  const chooseImageFolder = async () => {
    setImageFolderErr('')
    try {
      const dir = await invokeDesktop('pick_image_folder')
      if (dir) await saveImageConfig({ saveDir: dir })
    } catch (e) { setImageFolderErr(String(e)) }
  }

  const saveFb = async () => {
    if (!fbInput.trim()) { setErr('Vui lòng nhập Facebook Token'); return }
    setBusy(true); setErr(''); setMsg('')
    try { await invokeDesktop('set_facebook_token', { token: fbInput }); setFbInput(''); await refresh(); setMsg('Đã lưu Facebook Token vào kho bảo mật OS') }
    catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  const deleteFb = async () => {
    if (!window.confirm('Xóa Facebook Token khỏi kho bảo mật?')) return
    setBusy(true); setErr(''); setMsg('')
    try { await invokeDesktop('delete_facebook_token'); await refresh(); setPages([]); setMsg('Đã xóa Facebook Token và cache Page Token') }
    catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  const checkFb = async () => {
    const token = fbInput.trim()
    if (!token && !status.hasFacebookToken) { setErr('Vui lòng nhập token hoặc lưu trước khi kiểm tra'); return }
    setBusy(true); setErr(''); setMsg('')
    try {
      const me = await invokeDesktop('validate_facebook_token', { token })
      setMsg(`Token hợp lệ: ${me.name} (ID: ${me.id})`)
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  const loadPages = async () => {
    const token = fbInput.trim()
    if (!token && !status.hasFacebookToken) { setErr('Vui lòng nhập hoặc lưu Facebook Token trước khi tải danh sách Trang'); return }
    setBusy(true); setErr(''); setMsg('')
    try {
      const list = await invokeDesktop('list_facebook_pages', { token })
      setPages(list)
      setMsg(`Đã tải ${list.length} Trang, token Page đã cache an toàn (không hiện)`)
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  return <section className="media-page">
    <div className="page-heading"><div><p>BẢO MẬT CỤC BỘ</p><h1>Cài đặt</h1><span>Token và API key được ưu tiên lưu trong kho bảo mật hệ điều hành (Windows Credential Manager); frontend không nhận lại giá trị đã lưu.</span></div></div>
    {!desktop && <div className="desktop-notice"><HardDrive size={23}/><div><strong>Hãy mở bằng ứng dụng FlowPost AI Desktop</strong><span>Chức năng bảo mật chỉ hoạt động trong bản Tauri.</span></div></div>}
    {providerErr && <div className="error-box">{providerErr}</div>}

    <div style={{display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center'}}>
      <button className={subTab==='ket-noi'?'primary':'outline'} title="Quản lý Facebook Token, tải danh sách Trang và chọn Trang mặc định cho lịch" onClick={()=>setSubTab('ket-noi')} style={{height:32}}>Kết nối</button>
      <button className={subTab==='provider'?'primary':'outline'} title="Thêm, sửa, xóa nhà cung cấp AI, API key và danh sách model" onClick={()=>setSubTab('provider')} style={{height:32}}>Cài đặt Provider</button>
      <button className={subTab==='model'?'primary':'outline'} title="Chọn riêng model viết content, model tạo ảnh, kích thước và thư mục lưu ảnh" onClick={()=>setSubTab('model')} style={{height:32}}>Model AI</button>
      <button className={subTab==='gioi-thieu'?'primary':'outline'} title="Xem thông tin phiên bản, tính năng, bảo mật và tác giả của FlowPost AI" onClick={()=>setSubTab('gioi-thieu')} style={{height:32}}><Info size={14}/> Giới thiệu</button>
    </div>

    {subTab==='provider' && <div>
      <h2 style={{fontSize:16, margin:'0 0 10px'}}>Cài đặt Provider</h2>
      <p style={{fontSize:13, color:'#777', margin:'0 0 12px'}}>Quản lý provider, API key và danh sách model. Model dùng để viết/tạo ảnh chọn ở tab Model AI.</p>
      <ProvidersPanel desktop={desktop} providers={providers} activeId={activeId} onChanged={loadAll}/>
    </div>}

    {subTab==='model' && <div style={{display:'flex', flexDirection:'column', gap:16}}>
      <h2 style={{fontSize:16, margin:0}}>Model AI</h2>
      <p style={{fontSize:13, color:'#777', margin:0}}>Chọn model viết nội dung và model tạo ảnh. Hai mục có thể dùng provider khác nhau; AI Content vẫn có thể đổi model cho từng bài.</p>
      <div className="panel" style={{padding:20, display:'flex', flexDirection:'column', gap:12}}>
        <h3 style={{fontSize:15, margin:0}}>Model viết content</h3>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Provider viết content</label>
          <select aria-label="Provider viết content" value={activeId} onChange={e=>selectContentProvider(e.target.value)} disabled={!desktop || loading} style={{display:'block', width:'100%', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}>
            {providers.length===0 && <option value="">Chưa có provider — thêm ở tab Cài đặt Provider</option>}
            {providers.map(p=> <option key={p.id} value={p.id}>{p.displayName || p.id}{p.hasApiKey ? '' : ' — chưa có key'}</option>)}
          </select>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Model viết content</label>
          <select aria-label="Model viết content" value={activeProvider?.defaultModel || activeProvider?.models?.[0] || ''} onChange={e=>saveContentModel(e.target.value)} disabled={!desktop || loading || !activeProvider} style={{display:'block', width:'100%', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}>
            {(!activeProvider || (!activeProvider.defaultModel && (!activeProvider.models || activeProvider.models.length===0))) && <option value="">Chưa có model — thêm ở tab Cài đặt Provider</option>}
            {distinctSortedLabels([...(activeProvider?.models||[]), activeProvider?.defaultModel || '']).map(m=> <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {activeProvider && !activeProvider.hasApiKey && <div className="error-box">Provider này chưa có API key — nhập ở tab Cài đặt Provider.</div>}
      </div>
      <div className="panel" style={{padding:20, display:'flex', flexDirection:'column', gap:12}}>
        <h3 style={{fontSize:15, margin:0}}>Model tạo ảnh</h3>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Provider tạo ảnh</label>
          <select aria-label="Provider tạo ảnh" value={imageConfig.providerId} onChange={e=>handleImageProviderChange(e.target.value)} disabled={!desktop || loading} style={{display:'block', width:'100%', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}>
            <option value="">Theo provider AI content{activeProvider ? ` (${activeProvider.displayName || activeProvider.id})` : ''}</option>
            {providers.map(p => <option key={p.id} value={p.id}>{p.displayName || p.id}</option>)}
          </select>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Model tạo ảnh</label>
          <select aria-label="Model tạo ảnh" value={imageConfig.model} onChange={e=>saveImageConfig({ model: e.target.value })} disabled={!desktop || loading} style={{display:'block', width:'100%', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}>
            <option value="">Mặc định của provider</option>
            {distinctSortedLabels([...(imgProvider?.models||[]), imageConfig.model || '', imgProvider?.defaultImageModel || '']).filter(Boolean).map(m=> <option key={m} value={m}>{m}</option>)}
          </select>
          {imgProvider?.defaultImageModel && !imageConfig.model && <div style={{fontSize:12, color:'#999', marginTop:4}}>Provider còn model tạo ảnh cũ: {imgProvider.defaultImageModel} — chỉ dùng khi ô trên để trống.</div>}
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Kích thước ảnh</label>
          <select aria-label="Kích thước ảnh" value={imageConfig.size} onChange={e=>saveImageConfig({ size: e.target.value })} disabled={!desktop || loading} style={{display:'block', width:'100%', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', marginTop:6, fontSize:14}}>
            {IMAGE_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label style={{fontSize:13, fontWeight:700}}>Thư mục lưu ảnh</label>
          <div style={{display:'flex', gap:8, marginTop:6, flexWrap:'wrap'}}>
            <input readOnly value={imageConfig.saveDir} placeholder="Mặc định: chỉ lưu trong thư viện media của ứng dụng" style={{flex:'1 1 280px', maxWidth:460, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', fontSize:13, background:'#f9fafb'}}/>
            <button className="outline" title="Chọn thư mục trên ổ cứng để tự động lưu thêm bản sao ảnh AI" onClick={chooseImageFolder} disabled={!desktop || loading} style={{height:36}}>Chọn thư mục</button>
            <button className="outline" title="Xóa thư mục lưu bản sao (ảnh vẫn tự lưu vào Thư viện media ứng dụng)" onClick={()=>saveImageConfig({ saveDir: '' })} disabled={!desktop || loading || !imageConfig.saveDir} style={{height:36}}>Bỏ chọn</button>
          </div>
          <div style={{fontSize:12, color:'#999', marginTop:4}}>Ảnh luôn được lưu vào thư viện media để xem trước và đăng bài; thư mục bạn chọn nhận thêm một bản sao.</div>
        </div>
        {imgProvider && !imgProvider.hasApiKey && <div className="error-box">Provider tạo ảnh chưa có API key — nhập ở tab Cài đặt Provider.</div>}
        {imageFolderErr && <div className="error-box">{imageFolderErr}</div>}
      </div>
    </div>}

    {subTab==='ket-noi' && <div>
      <h2 style={{fontSize:16, margin:'0 0 10px'}}>Kết nối Facebook</h2>
      <div className="panel" style={{padding:20, display:'flex', flexDirection:'column', gap:18}}>
{err && <div className="error-box">{err}</div>}
    {msg && <div className="desktop-notice" style={{background:'#eef7ee', borderColor:'#cde9cd', color:'#2e6b2e'}}><CircleCheck size={18}/><span>{msg}</span></div>}
      <div>
        <h2 style={{fontSize:15, margin:'0 0 8px'}}>Facebook Token</h2>
        <p style={{fontSize:13, color:'#777', margin:'0 0 10px'}}>Dùng cho Graph API đăng bài. Token được ưu tiên lưu vào Windows Credential Manager (chỉ fallback sang <code>secure-credentials.json</code> nếu hệ điều hành không có kho bảo mật). Frontend chỉ biết trạng thái <b>{status.hasFacebookToken ? '●●●● đã lưu' : 'chưa lưu'}</b>.</p>
        <div style={{display:'flex', gap:8}}>
          <input type="password" placeholder={status.hasFacebookToken ? 'Đã lưu ●●●● — nhập mới để ghi đè' : 'Nhập Facebook User/Page Access Token'} value={fbInput} onChange={e=>setFbInput(e.target.value)} disabled={!desktop || busy} style={{flex:1, height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 12px', fontSize:14}}/>
          <button className="primary" title="Lưu Facebook User/Page Token vào kho bảo mật Windows Credential Manager" onClick={saveFb} disabled={!desktop || busy} style={{height:36}}><Zap size={14}/> Lưu</button>
          <button className="outline" title="Kiểm tra tính hợp lệ của token vừa dán (hoặc token đã lưu)" onClick={checkFb} disabled={!desktop || busy} style={{height:36}}><Search size={14}/> Kiểm tra</button>
          <button className="outline" title="Tải danh sách Trang Facebook và cache Page Token an toàn (hỗ trợ cả User Token và Page Token)" onClick={loadPages} disabled={!desktop || busy} style={{height:36}}><FileText size={14}/> Tải Trang</button>
          <button className="outline" title={pages.length === 0 ? 'Hãy bấm Tải Trang trước khi đăng ngay' : 'Mở hộp thoại soạn và đăng bài trực tiếp lên Trang Facebook'} onClick={()=>setShowPublish(true)} disabled={!desktop || busy || pages.length===0} style={{height:36}}><Send size={14}/> Đăng ngay</button>
          <button className="outline" title="Xóa Facebook Token và toàn bộ Page Token đã cache khỏi kho bảo mật" onClick={deleteFb} disabled={!desktop || busy || !status.hasFacebookToken} style={{height:36}}><Trash2 size={14}/> Xóa</button>
        </div>
        {pages.length > 0 && <div className="panel" style={{marginTop:10, padding:10, background:'#f9fafb'}}>
          <div style={{fontSize:13, fontWeight:700, marginBottom:6}}>Danh sách Trang ({pages.length}) — Page Token đã cache, không hiện:</div>
          {pages.map(p => <div key={p.id} style={{display:'flex', justifyContent:'space-between', padding:'6px 8px', background:'#fff', border:'1px solid #eee', borderRadius:6, marginBottom:4}}><span style={{fontSize:13}}><b>{p.name}</b> <span style={{color:'#777'}}>({p.id})</span></span><span style={{fontSize:12, color:'#2e7d32'}}>● token cached</span></div>)}
          <div style={{display:'flex', gap:8, alignItems:'center', marginTop:10}}>
            <label style={{fontSize:13, fontWeight:700}}>Trang mặc định cho Lịch:</label>
            <select value={selectedPageId} onChange={async e=>{ const v=e.target.value; setSelectedPageId(v); if(!v) return; try{ await invokeDesktop('select_scheduler_page', {pageId: v}); setMsg(`Đã chọn Trang mặc định ${v}`)} catch(err){ setErr(String(err)) } }} disabled={!desktop || busy} style={{flex:1, height:32, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', fontSize:13}}>
              <option value="">-- Chưa chọn --</option>
              {pages.map(p=> <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
            </select>
            {selectedPageId && <span style={{fontSize:12, color:'#2e7d32'}}>● đã lưu {selectedPageId}</span>}
          </div>
          {!desktop && <div style={{fontSize:12, color:'#777', marginTop:4}}>Chọn Trang mặc định chỉ hoạt động trong Tauri Desktop</div>}
        </div>}
      </div>
      <div style={{height:1, background:'#eee'}}/>
      <div style={{background:'#f7f6fe', border:'1px solid #eceafa', borderRadius:8, padding:12, fontSize:13, color:'#5e58a6'}}>
        <strong style={{display:'flex', alignItems:'center', gap:6}}><HardDrive size={14}/> Lưu trữ: </strong>
        <span>Trên Windows, secret được lưu trực tiếp trong Windows Credential Manager (<code>vn.flowpost.desktop</code>) và bản cũ trong <code>secure-credentials.json</code> được tự động migrate rồi xóa sau khi xác minh đọc lại thành công. Không bao giờ ghi vào <code>media-index.json</code> hay localStorage.</span>
      </div>
      </div>
    </div>}

    {subTab==='gioi-thieu' && <div style={{display:'flex', flexDirection:'column', gap:16}}>
      <h2 style={{fontSize:16, margin:0}}>Giới thiệu phần mềm</h2>
      <div className="panel" style={{padding:20, display:'flex', flexDirection:'column', gap:16}}>
        <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:14, flexWrap:'wrap'}}>
          <div style={{display:'flex', alignItems:'center', gap:12}}>
            <div className="brand-mark" style={{width:44, height:44, borderRadius:12}}><WandSparkles size={22}/></div>
            <div>
              <div style={{display:'flex', alignItems:'center', gap:8, flexWrap:'wrap'}}>
                <strong style={{fontSize:18}}>FlowPost AI Desktop</strong>
                <span style={{fontSize:12, fontWeight:700, padding:'2px 9px', borderRadius:999, background:'#f0eefc', color:'#6558d6'}}>v{APP_VERSION}</span>
                <span style={{fontSize:12, fontWeight:600, padding:'2px 9px', borderRadius:999, background:'#eef7ee', color:'#2e6b2e'}}>Local-first</span>
              </div>
              <div style={{fontSize:13, color:'#6b6b76', marginTop:4}}>Trợ lý tạo nội dung, ảnh minh hoạ AI, lên lịch và quản lý đăng bài Facebook Page chạy hoàn toàn cục bộ trên máy tính.</div>
            </div>
          </div>
        </div>

        <div style={{height:1, background:'#eee'}}/>

        <div>
          <h3 style={{fontSize:14, margin:'0 0 10px'}}>Tính năng nổi bật</h3>
          <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))', gap:10}}>
            <div style={{border:'1px solid #ececf2', borderRadius:10, padding:12, background:'#fafaff'}}>
              <strong style={{fontSize:13, display:'flex', alignItems:'center', gap:6, color:'#24232d'}}><Sparkles size={15} color="#6558d6"/> Tạo nội dung &amp; Ảnh minh hoạ AI</strong>
              <p style={{fontSize:12.5, color:'#666', margin:'6px 0 0', lineHeight:1.5}}>Hỗ trợ đa nhà cung cấp AI (OpenAI, Gemini, Claude, DeepSeek, Custom), chủ đề có biến thể random <code>[tên danh sách]</code>, phong cách viết &amp; phong cách ảnh tùy chỉnh, tạo cả bài viết và ảnh trong một lần bấm.</p>
            </div>
            <div style={{border:'1px solid #ececf2', borderRadius:10, padding:12, background:'#fafaff'}}>
              <strong style={{fontSize:13, display:'flex', alignItems:'center', gap:6, color:'#24232d'}}><Images size={15} color="#6558d6"/> Kho nội dung &amp; Thư viện media cục bộ</strong>
              <p style={{fontSize:12.5, color:'#666', margin:'6px 0 0', lineHeight:1.5}}>Quản lý bản nháp/đã duyệt, lọc nhanh theo tiêu đề, chủ đề, phong cách; sao chép ảnh/video vào kho riêng trên ổ cứng mà không tải lên máy chủ bên thứ ba.</p>
            </div>
            <div style={{border:'1px solid #ececf2', borderRadius:10, padding:12, background:'#fafaff'}}>
              <strong style={{fontSize:13, display:'flex', alignItems:'center', gap:6, color:'#24232d'}}><CalendarDays size={15} color="#6558d6"/> Lịch AI content &amp; Lịch đăng bài an toàn</strong>
              <p style={{fontSize:12.5, color:'#666', margin:'6px 0 0', lineHeight:1.5}}>Tự động sinh bài định kỳ và lên lịch đăng Facebook Page theo lịch tháng/hàng đợi; mặc định tắt khi cài mới, chống đăng trùng và tự lùi lịch khi gặp giới hạn tần suất.</p>
            </div>
            <div style={{border:'1px solid #ececf2', borderRadius:10, padding:12, background:'#fafaff'}}>
              <strong style={{fontSize:13, display:'flex', alignItems:'center', gap:6, color:'#24232d'}}><BarChart3 size={15} color="#6558d6"/> Đăng bài &amp; Báo cáo hiệu suất CSV/PDF</strong>
              <p style={{fontSize:12.5, color:'#666', margin:'6px 0 0', lineHeight:1.5}}>Đăng bài kèm tối đa 10 ảnh qua Facebook Graph API v22.0; xem báo cáo tương tác theo 7/30 ngày, tháng này hoặc khoảng ngày tùy chọn và xuất file CSV/PDF.</p>
            </div>
          </div>
        </div>

        <div style={{background:'#f7f6fe', border:'1px solid #eceafa', borderRadius:10, padding:14, fontSize:13, color:'#4b4588', lineHeight:1.6}}>
          <strong style={{display:'flex', alignItems:'center', gap:6, marginBottom:4}}><ShieldCheck size={16}/> Kiến trúc lưu trữ &amp; Bảo mật</strong>
          <ul style={{margin:'4px 0 0', paddingLeft:18}}>
            <li>Không sử dụng máy chủ trung gian, không yêu cầu tài khoản đăng nhập riêng.</li>
            <li>Facebook Token và AI API Key được lưu trong <b>Windows Credential Manager</b> (<code>vn.flowpost.desktop</code>) và gửi qua header <code>Authorization: Bearer</code>.</li>
            <li>Mọi thao tác tải dữ liệu Facebook đều chạy theo yêu cầu (on-demand), không tự động polling ngầm.</li>
          </ul>
        </div>

        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))', gap:10, fontSize:13}}>
          <div style={{border:'1px solid #eee', borderRadius:8, padding:10, background:'#fff'}}>
            <div style={{fontSize:11, color:'#888', fontWeight:700}}>PHIÊN BẢN &amp; CÔNG NGHỆ</div>
            <div style={{marginTop:4, fontWeight:600}}>FlowPost AI v{APP_VERSION}</div>
            <div style={{fontSize:12, color:'#666', marginTop:2}}>Tauri v2 · Rust · React 19 · Vite</div>
          </div>
          <div style={{border:'1px solid #eee', borderRadius:8, padding:10, background:'#fff'}}>
            <div style={{fontSize:11, color:'#888', fontWeight:700}}>TÁC GIẢ &amp; GIẤY PHÉP</div>
            <div style={{marginTop:4, fontWeight:600}}>Nguyễn Xuân Thoán</div>
            <div style={{fontSize:12, color:'#666', marginTop:2}}>MIT License · © 2026 FlowPost AI</div>
          </div>
          <div style={{border:'1px solid #eee', borderRadius:8, padding:10, background:'#fff'}}>
            <div style={{fontSize:11, color:'#888', fontWeight:700}}>VỊ TRÍ DỮ LIỆU CỤC BỘ</div>
            <div style={{marginTop:4, fontSize:12, color:'#444', wordBreak:'break-all'}}>{mediaDir || '%APPDATA%\\vn.flowpost.desktop'}</div>
          </div>
        </div>
      </div>
    </div>}
    {showPublish && <PublishModal initialPages={pages} onClose={() => setShowPublish(false)} onSuccess={() => {}} />}
  </section>
}
