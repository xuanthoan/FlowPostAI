import { useEffect, useState } from 'react'
import { Film, HardDrive, Images, RefreshCw, Trash2, Upload } from 'lucide-react'
import { invokeDesktop, isDesktop, localAssetUrl } from '../tauri.js'
import { formatBytes } from '../utils/format.js'
import { ImagePreviewDialog } from '../components/ImagePreviewDialog.jsx'

export function MediaLibraryPage() {
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [previewIndex, setPreviewIndex] = useState(null)
  const images = items.filter(item => item.mediaType === 'image')
  const desktop = isDesktop()

  const refresh = async () => {
    if (!desktop) return
    setBusy(true)
    try {
      const stored = await invokeDesktop('list_media')
      const withUrls = await Promise.all(stored.map(async item => ({ ...item, url: await localAssetUrl(item.path) })))
      setItems(withUrls)
      setError('')
    } catch (reason) { setError(String(reason)) } finally { setBusy(false) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const importFiles = async () => {
    setBusy(true)
    try { await invokeDesktop('import_media'); await refresh() }
    catch (reason) { setError(String(reason)); setBusy(false) }
  }

  const remove = async (id) => {
    if (!window.confirm('Xóa media này khỏi kho lưu trữ cục bộ?')) return
    try { await invokeDesktop('delete_media', { id }); await refresh() }
    catch (reason) { setError(String(reason)) }
  }

  return <section className="media-page">
    <div className="page-heading"><div><p>QUẢN LÝ TỆP CỤC BỘ</p><h1>Thư viện media</h1><span>Ảnh và video được sao chép vào vùng dữ liệu riêng của ứng dụng trên máy tính.</span></div><div className="media-actions"><button className="outline" title="Tải lại danh sách ảnh và video từ kho cục bộ" onClick={refresh} disabled={!desktop || busy}><RefreshCw size={16}/> Làm mới</button><button className="primary" title="Chọn ảnh hoặc video từ ổ cứng để sao chép vào thư viện ứng dụng" onClick={importFiles} disabled={!desktop || busy}><Upload size={17}/> {busy ? 'Đang xử lý...' : 'Nhập media'}</button></div></div>
    {!desktop && <div className="desktop-notice"><HardDrive size={23}/><div><strong>Hãy mở bằng ứng dụng FlowPost AI Desktop</strong><span>Trình duyệt chỉ dùng để xem trước giao diện. Quyền chọn và lưu tệp cục bộ chỉ được bật trong bản Tauri.</span></div></div>}
    {error && <div className="error-box">{error}</div>}
    <div className="media-summary"><div><Images size={18}/><span><b>{items.filter(i => i.mediaType === 'image').length}</b> hình ảnh</span></div><div><Film size={18}/><span><b>{items.filter(i => i.mediaType === 'video').length}</b> video</span></div><div><HardDrive size={18}/><span><b>{formatBytes(items.reduce((sum, item) => sum + item.size, 0))}</b> đã sử dụng</span></div></div>
    {items.length ? <div className="media-grid">{items.map(item => <article className="media-card" key={item.id}>{item.mediaType === 'image' ? (
      <button type="button" className="media-preview" aria-label={`Xem ảnh ${item.name}`} aria-haspopup="dialog"
        style={{display:'block', width:'100%', border:0, padding:0, cursor:'zoom-in'}}
        onClick={() => setPreviewIndex(images.indexOf(item))}>
        <img src={item.url} alt={item.name}/>
      </button>
    ) : <div className="media-preview"><><video src={item.url}/><div className="video-badge"><Film size={15}/> VIDEO</div></></div>}<div className="media-info"><div><strong title={item.name}>{item.name}</strong><span>{item.extension.toUpperCase()} • {formatBytes(item.size)}</span></div><button aria-label={`Xóa ${item.name}`} title={`Xóa "${item.name}" khỏi thư viện media cục bộ`} onClick={() => remove(item.id)}><Trash2 size={16}/></button></div></article>)}</div> : <div className="media-empty"><div><Images size={34}/></div><h2>Kho media đang trống</h2><p>Nhập hình ảnh hoặc video từ ổ cứng để dùng khi tạo và đăng bài.</p><button className="primary" title="Mở hộp thoại chọn ảnh hoặc video từ máy tính" onClick={importFiles} disabled={!desktop}><Upload size={17}/> Chọn tệp từ máy tính</button></div>}
    <ImagePreviewDialog images={images} initialIndex={previewIndex ?? 0} open={previewIndex !== null} onClose={() => setPreviewIndex(null)} />
  </section>
}
