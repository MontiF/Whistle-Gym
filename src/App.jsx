import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ToastProvider } from './contexts/ToastContext'
import { SettingsProvider } from './contexts/SettingsContext'
import Layout from './components/Layout'
import Auth from './pages/Auth'
import Inicio from './pages/Inicio'
import Entrenar from './pages/Entrenar'
import SesionActiva from './pages/SesionActiva'
import SesionPublica from './pages/SesionPublica'
import Perfil from './pages/Perfil'
import PerfilPublico from './pages/PerfilPublico'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="splash"><div className="spinner" /></div>
  return user ? children : <Navigate to="/auth" replace />
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="splash"><div className="spinner" /></div>
  return user ? <Navigate to="/inicio" replace /> : children
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<PublicRoute><Auth /></PublicRoute>} />
              <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
                <Route index element={<Navigate to="/inicio" replace />} />
                <Route path="/inicio"   element={<Inicio />} />
                <Route path="/entrenar" element={<Entrenar />} />
                <Route path="/perfil"   element={<Perfil />} />
                <Route path="/usuario/:userId" element={<PerfilPublico />} />
                <Route path="/sesion/:id" element={<SesionPublica />} />
              </Route>
              <Route path="/entrenar/:rutinaId" element={<ProtectedRoute><SesionActiva /></ProtectedRoute>} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </SettingsProvider>
    </AuthProvider>
  )
}
