import { useState, useEffect } from 'react'
import { users as usersApi } from '../services/api'
import { ProgressBar, Modal, Spinner, EmptyState, showToast, formatDate } from '../components/UI'

export default function UsersPage() {
  const [data, setData]   = useState([])
  const [loading, setLoading] = useState(true)
  const [addModal, setAddModal]   = useState(false)
  const [resetModal, setResetModal] = useState(null)

  const load = async () => {
    try {
      const d = await usersApi.all()
      setData(d.users || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const roleLabel = {
    planning_manager:  'مدير التخطيط',
    execution_manager: 'مدير التنفيذ',
    employee:          'موظف'
  }
  const roleBadgeColor = {
    planning_manager:  { bg: 'var(--green-pale)', color: 'var(--green-dark)' },
    execution_manager: { bg: 'var(--blue-pale)', color: 'var(--blue)' },
    employee:          { bg: 'var(--gray-2)', color: 'var(--gray-4)' }
  }

  if (loading) return <div className="page"><Spinner /></div>

  return (
    <div className="page">
      <div className="flex justify-between items-center mb-24">
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--green-dark)' }}>
          المستخدمون
        </h1>
        <button className="btn btn-primary" onClick={() => setAddModal(true)}>
          + موظف جديد
        </button>
      </div>

      {/* إحصاء سريع */}
      <div className="stats-grid mb-24" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 24 }}>
        <div className="stat-card green">
          <div className="stat-val green">{data.filter(u => u.role === 'employee').length}</div>
          <div className="stat-label">موظفون</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-val blue">
            {data.length > 0
              ? Math.round(data.reduce((s,u) => s + (parseFloat(u.completion_rate)||0), 0) / data.length)
              : 0}%
          </div>
          <div className="stat-label">متوسط الإنجاز</div>
        </div>
        <div className="stat-card gold">
          <div className="stat-val gold">{data.filter(u => u.is_active).length}</div>
          <div className="stat-label">نشطون</div>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الاسم</th>
                <th>الجوال</th>
                <th>الدور</th>
                <th>القسم</th>
                <th>المهام</th>
                <th>الإنجاز</th>
                <th>آخر دخول</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map(u => {
                const rc = roleBadgeColor[u.role] || {}
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{u.name}</div>
                    </td>
                    <td dir="ltr" style={{ fontFamily: 'monospace', fontSize: 13 }}>
                      {u.phone}
                    </td>
                    <td>
                      <span style={{
                        background: rc.bg, color: rc.color,
                        padding: '3px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500
                      }}>
                        {roleLabel[u.role]}
                      </span>
                    </td>
                    <td className="text-muted">{u.department || '—'}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span style={{ fontWeight: 600, color: 'var(--green-mid)' }}>
                        {u.done_tasks || 0}
                      </span>
                      <span className="text-muted">/{u.total_tasks || 0}</span>
                    </td>
                    <td style={{ minWidth: 120 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1 }}>
                          <ProgressBar value={parseFloat(u.completion_rate) || 0} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, minWidth: 36 }}>
                          {u.completion_rate || 0}%
                        </span>
                      </div>
                    </td>
                    <td className="text-muted">
                      {u.last_login ? formatDate(u.last_login) : 'لم يدخل بعد'}
                    </td>
                    <td>
                      <span style={{
                        background: u.is_active ? 'var(--green-pale)' : 'var(--red-pale)',
                        color: u.is_active ? 'var(--green-mid)' : 'var(--red)',
                        padding: '2px 10px', borderRadius: 100, fontSize: 12
                      }}>
                        {u.is_active ? 'نشط' : 'موقوف'}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setResetModal(u)}
                      >
                        🔑 كلمة المرور
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {addModal && (
        <AddUserModal
          onClose={() => setAddModal(false)}
          onSaved={() => { load(); setAddModal(false) }}
        />
      )}

      {resetModal && (
        <ResetPasswordModal
          user={resetModal}
          onClose={() => setResetModal(null)}
          onSaved={() => { setResetModal(null); showToast('✅ تم تغيير كلمة المرور') }}
        />
      )}
    </div>
  )
}

function AddUserModal({ onClose, onSaved }) {
  const [form, setForm] = useState({
    name: '', phone: '', password: '',
    role: 'employee', department: ''
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.name || !form.phone || !form.password)
      return showToast('جميع الحقول المطلوبة يجب تعبئتها')
    if (form.password.length < 8)
      return showToast('كلمة المرور 8 أحرف على الأقل')
    setSaving(true)
    try {
      await usersApi.create(form)
      showToast('✅ تم إضافة المستخدم')
      onSaved()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="إضافة مستخدم جديد" onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? '⏳' : '+ إضافة'}
        </button>
      </>}
    >
      <div className="form-group">
        <label className="form-label">الاسم الكامل *</label>
        <input className="form-control" value={form.name}
          onChange={e => set('name', e.target.value)} />
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">رقم الجوال *</label>
          <input className="form-control" dir="ltr" placeholder="05xxxxxxxx"
            value={form.phone} onChange={e => set('phone', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">كلمة المرور *</label>
          <input className="form-control" type="password"
            value={form.password} onChange={e => set('password', e.target.value)} />
        </div>
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">الدور</label>
          <select className="form-control" value={form.role}
            onChange={e => set('role', e.target.value)}>
            <option value="employee">موظف</option>
            <option value="execution_manager">مدير التنفيذ</option>
            <option value="planning_manager">مدير التخطيط</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">القسم</label>
          <input className="form-control" placeholder="مثال: قسم الكفالات"
            value={form.department} onChange={e => set('department', e.target.value)} />
        </div>
      </div>
    </Modal>
  )
}

function ResetPasswordModal({ user, onClose, onSaved }) {
  const [pass, setPass]   = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (pass.length < 8) return showToast('كلمة المرور 8 أحرف على الأقل')
    setSaving(true)
    try {
      await usersApi.resetPassword(user.id, { new_password: pass })
      onSaved()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`إعادة كلمة مرور: ${user.name}`} onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        <button className="btn btn-red" onClick={save} disabled={saving}>
          {saving ? '⏳' : '🔑 تغيير'}
        </button>
      </>}
    >
      <div className="form-group">
        <label className="form-label">كلمة المرور الجديدة</label>
        <input className="form-control" type="password"
          placeholder="8 أحرف على الأقل"
          value={pass} onChange={e => setPass(e.target.value)} />
      </div>
    </Modal>
  )
}
