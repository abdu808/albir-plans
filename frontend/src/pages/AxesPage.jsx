import { useState, useEffect } from 'react'
import { axes as axesApi, tasks as tasksApi, users as usersApi } from '../services/api'
import { StatusBadge, TypeBadge, ProgressBar, Modal, Spinner, EmptyState, showToast, formatDate } from '../components/UI'
import { useAuth } from '../context/AuthContext'

export default function AxesPage() {
  const { isManager, isPlanningManager } = useAuth()
  const [data, setData]           = useState(null)
  const [users, setUsers]         = useState([])
  const [loading, setLoading]     = useState(true)
  const [expanded, setExpanded]   = useState({})
  const [iniTasks, setIniTasks]   = useState({})
  const [loadingTasks, setLoadingTasks] = useState({})

  // Modals
  const [addTaskModal, setAddTaskModal]   = useState(null) // { axisId, iniId, iniName }
  const [addIniModal, setAddIniModal]     = useState(null) // axisId
  const [addKpiModal, setAddKpiModal]     = useState(null) // { axisId, iniId, iniName }
  const [taskDetail, setTaskDetail]       = useState(null)

  const load = async () => {
    try {
      const [axesData, usersData] = await Promise.all([
        axesApi.all(),
        isManager ? usersApi.all() : Promise.resolve({ users: [] })
      ])
      setData(axesData)
      setUsers(usersData.users || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const toggleIni = async (axisId, iniId) => {
    const key = `${axisId}-${iniId}`
    setExpanded(p => ({ ...p, [key]: !p[key] }))
    if (!iniTasks[key] && !loadingTasks[key]) {
      setLoadingTasks(p => ({ ...p, [key]: true }))
      try {
        const d = await axesApi.tasks(axisId, iniId)
        setIniTasks(p => ({ ...p, [key]: d.tasks }))
      } finally {
        setLoadingTasks(p => ({ ...p, [key]: false }))
      }
    }
  }

  const reloadIniTasks = async (axisId, iniId) => {
    const key = `${axisId}-${iniId}`
    const d = await axesApi.tasks(axisId, iniId)
    setIniTasks(p => ({ ...p, [key]: d.tasks }))
  }

  if (loading) return <div className="page"><Spinner /></div>

  return (
    <div className="page">
      <div className="flex justify-between items-center mb-24">
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--green-dark)' }}>
          المحاور والمبادرات
        </h1>
        {isPlanningManager && (
          <button className="btn btn-primary" onClick={() => setAddIniModal('new-axis')}>
            + محور جديد
          </button>
        )}
      </div>

      {(data?.axes || []).map(ax => (
        <div key={ax.id} className="card mb-16" style={{ marginBottom: 16 }}>
          {/* رأس المحور */}
          <div style={{
            background: ax.color, padding: '14px 20px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            borderRadius: '10px 10px 0 0'
          }}>
            <div>
              <div style={{ color: 'white', fontWeight: 700, fontSize: 15 }}>{ax.name}</div>
              <div style={{ color: 'rgba(255,255,255,.65)', fontSize: 12, marginTop: 2 }}>
                {ax.initiatives_count} مبادرة • {ax.total_tasks} نشاط •
                الميزانية: {ax.budget?.toLocaleString('ar-SA')} ريال
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: 'white', fontSize: 22, fontWeight: 700 }}>
                  {ax.completion_rate || 0}%
                </div>
                <div style={{ color: 'rgba(255,255,255,.6)', fontSize: 11 }}>إنجاز</div>
              </div>
              {isManager && (
                <button
                  className="btn btn-sm"
                  style={{ background: 'rgba(255,255,255,.2)', color: 'white', border: 'none' }}
                  onClick={() => setAddIniModal(ax.id)}
                >
                  + مبادرة
                </button>
              )}
            </div>
          </div>

          {/* المبادرات */}
          {ax.initiatives?.map(ini => {
            const key = `${ax.id}-${ini.id}`
            const isOpen = expanded[key]

            return (
              <div key={ini.id} style={{ borderBottom: '1px solid var(--gray-2)' }}>
                {/* رأس المبادرة */}
                <div
                  style={{
                    padding: '12px 20px',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    cursor: 'pointer', transition: 'background .15s'
                  }}
                  onClick={() => toggleIni(ax.id, ini.id)}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--green-xpale)'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{isOpen ? '▼' : '▶'}</span>
                      {ini.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--gray-3)', marginTop: 3 }}>
                      المستهدف: {ini.target_desc || '—'}
                      {ini.responsible_name && ` • المسؤول: ${ini.responsible_name}`}
                      {ini.kpi_name && ` • المؤشر: ${ini.kpi_name}`}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexShrink: 0 }}>
                    {/* مؤشر الأثر */}
                    {ini.last_kpi_value && (
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 16, fontWeight: 700, color: ax.color }}>
                          {ini.last_kpi_value}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--gray-3)' }}>
                          {ini.kpi_unit} • {ini.last_kpi_period}
                        </div>
                      </div>
                    )}

                    {/* نسبة الإنجاز */}
                    <div style={{ width: 120 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span className="text-muted">✅ {ini.done_tasks}/{ini.total_tasks}</span>
                        <span style={{
                          fontWeight: 700,
                          color: ini.delayed_tasks > 0 ? 'var(--red)' : 'var(--green-mid)'
                        }}>
                          {ini.completion_rate || 0}%
                        </span>
                      </div>
                      <ProgressBar value={ini.completion_rate} />
                      {ini.delayed_tasks > 0 && (
                        <div style={{ color: 'var(--red)', fontSize: 11, marginTop: 2 }}>
                          ⚠️ {ini.delayed_tasks} متأخر
                        </div>
                      )}
                    </div>

                    {/* أزرار */}
                    {isManager && (
                      <div style={{ display: 'flex', gap: 6 }} onClick={e => e.stopPropagation()}>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setAddTaskModal({ axisId: ax.id, iniId: ini.id, iniName: ini.name })}
                        >
                          + نشاط
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setAddKpiModal({ axisId: ax.id, iniId: ini.id, iniName: ini.name, kpiName: ini.kpi_name, kpiUnit: ini.kpi_unit })}
                        >
                          📊 مؤشر
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* الأنشطة */}
                {isOpen && (
                  <div style={{ background: 'var(--gray-1)', padding: '0 20px 12px' }}>
                    {loadingTasks[key] ? (
                      <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-3)' }}>⏳</div>
                    ) : iniTasks[key]?.length === 0 ? (
                      <EmptyState icon="📋" text="لا توجد أنشطة بعد" />
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12 }}>
                        {(iniTasks[key] || []).map(task => (
                          <div
                            key={task.id}
                            style={{
                              background: 'var(--white)',
                              border: '1px solid var(--gray-2)',
                              borderRight: `3px solid ${ax.color}`,
                              borderRadius: 'var(--radius-sm)',
                              padding: '10px 14px',
                              cursor: 'pointer',
                              transition: 'box-shadow .15s'
                            }}
                            onClick={() => setTaskDetail(task)}
                            onMouseEnter={e => e.currentTarget.style.boxShadow = 'var(--shadow-sm)'}
                            onMouseLeave={e => e.currentTarget.style.boxShadow = ''}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{task.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--gray-3)', marginTop: 3, display: 'flex', gap: 12 }}>
                                  <span>{task.owner_name || 'غير محدد'}</span>
                                  {task.task_type === 'fixed'
                                    ? <span>📌 يوم {task.fixed_day} ({task.recurrence})</span>
                                    : task.due_date && <span>📅 {formatDate(task.due_date)}</span>
                                  }
                                  {task.log_count > 0 && <span>🕐 {task.log_count} تحديث</span>}
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <TypeBadge type={task.task_type} />
                                <StatusBadge status={task.status} />
                              </div>
                            </div>
                            {task.last_note && (
                              <div style={{ fontSize: 11, color: 'var(--gray-3)', marginTop: 6, fontStyle: 'italic' }}>
                                💬 {task.last_note}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}

      {/* Modal: إضافة نشاط */}
      {addTaskModal && (
        <AddTaskModal
          axisId={addTaskModal.axisId}
          iniId={addTaskModal.iniId}
          iniName={addTaskModal.iniName}
          users={users}
          onClose={() => setAddTaskModal(null)}
          onSaved={() => {
            reloadIniTasks(addTaskModal.axisId, addTaskModal.iniId)
            setAddTaskModal(null)
          }}
        />
      )}

      {/* Modal: إضافة مبادرة */}
      {addIniModal && addIniModal !== 'new-axis' && (
        <AddInitiativeModal
          axisId={addIniModal}
          users={users}
          onClose={() => setAddIniModal(null)}
          onSaved={() => { load(); setAddIniModal(null) }}
        />
      )}

      {/* Modal: إضافة قراءة مؤشر */}
      {addKpiModal && (
        <AddKpiModal
          {...addKpiModal}
          onClose={() => setAddKpiModal(null)}
          onSaved={() => { load(); setAddKpiModal(null) }}
        />
      )}

      {/* Modal: تفاصيل النشاط */}
      {taskDetail && (
        <Modal title={taskDetail.title} onClose={() => setTaskDetail(null)}
          footer={<button className="btn btn-ghost" onClick={() => setTaskDetail(null)}>إغلاق</button>}
        >
          <div className="flex gap-8 mb-16" style={{ flexWrap: 'wrap' }}>
            <StatusBadge status={taskDetail.status} />
            <TypeBadge type={taskDetail.task_type} />
          </div>
          {taskDetail.first_step && (
            <div style={{ background: 'var(--blue-pale)', padding: '10px 14px', borderRadius: 6, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--blue)' }}>▶ الخطوة الأولى</div>
              <div style={{ fontSize: 13, marginTop: 4 }}>{taskDetail.first_step}</div>
            </div>
          )}
          {taskDetail.success_measure && (
            <div style={{ background: 'var(--green-pale)', padding: '10px 14px', borderRadius: 6, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--green-mid)' }}>✅ مقياس النجاح</div>
              <div style={{ fontSize: 13, marginTop: 4 }}>{taskDetail.success_measure}</div>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
            <div><span className="text-muted">المسؤول: </span>{taskDetail.owner_name || '—'}</div>
            <div><span className="text-muted">القسم: </span>{taskDetail.department || '—'}</div>
            <div><span className="text-muted">النوع: </span>{taskDetail.task_type === 'fixed' ? 'ثابتة' : 'مرنة'}</div>
            <div><span className="text-muted">التكرار: </span>{taskDetail.recurrence}</div>
            {taskDetail.task_type === 'fixed' && (
              <div><span className="text-muted">يوم الشهر: </span>{taskDetail.fixed_day}</div>
            )}
            {taskDetail.due_date && (
              <div><span className="text-muted">الموعد: </span>{formatDate(taskDetail.due_date)}</div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

// ── Modal: إضافة نشاط
function AddTaskModal({ axisId, iniId, iniName, users, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: '', first_step: '', success_measure: '',
    task_type: 'flexible', fixed_day: '', recurrence: 'monthly',
    due_date: '', owner_id: ''
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.title) return showToast('عنوان النشاط مطلوب')
    setSaving(true)
    try {
      await tasksApi.create({ initiative_id: iniId, ...form, fixed_day: form.fixed_day || null })
      showToast('✅ تم إضافة النشاط')
      onSaved()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`نشاط جديد — ${iniName}`} onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? '⏳' : '+ إضافة'}
        </button>
      </>}
    >
      <div className="form-group">
        <label className="form-label">عنوان النشاط *</label>
        <input className="form-control" placeholder="وصف واضح للنشاط"
          value={form.title} onChange={e => set('title', e.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label">الخطوة الأولى</label>
        <input className="form-control" placeholder="ما الذي يفعله الموظف فور البدء؟"
          value={form.first_step} onChange={e => set('first_step', e.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label">مقياس النجاح</label>
        <input className="form-control" placeholder="كيف نعرف أنه أُنجز؟"
          value={form.success_measure} onChange={e => set('success_measure', e.target.value)} />
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">نوع المهمة</label>
          <select className="form-control" value={form.task_type} onChange={e => set('task_type', e.target.value)}>
            <option value="flexible">🔄 مرنة — الموظف يخطط</option>
            <option value="fixed">📌 ثابتة — موعد محدد</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">التكرار</label>
          <select className="form-control" value={form.recurrence} onChange={e => set('recurrence', e.target.value)}>
            <option value="once">مرة واحدة</option>
            <option value="weekly">أسبوعي</option>
            <option value="monthly">شهري</option>
            <option value="quarterly">ربعي</option>
            <option value="biannual">نصف سنوي</option>
            <option value="annual">سنوي</option>
            <option value="on_demand">عند الطلب</option>
          </select>
        </div>
      </div>
      {form.task_type === 'fixed' ? (
        <div className="form-group">
          <label className="form-label">يوم الشهر (1-31)</label>
          <input className="form-control" type="number" min="1" max="31"
            placeholder="مثال: 28 لاجتماع المراجعة"
            value={form.fixed_day} onChange={e => set('fixed_day', e.target.value)} />
        </div>
      ) : (
        <div className="form-group">
          <label className="form-label">الموعد النهائي</label>
          <input className="form-control" type="date"
            value={form.due_date} onChange={e => set('due_date', e.target.value)} />
        </div>
      )}
      <div className="form-group">
        <label className="form-label">المسؤول</label>
        <select className="form-control" value={form.owner_id} onChange={e => set('owner_id', e.target.value)}>
          <option value="">— اختر موظفاً —</option>
          {users.filter(u => u.role === 'employee').map(u => (
            <option key={u.id} value={u.id}>{u.name} — {u.department}</option>
          ))}
        </select>
      </div>
    </Modal>
  )
}

// ── Modal: إضافة مبادرة
function AddInitiativeModal({ axisId, users, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', target_desc: '', budget: '', kpi_name: '', kpi_target_value: '', kpi_unit: '', responsible_id: '' })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.name) return showToast('اسم المبادرة مطلوب')
    setSaving(true)
    try {
      await axesApi.createInitiative(axisId, form)
      showToast('✅ تم إضافة المبادرة')
      onSaved()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="مبادرة جديدة" onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? '⏳' : '+ إضافة'}
        </button>
      </>}
    >
      <div className="form-group">
        <label className="form-label">اسم المبادرة *</label>
        <input className="form-control" value={form.name} onChange={e => set('name', e.target.value)} />
      </div>
      <div className="form-group">
        <label className="form-label">المستهدف</label>
        <input className="form-control" placeholder="مثال: 870 يتيم شهرياً"
          value={form.target_desc} onChange={e => set('target_desc', e.target.value)} />
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">الميزانية (ريال)</label>
          <input className="form-control" type="number" value={form.budget}
            onChange={e => set('budget', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">المسؤول</label>
          <select className="form-control" value={form.responsible_id}
            onChange={e => set('responsible_id', e.target.value)}>
            <option value="">— اختر —</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">اسم المؤشر</label>
          <input className="form-control" placeholder="مثال: عدد المستفيدين"
            value={form.kpi_name} onChange={e => set('kpi_name', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">وحدة المؤشر</label>
          <input className="form-control" placeholder="مثال: أسرة، يتيم، %"
            value={form.kpi_unit} onChange={e => set('kpi_unit', e.target.value)} />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">المستهدف الكمي للمؤشر</label>
        <input className="form-control" type="number"
          value={form.kpi_target_value} onChange={e => set('kpi_target_value', e.target.value)} />
      </div>
    </Modal>
  )
}

// ── Modal: إضافة قراءة مؤشر
function AddKpiModal({ axisId, iniId, iniName, kpiName, kpiUnit, onClose, onSaved }) {
  const [form, setForm] = useState({ period: '', actual_value: '', target_value: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const save = async () => {
    if (!form.period || !form.actual_value) return showToast('الفترة والقيمة مطلوبتان')
    setSaving(true)
    try {
      await axesApi.addKpi(axisId, iniId, form)
      showToast('✅ تم تسجيل قراءة المؤشر')
      onSaved()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`قراءة مؤشر — ${iniName}`} onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? '⏳' : '📊 تسجيل'}
        </button>
      </>}
    >
      {kpiName && (
        <div className="alert alert-info mb-16">
          المؤشر: {kpiName} {kpiUnit && `(${kpiUnit})`}
        </div>
      )}
      <div className="form-group">
        <label className="form-label">الفترة</label>
        <input className="form-control" placeholder="مثال: 2026-Q1 أو 2026-03"
          value={form.period} onChange={e => set('period', e.target.value)} />
      </div>
      <div className="grid-2">
        <div className="form-group">
          <label className="form-label">القيمة الفعلية</label>
          <input className="form-control" type="number"
            value={form.actual_value} onChange={e => set('actual_value', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">المستهدف</label>
          <input className="form-control" type="number"
            value={form.target_value} onChange={e => set('target_value', e.target.value)} />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">ملاحظات</label>
        <textarea className="form-control" rows={3}
          value={form.notes} onChange={e => set('notes', e.target.value)} />
      </div>
    </Modal>
  )
}
