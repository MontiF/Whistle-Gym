import { useEffect, useState } from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

const STORAGE_KEY = 'wg_last_follow_check'

export default function Layout() {
  const { user }   = useAuth()
  const location   = useLocation()
  const [newFollowers, setNewFollowers] = useState(0)

  // Comprobar nuevos seguidores al cargar y cada vez que cambie la ruta
  useEffect(() => {
    async function checkFollowers() {
      const lastCheck = localStorage.getItem(STORAGE_KEY) ?? '1970-01-01'
      const { count } = await supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', user.id)
        .gt('created_at', lastCheck)
      setNewFollowers(count ?? 0)
    }
    checkFollowers()
  }, [location.pathname])

  // Al entrar en /perfil marcar como visto
  useEffect(() => {
    if (location.pathname === '/perfil') {
      localStorage.setItem(STORAGE_KEY, new Date().toISOString())
      setNewFollowers(0)
    }
  }, [location.pathname])

  const navItems = [
    { to: '/inicio',   label: 'Inicio',   icon: '🏠',  badge: 0 },
    { to: '/entrenar', label: 'Entrenar', icon: '🏋️', badge: 0 },
    { to: '/perfil',   label: 'Perfil',   icon: '👤',  badge: newFollowers },
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="topbar-logo">💪 Whistle Gym</span>
      </header>

      <main className="page-content">
        <Outlet />
      </main>

      <nav className="bottom-nav">
        {navItems.map(({ to, label, icon, badge }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon-wrap">
              <span className="nav-icon">{icon}</span>
              {badge > 0 && <span className="nav-badge">{badge > 9 ? '9+' : badge}</span>}
            </span>
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
