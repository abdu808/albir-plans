import { useState, useEffect } from 'react'
import { strategy } from '../services/api'
import { EmptyState, Spinner } from '../components/UI'

export default function StrategyManager() {
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Mocking the call since we haven't built the backend endpoints yet
    // strategy.getPlans().then(setPlans).finally(() => setLoading(false))
    setTimeout(() => {
      setPlans([
        { id: 1, name: 'الخطة الاستراتيجية 2026-2030', vision: 'الريادة في العمل الخيري والتنموي', status: 'active' }
      ])
      setLoading(false)
    }, 500)
  }, [])

  if (loading) return <div className="page"><Spinner /></div>

  return (
    <div className="page">
      <div className="flex justify-between items-center mb-24">
        <h2 className="text-xl font-bold">الخطط الاستراتيجية (Enterprise Strategy)</h2>
        <button className="btn btn-primary">➕ خطة جديدة</button>
      </div>

      {plans.length === 0 ? (
        <EmptyState icon="🧭" text="لا توجد خطط استراتيجية مقيدة" />
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
          {plans.map(p => (
            <div key={p.id} className="card">
              <div className="card-header flex justify-between items-center">
                <span className="font-bold">{p.name}</span>
                <span className={`badge badge-${p.status === 'active' ? 'done' : 'pending'}`}>
                  {p.status === 'active' ? 'نشط' : 'مسودة'}
                </span>
              </div>
              <div className="card-body">
                <div className="text-muted text-sm mb-4">الرؤية:</div>
                <p className="font-semibold">{p.vision}</p>
                <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
                  <button className="btn btn-outline btn-sm flex-1">تحرير الركائز</button>
                  <button className="btn btn-ghost btn-sm flex-1 text-primary">الخطة التشغيلية</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
