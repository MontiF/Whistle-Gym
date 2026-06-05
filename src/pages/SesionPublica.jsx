import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../contexts/ToastContext'
import AvatarComp from '../components/Avatar'

function formatDur(m) {
  if (!m) return null
  return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}`
}

export default function SesionPublica() {
  const { id }    = useParams()
  const navigate  = useNavigate()
  const toast     = useToast()

  const [sesion, setSesion]   = useState(null)
  const [perfil, setPerfil]   = useState(null)
  const [loading, setLoading] = useState(true)
  const [noFound, setNoFound] = useState(false)

  useEffect(() => {
    async function cargar() {
      const { data: s, error } = await supabase.from('sesiones').select('*').eq('id', id).single()
      if (error || !s) { setNoFound(true); setLoading(false); return }
      setSesion(s)
      const { data: p } = await supabase.from('profiles').select('id, username, avatar_url').eq('id', s.user_id).single()
      setPerfil(p)
      setLoading(false)
    }
    cargar()
  }, [id])

  function copiarEnlace() {
    navigator.clipboard.writeText(window.location.href)
    toast('Enlace copiado 🔗', 'ok')
  }

  if (loading) return <div className="splash"><div className="spinner" /></div>

  if (noFound) return (
    <div className="sp-wrap">
      <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>← Volver</button>
      <div className="empty-state" style={{ marginTop: '3rem' }}>
        <span className="empty-icon">🔍</span>
        <p>Sesión no encontrada o sin acceso</p>
      </div>
    </div>
  )

  const comp  = sesion.ejercicios?.flatMap(e => e.series?.filter(s => s.completada) ?? []) ?? []
  const vol   = comp.reduce((a, s) => a + (s.pesoReal ?? 0) * (s.repsReal ?? 0), 0)
  const dur   = formatDur(sesion.duracion_min)

  return (
    <div className="sp-wrap page">
      {/* Nav */}
      <div className="sp-nav">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>← Volver</button>
        <button className="btn btn-ghost btn-sm" onClick={copiarEnlace}>🔗 Compartir</button>
      </div>

      {/* Foto */}
      {sesion.foto_url && (
        <div className="sp-foto">
          <img src={sesion.foto_url} alt="sesión" />
        </div>
      )}

      {/* Cabecera */}
      <div className="sp-header">
        <h1 className="sp-title">{sesion.nombre}</h1>
        <p className="sp-fecha">{sesion.fecha}</p>
      </div>

      {/* Autor */}
      {perfil && (
        <Link to={`/usuario/${perfil.id}`} className="sp-autor">
          <AvatarComp username={perfil.username} avatarUrl={perfil.avatar_url} size={36} />
          <span className="sp-autor-name">@{perfil.username}</span>
          <span className="sp-autor-arrow">›</span>
        </Link>
      )}

      {/* Stats */}
      <div className="s-post-pills" style={{ marginBottom: '1rem' }}>
        {dur && <span className="s-pill">⏱ {dur}</span>}
        <span className="s-pill">💪 {sesion.ejercicios?.length ?? 0} ejercicios</span>
        <span className="s-pill">✓ {comp.length} series</span>
        {vol > 0 && <span className="s-pill accent">⚡ {vol >= 1000 ? `${(vol / 1000).toFixed(1)}t` : `${vol.toFixed(0)}kg`} vol.</span>}
      </div>

      {/* Ejercicios */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {sesion.ejercicios?.map((ej, i) => {
          const c   = ej.series?.filter(s => s.completada) ?? []
          const max = c.length ? Math.max(...c.map(s => s.pesoReal ?? 0)) : 0
          return (
            <div key={i} className="detalle-ej">
              <div className="detalle-ej-head">
                <span className="detalle-ej-nombre">{ej.nombre}</span>
                <span className="detalle-ej-resumen">{c.length} series · {max > 0 ? `max ${max} kg` : 'peso corp.'}</span>
              </div>
              {c.length > 0 && (
                <div className="detalle-series">
                  <div className="detalle-series-header"><span>#</span><span>Peso</span><span>Reps</span></div>
                  {c.map((s, j) => (
                    <div key={j} className="detalle-serie-row">
                      <span>{j + 1}</span>
                      <span>{s.pesoReal > 0 ? `${s.pesoReal} kg` : '—'}</span>
                      <span>{s.repsReal}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
