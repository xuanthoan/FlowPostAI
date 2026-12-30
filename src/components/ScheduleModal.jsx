import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { invokeDesktop, isDesktop } from '../tauri.js'

export function ScheduleModal({ contentId, onClose, onCreated }) {
  const desktop = isDesktop()
  const [scheduledAt, setScheduledAt] = useState('')
  const [platform, setPlatform] = useState('Sống Tích Cực')
  const [pageId, setPageId] = useState('')
  const [pageOptions, setPageOptions] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [warn, setWarn] = useState('')

  useEffect(() => {
    if (!desktop) return
    const load = async () => {
      try {
        const cfg = await invokeDesktop('get_scheduler_config')
        if (cfg.selectedPageId) setPageId(cfg.selectedPageId)
      } catch (_e) { void _e }
      try {
        const list = await invokeDesktop('list_facebook_pages', { token: '' })
        setPageOptions(list)
        if (list.length && !pageId) {
          try {
            const cfg2 = await invokeDesktop('get_scheduler_config')
            if (!cfg2.selectedPageId) setPageId(list[0].id)
          } catch (_e2) { void _e2; setPageId(list[0].id) }
        }
      } catch (_e) { void _e }
    }
    load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const checkConflict = async () => {
    if (!scheduledAt || !platform) return ''
    try {
      const list = await invokeDesktop('list_schedule')
      const target = new Date(scheduledAt).getTime()
      const conflict = list.find(s => s.platform === platform && s.status === 'Scheduled' && Math.abs(new Date(s.scheduledAt).getTime() - target) < 30*60*1000)
      if (conflict) return `Cảnh báo: Trùng lịch với "${conflict.platform}" lúc ${new Date(conflict.scheduledAt).toLocaleString('vi-VN')} (cách <30 phút). Bạn có thể vẫn đăng trùng nếu chấp nhận.`
      return ''
    } catch { return '' }
  }

  const handleSchedule = async (ignoreWarn) => {
    if (!contentId) { setErr('Thiếu contentId'); return }
    if (!scheduledAt) { setErr('Vui lòng chọn thời gian'); return }
    if (!pageId.trim()) { setErr('Vui lòng chọn Trang đích (Page ID)'); return }
    if (!ignoreWarn) {
      const w = await checkConflict()
      if (w) { setWarn(w); return }
    }
    setBusy(true); setErr(''); setWarn('')
    try {
      const iso = new Date(scheduledAt).toISOString()
      await invokeDesktop('create_schedule', { payload: { contentId, scheduledAt: iso, platform, pageId, pages: [pageId], allowDuplicate: !!ignoreWarn } })
      onCreated && onCreated()
      onClose()
    } catch (e) {
      if (!ignoreWarn && String(e).includes('Lịch đăng trùng')) { setWarn(String(e)); return }
      setErr(String(e))
    } finally { setBusy(false) }
  }

  return <div style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:50}} onClick={onClose}>
    <div className="panel" style={{width:420, padding:18, display:'flex', flexDirection:'column', gap:12}} onClick={e=>e.stopPropagation()}>
      <h2 style={{margin:0, fontSize:17}}>Lên lịch đăng</h2>
      <div>
        <label style={{fontSize:14, fontWeight:700}}>Thời gian</label>
        <input type="datetime-local" value={scheduledAt} onChange={e=>{setScheduledAt(e.target.value); setWarn('')}} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', marginTop:6}}/>
        <div style={{fontSize:12, color:'#888', marginTop:4}}>Phải trong tương lai, tối thiểu 5 phút.</div>
      </div>
      <div>
        <label style={{fontSize:14, fontWeight:700}}>Trang đích *</label>
        {pageOptions.length ? <select value={pageId} onChange={e=>setPageId(e.target.value)} disabled={busy} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', marginTop:6}}>
          <option value="">-- Chọn Trang --</option>
          {pageOptions.map(p=> <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
        </select> : <div style={{fontSize:13, color:'#777', marginTop:6, padding:8, background:'#fafafa', borderRadius:6}}>Chưa có Trang — hãy vào Cài đặt → Kết nối → Tải Trang{!desktop && ' (chỉ Desktop)'}</div>}
        {!desktop && <div style={{fontSize:12, color:'#777', marginTop:4}}>Chọn Trang chỉ hoạt động trong Tauri Desktop</div>}
      </div>
      <div>
        <label style={{fontSize:14, fontWeight:700}}>Nền tảng (label hiển thị)</label>
        <select value={platform} onChange={e=>setPlatform(e.target.value)} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', marginTop:6}}>
          <option>Sống Tích Cực</option><option>Daily Motivation</option><option>Chill Mỗi Ngày</option>
        </select>
        <div style={{fontSize:12, color:'#777', marginTop:4}}>Dùng để lọc Calendar, không ảnh hưởng Page ID đăng bài.</div>
      </div>
      {warn && <div className="error-box" style={{background:'#fff3cd', borderColor:'#ffc107', color:'#664d03'}}>{warn}<div style={{marginTop:8, display:'flex', gap:8}}><button className="outline" title="Quay lại để đổi thời gian đăng khác" onClick={()=>setWarn('')} style={{height:30}}>Hủy</button><button className="primary" title="Chấp nhận cảnh báo và vẫn tạo lịch đăng" onClick={()=>handleSchedule(true)} style={{height:30}}>Vẫn đăng trùng</button></div></div>}
      {err && <div className="error-box">{err}</div>}
      <div style={{display:'flex', justifyContent:'flex-end', gap:8}}>
        <button className="outline" title="Đóng hộp thoại mà không tạo lịch" onClick={onClose} disabled={busy} style={{height:36}}>Đóng</button>
        <button className="primary" title="Lưu lịch đăng bài cho nội dung đã chọn" onClick={()=>handleSchedule(false)} disabled={busy} style={{height:36}}><CalendarDays size={14}/> Xác nhận</button>
      </div>
    </div>
  </div>
}
