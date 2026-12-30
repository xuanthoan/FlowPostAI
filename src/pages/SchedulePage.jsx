import { useEffect, useState } from 'react'
import { CalendarDays, Clock3, HardDrive, RefreshCw, Trash2, X } from 'lucide-react'
import { invokeDesktop, isDesktop } from '../tauri.js'
import { useVisiblePolling } from '../hooks/useVisiblePolling.js'
import { VISIBLE_POLL_MS } from '../utils/format.js'

export function SchedulePage() {
  const desktop = isDesktop()
  const [schedules, setSchedules] = useState([])
  const [contents, setContents] = useState([])
  const [schedulerEnabled, setSchedulerEnabled] = useState(false)
  const [schedulerBusy, setSchedulerBusy] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [month, setMonth] = useState(() => { const d=new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [tab, setTab] = useState('Calendar')
  const [platformFilter, setPlatformFilter] = useState('Tất cả')
  const [rescheduleFor, setRescheduleFor] = useState(null)
  const [rescheduleTime, setRescheduleTime] = useState('')
  const [dayDetail, setDayDetail] = useState(null)

  const refresh = async () => {
    if (!desktop) return
    setBusy(true)
    try {
      const [s, c, cfg] = await Promise.all([
        invokeDesktop('list_schedule'),
        invokeDesktop('list_content'),
        invokeDesktop('get_scheduler_config').catch(() => null),
      ])
      setSchedules(s); setContents(c); setErr('')
      if (cfg && typeof cfg.enabled === 'boolean') setSchedulerEnabled(cfg.enabled)
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useVisiblePolling(refresh, VISIBLE_POLL_MS, desktop)

  const toggleScheduler = async () => {
    if (!desktop || schedulerBusy) return
    setSchedulerBusy(true); setErr('')
    try {
      await invokeDesktop(schedulerEnabled ? 'stop_scheduler' : 'start_scheduler')
      setSchedulerEnabled(!schedulerEnabled)
    } catch (e) { setErr(String(e)) } finally { setSchedulerBusy(false) }
  }

  const deleteItem = async (id) => {
    if (!window.confirm('Xóa lịch này?')) return
    try { await invokeDesktop('delete_schedule', { id }); await refresh() } catch (e) { setErr(String(e)) }
  }

  const cancelItem = async (id) => {
    if (!window.confirm('Hủy lịch (giữ lại lịch sử)?')) return
    try { await invokeDesktop('update_schedule_status', { id, status: 'Cancelled' }); await refresh() } catch (e) { setErr(String(e)) }
  }

  const openReschedule = (item) => {
    setRescheduleFor(item)
    const next = new Date(new Date(item.scheduledAt).getTime() + 600000).toISOString().slice(0,16)
    setRescheduleTime(next); setErr('')
  }
  const handleReschedule = async () => {
    if (!rescheduleFor) return
    if (!rescheduleTime) { setErr('Vui lòng chọn thời gian'); return }
    setBusy(true); setErr('')
    try {
      const iso = new Date(rescheduleTime).toISOString()
      await invokeDesktop('reschedule', { id: rescheduleFor.id, scheduledAt: iso })
      setRescheduleFor(null); setRescheduleTime(''); await refresh()
    } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const contentMap = new Map(contents.map(c => [c.id, c]))
  const filteredSchedules = platformFilter === 'Tất cả' ? schedules : schedules.filter(s => s.platform === platformFilter)

  const daysInMonth = () => {
    const y = month.getFullYear(), m = month.getMonth()
    const firstDay = new Date(y, m, 1).getDay() // 0 Sun
    const startOffset = (firstDay + 6) % 7 // Mon=0
    const days = new Date(y, m+1, 0).getDate()
    const cells = []
    for (let i=0;i<startOffset;i++) cells.push(null)
    for (let d=1; d<=days; d++) cells.push(new Date(y, m, d))
    return cells
  }
  const cells = daysInMonth()
  const isToday = (d) => { if(!d) return false; const t=new Date(); return d.getDate()===t.getDate() && d.getMonth()===t.getMonth() && d.getFullYear()===t.getFullYear() }
  const schedulesForDay = (d) => {
    if (!d) return []
    return filteredSchedules.filter(s => {
      const sd = new Date(s.scheduledAt)
      return sd.getDate()===d.getDate() && sd.getMonth()===d.getMonth() && sd.getFullYear()===d.getFullYear()
    })
  }

  const formatTime = (iso) => new Intl.DateTimeFormat('vi-VN', { hour:'2-digit', minute:'2-digit'}).format(new Date(iso))
  const formatFull = (iso) => new Intl.DateTimeFormat('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}).format(new Date(iso))

  return <section className="media-page">
    <div className="page-heading"><div><p>LỊCH ĐĂNG BÀI</p><h1>Lịch đăng bài</h1><span>Lịch đăng theo tháng và hàng đợi · Cảnh báo trùng &lt;30 phút nhưng cho phép đăng trùng nếu chấp nhận.</span></div><div className="media-actions"><button className={schedulerEnabled ? 'outline' : 'primary'} title={schedulerEnabled ? 'Tạm dừng bộ tự động đăng bài theo lịch (không gọi Facebook Graph)' : 'Bật bộ tự động đăng bài để tự gửi các lịch đến hạn lên Facebook'} onClick={toggleScheduler} disabled={!desktop || schedulerBusy}>{schedulerEnabled ? 'Tắt tự động đăng' : 'Bật tự động đăng'}</button><button className="outline" title="Tải lại danh sách lịch đăng và nội dung từ kho cục bộ" onClick={refresh} disabled={!desktop || busy}><RefreshCw size={16}/> Làm mới</button></div></div>
    {!desktop && <div className="desktop-notice"><HardDrive size={23}/><div><strong>Hãy mở bằng ứng dụng FlowPost AI Desktop</strong><span>Chỉ bản Tauri mới đọc được lịch.</span></div></div>}
    {desktop && <div className="panel" style={{padding:'10px 14px', marginBottom:12, display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', fontSize:13}}>
      <span>Trạng thái tự động đăng theo lịch: <b style={{color: schedulerEnabled ? '#2e7d32' : '#777'}}>{schedulerEnabled ? 'Đang bật' : 'Đang tắt (mặc định an toàn)'}</b></span>
      <span style={{color:'#777', fontSize:12}}>Khi tắt, ứng dụng không tự gọi Facebook Graph để đăng bài cho tới khi bạn bật lại.</span>
    </div>}
    {err && <div className="error-box">{err}</div>}
    <div style={{display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center'}}>
      <button className={tab==='Calendar'?'primary':'outline'} title="Xem các bài đã lên lịch theo dạng lưới lịch tháng" onClick={()=>setTab('Calendar')} style={{height:32}}><CalendarDays size={14}/> Lịch tháng</button>
      <button className={tab==='Queue'?'primary':'outline'} title="Xem danh sách hàng đợi, trạng thái, lỗi và thao tác dời/hủy/thử lại" onClick={()=>setTab('Queue')} style={{height:32}}><Clock3 size={14}/> Hàng đợi ({filteredSchedules.length})</button>
      <select value={platformFilter} onChange={e=>setPlatformFilter(e.target.value)} style={{height:32, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px', fontSize:14}}>
        <option>Tất cả</option><option>Sống Tích Cực</option><option>Daily Motivation</option><option>Chill Mỗi Ngày</option>
      </select>
    </div>
    {tab==='Calendar' ? <>
      <div className="panel" style={{padding:14, display:'flex', justifyContent:'space-between', alignItems:'center'}}>
        <button className="outline" title="Chuyển về tháng trước" onClick={()=>setMonth(new Date(month.getFullYear(), month.getMonth()-1, 1))} style={{height:32}}>‹ Tháng trước</button>
        <strong style={{fontSize:16}}>Tháng {month.getMonth()+1}/{month.getFullYear()}</strong>
        <button className="outline" title="Chuyển sang tháng tiếp theo" onClick={()=>setMonth(new Date(month.getFullYear(), month.getMonth()+1, 1))} style={{height:32}}>Tháng sau ›</button>
      </div>
      <div className="panel" style={{padding:12, marginTop:12}}>
        <div style={{display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:8, fontSize:13, fontWeight:700, color:'#777', marginBottom:8}}>
          <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:8}}>
          {cells.map((d, idx) => {
            const list = schedulesForDay(d)
            const today = isToday(d)
            return <div key={idx} className="day-cell" onClick={()=> d && list.length && setDayDetail(d)} style={{minHeight:92, border: today ? '2px solid #6558d6' : '1px solid #e9e9ee', borderRadius:10, padding:8, background: d ? (today ? '#f7f6fe' : '#fff') : '#f9f9f9', cursor: d && list.length ? 'pointer' : 'default'}}>
               {d && <><div style={{fontSize:14, fontWeight: today ? 800 : 600, color: today ? '#6558d6' : '#333'}}>{d.getDate()}</div>
              <div style={{marginTop:6, display:'flex', flexDirection:'column', gap:4}}>
                {list.slice(0,3).map(s => {
                  const c = contentMap.get(s.contentId)
                  return <span key={s.id} style={{fontSize:11, background: s.platform==='Sống Tích Cực' ? '#efedff' : s.platform==='Daily Motivation' ? '#fff3e0' : '#e8f5e9', color:'#333', padding:'2px 6px', borderRadius:6, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis'}}>{formatTime(s.scheduledAt)} {c ? c.title.slice(0,18) : s.contentId.slice(0,6)}</span>
                })}
                {list.length>3 && <span style={{fontSize:11, color:'#777'}}>+{list.length-3} nữa</span>}
                {list.length===0 && <span style={{fontSize:11, color:'#bbb'}}>—</span>}
              </div></>}
            </div>
          })}
        </div>
      </div>
    </> : <div className="panel" style={{padding:0, overflow:'hidden'}}>
      <div style={{padding:'12px 14px', borderBottom:'1px solid #eee', display:'flex', justifyContent:'space-between'}}>
        <strong style={{fontSize:14}}>Hàng đợi ({filteredSchedules.length})</strong><span style={{fontSize:13, color:'#777'}}>Sắp xếp theo thời gian</span>
      </div>
      {filteredSchedules.length ? <div className="table-wrap"><table><thead><tr><th>THỜI GIAN</th><th>NỘI DUNG</th><th>TRANG</th><th>TRẠNG THÁI</th><th></th></tr></thead><tbody>{filteredSchedules.map(s => {
        const c = contentMap.get(s.contentId)
        const isScheduled = s.status === 'Scheduled'
        return <tr key={s.id}><td>{formatFull(s.scheduledAt)}</td><td><strong style={{fontSize:14}}>{c ? c.title : s.contentId}</strong><div style={{fontSize:12, color:'#777'}}>{c ? c.prompt.slice(0,40) : ''}</div></td><td><span style={{fontSize:13, background:'#f0eefc', padding:'3px 7px', borderRadius:10}}>{s.platform}</span></td><td><span style={{fontSize:12, padding:'3px 7px', borderRadius:10, background: (s.status==='Scheduled' || s.status==='Publishing') ? '#fff3cd' : s.status==='Published' ? '#e8f5e9' : s.status==='Failed' ? '#fdecea' : '#e8e8e8', color: (s.status==='Scheduled' || s.status==='Publishing') ? '#664d03' : s.status==='Published' ? '#2e7d32' : s.status==='Cancelled' ? '#555' : '#611a15'}}>{s.status === 'Publishing' ? 'Đang đăng' : s.status}</span>{s.status === 'Failed' && s.lastError && <div style={{fontSize:11, color:'#c62828', marginTop:4, maxWidth:200, wordBreak:'break-word'}}>{s.lastError} (lần {s.retryCount || 0}/3)</div>}</td><td><div style={{display:'flex', gap:4}}><button className="outline" onClick={()=>openReschedule(s)} disabled={!isScheduled || busy} title={isScheduled ? 'Đổi thời gian đăng sang thời điểm khác' : 'Chỉ lịch Scheduled mới dời được'} style={{height:30, fontSize:12}}><CalendarDays size={11}/> Dời</button><button className="outline" onClick={()=>cancelItem(s.id)} disabled={!isScheduled || busy} title={isScheduled ? 'Hủy lịch đăng nhưng vẫn giữ lại trong lịch sử' : 'Chỉ lịch Scheduled mới hủy được'} style={{height:30, fontSize:12}}><X size={11}/> Hủy</button><button className="outline" onClick={()=>deleteItem(s.id)} disabled={busy || s.status === 'Publishing'} title={s.status === 'Publishing' ? 'Mục đang đăng, không thể xóa.' : 'Xóa lịch này khỏi hàng đợi'} style={{height:30, fontSize:13}}><Trash2 size={12}/> Xóa</button>{s.status === 'Failed' && <button className="outline" title="Đặt lại trạng thái Scheduled để thử đăng lại lịch bị lỗi" onClick={async () => { if (!window.confirm('Thử lại lịch này?')) return; try { await invokeDesktop('retry_schedule', { scheduleId: s.id }); await refresh() } catch (e) { setErr(String(e)) } }} disabled={busy} style={{height:30, fontSize:12}}><RefreshCw size={11}/> Thử lại</button>}</div></td></tr>
      })}</tbody></table></div> : <div className="media-empty" style={{padding:30}}><div><CalendarDays size={34}/></div><h2>Chưa có lịch nào</h2><p>Hãy duyệt nội dung ở Kho và bấm Lên lịch.</p></div>}
    </div>}
      {rescheduleFor && <div style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:55}} onClick={()=>setRescheduleFor(null)}>
        <div className="panel" style={{width:380, padding:16, display:'flex', flexDirection:'column', gap:10}} onClick={e=>e.stopPropagation()}>
          <h3 style={{margin:0, fontSize:15}}>Dời lịch: {rescheduleFor.platform}</h3>
          <input type="datetime-local" value={rescheduleTime} onChange={e=>setRescheduleTime(e.target.value)} style={{width:'100%', height:36, border:'1px solid #e2e1e7', borderRadius:8, padding:'0 8px'}}/>
          <div style={{fontSize:12, color:'#777'}}>Phải trong tương lai, tối thiểu 5 phút.</div>
          {err && <div className="error-box">{err}</div>}
          <div style={{display:'flex', justifyContent:'flex-end', gap:8}}>
            <button className="outline" title="Đóng hộp thoại mà không đổi giờ đăng" onClick={()=>setRescheduleFor(null)} disabled={busy} style={{height:32}}>Đóng</button>
            <button className="primary" title="Lưu thời gian đăng mới cho lịch này" onClick={handleReschedule} disabled={busy} style={{height:32}}><CalendarDays size={14}/> Xác nhận</button>
          </div>
        </div>
      </div>}
      {dayDetail && <div style={{position:'fixed', inset:0, background:'#0006', display:'grid', placeItems:'center', zIndex:55}} onClick={()=>setDayDetail(null)}>
        <div className="panel" style={{width:360, padding:16, display:'flex', flexDirection:'column', gap:8}} onClick={e=>e.stopPropagation()}>
          <h3 style={{margin:0, fontSize:15}}>Lịch ngày {dayDetail.toLocaleDateString('vi-VN')}</h3>
          {schedulesForDay(dayDetail).map(s=> { const c=contentMap.get(s.contentId); return <div key={s.id} style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'6px 8px', background:'#fafafa', borderRadius:6, fontSize:13}}><span>{formatTime(s.scheduledAt)} {c?c.title.slice(0,20):s.contentId.slice(0,6)} <span style={{color:'#777'}}>({s.status})</span></span><span style={{display:'flex', gap:4}}><button className="outline" title="Đổi thời gian đăng" onClick={()=>{ setDayDetail(null); openReschedule(s) }} disabled={s.status!=='Scheduled'} style={{height:28, fontSize:11}}>Dời</button><button className="outline" title="Hủy lịch này" onClick={()=>{ cancelItem(s.id); setDayDetail(null) }} disabled={s.status!=='Scheduled'} style={{height:28, fontSize:11}}>Hủy</button></span></div> })}
          <div style={{display:'flex', justifyContent:'flex-end'}}><button className="outline" title="Đóng cửa sổ chi tiết ngày" onClick={()=>setDayDetail(null)} style={{height:32}}>Đóng</button></div>
        </div>
      </div>}
  </section>
}
