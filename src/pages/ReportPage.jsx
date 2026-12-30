import { useEffect, useRef, useState } from 'react'
import { BarChart3, Download, FileText, Heart, MessageCircle, Printer, RefreshCw, TrendingUp } from 'lucide-react'
import { invokeDesktop } from '../tauri.js'
import { buildReportCsv, reportCsvFileName } from '../reportCsv.js'
import { StatCard } from '../components/StatCard.jsx'
import {
  customRangeError,
  formatReportDate,
  formatReportPostTime,
  formatReportTime,
  monthStartLocalISO,
  todayLocalISO,
  truncateReportMessage,
} from '../utils/format.js'

export function ReportPage({ desktop }) {
  const [pages, setPages] = useState([])
  const [pagesLoaded, setPagesLoaded] = useState(false)
  const [pageId, setPageId] = useState('')
  const [configuredPageId, setConfiguredPageId] = useState('')
  const [rangeValue, setRangeValue] = useState('7')
  const [fromDate, setFromDate] = useState(monthStartLocalISO())
  const [toDate, setToDate] = useState(todayLocalISO())
  const [loaded, setLoaded] = useState(null)
  const [report, setReport] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [loading, setLoading] = useState(false)
  const [listing, setListing] = useState(false)
  const [err, setErr] = useState('')
  const [message, setMessage] = useState('')
  const busyRef = useRef(false)
  const configPromiseRef = useRef(null)

  // Mount only reads the local scheduler config; the page list and report stay
  // on demand so opening the tab never calls Graph.
  useEffect(() => {
    if (!desktop) return
    let cancelled = false
    configPromiseRef.current = invokeDesktop('get_scheduler_config')
      .then(config => {
        const selected = config?.selectedPageId || ''
        if (!cancelled) setConfiguredPageId(selected)
        return selected
      })
      .catch(() => '')
    return () => { cancelled = true }
  }, [desktop])

  // A fast click must still wait for the persisted page choice before the
  // first report request, otherwise it would silently target pages[0].
  const configuredPage = async () => {
    if (!configPromiseRef.current) return configuredPageId
    const selected = await configPromiseRef.current
    return selected || configuredPageId
  }

  const pickPage = (list, preferred, configured) => {
    if (preferred && list.some(page => page.id === preferred)) return preferred
    return configured && list.some(page => page.id === configured) ? configured : (list[0]?.id || '')
  }

  const rangeErr = rangeValue === 'custom' ? customRangeError(fromDate, toDate) : ''

  const loadReport = async () => {
    if (!desktop || busyRef.current) return
    if (rangeErr) {
      setErr(rangeErr)
      setMessage('')
      return
    }
    busyRef.current = true
    setLoading(true)
    setErr('')
    setMessage('')
    try {
      const configured = await configuredPage()
      let available = pages
      if (!available.length) {
        const list = await invokeDesktop('list_facebook_pages', { token: '' })
        available = Array.isArray(list) ? list : []
        setPages(available)
        setPagesLoaded(true)
      }
      if (!available.length) {
        setReport(null)
        setUpdatedAt(null)
        setErr('Chưa có Trang Facebook. Vào Cài đặt → Kết nối → Tải Trang.')
        return
      }
      const target = pickPage(available, pageId, configured)
      const targetPage = available.find(page => page.id === target)
      setPageId(target)
      const data = rangeValue === '7' || rangeValue === '30'
        ? await invokeDesktop('get_page_report', {
          pageId: target,
          pageName: targetPage?.name || null,
          days: Number(rangeValue),
        })
        : await invokeDesktop('get_page_report_range', {
          pageId: target,
          pageName: targetPage?.name || null,
          rangeKey: rangeValue,
          fromDate: rangeValue === 'custom' ? fromDate : null,
          toDate: rangeValue === 'custom' ? toDate : null,
        })
      setReport(data)
      setUpdatedAt(new Date())
      setLoaded({
        pageId: target,
        rangeValue,
        fromDate: rangeValue === 'custom' ? fromDate : '',
        toDate: rangeValue === 'custom' ? toDate : '',
      })
    } catch (reason) {
      setReport(null)
      setUpdatedAt(null)
      setLoaded(null)
      setErr(String(reason?.message || reason))
    } finally {
      setLoading(false)
      busyRef.current = false
    }
  }

  const reloadPages = async () => {
    if (!desktop || busyRef.current) return
    busyRef.current = true
    setListing(true)
    setErr('')
    setMessage('')
    try {
      const configured = await configuredPage()
      const list = await invokeDesktop('list_facebook_pages', { token: '' })
      const available = Array.isArray(list) ? list : []
      setPages(available)
      setPagesLoaded(true)
      setReport(null)
      setUpdatedAt(null)
      setLoaded(null)
      setPageId(pickPage(available, '', configured))
    } catch (reason) {
      setErr(String(reason?.message || reason))
    } finally {
      setListing(false)
      busyRef.current = false
    }
  }

  const stale = Boolean(report) && (!loaded
    || loaded.pageId !== pageId
    || loaded.rangeValue !== rangeValue
    || (rangeValue === 'custom' && (loaded.fromDate !== fromDate || loaded.toDate !== toDate)))
  const exportDisabled = !desktop || !report || stale || loading || listing || Boolean(rangeErr)
  const loadDisabled = !desktop || loading || listing || Boolean(rangeErr)

  const exportCsv = async () => {
    if (exportDisabled) return
    setErr('')
    setMessage('')
    try {
      const contents = `\uFEFF${buildReportCsv(report)}`
      const path = await invokeDesktop('save_report_csv', {
        defaultName: reportCsvFileName(report),
        contents,
      })
      setMessage(path ? `Đã lưu CSV: ${path}` : 'Đã huỷ lưu CSV.')
    } catch (reason) {
      setErr(String(reason?.message || reason))
    }
  }

  const exportPdf = () => {
    if (exportDisabled) return
    setMessage('Chọn "Save as PDF" trong hộp thoại in để lưu PDF.')
    window.print()
  }

  const totalOf = (value) => (report ? String(value) : '—')

  return <section className="report-page">
    <div className="page-heading"><div><p>BÁO CÁO</p><h1>Báo cáo hiệu suất</h1><span>Số liệu công khai theo Trang và khoảng thời gian</span></div></div>
    {!desktop && <div className="desktop-notice"><BarChart3 size={23}/><div><strong>Báo cáo chỉ hoạt động trong ứng dụng desktop.</strong><span>Hãy mở FlowPost AI Desktop để chọn Trang và tải số liệu Facebook.</span></div></div>}

    <div className="report-controls">
      <label>Trang
        <select aria-label="Chọn Trang" value={pageId} onChange={e => { setPageId(e.target.value); setMessage('') }} disabled={!desktop || !pages.length || loading || listing}>
          {!pages.length && <option value="">{pagesLoaded ? 'Chưa có Trang' : 'Chưa tải danh sách Trang'}</option>}
          {pages.map(page => <option key={page.id} value={page.id}>{page.name}</option>)}
        </select>
      </label>
      <label>Khoảng thời gian
        <select aria-label="Khoảng thời gian" value={rangeValue} onChange={e => { setRangeValue(e.target.value); setMessage('') }} disabled={!desktop || loading || listing}>
          <option value="7">7 ngày qua</option>
          <option value="30">30 ngày qua</option>
          <option value="month">Tháng này</option>
          <option value="custom">Tùy chọn</option>
        </select>
      </label>
      {rangeValue === 'custom' && <>
        <label>Từ ngày
          <input type="date" aria-label="Từ ngày" value={fromDate} max={todayLocalISO()} onChange={e => { setFromDate(e.target.value); setMessage('') }} disabled={!desktop || loading || listing}/>
        </label>
        <label>Đến ngày
          <input type="date" aria-label="Đến ngày" value={toDate} max={todayLocalISO()} onChange={e => { setToDate(e.target.value); setMessage('') }} disabled={!desktop || loading || listing}/>
        </label>
      </>}
      <button className="primary" title="Gọi Facebook Graph API để tải báo cáo tương tác theo Trang và khoảng thời gian đã chọn" onClick={loadReport} disabled={loadDisabled}><RefreshCw size={15}/> {loading ? 'Đang tải...' : 'Tải báo cáo'}</button>
      <button className="outline" title="Tải lại danh sách Trang từ Facebook để cập nhật bộ chọn Trang" onClick={reloadPages} disabled={!desktop || loading || listing}><RefreshCw size={15}/> {listing ? 'Đang tải...' : 'Tải lại danh sách Trang'}</button>
      <div className="export-actions">
        <button className="outline" title={exportDisabled ? 'Hãy tải báo cáo hiện tại trước khi xuất CSV' : 'Xuất báo cáo đã tải ra tệp CSV (UTF-8 BOM, mở tốt bằng Excel)'} onClick={exportCsv} disabled={exportDisabled}><Download size={15}/> Xuất CSV</button>
        <button className="outline" title={exportDisabled ? 'Hãy tải báo cáo hiện tại trước khi xuất PDF' : 'Mở hộp thoại in hệ thống và chọn Save as PDF để lưu báo cáo'} onClick={exportPdf} disabled={exportDisabled}><Printer size={15}/> Xuất PDF</button>
      </div>
    </div>
    <p className="report-print-hint">Chọn &quot;Save as PDF&quot; trong hộp thoại in để lưu PDF.</p>
    {err && <div className="error-box">{err}</div>}
    {message && <div className="report-message">{message}</div>}
    {rangeErr && <div className="report-warning">{rangeErr}</div>}
    {stale && <div className="report-warning">Bộ lọc đã thay đổi — bấm Tải báo cáo để cập nhật</div>}

    <div className="report-print">
      {report && <>
        <div className="report-period">Trang: {report.pageName || report.pageId} • {report.rangeLabel || `${report.days} ngày`} • {formatReportDate(report.since)} → {formatReportDate(report.until)} • Cập nhật lúc {formatReportTime(updatedAt || new Date())}</div>
        {report.truncated && <div className="report-warning">Đã đạt giới hạn 2.000 bài; số liệu chỉ tính trên các bài đã tải.</div>}
        {report.partial && <div className="report-warning">Một số bài thiếu summary cảm xúc/bình luận; tổng có thể thấp hơn thực tế.</div>}
      </>}

      <section className="stats-grid report-stats">
        <StatCard icon={FileText} iconClass="purple" label="Tổng số bài" value={totalOf(report?.postCount)} delta="" sub={report ? (report.rangeLabel || `${report.days} ngày`) : 'chưa tải báo cáo'}/>
        <StatCard icon={TrendingUp} iconClass="blue" label="Tổng tương tác" value={totalOf(report?.totalInteractions)} delta="" sub="cảm xúc + bình luận + chia sẻ"/>
        <StatCard icon={Heart} iconClass="orange" label="Cảm xúc" value={totalOf(report?.totalReactions)} delta="" sub="reactions trên bài đã tải"/>
        <StatCard icon={MessageCircle} iconClass="green" label="Bình luận / Chia sẻ" value={report ? `${report.totalComments} / ${report.totalShares}` : '—'} delta="" sub="comments / shares"/>
      </section>
      <p className="report-formula">Tương tác = cảm xúc + bình luận + chia sẻ</p>

      {report && report.postCount === 0 && <div className="report-empty">Trang không có bài viết trong khoảng thời gian này.</div>}
      {report && report.postCount > 0 && <div className="table-wrap report-table-wrap">
        <table className="report-table">
          <thead><tr><th>NỘI DUNG</th><th>THỜI GIAN</th><th>CẢM XÚC</th><th>BÌNH LUẬN</th><th>CHIA SẺ</th><th>TƯƠNG TÁC</th></tr></thead>
          <tbody>{report.posts.map(post => <tr key={post.id}>
            <td><span className="report-post-message" title={post.message || ''}>{truncateReportMessage(post.message)}</span></td>
            <td>{formatReportPostTime(post.createdTime)}</td>
            <td>{post.reactions}</td>
            <td>{post.comments}</td>
            <td>{post.shares}</td>
            <td><strong>{post.reactions + post.comments + post.shares}</strong></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
  </section>
}
