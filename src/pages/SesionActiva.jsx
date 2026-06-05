import { useEffect, useRef, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { useSettings } from '../contexts/SettingsContext'
import EjercicioSelector from '../components/EjercicioSelector'

/* ── helpers ────────────────────────────────────────── */
function buildSesionEjercicios(ejercicios, anterior) {
  return ejercicios.map(ej => {
    const ejAnterior = anterior?.find(a => a.nombre === ej.nombre)
    return {
      nombre:   ej.nombre,
      descanso: ej.descanso ?? 90,
      series:   Array.from({ length: ej.series }, (_, i) => {
        const sa = ejAnterior?.series?.[i]
        return { repsReal: sa?.repsReal ?? ej.reps, pesoReal: sa?.pesoReal ?? ej.peso, prevReps: sa?.repsReal ?? null, prevPeso: sa?.pesoReal ?? null, completada: false }
      }),
    }
  })
}

function calcRecords(sesiones) {
  const records = {}
  for (const sesion of sesiones)
    for (const ej of sesion.ejercicios ?? [])
      for (const s of ej.series ?? []) {
        if (!s.completada) continue
        const vol = (s.pesoReal ?? 0) * (s.repsReal ?? 0)
        const prev = records[ej.nombre]
        if (!prev || s.pesoReal > prev.peso || vol > prev.volumen)
          records[ej.nombre] = { peso: Math.max(s.pesoReal ?? 0, prev?.peso ?? 0), volumen: Math.max(vol, prev?.volumen ?? 0) }
      }
  return records
}

function formatTime(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0')
  const s = (secs % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

/* ── Swipe-to-delete serie ──────────────────────────── */
function SwipeSerie({ serie, serieIdx, ejIdx, onUpdate, onToggle, onDelete }) {
  const [offsetX, setOffsetX] = useState(0)
  const [swiping, setSwiping] = useState(false)
  const startX = useRef(null)
  const THRESHOLD = 70

  function onTouchStart(e) {
    startX.current = e.touches[0].clientX
    setSwiping(true)
  }
  function onTouchMove(e) {
    if (startX.current === null) return
    const dx = e.touches[0].clientX - startX.current
    if (dx < 0) setOffsetX(Math.max(dx, -THRESHOLD - 10))
  }
  function onTouchEnd() {
    setSwiping(false)
    if (offsetX < -THRESHOLD) { onDelete(); setOffsetX(0) }
    else setOffsetX(0)
    startX.current = null
  }

  return (
    <div className="swipe-wrap">
      <div className="swipe-delete-bg">🗑</div>
      <div
        className={`serie-row${serie.completada ? ' done' : ''}`}
        style={{ transform: `translateX(${offsetX}px)`, transition: swiping ? 'none' : 'transform 0.25s ease', background: 'var(--bg2)', position: 'relative', zIndex: 1 }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <span className="serie-num">{serieIdx + 1}</span>
        <span className="serie-prev">
          {serie.prevPeso != null ? <>{serie.prevPeso}×{serie.prevReps}</> : <span className="serie-prev-empty">—</span>}
        </span>
        <input type="number" min="0" step="0.5" className="field field-sm"
          value={serie.pesoReal} onChange={e => onUpdate('pesoReal', e.target.value)} disabled={serie.completada} />
        <input type="number" min="0" className="field field-sm"
          value={serie.repsReal} onChange={e => onUpdate('repsReal', e.target.value)} disabled={serie.completada} />
        <button className={`check-btn${serie.completada ? ' checked' : ''}`} onClick={onToggle}>
          {serie.completada ? '✓' : '○'}
        </button>
      </div>
    </div>
  )
}

/* ── PR Alert ───────────────────────────────────────── */
const PR_CONFIG = {
  primer:  { emoji: '⭐', label: '¡Primer registro!',     color: '#a78bfa' },
  peso:    { emoji: '🏆', label: '¡Récord de peso!',      color: '#fbbf24' },
  volumen: { emoji: '🔥', label: '¡Récord de volumen!',   color: '#ec4899' },
}
function PRAlert({ alerta, onClose }) {
  const cfg = PR_CONFIG[alerta.tipo]
  return (
    <div className="pr-overlay" onClick={onClose}>
      <div className="pr-card">
        <div className="pr-emoji">{cfg.emoji}</div>
        <p className="pr-label" style={{ color: cfg.color }}>{cfg.label}</p>
        <p className="pr-ejercicio">{alerta.nombre}</p>
        <p className="pr-valor" style={{ color: cfg.color }}>{alerta.valor}</p>
        <p className="pr-hint">Toca para continuar</p>
      </div>
    </div>
  )
}

/* ── Rest timer bar (flotante, no bloquea la pantalla) ── */
function RestTimerBar({ segundos, total, onSkip, onAdjust }) {
  const pct   = Math.max(0, segundos / total)
  const color = segundos <= 10 ? '#f87171' : segundos <= 30 ? '#fbbf24' : '#34d399'
  return (
    <div className="rest-bar">
      <div className="rest-bar-track">
        <div className="rest-bar-fill" style={{ width: `${pct * 100}%`, background: color }} />
      </div>
      <div className="rest-bar-content">
        <span className="rest-bar-label">Descanso</span>
        <span className="rest-bar-time" style={{ color }}>{formatTime(segundos)}</span>
        <div className="rest-bar-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => onAdjust(-15)}>−15s</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onAdjust(+15)}>+15s</button>
          <button className="btn btn-primary btn-sm" onClick={onSkip}>Saltar →</button>
        </div>
      </div>
    </div>
  )
}

/* ── Componente principal ───────────────────────────── */
export default function SesionActiva() {
  const { rutinaId } = useParams()
  const { user }     = useAuth()
  const navigate     = useNavigate()
  const toast        = useToast()
  const { descansoDefault } = useSettings()

  const [rutina, setRutina]                         = useState(null)
  const [rutinaOriginal, setRutinaOriginal]         = useState(null)
  const [ejercicios, setEjercicios]                 = useState([])
  const [records, setRecords]                       = useState({})
  const [pesoCorporal, setPesoCorporal]             = useState(null)
  const [elapsed, setElapsed]                       = useState(0)
  const [loading, setLoading]                       = useState(true)
  const [saving, setSaving]                         = useState(false)
  const [confirmExit, setConfirmExit]               = useState(false)
  const [showGuardarModal, setShowGuardarModal]     = useState(false)
  const [showFotoModal, setShowFotoModal]           = useState(false)
  const [sesionGuardadaId, setSesionGuardadaId]     = useState(null)
  const [fotoPreview, setFotoPreview]               = useState(null)
  const [fotoFile, setFotoFile]                     = useState(null)
  const [uploadingFoto, setUploadingFoto]           = useState(false)
  const fotoInputRef = useRef(null)
  const [showSelectorEj, setShowSelectorEj]         = useState(false)
  const [sesionAnteriorFecha, setSesionAnteriorFecha] = useState(null)
  const [prAlert, setPrAlert]                       = useState(null)
  const prTimerRef = useRef(null)

  // Rest
  const [restActivo, setRestActivo] = useState(false)
  const [restSegs, setRestSegs]     = useState(90)
  const [restTotal, setRestTotal]   = useState(90)
  const restRef  = useRef(null)
  const timerRef = useRef(null)

  // Drag reorder
  const [dragFromIdx, setDragFromIdx]   = useState(-1)
  const [dragTargetIdx, setDragTargetIdx] = useState(-1)
  const cardRefs   = useRef([])
  const dragActive = useRef(false)

  const iniciarDescanso = useCallback((segs) => {
    clearInterval(restRef.current)
    setRestTotal(segs); setRestSegs(segs); setRestActivo(true)
  }, [])
  const pararDescanso = useCallback(() => { clearInterval(restRef.current); setRestActivo(false) }, [])

  useEffect(() => {
    if (!restActivo) return
    restRef.current = setInterval(() => {
      setRestSegs(s => { if (s <= 1) { clearInterval(restRef.current); setRestActivo(false); return 0 } return s - 1 })
    }, 1000)
    return () => clearInterval(restRef.current)
  }, [restActivo])

  function ajustarDescanso(delta) {
    setRestSegs(s => Math.max(5, Math.min(600, s + delta)))
    setRestTotal(t => Math.max(5, Math.min(600, t + delta)))
  }

  useEffect(() => {
    async function cargar() {
      const [{ data: rutinaData }, { data: sesiones }, { data: pesoData }] = await Promise.all([
        supabase.from('rutinas').select('*').eq('id', rutinaId).single(),
        supabase.from('sesiones').select('ejercicios, fecha').eq('rutina_id', rutinaId).order('fecha', { ascending: false }),
        supabase.from('peso_corporal').select('peso').order('created_at', { ascending: false }).limit(1),
      ])
      if (!rutinaData) return navigate('/entrenar')
      const ultima = sesiones?.[0]
      setSesionAnteriorFecha(ultima?.fecha ?? null)
      setRecords(calcRecords(sesiones ?? []))
      setPesoCorporal(pesoData?.[0]?.peso ?? null)
      setRutina(rutinaData)
      setRutinaOriginal(rutinaData)
      setEjercicios(buildSesionEjercicios(rutinaData.ejercicios ?? [], ultima?.ejercicios ?? []))
      setLoading(false)
    }
    cargar()
    timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => { clearInterval(timerRef.current); clearInterval(restRef.current) }
  }, [rutinaId])

  /* ── Drag reorder (pointer events) ── */
  function onHandlePointerDown(e, idx) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragActive.current = true
    setDragFromIdx(idx)
    setDragTargetIdx(idx)
  }

  function onHandlePointerMove(e, idx) {
    if (!dragActive.current) return
    const y = e.clientY
    let target = dragFromIdx
    cardRefs.current.forEach((ref, i) => {
      if (!ref) return
      const rect = ref.getBoundingClientRect()
      if (y >= rect.top && y <= rect.bottom) target = i
    })
    setDragTargetIdx(target)
  }

  function onHandlePointerUp() {
    if (!dragActive.current) return
    dragActive.current = false
    if (dragFromIdx !== dragTargetIdx && dragFromIdx >= 0 && dragTargetIdx >= 0) {
      setEjercicios(prev => {
        const arr = [...prev]
        const [item] = arr.splice(dragFromIdx, 1)
        arr.splice(dragTargetIdx, 0, item)
        return arr
      })
    }
    setDragFromIdx(-1)
    setDragTargetIdx(-1)
  }

  /* ── Edición ── */
  function updateSerie(ejIdx, serieIdx, field, value) {
    setEjercicios(prev => prev.map((ej, i) =>
      i !== ejIdx ? ej : { ...ej, series: ej.series.map((s, j) => j !== serieIdx ? s : { ...s, [field]: Number(value) }) }
    ))
  }

  function addSerie(ejIdx) {
    setEjercicios(prev => prev.map((ej, i) => {
      if (i !== ejIdx) return ej
      const ultima = ej.series[ej.series.length - 1]
      return { ...ej, series: [...ej.series, { repsReal: ultima?.repsReal ?? 10, pesoReal: ultima?.pesoReal ?? 0, prevReps: null, prevPeso: null, completada: false }] }
    }))
  }

  function removeSerie(ejIdx, serieIdx) {
    setEjercicios(prev => {
      const next = prev.map((ej, i) =>
        i !== ejIdx ? ej : { ...ej, series: ej.series.filter((_, j) => j !== serieIdx) }
      )
      return next.filter(ej => ej.series.length > 0)
    })
  }

  function addEjercicio(nombre) {
    setEjercicios(prev => [...prev, { nombre, descanso: descansoDefault, series: [{ repsReal: 10, pesoReal: 0, prevReps: null, prevPeso: null, completada: false }] }])
    setShowSelectorEj(false)
  }

  function removeEjercicio(ejIdx) {
    setEjercicios(prev => prev.filter((_, i) => i !== ejIdx))
  }

  function dispararPR(nombre, tipo, valor) {
    clearTimeout(prTimerRef.current)
    setPrAlert({ nombre, tipo, valor })
    prTimerRef.current = setTimeout(() => setPrAlert(null), 4000)
  }

  function toggleCompletada(ejIdx, serieIdx) {
    setEjercicios(prev => {
      const next = prev.map((ej, i) =>
        i !== ejIdx ? ej : { ...ej, series: ej.series.map((s, j) => j !== serieIdx ? s : { ...s, completada: !s.completada }) }
      )
      const serie = next[ejIdx].series[serieIdx]
      const nombre = next[ejIdx].nombre
      if (serie.completada) {
        iniciarDescanso(next[ejIdx].descanso)
        const prev = records[nombre]
        const vol  = (serie.pesoReal ?? 0) * (serie.repsReal ?? 0)
        if (!prev) dispararPR(nombre, 'primer', `${serie.pesoReal} kg × ${serie.repsReal}`)
        else if (serie.pesoReal > prev.peso) {
          dispararPR(nombre, 'peso', `${serie.pesoReal} kg`)
          setRecords(r => ({ ...r, [nombre]: { peso: serie.pesoReal, volumen: Math.max(vol, prev.volumen) } }))
        } else if (vol > prev.volumen) {
          dispararPR(nombre, 'volumen', `${vol.toFixed(0)} kg·rep`)
          setRecords(r => ({ ...r, [nombre]: { ...prev, volumen: vol } }))
        }
      } else pararDescanso()
      return next
    })
  }

  /* ── Finalizar ── */
  const totalSeries = ejercicios.reduce((a, ej) => a + ej.series.length, 0)
  const completadas = ejercicios.reduce((a, ej) => a + ej.series.filter(s => s.completada).length, 0)
  const progreso    = totalSeries ? Math.round((completadas / totalSeries) * 100) : 0

  function handleGuardar() {
    clearInterval(timerRef.current)
    clearInterval(restRef.current)
    const origNames = rutinaOriginal.ejercicios.map(e => e.nombre).join(',')
    const currNames = ejercicios.map(e => e.nombre).join(',')
    const origSeries = rutinaOriginal.ejercicios.map(e => e.series).join(',')
    const currSeries = ejercicios.map(e => e.series.length).join(',')
    if (origNames !== currNames || origSeries !== currSeries) setShowGuardarModal(true)
    else guardarSesion(false)
  }

  async function guardarSesion(actualizarRutina) {
    setSaving(true)
    setShowGuardarModal(false)
    const newId = crypto.randomUUID()
    await supabase.from('sesiones').insert({
      id: newId,
      user_id: user.id, rutina_id: rutina.id, nombre: rutina.nombre,
      duracion_min: Math.round(elapsed / 60), ejercicios,
      fecha: new Date().toISOString().split('T')[0],
    })

    if (actualizarRutina) {
      const nuevosEjs = ejercicios.map(ej => ({
        nombre: ej.nombre, series: ej.series.length,
        reps: ej.series[0]?.repsReal ?? 10, peso: ej.series[0]?.pesoReal ?? 0, descanso: ej.descanso,
      }))
      await supabase.from('rutinas').update({ ejercicios: nuevosEjs, updated_at: new Date().toISOString() }).eq('id', rutina.id)
    }
    setSesionGuardadaId(newId)
    setSaving(false)
    setShowFotoModal(true)
  }

  function onFotoSelected(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setFotoFile(file)
    setFotoPreview(URL.createObjectURL(file))
  }

  async function subirFoto() {
    if (!fotoFile) { navigate('/inicio'); return }
    if (!sesionGuardadaId) {
      alert('Error: no se pudo obtener el ID de la sesión')
      navigate('/inicio')
      return
    }
    setUploadingFoto(true)
    const ext  = fotoFile.name.split('.').pop() || 'jpg'
    const path = `${user.id}/${sesionGuardadaId}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('FotosRutina')
      .upload(path, fotoFile, { upsert: true, contentType: fotoFile.type })

    if (uploadError) {
      toast(`Error al subir foto: ${uploadError.message}`, 'error')
      setUploadingFoto(false)
      return
    }

    const { data: { publicUrl } } = supabase.storage.from('FotosRutina').getPublicUrl(path)
    const { error: updateError } = await supabase
      .from('sesiones')
      .update({ foto_url: publicUrl })
      .eq('id', sesionGuardadaId)

    if (updateError) {
      toast(`Error al guardar URL: ${updateError.message}`, 'error')
    }

    navigate('/inicio')
  }

  if (loading) return <div className="center-msg"><div className="spinner" /></div>

  return (
    <div className="sesion-shell">
      <div className="sesion-topbar">
        <button className="btn btn-ghost btn-sm danger" onClick={() => setConfirmExit(true)}>🗑 Descartar</button>
        <div className="sesion-info">
          <span className="sesion-nombre">{rutina.nombre}</span>
          <span className="sesion-timer">{formatTime(elapsed)}</span>
        </div>
        <button className="btn btn-primary btn-sm" onClick={handleGuardar} disabled={saving}>
          {saving ? '…' : '✓ Guardar'}
        </button>
      </div>

      <div className="sesion-progress-bar">
        <div className="sesion-progress-fill" style={{ width: `${progreso}%` }} />
      </div>
      <p className="sesion-progress-text">{completadas} / {totalSeries} series completadas</p>
      {sesionAnteriorFecha && <p className="sesion-anterior-hint">📅 Última vez: {sesionAnteriorFecha}</p>}

      <div className="sesion-content">
        {ejercicios.map((ej, ejIdx) => {
          const isDragging = dragFromIdx === ejIdx
          const isTarget   = dragTargetIdx === ejIdx && dragFromIdx !== ejIdx && dragActive.current
          const max = records[ej.nombre]?.peso
          return (
            <div
              key={ejIdx}
              ref={el => cardRefs.current[ejIdx] = el}
              className={`ej-sesion-card${isDragging ? ' ej-dragging' : ''}${isTarget ? ' ej-drag-target' : ''}`}
            >
              {/* Cabecera con handle */}
              <div className="ej-sesion-header">
                <div className="drag-handle-wrap">
                  <span
                    className="drag-handle"
                    onPointerDown={e => onHandlePointerDown(e, ejIdx)}
                    onPointerMove={e => onHandlePointerMove(e, ejIdx)}
                    onPointerUp={onHandlePointerUp}
                  >⠿</span>
                  <h3 className="ej-sesion-nombre">{ej.nombre}</h3>
                </div>
                <div className="ej-sesion-meta">
                  {max != null && <span className="ej-badge gold">🏆 {max} kg</span>}
                  {max == null && pesoCorporal != null && <span className="ej-badge blue">🧍 {pesoCorporal} kg</span>}
                  <span className="ej-badge">⏱ {formatTime(ej.descanso)}</span>
                  <button className="btn-ghost btn-sm danger" style={{ padding: '2px 6px', fontSize: '0.75rem' }} onClick={() => removeEjercicio(ejIdx)}>✕</button>
                </div>
              </div>

              {/* Series */}
              <div className="series-header">
                <span>#</span><span>Anterior</span><span>Peso kg</span><span>Reps</span><span>✓</span>
              </div>

              {ej.series.map((serie, serieIdx) => (
                <SwipeSerie
                  key={serieIdx}
                  serie={serie}
                  serieIdx={serieIdx}
                  ejIdx={ejIdx}
                  onUpdate={(field, val) => updateSerie(ejIdx, serieIdx, field, val)}
                  onToggle={() => toggleCompletada(ejIdx, serieIdx)}
                  onDelete={() => removeSerie(ejIdx, serieIdx)}
                />
              ))}

              {/* Añadir serie — ocupa toda la fila */}
              <button className="add-serie-btn" onClick={() => addSerie(ejIdx)}>
                + Añadir serie
              </button>
            </div>
          )
        })}

        <button className="btn btn-ghost btn-full" style={{ border: '1px dashed var(--border2)', marginTop: '0.25rem' }} onClick={() => setShowSelectorEj(true)}>
          + Añadir ejercicio
        </button>

        <button className="btn btn-primary btn-full btn-lg" onClick={handleGuardar} disabled={saving} style={{ marginTop: '0.75rem', marginBottom: '2rem' }}>
          {saving ? 'Guardando…' : '🏁 Finalizar sesión'}
        </button>
      </div>

      {restActivo && <RestTimerBar segundos={restSegs} total={restTotal} onSkip={pararDescanso} onAdjust={ajustarDescanso} />}

      {prAlert && <PRAlert alerta={prAlert} onClose={() => setPrAlert(null)} />}

      {showSelectorEj && <EjercicioSelector onSeleccionar={addEjercicio} onCerrar={() => setShowSelectorEj(false)} />}

      {showGuardarModal && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-header"><h2>¿Actualizar rutina?</h2></div>
            <div className="modal-body">
              <p>Has modificado los ejercicios o series durante el entrenamiento. ¿Quieres actualizar la rutina con estos cambios?</p>
              <div className="modal-actions" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                <button className="btn btn-primary btn-full" onClick={() => guardarSesion(true)} disabled={saving}>Sí, actualizar rutina</button>
                <button className="btn btn-ghost btn-full" onClick={() => guardarSesion(false)} disabled={saving}>No, mantener original</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal foto post-sesión */}
      {showFotoModal && (
        <div className="modal-overlay">
          <div className="modal modal-sm foto-modal">
            <div className="foto-modal-header">
              <span className="foto-modal-emoji">🎉</span>
              <h2>¡Sesión completada!</h2>
              <p className="foto-modal-sub">¿Añadir una foto del entrenamiento?</p>
            </div>
            <div className="foto-modal-body">
              {fotoPreview
                ? <img src={fotoPreview} className="foto-preview" alt="preview" onClick={() => fotoInputRef.current?.click()} />
                : (
                  <button className="foto-placeholder" onClick={() => fotoInputRef.current?.click()}>
                    <span className="foto-placeholder-icon">📷</span>
                    <span>Toca para hacer una foto</span>
                  </button>
                )
              }
              <input
                ref={fotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: 'none' }}
                onChange={onFotoSelected}
              />
            </div>
            <div className="modal-actions" style={{ flexDirection: 'column', gap: '0.5rem' }}>
              {fotoFile && (
                <button className="btn btn-primary btn-full" onClick={subirFoto} disabled={uploadingFoto}>
                  {uploadingFoto ? 'Subiendo…' : '📤 Guardar foto'}
                </button>
              )}
              <button className="btn btn-ghost btn-full" onClick={() => navigate('/inicio')} disabled={uploadingFoto}>
                {fotoFile ? 'Omitir' : 'Continuar sin foto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmExit && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-header"><h2>🗑 Descartar entrenamiento</h2></div>
            <div className="modal-body">
              <p>Se perderá todo el progreso de esta sesión. ¿Seguro que quieres descartarla?</p>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setConfirmExit(false)}>Seguir entrenando</button>
                <button className="btn btn-danger" onClick={() => navigate('/entrenar')}>Descartar</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
