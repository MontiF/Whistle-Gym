import { useEffect, useState } from 'react'
import AvatarComp from '../components/Avatar'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

function formatTime(mins) {
  if (!mins) return '0min'
  if (mins < 60) return `${mins}min`
  return `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? mins % 60 + 'min' : ''}`
}

function timeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000
  if (diff < 3600)   return `hace ${Math.floor(diff / 60)}m`
  if (diff < 86400)  return `hace ${Math.floor(diff / 3600)}h`
  return `hace ${Math.floor(diff / 86400)}d`
}

/* ── Detalle de sesión (modal) ── */
function SesionDetalle({ sesion, onCerrar }) {
  const comp   = sesion.ejercicios?.flatMap(e => e.series?.filter(s => s.completada) ?? []) ?? []
  const vol    = comp.reduce((a, s) => a + (s.pesoReal ?? 0) * (s.repsReal ?? 0), 0)

  return (
    <div className="modal-overlay" onClick={onCerrar}>
      <div className="modal" style={{ maxHeight: '85vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>

        {/* Foto si existe */}
        {sesion.foto_url && (
          <div style={{ margin: '-1.25rem -1.25rem 1rem', overflow: 'hidden', borderRadius: 'var(--radius) var(--radius) 0 0' }}>
            <img src={sesion.foto_url} alt="sesión" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', display: 'block' }} />
          </div>
        )}

        <div className="modal-header" style={{ paddingTop: sesion.foto_url ? 0 : undefined }}>
          <h2>{sesion.nombre}</h2>
          <p style={{ fontSize: '0.78rem', color: 'var(--text2)', marginTop: '2px' }}>
            {sesion.fecha} · {timeAgo(sesion.created_at ?? sesion.fecha)}
          </p>
        </div>

        <div className="modal-body">
          {/* Stats resumen */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <span className="s-pill">⏱ {formatTime(sesion.duracion_min)}</span>
            <span className="s-pill">💪 {sesion.ejercicios?.length ?? 0} ej.</span>
            <span className="s-pill">✓ {comp.length} series</span>
            {vol > 0 && <span className="s-pill accent">⚡ {vol >= 1000 ? `${(vol/1000).toFixed(1)}t` : `${vol.toFixed(0)}kg`}</span>}
          </div>

          {/* Ejercicios */}
          {sesion.ejercicios?.map((ej, i) => {
            const c   = ej.series?.filter(s => s.completada) ?? []
            const max = c.length ? Math.max(...c.map(s => s.pesoReal ?? 0)) : 0
            return (
              <div key={i} className="detalle-ej">
                <div className="detalle-ej-head">
                  <span className="detalle-ej-nombre">{ej.nombre}</span>
                  <span className="detalle-ej-resumen">{c.length} series · {max > 0 ? `max ${max}kg` : 'peso corp.'}</span>
                </div>
                {c.length > 0 && (
                  <div className="detalle-series">
                    <div className="detalle-series-header">
                      <span>#</span><span>Peso</span><span>Reps</span>
                    </div>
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

          <button className="btn btn-ghost btn-full" style={{ marginTop: '1rem' }} onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Principal ── */
export default function PerfilPublico() {
  const { userId } = useParams()
  const { user }   = useAuth()
  const navigate   = useNavigate()

  const [profile, setProfile]     = useState(null)
  const [sesiones, setSesiones]   = useState([])
  const [pesos, setPesos]         = useState([])
  const [siguiendo, setSiguiendo] = useState(false)
  const [stats, setStats]         = useState({})
  const [loading, setLoading]     = useState(true)
  const [sesionAbierta, setSesionAbierta] = useState(null)

  async function cargar() {
    setLoading(true)
    const [{ data: prof }, { data: seis }, { data: peso }, { data: follow }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase.from('sesiones').select('*').eq('user_id', userId).order('fecha', { ascending: false }).limit(20),
      supabase.from('peso_corporal').select('peso, fecha, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
      supabase.from('follows').select('follower_id').eq('follower_id', user.id).eq('following_id', userId).maybeSingle(),
    ])
    setProfile(prof)
    setSesiones(seis ?? [])
    setPesos(peso ?? [])
    setSiguiendo(!!follow)

    const totalSeries = (seis ?? []).reduce((a, s) => a + (s.ejercicios?.flatMap(e => e.series?.filter(x => x.completada) ?? []).length ?? 0), 0)
    const totalVol    = (seis ?? []).reduce((a, s) => a + (s.ejercicios?.reduce((b, e) => b + (e.series?.filter(x => x.completada).reduce((c, x) => c + (x.pesoReal ?? 0) * (x.repsReal ?? 0), 0) ?? 0), 0) ?? 0), 0)
    const totalMin    = (seis ?? []).reduce((a, s) => a + (s.duracion_min ?? 0), 0)
    setStats({ sesiones: seis?.length ?? 0, series: totalSeries, volumen: totalVol, tiempo: totalMin })
    setLoading(false)
  }

  useEffect(() => { cargar() }, [userId])

  async function toggleFollow() {
    if (siguiendo) {
      await supabase.from('follows').delete().eq('follower_id', user.id).eq('following_id', userId)
      setSiguiendo(false)
    } else {
      await supabase.from('follows').insert({ follower_id: user.id, following_id: userId })
      setSiguiendo(true)
    }
  }

  if (loading) return <div className="center-msg"><div className="spinner" /></div>
  if (!profile) return <div className="center-msg"><p>Usuario no encontrado</p></div>

  const pesoActual = pesos[0]?.peso

  return (
    <div className="page">
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: '1rem' }} onClick={() => navigate(-1)}>
        ← Volver
      </button>

      {/* Cabecera */}
      <div className="pp-header">
        <AvatarComp username={profile.username} avatarUrl={profile.avatar_url} size={56} />
        <div className="pp-info">
          <h2 className="pp-username">@{profile.username}</h2>
          {profile.bio && <p className="pp-bio">{profile.bio}</p>}
          {pesoActual != null && <p className="pp-peso">🧍 {pesoActual} kg</p>}
        </div>
        {userId !== user.id && (
          <button className={`btn-follow${siguiendo ? ' following' : ''}`} onClick={toggleFollow}>
            {siguiendo ? 'Siguiendo' : 'Seguir'}
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="pp-stats">
        {[
          { val: stats.sesiones, label: 'Sesiones' },
          { val: stats.series,   label: 'Series' },
          { val: stats.volumen > 1000 ? `${(stats.volumen/1000).toFixed(1)}t` : `${(stats.volumen??0).toFixed(0)}kg`, label: 'Volumen' },
          { val: formatTime(stats.tiempo), label: 'Tiempo' },
        ].map(({ val, label }) => (
          <div key={label} className="pp-stat">
            <span className="pp-stat-val">{val}</span>
            <span className="pp-stat-label">{label}</span>
          </div>
        ))}
      </div>

      {/* Sesiones recientes */}
      <h3 className="section-title" style={{ marginTop: '1.25rem' }}>Sesiones recientes</h3>

      {sesiones.length === 0
        ? <p className="s-empty">Sin sesiones registradas</p>
        : sesiones.map(s => {
            const comp = s.ejercicios?.flatMap(e => e.series?.filter(x => x.completada) ?? []) ?? []
            const vol  = comp.reduce((a, x) => a + (x.pesoReal ?? 0) * (x.repsReal ?? 0), 0)
            const dur  = s.duracion_min < 60 ? `${s.duracion_min}min` : `${Math.floor(s.duracion_min/60)}h`
            return (
              <article key={s.id} className="s-post" onClick={() => setSesionAbierta(s)} style={{ cursor:'pointer' }}>
                {s.foto_url && (
                  <div className="s-post-foto"><img src={s.foto_url} alt="sesión" /></div>
                )}
                <div className="s-post-body">
                  <p className="s-post-rutina">{s.nombre}</p>
                  <div className="s-post-pills">
                    {s.duracion_min > 0 && <span className="s-pill">⏱ {dur}</span>}
                    <span className="s-pill">💪 {s.ejercicios?.length ?? 0} ej.</span>
                    {comp.length > 0 && <span className="s-pill">✓ {comp.length}</span>}
                    {vol > 0 && <span className="s-pill accent">⚡ {vol >= 1000 ? `${(vol/1000).toFixed(1)}t` : `${vol.toFixed(0)}kg`}</span>}
                  </div>
                  <p style={{ margin:'0.35rem 0 0', fontSize:'0.7rem', color:'var(--text3)' }}>{timeAgo(s.created_at ?? s.fecha)}</p>
                </div>
              </article>
            )
          })
      }

      {sesionAbierta && <SesionDetalle sesion={sesionAbierta} onCerrar={() => setSesionAbierta(null)} />}
    </div>
  )
}
