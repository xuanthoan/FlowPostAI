import { PublishForm } from './PublishForm.jsx'

export function PublishModal({ onClose, onSuccess, initialPages }) {
  return (
    <div className="publish-overlay" style={{position:'fixed',inset:0,background:'#0008',display:'grid',placeItems:'center',zIndex:60}} onClick={onClose}>
      <div className="panel publish-modal" style={{width:440,padding:24,display:'flex',flexDirection:'column',gap:16}} onClick={e=>e.stopPropagation()}>
        <h2 style={{margin:0,fontSize:19}}>Đăng bài ngay</h2>
        <PublishForm initialPages={initialPages} onCancel={onClose}
          onSuccess={() => { onSuccess && onSuccess(); setTimeout(onClose, 1500) }} />
      </div>
    </div>
  )
}
