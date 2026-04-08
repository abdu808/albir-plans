import { useState, useEffect } from 'react'
import { dashboard as dashApi } from '../services/api'
import { ProgressBar, Spinner, EmptyState, HealthDot, formatDate } from '../components/UI'
import { useAuth } from '../context/AuthContext'

export default function DashboardPage() {
  const { isPlanningManager } = useAuth()
  const [data, setData] = useState(null)
  const [execData, setExecData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('overview')

  useEffect(() => {
    Promise.all([
      isPlanningManager ? dashApi.planning() : Promise.resolve(null),
      dashApi.execution()
    ]).then(([p, e]) => {
      setData(p)
      setExecData(e)
    }).finally(() => setLoading(false))
  }, [isPlanningManager])

  if (loading) return <div className="page"><Spinner /></div>

  const h = data?.health
  const healthColor = h?.completion_rate >= 70 ? 'var(--green-mid)'
    : h?.completion_rate >= 40 ? 'var(--gold)' : 'var(--red)'

  return (
    <div className="page">

      {/* Health Score — للمدير التنفيذي فقط */}
      {isPlanningManager && h && (
        <div style={{
          background: 'var(--green-dark)',
          borderRadius: 'var(--radius-lg)',
          padding: '28px 32px',
          marginBottom: 24,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: 20
        }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,.6)', fontSize: 13, marginBottom: 4 }}>
              صحة الخطة الكلية
            </div>
            <div style={{ fontSize: 52, fontWeight: 800, color: healthColor, lineHeight: 1 }}>
              {h.completion_rate}%
            </div>
          </div>
          <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
            {[
              { label: 'مكتملة', val: h.done, color: 'var(--green-pale)' },
              { label: 'جارٍ', val: h.in_progress, color: '#FFF3CD' },
              { label: 'متأخرة', val: h.delayed, color: 'var(--red-pale)' },
              { label: 'إجمالي', val: h.total, color: 'rgba(255,255,255,.1)' },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{
                  fontSize: 28, fontWeight: 700, color: 'var(--white)',
                  background: s.color, borderRadius: 8,
                  padding: '4px 16px', minWidth: 60
                }}>
                  {s.val}
                </div>
                <div style={{ color: 'rgba(255,255,255,.5)', fontSize: 12, marginTop: 4 }}>
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-8 mb-24" style={{ flexWrap: 'wrap' }}>
        {[
          { id: 'overview', label: 'أداء المحاور' },
          { id: 'team',     label: 'الفريق' },
          { id: 'overdue',  label: `المتأخرات (${execData?.overdue?.length || 0})` },
          { id: 'activity', label: 'آخر النشاطات' },
          ...(isPlanningManager ? [{ id: 'kpi', label: 'المؤشرات' }] : []),
        ].map(t => (
          <button
            key={t.id}
            className={`btn ${tab === t.id ? 'btn-primary' : 'btn-ghost'} btn-sm`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* أداء المحاور */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(data?.axes || []).map(ax => (
            <div key={ax.id} className="card">
              <div className="card-body" style={{ padding: '16px 20px' }}>
                <div className="flex justify-between items-center" style={{ marginBottom: 10 }}>
                  <div className="flex items-center gap-12">
                    <div style={{
                      width: 12, height: 12, borderRadius: '50%',
                      background: ax.color, flexShrink: 0
                    }} />
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{ax.name}</span>
                    <HealthDot status={ax.health_status} />
                  </div>
                  <div className="flex gap-16 items-center">
                    <span style={{ fontSize: 20, fontWeight: 700, color: ax.health_status === 'at_risk' ? 'var(--red)' : 'var(--green-mid)' }}>
                      {ax.completion_rate || 0}%
                    </span>
                  </div>
                </div>
                <ProgressBar value={ax.completion_rate} />
                <div className="flex gap-16 mt-16" style={{ marginTop: 8, fontSize: 12, color: 'var(--gray-3)' }}>
                  <span>✅ {ax.done_tasks} مكتمل</span>
                  <span>🔄 {ax.inprogress_tasks} جارٍ</span>
                  <span style={{ color: ax.delayed_tasks > 0 ? 'var(--red)' : 'var(--gray-3)' }}>
                    ⚠️ {ax.delayed_tasks} متأخر
                  </span>
                  <span>{ax.total_tasks} إجمالي</span>
                  <span style={{ color: 'var(--gray-3)' }}>
                    الميزانية: {ax.budget?.toLocaleString('ar-SA')} ر
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* الفريق */}
      {tab === 'team' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">أداء الفريق</span>
            {execData?.no_weekly_plan?.length > 0 && (
              <span style={{
                background: 'var(--orange-pale)', color: 'var(--orange)',
                padding: '4px 12px', borderRadius: 100, fontSize: 12
              }}>
                ⚠️ {execData.no_weekly_plan.length} لم يخططوا لأسبوعهم
              </span>
            )}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الموظف</th><th>القسم</th>
                  <th>الإجمالي</th><th>مكتمل</th>
                  <th>متأخر</th><th>نسبة الإنجاز</th>
                  <th>خطة الأسبوع</th>
                </tr>
              </thead>
              <tbody>
                {(execData?.week_summary || []).map(emp => {
                  const noplan = execData?.no_weekly_plan?.find(n => n.id === emp.id)
                  return (
                    <tr key={emp.id}>
                      <td><strong>{emp.name}</strong></td>
                      <td className="text-muted">{emp.department}</td>
                      <td>{emp.total || 0}</td>
                      <td style={{ color: 'var(--green-mid)', fontWeight: 600 }}>{emp.done || 0}</td>
                      <td style={{ color: emp.delayed > 0 ? 'var(--red)' : 'inherit' }}>{emp.delayed || 0}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ flex: 1, minWidth: 80 }}>
                            <ProgressBar value={
                              emp.total > 0 ? Math.round(emp.done / emp.total * 100) : 0
                            } />
                          </div>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>
                            {emp.total > 0 ? Math.round(emp.done / emp.total * 100) : 0}%
                          </span>
                        </div>
                      </td>
                      <td>
                        {noplan
                          ? <span style={{ color: 'var(--orange)', fontSize: 12 }}>⚠️ لم يخطط</span>
                          : <span style={{ color: 'var(--green-mid)', fontSize: 12 }}>✅ {emp.planned || 0} مهمة</span>
                        }
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* المتأخرات */}
      {tab === 'overdue' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title" style={{ color: 'var(--red)' }}>
              ⚠️ المهام المتأخرة
            </span>
          </div>
          {execData?.overdue?.length === 0 ? (
            <EmptyState icon="🎉" text="لا توجد تأخيرات" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>المهمة</th><th>المبادرة</th>
                    <th>المسؤول</th><th>الموعد</th><th>آخر تحديث</th>
                  </tr>
                </thead>
                <tbody>
                  {(execData?.overdue || []).map(t => (
                    <tr key={t.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--red)' }}>{t.title}</div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.color }} />
                          {t.initiative_name}
                        </div>
                      </td>
                      <td>{t.owner_name || '—'}</td>
                      <td style={{ color: 'var(--red)' }}>
                        {t.task_type === 'fixed'
                          ? `يوم ${t.fixed_day}`
                          : formatDate(t.due_date)
                        }
                      </td>
                      <td className="text-muted">{formatDate(t.last_update) || 'لا يوجد'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* آخر النشاطات */}
      {tab === 'activity' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">🕐 آخر التحديثات</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>المهمة</th><th>الموظف</th>
                  <th>من</th><th>إلى</th>
                  <th>ملاحظة</th><th>التوقيت</th>
                </tr>
              </thead>
              <tbody>
                {(execData?.recent_logs || []).map(log => (
                  <tr key={log.id}>
                    <td style={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {log.task_title}
                    </td>
                    <td>{log.user_name}</td>
                    <td>
                      <span className={`badge badge-${log.old_status}`}>
                        {log.old_status}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${log.new_status}`}>
                        {log.new_status}
                      </span>
                    </td>
                    <td className="text-muted" style={{ fontSize: 12 }}>
                      {log.note || '—'}
                    </td>
                    <td className="text-muted">{formatDate(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* المؤشرات */}
      {tab === 'kpi' && isPlanningManager && (
        <div>
          <div className="card mb-24">
            <div className="card-header">
              <span className="card-title">📈 آخر قراءات المؤشرات</span>
            </div>
            {data?.kpi_readings?.length === 0 ? (
              <EmptyState text="لا توجد قراءات مؤشرات بعد" />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>المبادرة</th><th>المحور</th>
                      <th>الفترة</th><th>الفعلي</th>
                      <th>المستهدف</th><th>نسبة التحقق</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.kpi_readings || []).map(kpi => (
                      <tr key={kpi.id}>
                        <td>{kpi.initiative_name}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: kpi.color }} />
                            {kpi.axis_name}
                          </div>
                        </td>
                        <td>{kpi.period}</td>
                        <td style={{ fontWeight: 600 }}>{kpi.actual_value} {kpi.kpi_unit}</td>
                        <td className="text-muted">{kpi.target_value || '—'}</td>
                        <td>
                          {kpi.achievement_pct ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ flex: 1, minWidth: 60 }}>
                                <ProgressBar value={kpi.achievement_pct} />
                              </div>
                              <span style={{
                                fontWeight: 700,
                                color: kpi.achievement_pct >= 100 ? 'var(--green-mid)'
                                  : kpi.achievement_pct >= 70 ? 'var(--gold)' : 'var(--red)'
                              }}>
                                {kpi.achievement_pct}%
                              </span>
                            </div>
                          ) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* المبادرات المتعثرة */}
          {data?.stuck_initiatives?.length > 0 && (
            <div className="card">
              <div className="card-header">
                <span className="card-title" style={{ color: 'var(--orange)' }}>
                  🚨 مبادرات تحتاج تدخل
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>المبادرة</th><th>المحور</th><th>متأخرة</th><th>معلقة</th><th>آخر نشاط</th></tr>
                  </thead>
                  <tbody>
                    {data.stuck_initiatives.map((ini, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{ini.initiative_name}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: ini.color }} />
                            {ini.axis_name}
                          </div>
                        </td>
                        <td style={{ color: ini.delayed > 0 ? 'var(--red)' : 'inherit' }}>
                          {ini.delayed}
                        </td>
                        <td>{ini.pending}</td>
                        <td className="text-muted">
                          {ini.last_activity ? formatDate(ini.last_activity) : 'لا يوجد نشاط'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
