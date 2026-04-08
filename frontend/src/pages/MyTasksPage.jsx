import { useState, useEffect, useCallback } from 'react'
import { tasks as tasksApi } from '../services/api'
import { StatusBadge, TypeBadge, ProgressBar, Modal, Spinner, EmptyState, showToast, formatDate, currentWeekLabel } from '../components/UI'
import { useAuth } from '../context/AuthContext'

const STATUS_OPTIONS = [
  { value: 'pending',     label: 'لم يبدأ' },
  { value: 'planned',     label: 'مخطط' },
  { value: 'in_progress', label: 'جارٍ' },
  { value: 'done',        label: 'مكتمل ✅' },
  { value: 'delayed',     label: 'متأخر ⚠️' },
]

export default function MyTasksPage() {
  const { user } = useAuth()
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab]         = useState('week')
  const [selected, setSelected] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [statusForm, setStatusForm] = useState({ status: '', note: '', actual_value: '', help_issue: '' })

  const load = useCallback(async () => {
    try {
      const d = await tasksApi.my()
      setData(d)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openTask = async (task) => {
    const detail = await tasksApi.get(task.id)
    setSelected(detail)
    setStatusForm({ status: task.status, note: '', actual_value: '', help_issue: '' })
  }

  const updateStatus = async () => {
    if (!statusForm.status) return
    setUpdating(true)
    try {
      await tasksApi.updateStatus(selected.task.id, statusForm)
      showToast('✅ تم تحديث الحالة')
      setSelected(null)
      load()
    } catch (err) {
      showToast('❌ ' + err)
    } finally {
      setUpdating(false)
    }
  }

  const addToWeekPlan = async (taskId) => {
    try {
      await tasksApi.addToWeeklyPlan({ task_id: taskId })
      showToast('📅 تمت الإضافة لخطة الأسبوع')
      load()
    } catch (err) {
      showToast('❌ ' + err)
    }
  }

  if (loading) return <div className="page"><Spinner /></div>
  if (!data) return null

  const tabs = [
    { id: 'week',     label: `هذا الأسبوع (${data.this_week?.length || 0})` },
    { id: 'overdue',  label: `متأخرة (${data.overdue?.length || 0})`, danger: data.overdue?.length > 0 },
    { id: 'fixed',    label: `ثابتة (${data.fixed?.length || 0})` },
    { id: 'flexible', label: `مرنة (${data.flexible?.length || 0})` },
    { id: 'done',     label: `مكتملة (${data.done?.length || 0})` },
  ]

  const currentTasks = {
    week:     data.this_week,
    overdue:  data.overdue,
    fixed:    data.fixed,
    flexible: data.flexible,
    done:     data.done,
  }[tab] || []

  return (
    <div className="page">
      {/* Header */}
      <div className="flex justify-between items-center mb-24">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--green-dark)' }}>
            مهامي
          </h1>
          <p className="text-muted" style={{ marginTop: 4 }}>
            الأسبوع: {currentWeekLabel()}
          </p>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--green-mid)' }}>
            {data.stats.completion_rate}%
          </div>
          <div className="text-muted">نسبة إنجازي</div>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4,1fr)', marginBottom: 24 }}>
        <div className="stat-card green">
          <div className="stat-val green">{data.stats.done}</div>
          <div className="stat-label">مكتملة</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-val blue">{data.stats.planned_this_week}</div>
          <div className="stat-label">مخططة هذا الأسبوع</div>
        </div>
        <div className="stat-card red">
          <div className="stat-val red">{data.stats.overdue}</div>
          <div className="stat-label">متأخرة</div>
        </div>
        <div className="stat-card gold">
          <div className="stat-val gold">{data.stats.total}</div>
          <div className="stat-label">إجمالي مهامي</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-8 mb-16" style={{ flexWrap: 'wrap' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            className={`btn ${tab === t.id ? 'btn-primary' : 'btn-ghost'} btn-sm`}
            style={t.danger && tab !== t.id ? { borderColor: 'var(--red)', color: 'var(--red)' } : {}}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Task Cards */}
      {currentTasks.length === 0 ? (
        <EmptyState icon="🎉" text={tab === 'done' ? 'لا توجد مهام مكتملة بعد' : 'لا توجد مهام في هذه الفئة'} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {currentTasks.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              onOpen={() => openTask(task)}
              onAddToWeek={() => addToWeekPlan(task.id)}
              showAddToWeek={tab !== 'week' && tab !== 'done' && !task.weekly_plan_id}
            />
          ))}
        </div>
      )}

      {/* Task Detail Modal */}
      {selected && (
        <Modal
          title={selected.task.title}
          onClose={() => setSelected(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setSelected(null)}>إغلاق</button>
              <button className="btn btn-primary" onClick={updateStatus} disabled={updating}>
                {updating ? '⏳' : '💾 حفظ التحديث'}
              </button>
            </>
          }
        >
          {/* معلومات المهمة */}
          <div className="flex gap-8 mb-16" style={{ flexWrap: 'wrap' }}>
            <StatusBadge status={selected.task.status} />
            <TypeBadge type={selected.task.task_type} />
            <span className="text-muted">{selected.task.axis_name}</span>
          </div>

          {selected.task.first_step && (
            <div style={{
              background: 'var(--blue-pale)', padding: '10px 14px',
              borderRadius: 'var(--radius-sm)', marginBottom: 12
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--blue)', marginBottom: 4 }}>
                ▶ الخطوة الأولى
              </div>
              <div style={{ fontSize: 13 }}>{selected.task.first_step}</div>
            </div>
          )}

          {selected.task.success_measure && (
            <div style={{
              background: 'var(--green-pale)', padding: '10px 14px',
              borderRadius: 'var(--radius-sm)', marginBottom: 16
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--green-mid)', marginBottom: 4 }}>
                ✅ مقياس النجاح
              </div>
              <div style={{ fontSize: 13 }}>{selected.task.success_measure}</div>
            </div>
          )}

          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            gap: 8, marginBottom: 20, fontSize: 13
          }}>
            <div><span className="text-muted">المبادرة: </span>{selected.task.initiative_name}</div>
            <div><span className="text-muted">الموعد: </span>{
              selected.task.task_type === 'fixed'
                ? `يوم ${selected.task.fixed_day} من كل شهر`
                : formatDate(selected.task.due_date)
            }</div>
            <div><span className="text-muted">التكرار: </span>{selected.task.recurrence}</div>
            {selected.task.kpi_name && (
              <div><span className="text-muted">المؤشر: </span>{selected.task.kpi_name}</div>
            )}
          </div>

          {/* تحديث الحالة */}
          <div style={{ borderTop: '1px solid var(--gray-2)', paddingTop: 16 }}>
            <div className="form-group">
              <label className="form-label">تحديث الحالة</label>
              <select
                className="form-control"
                value={statusForm.status}
                onChange={e => setStatusForm(p => ({ ...p, status: e.target.value }))}
              >
                {STATUS_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            {selected.task.kpi_name && statusForm.status === 'done' && (
              <div className="form-group">
                <label className="form-label">
                  القيمة الفعلية للمؤشر ({selected.task.kpi_name})
                </label>
                <input
                  type="number" className="form-control"
                  placeholder={`المستهدف: ${selected.task.kpi_target_value} ${selected.task.kpi_unit || ''}`}
                  value={statusForm.actual_value}
                  onChange={e => setStatusForm(p => ({ ...p, actual_value: e.target.value }))}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">ملاحظة (اختياري)</label>
              <textarea
                className="form-control" rows={3}
                placeholder="أضف ملاحظة أو تفسيراً..."
                value={statusForm.note}
                onChange={e => setStatusForm(p => ({ ...p, note: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">تحتاج مساعدة؟</label>
              <textarea
                className="form-control" rows={2}
                placeholder="اشرح المشكلة وسيصل تنبيه للمدير فوراً..."
                value={statusForm.help_issue}
                onChange={e => setStatusForm(p => ({ ...p, help_issue: e.target.value }))}
              />
            </div>
          </div>

          {/* السجل */}
          {selected.logs?.length > 0 && (
            <div style={{ borderTop: '1px solid var(--gray-2)', paddingTop: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--gray-4)' }}>
                سجل التحديثات
              </div>
              {selected.logs.map(log => (
                <div key={log.id} style={{
                  display: 'flex', gap: 8, alignItems: 'flex-start',
                  fontSize: 12, marginBottom: 8, color: 'var(--gray-4)'
                }}>
                  <span className="text-muted" style={{ flexShrink: 0 }}>
                    {formatDate(log.created_at)}
                  </span>
                  <span style={{ fontWeight: 600 }}>{log.user_name}</span>
                  <StatusBadge status={log.old_status} />
                  <span>←</span>
                  <StatusBadge status={log.new_status} />
                  {log.note && <span className="text-muted">— {log.note}</span>}
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}

function TaskCard({ task, onOpen, onAddToWeek, showAddToWeek }) {
  const isOverdue = task.status !== 'done' && task.status !== 'cancelled' &&
    ((task.due_date && new Date(task.due_date) < new Date()) ||
     (task.task_type === 'fixed' && new Date().getDate() > task.fixed_day))

  return (
    <div
      className={`task-card ${isOverdue ? 'overdue' : ''} ${task.status === 'done' ? 'done' : ''}`}
      style={{ borderRight: `4px solid ${task.axis_color || 'var(--green-mid)'}` }}
    >
      <div className="flex justify-between items-center">
        <div className="task-title" style={{ flex: 1, cursor: 'pointer' }} onClick={onOpen}>
          {task.title}
        </div>
        <div className="flex gap-8 items-center">
          <StatusBadge status={task.status} />
          <TypeBadge type={task.task_type} />
        </div>
      </div>

      <div className="task-meta" style={{ marginTop: 6 }}>
        <span>{task.axis_name} › {task.initiative_name}</span>
        {task.task_type === 'fixed'
          ? <span>📌 يوم {task.fixed_day} من كل شهر</span>
          : task.due_date && <span>📅 {formatDate(task.due_date)}</span>
        }
        {task.update_count > 0 && <span>🕐 {task.update_count} تحديث</span>}
        {task.weekly_plan_id && <span style={{ color: 'var(--blue)' }}>📋 في خطة الأسبوع</span>}
      </div>

      {task.first_step && (
        <div className="task-first-step">
          ▶ {task.first_step}
        </div>
      )}

      {task.last_note && (
        <div style={{ fontSize: 12, color: 'var(--gray-3)', marginTop: 6, fontStyle: 'italic' }}>
          آخر ملاحظة: {task.last_note}
        </div>
      )}

      <div className="task-actions">
        <button className="btn btn-outline btn-sm" onClick={onOpen}>
          تفاصيل وتحديث
        </button>
        {showAddToWeek && (
          <button className="btn btn-ghost btn-sm" onClick={onAddToWeek}>
            + أضف لخطة الأسبوع
          </button>
        )}
        {task.status !== 'done' && (
          <button
            className="btn btn-gold btn-sm"
            onClick={async (e) => {
              e.stopPropagation()
              try {
                await tasksApi.updateStatus(task.id, { status: 'done', note: 'تم الإنجاز' })
                showToast('✅ مكتمل')
              } catch (err) {
                showToast('❌ ' + err)
              }
            }}
          >
            ✅ أنجزت
          </button>
        )}
      </div>
    </div>
  )
}
