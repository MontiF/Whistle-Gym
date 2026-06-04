import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import AvatarComp from '../components/Avatar'

function timeAgo(d) {
  if (!d) return ''
  const diff = (Date.now() - new Date(d).getTime()) / 1000
  if (diff < 60)     return 'ahora'
  if (diff < 3600)   return `${Math.floor(diff/60)}m`
  if (diff < 86400)  return `${Math.floor(diff/3600)}h`
  if (diff < 604800) return `${Math.floor(diff/86400)}d`
  return new Date(d).toLocaleDateString('es-ES', { day:'numeric', month:'short' })
}
function formatDur(m) {
  if (!m) return null
  return m < 60 ? `${m}min` : `${Math.floor(m/60)}h${m%60>0?` ${m%60}min`:''}`
}

/* ── Sección comentarios ── */
function Comentarios({ sesion, userId, profiles, onProfileNeeded }) {
  const [comentarios, setComentarios] = useState([])
  const [texto, setTexto]             = useState('')
  const [loading, setLoading]         = useState(true)
  const [sending, setSending]         = useState(false)
  const esOwner = sesion.user_id === userId

  useEffect(() => {
    supabase.from('comentarios').select('*').eq('sesion_id', sesion.id)
      .order('created_at', { ascending: true })
      .then(async ({ data }) => {
        const cs = data ?? []
        // cargar perfiles desconocidos
        const ids = [...new Set(cs.map(c => c.user_id).filter(id => !profiles[id] && id !== userId))]
        if (ids.length) await onProfileNeeded(ids)
        setComentarios(cs)
        setLoading(false)
      })
  }, [sesion.id])

  async function enviar(e) {
    e.preventDefault()
    if (!texto.trim()) return
    setSending(true)
    const { data } = await supabase.from('comentarios')
      .insert({ sesion_id: sesion.id, user_id: userId, texto: texto.trim() })
      .select().single()
    if (data) setComentarios(c => [...c, data])
    setTexto('')
    setSending(false)
  }

  async function borrar(id) {
    await supabase.from('comentarios').delete().eq('id', id)
    setComentarios(c => c.filter(x => x.id !== id))
  }

  if (loading) return <div style={{ padding:'0.5rem 1rem' }}><div className="spinner-sm" /></div>

  return (
    <div className="comentarios-wrap">
      {comentarios.map(c => {
        const p = c.user_id === userId ? { username: 'Tú' } : (profiles[c.user_id] ?? { username: c.user_id.slice(0,8) })
        const puedeEliminar = c.user_id === userId || esOwner
        return (
          <div key={c.id} className="comentario-row">
            <span className="comentario-user">@{p.username}</span>
            <span className="comentario-texto">{c.texto}</span>
            {puedeEliminar && (
              <button className="comentario-del" onClick={() => borrar(c.id)}>✕</button>
            )}
          </div>
        )
      })}

      {sesion.allow_comments === false
        ? <p className="comentarios-off">Comentarios desactivados</p>
        : sesion.user_id !== userId && (
            <form onSubmit={enviar} className="comentario-form">
              <input
                className="comentario-input"
                placeholder="Añadir comentario…"
                value={texto}
                onChange={e => setTexto(e.target.value)}
                maxLength={300}
              />
              <button className="comentario-send" type="submit" disabled={sending || !texto.trim()}>
                {sending ? '…' : '↑'}
              </button>
            </form>
          )
      }
    </div>
  )
}

/* ── Post card ── */
function PostCard({ sesion, profile, esPropia, likedByMe, likesCount, userId, profiles, onLike, onToggleComentarios, onVerPerfil, onToggleAllowComments, onProfileNeeded }) {
  const [showComentarios, setShowComentarios] = useState(false)
  const [showDetail, setShowDetail]           = useState(false)
  const comp = sesion.ejercicios?.flatMap(e => e.series?.filter(s => s.completada) ?? []) ?? []
  const vol  = comp.reduce((a,s) => a + (s.pesoReal??0)*(s.repsReal??0), 0)
  const dur  = formatDur(sesion.duracion_min)
  const username = esPropia ? 'Tú' : (profile?.username ?? '…')
  const avatarUrl = esPropia ? null : profile?.avatar_url

  return (
    <article className="s-post" onClick={() => setShowDetail(true)} style={{ cursor:'pointer' }}>
      {/* Header */}
      <div className="s-post-head" onClick={e => { e.stopPropagation(); !esPropia && onVerPerfil(sesion.user_id) }}>
        <AvatarComp username={username} avatarUrl={avatarUrl} size={36} />
        <div className="s-post-head-info">
          <span className="s-post-user">{esPropia ? 'Tú' : `@${username}`}</span>
          <span className="s-post-time">{timeAgo(sesion.created_at ?? sesion.fecha)}</span>
        </div>
        {esPropia && (
          <button
            className={`btn-allow-comments${sesion.allow_comments === false ? ' off' : ''}`}
            title={sesion.allow_comments === false ? 'Comentarios desactivados' : 'Desactivar comentarios'}
            onClick={e => { e.stopPropagation(); onToggleAllowComments(sesion) }}
          >
            {sesion.allow_comments === false ? '🔇' : '💬'}
          </button>
        )}
      </div>

      {/* Foto */}
      {sesion.foto_url && (
        <div className="s-post-foto">
          <img src={sesion.foto_url} alt="entrenamiento" />
        </div>
      )}

      {/* Body */}
      <div className="s-post-body">
        <p className="s-post-rutina">{sesion.nombre}</p>
        <div className="s-post-pills">
          {dur && <span className="s-pill">⏱ {dur}</span>}
          <span className="s-pill">💪 {sesion.ejercicios?.length ?? 0} ej.</span>
          {comp.length > 0 && <span className="s-pill">✓ {comp.length}</span>}
          {vol > 0 && <span className="s-pill accent">⚡ {vol>=1000?`${(vol/1000).toFixed(1)}t`:`${vol.toFixed(0)}kg`}</span>}
        </div>
      </div>

      {/* Acciones */}
      <div className="post-actions" onClick={e => e.stopPropagation()}>
        <button className={`post-action-btn${likedByMe ? ' liked' : ''}`} onClick={() => onLike(sesion.id, likedByMe)}>
          ❤️ {likesCount > 0 ? likesCount : ''}
        </button>
        <button className="post-action-btn" onClick={() => setShowComentarios(v => !v)}>
          💬 {showComentarios ? 'Cerrar' : 'Comentar'}
        </button>
      </div>

      {/* Comentarios */}
      {showComentarios && (
        <div onClick={e => e.stopPropagation()}>
        <Comentarios
          sesion={sesion}
          userId={userId}
          profiles={profiles}
          onProfileNeeded={onProfileNeeded}
        />
        </div>
      )}

      {/* Modal detalle */}
      {showDetail && (
        <div className="modal-overlay" onClick={() => setShowDetail(false)}>
          <div className="modal" style={{ maxHeight:'85vh', overflowY:'auto' }} onClick={e => e.stopPropagation()}>
            {sesion.foto_url && (
              <div style={{ margin:'-1.25rem -1.25rem 1rem', overflow:'hidden', borderRadius:'var(--radius) var(--radius) 0 0' }}>
                <img src={sesion.foto_url} alt="sesión" style={{ width:'100%', aspectRatio:'16/9', objectFit:'cover', display:'block' }} />
              </div>
            )}
            <div className="modal-header">
              {!esPropia && <p style={{ fontSize:'0.75rem', color:'var(--accent)', marginBottom:'4px', fontWeight:700 }}>@{username}</p>}
              <h2>{sesion.nombre}</h2>
              <p style={{ fontSize:'0.78rem', color:'var(--text2)', marginTop:'2px' }}>{sesion.fecha}</p>
            </div>
            <div className="modal-body">
              <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'1rem' }}>
                {sesion.duracion_min > 0 && <span className="s-pill">⏱ {formatDur(sesion.duracion_min)}</span>}
                <span className="s-pill">💪 {sesion.ejercicios?.length ?? 0} ej.</span>
                <span className="s-pill">✓ {comp.length}</span>
                {vol > 0 && <span className="s-pill accent">⚡ {vol>=1000?`${(vol/1000).toFixed(1)}t`:`${vol.toFixed(0)}kg`}</span>}
              </div>
              {sesion.ejercicios?.map((ej, i) => {
                const c = ej.series?.filter(s => s.completada) ?? []
                const max = c.length ? Math.max(...c.map(s => s.pesoReal ?? 0)) : 0
                return (
                  <div key={i} className="detalle-ej">
                    <div className="detalle-ej-head">
                      <span className="detalle-ej-nombre">{ej.nombre}</span>
                      <span className="detalle-ej-resumen">{c.length} · {max > 0 ? `max ${max}kg` : 'peso corp.'}</span>
                    </div>
                    {c.length > 0 && (
                      <div className="detalle-series">
                        <div className="detalle-series-header"><span>#</span><span>Peso</span><span>Reps</span></div>
                        {c.map((s, j) => (
                          <div key={j} className="detalle-serie-row">
                            <span>{j+1}</span><span>{s.pesoReal>0?`${s.pesoReal}kg`:'—'}</span><span>{s.repsReal}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              <button className="btn btn-ghost btn-full" style={{ marginTop:'1rem' }} onClick={() => setShowDetail(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}

/* ── Principal ── */
export default function Inicio() {
  const { user }    = useAuth()
  const navigate    = useNavigate()
  const [feed, setFeed]         = useState([])
  const [profiles, setProfiles] = useState({})
  const [likes, setLikes]       = useState({})   // { sesionId: count }
  const [myLikes, setMyLikes]   = useState(new Set())
  const [loading, setLoading]   = useState(true)

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    const { data: follows } = await supabase.from('follows').select('following_id').eq('follower_id', user.id)
    const followIds = (follows ?? []).map(f => f.following_id)

    const [{ data: misSes }, { data: otrosSes }] = await Promise.all([
      supabase.from('sesiones').select('*').eq('user_id', user.id).order('fecha', { ascending: false }).limit(30),
      followIds.length
        ? supabase.from('sesiones').select('*').in('user_id', followIds).order('fecha', { ascending: false }).limit(30)
        : Promise.resolve({ data: [] }),
    ])

    const sesiones = [...(misSes ?? []), ...(otrosSes ?? [])]
      .sort((a,b) => new Date(b.created_at ?? b.fecha) - new Date(a.created_at ?? a.fecha))
      .slice(0, 50)

    setFeed(sesiones)

    // Perfiles de seguidos
    if (followIds.length) {
      const { data: profs } = await supabase.from('profiles').select('id, username, avatar_url').in('id', followIds)
      const m = {}; (profs ?? []).forEach(p => { m[p.id] = p }); setProfiles(m)
    }

    // Likes
    if (sesiones.length) {
      const ids = sesiones.map(s => s.id)
      const { data: allLikes } = await supabase.from('likes').select('sesion_id, user_id').in('sesion_id', ids)
      const counts = {}; const mine = new Set()
      ;(allLikes ?? []).forEach(l => {
        counts[l.sesion_id] = (counts[l.sesion_id] ?? 0) + 1
        if (l.user_id === user.id) mine.add(l.sesion_id)
      })
      setLikes(counts)
      setMyLikes(mine)
    }

    setLoading(false)
  }

  async function handleLike(sesionId, likedByMe) {
    if (likedByMe) {
      await supabase.from('likes').delete().eq('user_id', user.id).eq('sesion_id', sesionId)
      setMyLikes(s => { const n = new Set(s); n.delete(sesionId); return n })
      setLikes(l => ({ ...l, [sesionId]: Math.max(0, (l[sesionId] ?? 1) - 1) }))
    } else {
      await supabase.from('likes').insert({ user_id: user.id, sesion_id: sesionId })
      setMyLikes(s => new Set([...s, sesionId]))
      setLikes(l => ({ ...l, [sesionId]: (l[sesionId] ?? 0) + 1 }))
    }
  }

  async function handleToggleAllowComments(sesion) {
    const next = sesion.allow_comments === false ? true : false
    await supabase.from('sesiones').update({ allow_comments: next }).eq('id', sesion.id)
    setFeed(f => f.map(s => s.id === sesion.id ? { ...s, allow_comments: next } : s))
  }

  async function loadProfiles(ids) {
    const { data } = await supabase.from('profiles').select('id, username, avatar_url').in('id', ids)
    setProfiles(p => {
      const m = { ...p }; (data ?? []).forEach(x => { m[x.id] = x }); return m
    })
  }

  if (loading) return <div className="center-msg" style={{ paddingTop:'4rem' }}><div className="spinner" /></div>

  return (
    <div className="page">
      <div className="page-header"><h1 className="page-title">Inicio</h1></div>

      {feed.length === 0 ? (
        <div className="s-empty-feed">
          <p className="s-empty-icon">🏋️</p>
          <p>Aquí verás tus entrenamientos y los de la gente que sigues.</p>
          <p style={{ fontSize:'0.8rem', color:'var(--text3)', marginTop:'0.5rem' }}>
            Busca amigos desde Perfil → Conexiones
          </p>
        </div>
      ) : (
        feed.map(s => (
          <PostCard
            key={s.id}
            sesion={s}
            profile={profiles[s.user_id]}
            esPropia={s.user_id === user.id}
            likedByMe={myLikes.has(s.id)}
            likesCount={likes[s.id] ?? 0}
            userId={user.id}
            profiles={profiles}
            onLike={handleLike}
            onToggleAllowComments={handleToggleAllowComments}
            onVerPerfil={id => navigate(`/usuario/${id}`)}
            onProfileNeeded={loadProfiles}
          />
        ))
      )}
    </div>
  )
}
