import { useEffect, useRef, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  BarChart3, Bot, CalendarDays, CircleCheck, Clock3, FileText, Heart, Images,
  LayoutDashboard, MessageCircle, MoreHorizontal, Plus, RefreshCw, Search, Send,
  Settings, Sparkles, TrendingUp, WandSparkles,
} from 'lucide-react'
import { invokeDesktop, isDesktop } from './tauri.js'
import { useVisiblePolling } from './hooks/useVisiblePolling.js'
import { StatCard } from './components/StatCard.jsx'
import { SettingsStatus } from './components/SettingsStatus.jsx'
import { DashboardSchedulePanel } from './components/DashboardSchedulePanel.jsx'
import { MediaLibraryPage } from './pages/MediaLibraryPage.jsx'
import { SettingsPage } from './pages/SettingsPage.jsx'
import { AiContentPage } from './pages/AiContentPage.jsx'
import { PublishPage } from './pages/PublishPage.jsx'
import { ContentWarehousePage } from './pages/ContentWarehousePage.jsx'
import { SchedulePage } from './pages/SchedulePage.jsx'
import { ReportPage } from './pages/ReportPage.jsx'
import { AutoSchedulePage } from './pages/AutoSchedulePage.jsx'
import { contentStatusLabel, getGreeting, resolveStyleLabel, weekdayLabel } from './utils/format.js'

const nav = [
  ['Tổng quan', LayoutDashboard, 'Xem thống kê tổng quan, lịch hôm nay và báo cáo nhanh Facebook'],
  ['Kho nội dung', FileText, 'Quản lý, tìm kiếm, duyệt và tạo ảnh AI cho bài viết đã lưu'],
  ['AI Content', Sparkles, 'Soạn và sinh bài viết cùng ảnh minh hoạ bằng AI'],
  ['Lịch AI content', Bot, 'Cấu hình lịch để AI tự động sinh nội dung định kỳ'],
  ['Lịch đăng bài', CalendarDays, 'Xem lịch tháng, hàng đợi và bật/tắt tự động đăng bài'],
  ['Thư viện media', Images, 'Quản lý ảnh và video lưu cục bộ trên máy tính'],
  ['Đăng bài', Send, 'Soạn và đăng bài kèm tối đa 10 ảnh lên Trang Facebook'],
  ['Báo cáo', BarChart3, 'Xem hiệu suất tương tác theo khoảng ngày và xuất CSV/PDF'],
]

function App() {
  const [active, setActive] = useState('Tổng quan')
  const [period, setPeriod] = useState('7 ngày qua')
  const [toast, setToast] = useState(false)
  const [contentCount, setContentCount] = useState(0)
  const [dashboardChartData, setDashboardChartData] = useState([])
  const [dashboardRecent, setDashboardRecent] = useState([])
  const [dashboardPublished, setDashboardPublished] = useState(0)
  const [dashboardScheduled, setDashboardScheduled] = useState(0)
  const [dashboardPostsThisMonth, setDashboardPostsThisMonth] = useState(0)
  const [dashboardTotalInteractions, setDashboardTotalInteractions] = useState('—')
  const [dashboardTotalSub, setDashboardTotalSub] = useState('chờ Graph insights')
  const [dashboardEngagementRate, setDashboardEngagementRate] = useState('—')
  const [styleList, setStyleList] = useState([])
  const [hoveredRecent, setHoveredRecent] = useState(null)
  const [graphLoading, setGraphLoading] = useState(false)
  const [graphErr, setGraphErr] = useState('')
  const [lastInsightsAt, setLastInsightsAt] = useState(null)
  const graphLoadingRef = useRef(false)
  // Ảnh chụp insights đã tải thủ công (chỉ trong bộ nhớ) để loadLocal không xóa mất.
  const graphSnapshotRef = useRef(null)
  const desktop = isDesktop()
  const today = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date())
  const createPost = () => { setActive('AI Content'); setToast(true); setTimeout(() => setToast(false), 2600) }
  const resolveStyleName = (value) => resolveStyleLabel(styleList, value)

  useEffect(() => {
    if (!desktop) return
    let cancelled = false
    invokeDesktop('list_styles')
      .then(list => { if (!cancelled) setStyleList(Array.isArray(list) ? list : []) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [desktop])

  const loadLocal = async () => {
    if (!desktop) return
    try {
      const [contents, schedules] = await Promise.all([invokeDesktop('list_content'), invokeDesktop('list_schedule')])
      setContentCount(contents.length)
      // Recent posts: 3 mới nhất từ content (fallback khi chưa có insights)
      const recent = [...contents].sort((a,b)=> new Date(b.createdAt) - new Date(a.createdAt)).slice(0,3).map((c,i) => {
        const styleLabel = resolveStyleLabel(styleList, c.style)
        return {
          title: c.title, page: styleLabel, date: new Date(c.createdAt).toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}),
          type: c.mediaIds && c.mediaIds.length ? 'Ảnh + văn bản' : 'Văn bản', status: contentStatusLabel(c.status), color: ['#f0a86e','#7469d5','#4b9b7d'][i%3], initials: styleLabel.slice(0,2).toUpperCase(), reach: '—', likes: '—', comments: '—', pending: c.status !== 'approved', tooltip: '', tooltipData: { impressions:'—', unique:'—', engaged:'—', clicks:'—', reactions:'—', videoViews:'—' }
        }
      })
      const snapshot = graphSnapshotRef.current
      if (snapshot) {
        // Giữ lại insights đã tải thủ công khi đổi tab / quay lại cửa sổ.
        setDashboardRecent(snapshot.recent)
        setDashboardTotalInteractions(snapshot.totals.interactions)
        setDashboardTotalSub(snapshot.totals.sub)
        setDashboardEngagementRate(snapshot.engagementRate)
        setLastInsightsAt(snapshot.lastInsightsAt ?? null)
      } else {
        setDashboardRecent(recent)
        setDashboardTotalInteractions('—'); setDashboardTotalSub('chờ Graph insights'); setDashboardEngagementRate('—')
        setLastInsightsAt(null)
      }
      // Stats
      const now = new Date()
      const thisMonthContents = contents.filter(c => { const d=new Date(c.createdAt); return d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear() }).length
      const published = schedules.filter(s=>s.status==='Published').length
      const scheduled = schedules.filter(s=>s.status==='Scheduled').length
      setDashboardPostsThisMonth(thisMonthContents)
      setDashboardPublished(published)
      setDashboardScheduled(scheduled)
      // Chart 7 ngày gần nhất: đếm schedule Published+Scheduled theo ngày
      const days = []
      for (let i=6; i>=0; i--) {
        const d = new Date(); d.setDate(now.getDate()-i)
        const label = weekdayLabel(d)
        const count = schedules.filter(s => { const sd=new Date(s.scheduledAt); return sd.toDateString()===d.toDateString() && (s.status==='Published' || s.status==='Scheduled') }).length
        days.push({ day: label, posts: count, engagement: count })
      }
      setDashboardChartData(days)
    } catch { /* ignore - keep previous */ }
  }

  const loadGraph = async () => {
    if (!desktop || graphLoadingRef.current) return
    graphLoadingRef.current = true
    setGraphLoading(true)
    setGraphErr('')
    try {
      const pages = await invokeDesktop('list_facebook_pages', { token: '' })
      if (!pages.length) {
        setGraphErr('Chưa có Trang Facebook. Vào Cài đặt → Kết nối → Tải Trang.')
        return
      }
      const pageId = pages[0].id
      const postsRes = await invokeDesktop('list_page_posts', { pageId, limit: 5 })
      const fbPosts = postsRes?.data || (Array.isArray(postsRes) ? postsRes : [])
      if (!Array.isArray(fbPosts) || !fbPosts.length) {
        setDashboardRecent([])
        setDashboardTotalInteractions('—')
        setDashboardTotalSub('Trang chưa có bài viết')
        setDashboardEngagementRate('—')
        setLastInsightsAt(Date.now())
        return
      }
      const getVal = (data, name) => {
        const m = (data || []).find(x => x.name === name)
        if (!m) return '—'
        const v = m.values?.[0]?.value
        if (v == null) return '—'
        if (typeof v === 'object') return JSON.stringify(v)
        return String(v)
      }
      let insightsFetched = 0
      const enriched = await Promise.all(fbPosts.slice(0,3).map(async (fp, idx) => {
        try {
          const ins = await invokeDesktop('get_post_insights', { postId: fp.id })
          const data = ins?.data || []
          insightsFetched += 1
          const msg = fp.message ? fp.message.slice(0,40) : fp.id
          return {
            title: msg, page: pages[0].name, date: new Date(fp.created_time).toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}),
            type: fp.full_picture ? 'Ảnh + văn bản' : 'Văn bản', status: 'Đã đăng', color: ['#f0a86e','#7469d5','#4b9b7d'][idx%3], initials: pages[0].name.slice(0,2).toUpperCase(),
            reach: getVal(data, 'post_impressions_unique'), likes: getVal(data, 'post_reactions_by_type_total'), comments: getVal(data, 'post_clicks'), pending: false,
            tooltip: `Impressions: ${getVal(data,'post_impressions')} | Unique: ${getVal(data,'post_impressions_unique')} | Engaged: ${getVal(data,'post_engaged_users')} | Clicks: ${getVal(data,'post_clicks')} | Reactions: ${getVal(data,'post_reactions_by_type_total')} | VideoViews: ${getVal(data,'post_video_views')}`,
            tooltipData: { impressions: getVal(data,'post_impressions'), unique: getVal(data,'post_impressions_unique'), engaged: getVal(data,'post_engaged_users'), clicks: getVal(data,'post_clicks'), reactions: getVal(data,'post_reactions_by_type_total'), videoViews: getVal(data,'post_video_views') }
          }
        } catch { return null }
      }))
      const filtered = enriched.filter(Boolean)
      const previousSnapshot = graphSnapshotRef.current
      if (filtered.length && insightsFetched > 0) {
        // Tính tổng tương tác và tỷ lệ từ insights
        let total = 0
        let totalUnique = 0
        for (const r of filtered) {
          const d = r.tooltipData
          if (!d) continue
          const engaged = Number(String(d.engaged).replace(/[^0-9.-]/g,'')) || 0
          const clicks = Number(String(d.clicks).replace(/[^0-9.-]/g,'')) || 0
          let reactionsNum = 0
          try { const obj = JSON.parse(d.reactions); if (typeof obj === 'object' && obj !== null) reactionsNum = Object.values(obj).reduce((s,v)=> s + (Number(v)||0),0); else reactionsNum = Number(d.reactions)||0 } catch { reactionsNum = Number(String(d.reactions).replace(/[^0-9.-]/g,''))||0 }
          total += engaged + clicks + reactionsNum
          const unique = Number(String(d.unique).replace(/[^0-9.-]/g,'')) || 0
          totalUnique += unique
        }
        const snapshot = {
          recent: filtered,
          totals: {
            interactions: total ? String(total) : '—',
            sub: total ? `${filtered.length} bài có insights` : 'chờ Graph insights'
          },
          engagementRate: total && totalUnique ? `${((total/totalUnique)*100).toFixed(1)}%` : '—',
          lastInsightsAt: Date.now()
        }
        graphSnapshotRef.current = snapshot
        setDashboardRecent(snapshot.recent)
        setDashboardTotalInteractions(snapshot.totals.interactions)
        setDashboardTotalSub(snapshot.totals.sub)
        setDashboardEngagementRate(snapshot.engagementRate)
        setLastInsightsAt(snapshot.lastInsightsAt)
      } else if (!previousSnapshot && filtered.length) {
        // Chưa từng tải insights: hiển thị bài viết Graph với số liệu tạm.
        setDashboardRecent(filtered)
        setDashboardTotalInteractions('—'); setDashboardTotalSub('chờ Graph insights'); setDashboardEngagementRate('—')
        setLastInsightsAt(Date.now())
      } else if (!previousSnapshot) {
        setDashboardTotalInteractions('—'); setDashboardTotalSub('chờ Graph insights'); setDashboardEngagementRate('—')
      }
      if (!filtered.length) {
        setGraphErr('Không tải được insights cho bài viết. Kiểm tra quyền read_insights hoặc thử lại sau.')
      }
    } catch (e) {
      setGraphErr(String(e?.message || e))
    } finally {
      graphLoadingRef.current = false
      setGraphLoading(false)
    }
  }

  useEffect(() => {
    if (!desktop) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLocal()
  }, [desktop, active, styleList]) // eslint-disable-line react-hooks/exhaustive-deps

  useVisiblePolling(loadLocal, 0, Boolean(desktop))

  const dashboardView = (<>
    <section className="welcome"><div><p>{today}</p><h1>{getGreeting()}</h1><div className="welcome-sub">Hôm nay bạn có <b>{dashboardScheduled} bài viết</b> đang chờ được đăng.</div></div><button className="outline" title="Mở trang Lịch đăng bài để xem và quản lý lịch đăng" onClick={()=>setActive('Lịch đăng bài')}><CalendarDays size={17}/> Xem lịch đăng bài</button></section>

    <section className="stats-grid">
      <StatCard icon={FileText} iconClass="purple" label="Bài viết tháng này" value={String(dashboardPostsThisMonth)} delta="" sub="từ Kho nội dung"/>
      <StatCard icon={Send} iconClass="green" label="Đã đăng thành công" value={String(dashboardPublished)} delta="" sub={`${dashboardScheduled} bài đang chờ`}/>
      <StatCard icon={Heart} iconClass="orange" label="Tổng tương tác" value={String(dashboardTotalInteractions)} delta="" sub={dashboardTotalSub}/>
      <StatCard icon={TrendingUp} iconClass="blue" label="Tỷ lệ tương tác" value={String(dashboardEngagementRate)} delta="" sub={dashboardEngagementRate==='—' ? 'chờ Graph insights' : 'trên tổng reach unique'}/>
    </section>

    <section className="middle-grid">
      <div className="panel chart-panel">
        <div className="panel-head"><div><h2>Hiệu suất nội dung</h2><p>Lượt đăng trong 7 ngày gần nhất</p></div><select value={period} onChange={e => setPeriod(e.target.value)}><option>7 ngày qua</option><option>30 ngày qua</option></select></div>
        <div className="chart-total"><strong>{dashboardChartData.reduce((s,c)=>s+c.engagement,0)}</strong><span> bài</span></div>
        <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={dashboardChartData.length ? dashboardChartData : [{day:'T2',posts:0,engagement:0},{day:'T3',posts:0,engagement:0},{day:'T4',posts:0,engagement:0},{day:'T5',posts:0,engagement:0},{day:'T6',posts:0,engagement:0},{day:'T7',posts:0,engagement:0},{day:'CN',posts:0,engagement:0}]} margin={{top: 8, right: 8, left: -20, bottom: 0}}><defs><linearGradient id="colorEng" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#6558d6" stopOpacity={0.25}/><stop offset="95%" stopColor="#6558d6" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ececf2"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:'#8c8b98', fontSize:14}}/><YAxis axisLine={false} tickLine={false} tick={{fill:'#aaa9b3', fontSize:13}}/><Tooltip contentStyle={{border:'none', borderRadius:10, boxShadow:'0 8px 30px #2222'}}/><Area type="monotone" dataKey="engagement" stroke="#6558d6" strokeWidth={2.5} fill="url(#colorEng)"/></AreaChart></ResponsiveContainer></div>
      </div>
      <DashboardSchedulePanel onViewAll={()=>setActive('Lịch đăng bài')} resolveStyleName={resolveStyleName} />
    </section>

    <section className="panel recent">
      <div className="panel-head"><div><h2>Bài viết gần đây</h2><p>Theo dõi trạng thái và hiệu quả bài đăng</p></div><div style={{display:'flex', alignItems:'center', gap:10}}>{lastInsightsAt ? <span style={{fontSize:11, color:'#9e9ca5'}}>Cập nhật lúc {new Date(lastInsightsAt).toLocaleTimeString('vi-VN', { hour:'2-digit', minute:'2-digit' })}</span> : <span style={{fontSize:11, color:'#9e9ca5'}}>Chưa tải báo cáo</span>}<button className="outline" style={{height:30}} title="Gọi Facebook Graph API để tải 5 bài viết gần nhất và chỉ số insights" onClick={loadGraph} disabled={graphLoading}><RefreshCw size={14}/> {graphLoading ? 'Đang tải...' : 'Tải báo cáo'}</button><button className="text-link" title="Mở trang Báo cáo để xem chi tiết tất cả bài viết" onClick={()=>setActive('Báo cáo')}>Xem tất cả <span>→</span></button></div></div>
      {graphErr && <div className="error-box" style={{marginTop:8}}>{graphErr}</div>}
      <div className="table-wrap"><table><thead><tr><th>NỘI DUNG</th><th>TRANG</th><th>THỜI GIAN</th><th>LOẠI</th><th>TRẠNG THÁI</th><th>TIẾP CẬN</th><th>TƯƠNG TÁC</th><th></th></tr></thead><tbody>{dashboardRecent.length ? dashboardRecent.map((p, i) => <tr key={p.title + i} onMouseEnter={()=>setHoveredRecent(i)} onMouseLeave={()=>setHoveredRecent(null)} style={{position:'relative'}}><td><div className="post-title"><div className={`thumb thumb${i+1}`}>{i === 0 ? '☀️' : i === 1 ? '“' : '▶'}</div><strong>{p.title}</strong></div></td><td><div className="page"><i style={{background:p.color}}>{p.initials}</i>{p.page}</div></td><td>{p.date}</td><td><span className="type">{p.type}</span></td><td><span className={p.pending ? 'status pending' : 'status success'}>{p.pending ? <Clock3 size={13}/> : <CircleCheck size={13}/>} {p.pending ? 'Đang xử lý' : p.status}</span></td><td style={{position:'relative'}}><strong>{p.reach}</strong>{hoveredRecent===i && p.tooltipData && p.tooltipData.impressions!=='—' && <div style={{position:'absolute', top:'100%', left:0, background:'#fff', border:'1px solid #e9e9ee', borderRadius:8, boxShadow:'0 8px 24px #2222', padding:10, zIndex:10, minWidth:240}}><div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'6px 12px', fontSize:13}}><span style={{color:'#777'}}>Impressions</span><b>{p.tooltipData.impressions}</b><span style={{color:'#777'}}>Unique</span><b>{p.tooltipData.unique}</b><span style={{color:'#777'}}>Engaged</span><b>{p.tooltipData.engaged}</b><span style={{color:'#777'}}>Clicks</span><b>{p.tooltipData.clicks}</b><span style={{color:'#777'}}>Reactions</span><b style={{wordBreak:'break-all'}}>{p.tooltipData.reactions}</b><span style={{color:'#777'}}>VideoViews</span><b>{p.tooltipData.videoViews}</b></div></div>}</td><td style={{position:'relative'}}><div className="engage"><span><Heart size={14}/> {p.likes || '—'}</span><span><MessageCircle size={14}/> {p.comments || '—'}</span></div>{hoveredRecent===i && p.tooltipData && p.tooltipData.impressions!=='—' && <div style={{position:'absolute', top:'100%', right:0, background:'#fff', border:'1px solid #e9e9ee', borderRadius:8, boxShadow:'0 8px 24px #2222', padding:10, zIndex:10, minWidth:240}}><div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'6px 12px', fontSize:13}}><span style={{color:'#777'}}>Impressions</span><b>{p.tooltipData.impressions}</b><span style={{color:'#777'}}>Unique</span><b>{p.tooltipData.unique}</b><span style={{color:'#777'}}>Engaged</span><b>{p.tooltipData.engaged}</b><span style={{color:'#777'}}>Clicks</span><b>{p.tooltipData.clicks}</b><span style={{color:'#777'}}>Reactions</span><b style={{wordBreak:'break-all'}}>{p.tooltipData.reactions}</b><span style={{color:'#777'}}>VideoViews</span><b>{p.tooltipData.videoViews}</b></div></div>}</td><td><button className="row-more" aria-label="Thao tác" title="Xem bài viết trong Kho nội dung" onClick={()=>setActive('Kho nội dung')}><MoreHorizontal size={18}/></button></td></tr>) : <tr><td colSpan={8} style={{textAlign:'center', padding:20, color:'#777', fontSize:14}}>Chưa có bài viết — hãy tạo nội dung ở AI Content</td></tr>}</tbody></table></div>
    </section>
  </>)

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><WandSparkles size={21}/></div><span>FlowPost <b>AI</b></span></div>
      <nav>{nav.map(([name, Icon, tip]) => <button className={active === name ? 'active' : ''} title={tip} onClick={() => setActive(name)} key={name}><Icon size={19}/><span>{name}</span>{name === 'Kho nội dung' && <em>{contentCount}</em>}</button>)}</nav>
      <div className="sidebar-bottom">
        <button onClick={() => setActive('Cài đặt')} title="Kết nối Facebook, quản lý AI Provider, chọn Model AI và xem giới thiệu phần mềm" className={active === 'Cài đặt' ? 'active' : ''}><Settings size={19}/><span>Cài đặt</span></button>
        <SettingsStatus/>
        <div className="profile"><div className="avatar">NT</div><div><strong>Nguyễn Xuân Thoán</strong><span>Tác giả</span></div></div>
      </div>
    </aside>

    <main>
      <header><div className="search"><Search size={18}/><input spellCheck={false} aria-label="Tìm kiếm" placeholder="Tìm kiếm nội dung, bài viết..." disabled style={{opacity:0.6}}/></div><div className="head-actions"><button className="primary" title="Mở nhanh trang AI Content để tạo bài viết mới" onClick={createPost}><Plus size={19}/> Tạo nội dung mới</button></div></header>
      <div className="content">
        {active === 'AI Content' ? <AiContentPage/>
         : active === 'Kho nội dung' ? <ContentWarehousePage resolveStyleName={resolveStyleName}/>
         : active === 'Thư viện media' ? <MediaLibraryPage/>
         : active === 'Lịch đăng bài' ? <SchedulePage/>
         : active === 'Lịch AI content' ? <AutoSchedulePage desktop={desktop}/>
         : active === 'Báo cáo' ? <ReportPage desktop={desktop}/>
         : active === 'Đăng bài' ? <PublishPage desktop={desktop}/>
         : active === 'Cài đặt' ? <SettingsPage/>
         : active === 'Tổng quan' ? dashboardView
         : dashboardView}
        <footer><span>© 2026 FlowPost AI</span><span>Trạng thái hệ thống <i/> Hoạt động ổn định</span></footer>
      </div>
    </main>
    {toast && <div className="toast"><CircleCheck size={19}/><div><strong>Đã mở trình tạo nội dung</strong><span>Sẵn sàng sáng tạo bài viết mới cùng AI.</span></div></div>}
  </div>
}

export default App
