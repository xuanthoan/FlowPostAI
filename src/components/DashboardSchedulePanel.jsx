import { useEffect, useState } from 'react'
import { CalendarDays, MoreHorizontal, Send } from 'lucide-react'
import { invokeDesktop, isDesktop } from '../tauri.js'
import { useVisiblePolling } from '../hooks/useVisiblePolling.js'
import { VISIBLE_POLL_MS } from '../utils/format.js'

export function DashboardSchedulePanel({ onViewAll, resolveStyleName }) {
  const desktop = isDesktop()
  const [todaySchedules, setTodaySchedules] = useState([])
  const [contentMap, setContentMap] = useState(new Map())
  const load = async () => {
    try {
      const [s, c] = await Promise.all([invokeDesktop('list_schedule'), invokeDesktop('list_content')])
      const todayStr = new Date().toDateString()
      const todayList = s.filter(x => new Date(x.scheduledAt).toDateString() === todayStr && x.status === 'Scheduled').sort((a,b)=> new Date(a.scheduledAt) - new Date(b.scheduledAt)).slice(0,3)
      setTodaySchedules(todayList)
      setContentMap(new Map(c.map(x=>[x.id, x])))
    } catch { /* ignore */ }
  }
  useEffect(() => {
    if (!desktop) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [desktop])
  useVisiblePolling(load, VISIBLE_POLL_MS, desktop)
  const formatTime = (iso) => new Intl.DateTimeFormat('vi-VN', { hour:'2-digit', minute:'2-digit'}).format(new Date(iso))
  const dotColor = (platform) => platform==='Sống Tích Cực' ? 'purple-dot' : platform==='Daily Motivation' ? 'orange-dot' : 'green-dot'
  return <div className="panel schedule-panel">
    <div className="panel-head"><div><h2>Lịch sắp tới</h2><p>{todaySchedules.length} tác vụ trong hôm nay</p></div><button title="Mở trang Lịch đăng bài" onClick={onViewAll}><MoreHorizontal size={20}/></button></div>
    <div className="timeline">
      {todaySchedules.length ? todaySchedules.map(s => {
        const c = contentMap.get(s.contentId)
        return <div className="task" key={s.id}><time>{formatTime(s.scheduledAt)}</time><i className={`dot ${dotColor(s.platform)}`}/><div><strong>{c ? c.title.slice(0,28) : s.contentId.slice(0,8)}</strong><span>{s.platform} • {c ? resolveStyleName(c.style) : s.contentId}</span><small><Send size={12}/> Đã lên lịch</small></div></div>
      }) : <>
        <div className="task"><time>10:00</time><i className="dot purple-dot"/><div><strong>Chưa có lịch hôm nay</strong><span>Hãy tạo lịch từ Kho nội dung</span><small><CalendarDays size={12}/> Trống</small></div></div>
      </>}
    </div>
    <button className="schedule-link" title="Xem toàn bộ lịch đăng bài theo tháng và hàng đợi" onClick={onViewAll}>Xem tất cả lịch <span>→</span></button>
  </div>
}
