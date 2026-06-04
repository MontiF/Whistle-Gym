import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import RutinaForm from '../components/RutinaForm'

const CATEGORIAS = ['Todos','Pecho','Espalda','Hombros','Bíceps','Tríceps','Piernas','Core','Cardio']

function calcRecords(sesiones) {
  const records = {}
  for (const s of sesiones)
    for (const ej of s.ejercicios ?? [])
      for (const serie of ej.series ?? []) {
        if (!serie.completada) continue
        const prev = records[ej.nombre]
        if (!prev || serie.pesoReal > prev.peso)
          records[ej.nombre] = { peso: serie.pesoReal, reps: serie.repsReal, fecha: s.fecha }
      }
  return records
}

/* ── Tab Ejercicios ── */
function TabEjercicios({ userId }) {
  const [ejercicios, setEjercicios] = useState([])
  const [records, setRecords]       = useState({})
  const [busqueda, setBusqueda]     = useState('')
  const [categoria, setCategoria]   = useState('Todos')
  const [loading, setLoading]       = useState(true)

  useEffect(() => {
    async function cargar() {
      const [{ data: predef }, { data: ses }] = await Promise.all([
        supabase.from('ejercicios_predefinidos').select('nombre, categoria').order('categoria').order('nombre'),
        supabase.from('sesiones').select('ejercicios, fecha').eq('user_id', userId),
      ])
      setEjercicios(predef ?? [])
      setRecords(calcRecords(ses ?? []))
      setLoading(false)
    }
    cargar()
  }, [])

  const filtrados = ejercicios.filter(e => {
    const matchCat  = categoria === 'Todos' || e.categoria === categoria
    const matchBusq = e.nombre.toLowerCase().includes(busqueda.toLowerCase())
    return matchCat && matchBusq
  })

  const grupos = filtrados.reduce((acc, e) => {
    acc[e.categoria] = acc[e.categoria] ?? []
    acc[e.categoria].push(e)
    return acc
  }, {})

  const mostrarLabel = Object.keys(grupos).length > 1

  if (loading) return <div className="center-msg"><div className="spinner" /></div>

  return (
    <div>
      <input
        className="field"
        placeholder="🔍  Buscar ejercicio…"
        value={busqueda}
        onChange={e => { setBusqueda(e.target.value); setCategoria('Todos') }}
        style={{ marginBottom: '0.75rem' }}
      />
      <div className="cat-chips-wrap" style={{ paddingBottom: '0.85rem' }}>
        {CATEGORIAS.map(cat => (
          <button key={cat} className={`cat-chip${categoria === cat ? ' active' : ''}`}
            onClick={() => { setCategoria(cat); setBusqueda('') }}>
            {cat}
          </button>
        ))}
      </div>
      {filtrados.length === 0
        ? <p className="s-empty">Sin resultados para "{busqueda}"</p>
        : <div className="ej-page-list">
            {Object.entries(grupos).map(([cat, items]) => (
              <div key={cat}>
                {mostrarLabel && <p className="ej-page-cat">{cat}</p>}
                {items.map(e => {
                  const r = records[e.nombre]
                  return (
                    <div key={e.nombre} className="ej-page-item">
                      <span className="ej-page-nombre">{e.nombre}</span>
                      {r
                        ? <div className="ej-page-record">
                            <span className="ej-record-val">🏆 {r.peso}kg × {r.reps}</span>
                            <span className="ej-record-fecha">{r.fecha}</span>
                          </div>
                        : <span className="ej-record-none">Sin registro</span>
                      }
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
      }
    </div>
  )
}

/* ── Tab Rutinas ── */
function TabRutinas({ userId }) {
  const navigate  = useNavigate()
  const [rutinas, setRutinas]             = useState([])
  const [loading, setLoading]             = useState(true)
  const [showForm, setShowForm]           = useState(false)
  const [editando, setEditando]           = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  useEffect(() => { fetchRutinas() }, [])

  async function fetchRutinas() {
    setLoading(true)
    const { data } = await supabase.from('rutinas').select('*').eq('user_id', userId)
      .order('created_at', { ascending: false })
    setRutinas(data ?? [])
    setLoading(false)
  }

  async function guardarRutina({ nombre, ejercicios }) {
    if (editando) {
      await supabase.from('rutinas').update({ nombre, ejercicios, updated_at: new Date().toISOString() }).eq('id', editando.id)
    } else {
      await supabase.from('rutinas').insert({ user_id: userId, nombre, ejercicios })
    }
    setShowForm(false); setEditando(null); fetchRutinas()
  }

  async function eliminarRutina(id) {
    await supabase.from('rutinas').delete().eq('id', id)
    setConfirmDelete(null); fetchRutinas()
  }

  if (loading) return <div className="center-msg"><div className="spinner" /></div>

  return (
    <div>
      <button className="btn btn-primary btn-full" style={{ marginBottom: '1rem' }}
        onClick={() => { setEditando(null); setShowForm(true) }}>
        + Nueva rutina
      </button>

      {rutinas.length === 0
        ? <div className="empty-state">
            <span className="empty-icon">📋</span>
            <p>Aún no tienes rutinas.</p>
          </div>
        : <div className="rutinas-grid">
            {rutinas.map(r => (
              <div key={r.id} className="rutina-card">
                <div className="rutina-card-body" onClick={() => navigate(`/entrenar/${r.id}`)}>
                  <h3 className="rutina-card-nombre">{r.nombre}</h3>
                  <p className="rutina-card-sub">{r.ejercicios?.length ?? 0} ejercicios</p>
                  <div className="ejercicios-pills" style={{ marginTop: '0.5rem' }}>
                    {r.ejercicios?.slice(0, 3).map((ej, i) => <span key={i} className="pill">{ej.nombre}</span>)}
                    {(r.ejercicios?.length ?? 0) > 3 && <span className="pill pill-more">+{r.ejercicios.length - 3}</span>}
                  </div>
                </div>
                <div className="rutina-card-footer">
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => navigate(`/entrenar/${r.id}`)}>▶ Empezar</button>
                  <button className="btn btn-ghost btn-sm" onClick={e => { e.stopPropagation(); setEditando(r); setShowForm(true) }}>✏️</button>
                  <button className="btn btn-ghost btn-sm danger" onClick={e => { e.stopPropagation(); setConfirmDelete(r) }}>🗑️</button>
                </div>
              </div>
            ))}
          </div>
      }

      {showForm && <RutinaForm inicial={editando} onGuardar={guardarRutina} onCancelar={() => { setShowForm(false); setEditando(null) }} />}

      {confirmDelete && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-header"><h2>Eliminar rutina</h2></div>
            <div className="modal-body">
              <p>¿Seguro que quieres eliminar <strong>{confirmDelete.nombre}</strong>?</p>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>Cancelar</button>
                <button className="btn btn-danger" onClick={() => eliminarRutina(confirmDelete.id)}>Eliminar</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Principal ── */
export default function Entrenar() {
  const { user } = useAuth()
  const [tab, setTab] = useState('rutinas')

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Entrenar</h1>
      </div>

      <div className="s-tabs" style={{ marginBottom: '1rem' }}>
        <button className={`s-tab${tab === 'rutinas' ? ' active' : ''}`} onClick={() => setTab('rutinas')}>Rutinas</button>
        <button className={`s-tab${tab === 'ejercicios' ? ' active' : ''}`} onClick={() => setTab('ejercicios')}>Ejercicios</button>
      </div>

      {tab === 'rutinas'    && <TabRutinas    userId={user.id} />}
      {tab === 'ejercicios' && <TabEjercicios userId={user.id} />}
    </div>
  )
}
