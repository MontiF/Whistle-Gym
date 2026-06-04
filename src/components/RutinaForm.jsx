import { useState } from 'react'
import EjercicioSelector from './EjercicioSelector'

const emptyEjercicio = () => ({ nombre: '', series: 3, reps: 10, peso: 0, descanso: 90 })

export default function RutinaForm({ inicial, onGuardar, onCancelar }) {
  const [nombre, setNombre]       = useState(inicial?.nombre ?? '')
  const [ejercicios, setEjercicios] = useState(
    inicial?.ejercicios?.length ? inicial.ejercicios : [emptyEjercicio()]
  )
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')
  const [selectorIdx, setSelectorIdx] = useState(null) // índice del ejercicio que está eligiendo

  function updateEj(i, field, value) {
    setEjercicios(prev => prev.map((ej, idx) =>
      idx === i ? { ...ej, [field]: value } : ej
    ))
  }

  function addEjercicio() {
    setEjercicios(prev => [...prev, emptyEjercicio()])
    // Abre el selector directamente para el nuevo ejercicio
    setSelectorIdx(ejercicios.length)
  }

  function removeEjercicio(i) {
    setEjercicios(prev => prev.filter((_, idx) => idx !== i))
  }

  function seleccionarNombre(nombre) {
    updateEj(selectorIdx, 'nombre', nombre)
    setSelectorIdx(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!nombre.trim()) return setError('Ponle un nombre a la rutina.')
    if (ejercicios.some(ej => !ej.nombre.trim())) return setError('Todos los ejercicios necesitan nombre.')
    setError('')
    setSaving(true)
    await onGuardar({ nombre: nombre.trim(), ejercicios })
    setSaving(false)
  }

  return (
    <>
      <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onCancelar()}>
        <div className="modal">
          <div className="modal-header">
            <h2>{inicial ? 'Editar rutina' : 'Nueva rutina'}</h2>
            <button className="btn-ghost" onClick={onCancelar}>✕</button>
          </div>

          <form onSubmit={handleSubmit} className="modal-body">
            <label className="field-label">Nombre de la rutina</label>
            <input
              className="field"
              placeholder="Ej. Empuje A"
              value={nombre}
              onChange={e => setNombre(e.target.value)}
              required
            />

            <div className="section-header">
              <span className="field-label" style={{ marginBottom: 0 }}>Ejercicios</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={addEjercicio}>
                + Añadir
              </button>
            </div>

            <div className="ejercicios-list">
              {ejercicios.map((ej, i) => (
                <div key={i} className="ej-card">
                  {/* Selector de nombre */}
                  <div className="ej-row">
                    <button
                      type="button"
                      className={`ej-nombre-btn${ej.nombre ? '' : ' placeholder'}`}
                      onClick={() => setSelectorIdx(i)}
                    >
                      {ej.nombre || 'Toca para elegir ejercicio…'}
                    </button>
                    {ejercicios.length > 1 && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm danger"
                        onClick={() => removeEjercicio(i)}
                      >✕</button>
                    )}
                  </div>

                  {/* Parámetros */}
                  <div className="ej-params">
                    <div className="param-group">
                      <label>Series</label>
                      <input
                        type="number" min="1" max="20" className="field field-sm"
                        value={ej.series}
                        onChange={e => updateEj(i, 'series', Number(e.target.value))}
                      />
                    </div>
                    <div className="param-group">
                      <label>Reps</label>
                      <input
                        type="number" min="1" max="100" className="field field-sm"
                        value={ej.reps}
                        onChange={e => updateEj(i, 'reps', Number(e.target.value))}
                      />
                    </div>
                    <div className="param-group">
                      <label>Peso kg</label>
                      <input
                        type="number" min="0" step="0.5" className="field field-sm"
                        value={ej.peso}
                        onChange={e => updateEj(i, 'peso', Number(e.target.value))}
                      />
                    </div>
                    <div className="param-group">
                      <label>Descanso s</label>
                      <input
                        type="number" min="10" max="600" step="5" className="field field-sm"
                        value={ej.descanso ?? 90}
                        onChange={e => updateEj(i, 'descanso', Number(e.target.value))}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {error && <p className="msg-error">{error}</p>}

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onCancelar}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {selectorIdx !== null && (
        <EjercicioSelector
          onSeleccionar={seleccionarNombre}
          onCerrar={() => setSelectorIdx(null)}
        />
      )}
    </>
  )
}
