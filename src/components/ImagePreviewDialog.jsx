import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export function ImagePreviewDialog({ images, initialIndex = 0, open, onClose }) {
  const dialogRef = useRef(null)
  const [index, setIndex] = useState(initialIndex)
  const [failed, setFailed] = useState(false)
  const image = images[index]

  useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIndex(Math.min(Math.max(initialIndex, 0), Math.max(images.length - 1, 0)))
    setFailed(false)
    dialogRef.current?.showModal()
  }, [open, initialIndex, images.length])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    const onKeyDown = (event) => {
      if (!dialog.open || images.length < 2) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      setIndex(current => Math.min(Math.max(current + (event.key === 'ArrowLeft' ? -1 : 1), 0), images.length - 1))
      setFailed(false)
    }
    dialog.addEventListener('keydown', onKeyDown)
    return () => dialog.removeEventListener('keydown', onKeyDown)
  }, [images.length])

  const close = () => dialogRef.current?.close()
  const onDialogClose = () => onClose?.()

  return <dialog ref={dialogRef} className="warehouse-image-preview" aria-label="Xem ảnh đính kèm"
    onClick={event => { if (event.target === event.currentTarget) close() }} onClose={onDialogClose}>
    <div className="warehouse-image-preview-content">
      <button type="button" className="outline" aria-label="Đóng ảnh" title="Đóng ảnh" onClick={close}><X size={18} aria-hidden="true" /></button>
      {image && (failed ? <p role="status">Không thể tải ảnh.</p> : <img key={image.id} src={image.url} alt={image.name} onError={() => setFailed(true)} />)}
      {images.length > 1 && <div className="warehouse-image-preview-nav">
        <button type="button" className="outline" aria-label="Ảnh trước" title="Ảnh trước" disabled={index === 0} onClick={() => { setIndex(i => i - 1); setFailed(false) }}><ChevronLeft size={18} /></button>
        <span>{index + 1} / {images.length}</span>
        <button type="button" className="outline" aria-label="Ảnh sau" title="Ảnh sau" disabled={index === images.length - 1} onClick={() => { setIndex(i => i + 1); setFailed(false) }}><ChevronRight size={18} /></button>
      </div>}
    </div>
  </dialog>
}
