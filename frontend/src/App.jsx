import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Sidebar from './components/Sidebar'
import LoginPage    from './pages/LoginPage'
import MyTasksPage  from './pages/MyTasksPage'
import DashboardPage from './pages/DashboardPage'
import StrategyManager from './pages/StrategyManager'
import AxesPage     from './pages/AxesPage'
import UsersPage    from './pages/UsersPage'
import { Spinner }  from './components/UI'

function ProtectedLayout({ children, allowedRoles }) {
  const { user } = useAuth()
  if (allowedRoles && !allowedRoles.includes(user?.role))
    return <Navigate to="/my-tasks" replace />
  return children
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        background: 'var(--green-dark)'
      }}>
        <div style={{ color: 'white', fontSize: 32 }}>🌿</div>
      </div>
    )
  }

  if (!user) return <LoginPage />

  const pageTitle = {
    '/my-tasks':  'مهامي',
    '/dashboard': 'لوحة التحكم',
    '/strategy':  'الخريطة الاستراتيجية',
    '/axes':      'المحاور والخطط التشغيلية',
    '/users':     'المستخدمون',
  }

  return (
    <div className="layout">
      <Sidebar />
      <main className="main">
        {/* Topbar */}
        <div className="topbar">
          <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--green-dark)' }}>
            {pageTitle[window.location.pathname] || 'نظام متابعة الخطة'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 13, color: 'var(--gray-3)' }}>
              {new Date().toLocaleDateString('ar-SA', {
                weekday: 'long', year: 'numeric',
                month: 'long', day: 'numeric'
              })}
            </span>
          </div>
        </div>

        {/* Pages */}
        <Routes>
          <Route path="/my-tasks" element={<MyTasksPage />} />

          <Route path="/dashboard" element={
            <ProtectedLayout allowedRoles={['planning_manager','execution_manager']}>
              <DashboardPage />
            </ProtectedLayout>
          } />

          <Route path="/strategy" element={
            <ProtectedLayout allowedRoles={['planning_manager']}>
              <StrategyManager />
            </ProtectedLayout>
          } />

          <Route path="/axes" element={<AxesPage />} />

          <Route path="/users" element={
            <ProtectedLayout allowedRoles={['planning_manager']}>
              <UsersPage />
            </ProtectedLayout>
          } />

          <Route path="/" element={
            <Navigate to={user.role === 'employee' ? '/my-tasks' : '/dashboard'} replace />
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
