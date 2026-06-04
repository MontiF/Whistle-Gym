import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

export default function Auth() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)

    const fn = mode === 'login' ? signIn : signUp
    const { error: err, data } = await fn(email, password)

    setLoading(false)

    if (err) {
      setError(err.message)
    } else if (mode === 'register' && !data?.session) {
      setMessage('Revisa tu email para confirmar el registro.')
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-logo">💪</div>
        <h1 className="auth-title">Whistle Gym</h1>
        <p className="auth-subtitle">Tu diario de entrenamiento</p>

        <div className="tab-group">
          <button
            className={`tab${mode === 'login' ? ' active' : ''}`}
            onClick={() => { setMode('login'); setError(''); setMessage('') }}
          >Entrar</button>
          <button
            className={`tab${mode === 'register' ? ' active' : ''}`}
            onClick={() => { setMode('register'); setError(''); setMessage('') }}
          >Registrarse</button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field-label">Email</label>
          <input
            className="field"
            type="email"
            placeholder="tu@email.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoComplete="email"
          />

          <label className="field-label">Contraseña</label>
          <input
            className="field"
            type="password"
            placeholder="Mínimo 6 caracteres"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />

          {error && <p className="msg-error">{error}</p>}
          {message && <p className="msg-ok">{message}</p>}

          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            {loading ? 'Cargando…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>
      </div>
    </div>
  )
}
