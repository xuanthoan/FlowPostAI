import { Send } from 'lucide-react'
import { PublishForm } from '../components/PublishForm.jsx'

export function PublishPage({ desktop }) {
  return <section className="publish-page">
    <div className="page-heading"><div><p>ĐĂNG BÀI</p><h1>Đăng bài</h1><span>Đăng nội dung lên Trang Facebook đã kết nối, kèm tối đa 10 ảnh.</span></div></div>
    {!desktop && <div className="desktop-notice"><Send size={18}/><div><strong>Chỉ hỗ trợ bản Desktop</strong><span>Đăng bài cần Tauri Desktop và Facebook Token đã lưu trong Cài đặt.</span></div></div>}
    <div className="panel publish-panel"><PublishForm layout="page" /></div>
  </section>
}
