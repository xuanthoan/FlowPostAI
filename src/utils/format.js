export function weekdayLabel(date) {
  const d = date.getDay()
  return d === 0 ? 'CN' : `T${d + 1}`
}

export function getGreeting(date = new Date()) {
  const h = date.getHours()
  if (h >= 5 && h < 11) return 'Chào buổi sáng!👋'
  if (h >= 11 && h < 14) return 'Chào buổi trưa!👋'
  if (h >= 14 && h < 18) return 'Chào buổi chiều!👋'
  return 'Chào buổi tối!👋'
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`
}

// Unicode code points, so the count matches Rust's chars().count().
// JS String.length counts UTF-16 units and would differ for astral emoji.
export const charCount = (s) => [...(s || '')].length
export const STYLE_WARN_CHARS = 12000
export const IMAGE_SIZES = ['1024x1024', '1024x1536', '1536x1024']
export const DEFAULT_IMAGE_STYLE_ID = 'cinematic'
export const VISIBLE_POLL_MS = 60_000
export const MAX_PUBLISH_IMAGES = 10

export const CONTENT_STATUS_LABELS = { draft: 'Nháp', approved: 'Đã duyệt', archived: 'Lưu trữ' }
export const contentStatusLabel = (s) => CONTENT_STATUS_LABELS[s] || s

export const resolveStyleLabel = (styles, value) => {
  const raw = value == null ? '' : String(value)
  const match = (styles || []).find(s => s.id === raw)
  return match ? match.name : raw
}

export const filterLabelKey = (value) => String(value == null ? '' : value).trim().toLocaleLowerCase('vi')

export const normalizeSearchText = (value) => String(value == null ? '' : value)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd')
  .trim()
  .toLocaleLowerCase('vi')

export const distinctSortedLabels = (values) => {
  const seen = new Set()
  const labels = []
  for (const value of values) {
    const label = String(value == null ? '' : value).trim()
    if (!label) continue
    const key = filterLabelKey(label)
    if (seen.has(key)) continue
    seen.add(key)
    labels.push(label)
  }
  return labels.sort((a, b) => a.localeCompare(b, 'vi'))
}

export const CONTENT_PREVIEW_LIMITS = { body: 200, topic: 80, prompt: 120 }

export const previewText = (value, maxChars) => {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
  const chars = [...text]
  if (chars.length <= maxChars) return text
  return `${chars.slice(0, maxChars).join('').trimEnd()}…`
}

export function formatReportDate(seconds) {
  const date = new Date(Number(seconds) * 1000)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function formatReportTime(date) {
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatReportPostTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function truncateReportMessage(message) {
  const text = message || '(Không có nội dung)'
  return text.length > 160 ? `${text.slice(0, 157)}...` : text
}

// Date-range helpers for the report page. They only touch local Date math and
// never call Graph. ISO strings compare correctly with plain string ordering.
export function localISODate(date) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayLocalISO() {
  return localISODate(new Date())
}

export function monthStartLocalISO() {
  const now = new Date()
  return localISODate(new Date(now.getFullYear(), now.getMonth(), 1))
}

export function isoDateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim())
  if (!match) return null
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])]
  const probe = new Date(parts[0], parts[1] - 1, parts[2])
  if (probe.getFullYear() !== parts[0] || probe.getMonth() !== parts[1] - 1 || probe.getDate() !== parts[2]) return null
  return parts
}

export function daysBetweenISO(from, to) {
  const start = isoDateParts(from)
  const end = isoDateParts(to)
  if (!start || !end) return NaN
  const startUtc = Date.UTC(start[0], start[1] - 1, start[2])
  const endUtc = Date.UTC(end[0], end[1] - 1, end[2])
  return Math.round((endUtc - startUtc) / 86_400_000) + 1
}

export function customRangeError(from, to) {
  if (!from || !to) return 'Vui lòng chọn Từ ngày và Đến ngày.'
  if (from > to) return 'Từ ngày phải trước hoặc bằng Đến ngày.'
  if (to > todayLocalISO()) return 'Không thể chọn ngày trong tương lai.'
  if (daysBetweenISO(from, to) > 366) return 'Khoảng thời gian tối đa là 366 ngày.'
  return ''
}
