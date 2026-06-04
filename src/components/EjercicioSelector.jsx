import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const CATEGORIAS = ['Todos', 'Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Piernas', 'Core', 'Cardio']

export default function EjercicioSelector({ onSeleccionar, onCerrar }) {
  const [ejercicios, setEjercicios] = useState([])
  const [busqueda, setBusqueda]     = useState('')
  const [categoria, setCategoria]   = useState('Todos')
  const [loading, setLoading]       = useState(true)

  useEffect(() => {
    supabase
      .from('ejercicios_predefinidos')
      .select('nombre, categoria')
      .order('categoria')
      .order('nombre')
      .then(({ data }) => { setEjercicios(data ?? []); setLoading(false) })
  }, [])

  const filtrados = ejercicios.filter(e => {
    const matchCat = categoria === 'Todos' || e.categoria === categoria
    const matchBusq = e.nombre.toLowerCase().includes(busqueda.toLowerCase())
    return matchCat && matchBusq
  })

  const grupos = filtrados.reduce((acc, e) => {
    acc[e.categoria] = acc[e.categoria] ?? []
    acc[e.categoria].push(e)
    return acc
  }, {})

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onCerrar()}>
      <div className="modal">
        <div className="modal-header">
          <h2>Añadir ejercicio</h2>
          <button className="btn-ghost" onClick={onCerrar}>✕</button>
        </div>

        <div className="ej-search-wrap">
          <input
            className="field"
            placeholder="🔍  Buscar…"
            value={busqueda}
            onChange={e => { setBusqueda(e.target.value); setCategoria('Todos') }}
            autoFocus
          />
        </div>

        <div className="cat-chips-wrap">
          {CATEGORIAS.map(cat => (
            <button
              key={cat}
              className={`cat-chip${categoria === cat ? ' active' : ''}`}
              onClick={() => { setCategoria(cat); setBusqueda('') }}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="ej-selector-list">
          {loading && <div className="center-msg" style={{ height: 120 }}><div className="spinner" /></div>}

          {!loading && filtrados.length === 0 && (
            <p className="ej-selector-empty">Sin resultados</p>
          )}

          {Object.entries(grupos).map(([cat, items]) => (
            <div key={cat} className="ej-grupo">
              {Object.keys(grupos).length > 1 && <p className="ej-grupo-label">{cat}</p>}
              {items.map(e => (
                <button key={e.nombre} className="ej-item" onClick={() => onSeleccionar(e.nombre)}>
                  {e.nombre}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
