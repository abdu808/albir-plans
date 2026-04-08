import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Sidebar() {
  const { user, logout, isPlanningManager, isManager } = useAuth()

  const roleLabel = {
    planning_manager:  'مدير التخطيط',
    execution_manager: 'مدير التنفيذ',
    employee:          'موظف'
  }

  const nav = [
    { to: '/my-tasks', icon: '✅', label: 'مهامي', roles: ['all'] },
    { to: '/dashboard', icon: '📊', label: 'لوحة التحكم', roles: ['planning_manager','execution_manager'] },
    { to: '/strategy', icon: '🗂', label: 'الخريطة الاستراتيجية', roles: ['planning_manager'] },
    { to: '/axes', icon: '📋', label: 'المحاور التشغيلية', roles: ['all'] },
    { to: '/users', icon: '👥', label: 'المستخدمون', roles: ['planning_manager'] },
  ]

  const visible = nav.filter(n =>
    n.roles.includes('all') || n.roles.includes(user?.role)
  )

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="org">جمعية البر الخيرية بصبيا</div>
        <div className="sys">منصة الإدارة الاستراتيجية</div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section">القوائم الرئيسية</div>
        {visible.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user-name">{user?.name}</div>
        <div className="sidebar-user-role">{roleLabel[user?.role]}</div>
        <button
          onClick={logout}
          style={{
            marginTop: 12, background: 'none', border: '1px solid rgba(255,255,255,.2)',
            color: 'rgba(255,255,255,.5)', padding: '6px 14px', borderRadius: 6,
            cursor: 'pointer', fontSize: 12, width: '100%'
          }}
        >
          تسجيل الخروج
        </button>
      </div>
    </aside>
  )
}
