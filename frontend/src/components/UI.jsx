import { useState, useEffect } from 'react'

// ── Badge للحالة
export function StatusBadge({ status }) {
  const map = {
    pending:     'لم يبدأ',
    planned:     'مخطط',
    in_progress: 'جارٍ',
    done:        'مكتمل',
    delayed:     'متأخر',
    cancelled:   'ملغي',
  }
  return <span className={`badge badge-${status}`}>{map[status] || status}</span>
}

// ── Badge لنوع المهمة
export function TypeBadge({ type }) {
  return (
    <span className={`badge badge-${type}`}>
      {type === 'fixed' ? '📌 ثابتة' : '🔄 مرنة'}
    </span>
  )
}

// ── شريط التقدم
export function ProgressBar({ value, color }) {
  const col = value < 30 ? 'red' : value < 70 ? 'gold' : ''
  return (
    <div className="progress">
      <div
        className={`progress-fill ${color || col}`}
        style={{ width: `${Math.min(100, value || 0)}%` }}
      />
    </div>
  )
}

// ── Modal
export function Modal({ title, children, footer, onClose }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">{title}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}

// ── Toast
let toastTimeout
export function showToast(msg, duration = 3000) {
  const existing = document.querySelector('.toast')
  if (existing) existing.remove()
  clearTimeout(toastTimeout)

  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = msg
  document.body.appendChild(el)
  toastTimeout = setTimeout(() => el.remove(), duration)
}

// ── Loading Spinner
export function Spinner() {
  return (
    <div style={{ textAlign: 'center', padding: '48px', color: 'var(--gray-3)', fontSize: '24px' }}>
      ⏳
    </div>
  )
}

// ── Empty State
export function EmptyState({ icon = '📭', text = 'لا يوجد بيانات' }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <p>{text}</p>
    </div>
  )
}

// ── تنسيق التاريخ
export function formatDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('ar-SA', {
    year: 'numeric', month: 'short', day: 'numeric'
  })
}

// ── حساب التأخر
export function daysLate(date) {
  if (!date) return 0
  const diff = new Date() - new Date(date)
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

// ── الأسبوع الحالي
export function currentWeekLabel() {
  const now = new Date()
  const start = new Date(now)
  start.setDate(now.getDate() - now.getDay() + 1)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return `${start.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' })} — ${end.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' })}`
}

// ── مؤشر صحة المحور
export function HealthDot({ status }) {
  const colors = {
    on_track: 'var(--green-mid)',
    at_risk: 'var(--red)',
    needs_attention: 'var(--gold)'
  }
  const labels = {
    on_track: 'في المسار',
    at_risk: 'في خطر',
    needs_attention: 'يحتاج متابعة'
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
      <span style={{
        width: 8, height: 8, borderRadius: '50%',
        background: colors[status] || 'var(--gray-3)',
        display: 'inline-block', flexShrink: 0
      }} />
      {labels[status] || status}
    </span>
  )
}
