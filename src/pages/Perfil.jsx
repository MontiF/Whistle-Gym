import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useSettings } from '../contexts/SettingsContext'
import { useToast } from '../contexts/ToastContext'
import { supabase } from '../lib/supabase'
import AvatarComp from '../components/Avatar'

/* ── CSV export ── */
function exportarCSV(sesiones) {
  const rows = [['Fecha','Rutina','Duración (min)','Ejercicio','Serie','Peso (kg)','Reps','Volumen (kg·rep)']]
  for (const s of sesiones) {
    for (const ej of s.ejercicios ?? []) {
      const comp = ej.series?.filter(x => x.completada) ?? []
      comp.forEach((serie, i) => {
        rows.push([s.fecha, s.nombre, s.duracion_min ?? 0, ej.nombre, i + 1, serie.pesoReal ?? 0, serie.repsReal ?? 0, (serie.pesoReal ?? 0) * (serie.repsReal ?? 0)])
      })
    }
  }
  const csv = rows.map(r => r.map(x => `"${x}"`).join(',')).join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = 'whistle-gym-historial.csv'; a.click()
  URL.revokeObjectURL(url)
}

/* ── Semana ISO ── */
function semanaKey(fecha) {
  const d   = new Date(fecha)
  const day = d.getDay() || 7
  const mon = new Date(d)
  mon.setDate(d.getDate() - day + 1)
  return mon.toISOString().slice(0, 10)
}

/* ── Datos analytics ── */
function calcVolumenSemanal(sesiones) {
  const map = {}
  for (const s of sesiones) {
    const k   = semanaKey(s.fecha)
    const vol = s.ejercicios?.reduce((a, ej) =>
      a + (ej.series?.filter(x => x.completada).reduce((b, x) => b + (x.pesoReal ?? 0) * (x.repsReal ?? 0), 0) ?? 0), 0) ?? 0
    map[k] = (map[k] ?? 0) + vol
  }
  return Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).slice(-10)
    .map(([k, v]) => ({ label: k.slice(5).replace('-', '/'), y: Math.round(v / 1000 * 10) / 10 }))
}

function calcProgresiónEjercicio(sesiones, nombre) {
  return sesiones
    .filter(s => s.ejercicios?.some(e => e.nombre === nombre))
    .map(s => {
      const ej = s.ejercicios.find(e => e.nombre === nombre)
      let maxPeso = 0, maxReps = 0
      for (const x of ej.series?.filter(x => x.completada) ?? []) {
        if ((x.pesoReal ?? 0) > maxPeso) { maxPeso = x.pesoReal ?? 0; maxReps = x.repsReal ?? 0 }
      }
      return { label: s.fecha?.slice(5).replace('-', '/'), y: maxPeso, reps: maxReps, fecha: s.fecha }
    })
    .filter(x => x.y > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(-12)
}

/* ── Racha de días ── */
function calcRacha(sesiones) {
  if (!sesiones.length) return 0
  const fechas = [...new Set(sesiones.map(s => s.fecha))].sort().reverse()
  const hoy  = new Date().toISOString().slice(0, 10)
  const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  if (fechas[0] !== hoy && fechas[0] !== ayer) return 0
  let racha = 1
  for (let i = 0; i < fechas.length - 1; i++) {
    const diff = Math.round((new Date(fechas[i]) - new Date(fechas[i + 1])) / 86400000)
    if (diff === 1) racha++
    else break
  }
  return racha
}

/* ── Grupos musculares (últimos 7 días) ── */
function calcGrupos(sesiones, catMap) {
  const corte = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
  const grupos = {}
  for (const s of sesiones.filter(s => s.fecha >= corte)) {
    for (const ej of s.ejercicios ?? []) {
      const cat = catMap[ej.nombre] ?? 'Otro'
      const n   = ej.series?.filter(x => x.completada).length ?? 0
      grupos[cat] = (grupos[cat] ?? 0) + n
    }
  }
  const total = Object.values(grupos).reduce((a, b) => a + b, 0) || 1
  return Object.entries(grupos)
    .sort(([, a], [, b]) => b - a)
    .map(([cat, n]) => ({ cat, n, pct: Math.round((n / total) * 100) }))
}

/* ── Calendario mensual ── */
function Calendario({ sesiones }) {
  const [mes, setMes] = useState(() => {
    const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const fechas  = new Set(sesiones.map(s => s.fecha))
  const hoy     = new Date().toISOString().slice(0, 10)
  const year    = mes.getFullYear()
  const month   = mes.getMonth()
  const firstDow = (new Date(year, month, 1).getDay() || 7) - 1   // 0=Lun…6=Dom
  const daysInM  = new Date(year, month + 1, 0).getDate()
  const mesNom   = mes.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })

  const cells = []
  for (let i = 0; i < firstDow; i++) cells.push(null)
  for (let d = 1; d <= daysInM; d++) {
    const f = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push({ d, f })
  }

  return (
    <div className="cal-wrap" style={{ marginBottom: '1rem' }}>
      <div className="cal-header">
        <button className="btn btn-ghost btn-sm" onClick={() => setMes(new Date(year, month - 1, 1))}>‹</button>
        <span className="cal-title" style={{ textTransform: 'capitalize' }}>{mesNom}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => setMes(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div className="cal-grid">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <span key={d} className="cal-dow">{d}</span>)}
        {cells.map((c, i) => (
          <div key={i} className={`cal-day${c ? fechas.has(c.f) ? ' trained' : '' : ''}${c?.f === hoy ? ' today' : ''}`}>
            {c?.d}
          </div>
        ))}
      </div>
    </div>
  )
}

function ejerciciosUnicos(sesiones) {
  const set = new Set()
  for (const s of sesiones)
    for (const ej of s.ejercicios ?? [])
      if (ej.series?.some(x => x.completada)) set.add(ej.nombre)
  return [...set].sort()
}

/* ── SVG MiniLine ── */
function MiniLine({ data, color = '#ec4899', height = 90, unit = '' }) {
  if (!data || data.length < 2) return <p className="s-empty" style={{ padding: '1rem 0' }}>Sin suficientes datos</p>
  const vals = data.map(d => d.y)
  const min  = Math.min(...vals), max = Math.max(...vals)
  const range = max - min || 1
  const W = 300, H = height, PX = 28, PY = 12

  const cx = i => PX + (i / (data.length - 1)) * (W - PX * 2)
  const cy = v => H - PY - ((v - min) / range) * (H - PY * 2)

  const linePts = data.map((d, i) => `${cx(i)},${cy(d.y)}`).join(' ')
  const areaPts = `${cx(0)},${H} ${linePts} ${cx(data.length - 1)},${H}`

  const gradId = `gl${color.replace(/[^a-z0-9]/gi, '')}`

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height, overflow: 'visible' }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map(t => (
        <line key={t} x1={PX} x2={W - PX} y1={cy(min + t * range)} y2={cy(min + t * range)}
          stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      ))}
      <polygon points={areaPts} fill={`url(#${gradId})`} />
      <polyline points={linePts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => (
        <g key={i}>
          <circle cx={cx(i)} cy={cy(d.y)} r="3.5" fill={color} stroke="var(--bg2)" strokeWidth="1.5" />
        </g>
      ))}
      <text x={cx(0)} y={H - 2} fill="rgba(255,255,255,0.35)" fontSize="8" textAnchor="middle">{data[0].label}</text>
      <text x={cx(data.length - 1)} y={H - 2} fill="rgba(255,255,255,0.35)" fontSize="8" textAnchor="middle">{data[data.length - 1].label}</text>
      <text x={cx(data.length - 1)} y={cy(data[data.length - 1].y) - 7} fill={color} fontSize="9" textAnchor="middle" fontWeight="700">
        {data[data.length - 1].y}{unit}
      </text>
    </svg>
  )
}

/* ── SVG MiniBar ── */
function MiniBar({ data, color = '#ec4899', height = 90, unit = '' }) {
  if (!data || data.length === 0) return <p className="s-empty" style={{ padding: '1rem 0' }}>Sin datos</p>
  const max  = Math.max(...data.map(d => d.y), 0.01)
  const W = 300, H = height, PAD = 3
  const bw  = (W - PAD * (data.length + 1)) / data.length

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height }}>
      {data.map((d, i) => {
        const x   = PAD + i * (bw + PAD)
        const bh  = Math.max(2, (d.y / max) * (H - 22))
        const y   = H - bh - 14
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={bh} rx="3" fill={color} opacity={i === data.length - 1 ? 1 : 0.5} />
            <text x={x + bw / 2} y={H - 2} fill="rgba(255,255,255,0.35)" fontSize="8" textAnchor="middle">{d.label}</text>
            {d.y > 0 && i === data.length - 1 && (
              <text x={x + bw / 2} y={y - 3} fill={color} fontSize="9" textAnchor="middle" fontWeight="700">{d.y}{unit}</text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/* ── helpers ── */
function timeAgo(d) {
  if (!d) return ''
  const diff = (Date.now() - new Date(d).getTime()) / 1000
  if (diff < 3600)  return `hace ${Math.floor(diff/60)}m`
  if (diff < 86400) return `hace ${Math.floor(diff/3600)}h`
  return `hace ${Math.floor(diff/86400)}d`
}
function formatDur(m) {
  if (!m) return null
  return m < 60 ? `${m}min` : `${Math.floor(m/60)}h${m%60>0?` ${m%60}min`:''}`
}

/* ── Avatar ── */
function Avatar({ username, size = 40 }) {
  return (
    <div className="s-avatar" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {(username ?? '?').slice(0, 2).toUpperCase()}
    </div>
  )
}

/* ── Modal detalle sesión ── */
function SesionDetalle({ sesion, onCerrar }) {
  const comp = sesion.ejercicios?.flatMap(e => e.series?.filter(s => s.completada) ?? []) ?? []
  const vol  = comp.reduce((a, s) => a + (s.pesoReal ?? 0) * (s.repsReal ?? 0), 0)
  return (
    <div className="modal-overlay" onClick={onCerrar}>
      <div className="modal" style={{ maxHeight: '85vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        {sesion.foto_url && (
          <div style={{ margin: '-1.25rem -1.25rem 1rem', overflow: 'hidden', borderRadius: 'var(--radius) var(--radius) 0 0' }}>
            <img src={sesion.foto_url} alt="sesión" style={{ width:'100%', aspectRatio:'16/9', objectFit:'cover', display:'block' }} />
          </div>
        )}
        <div className="modal-header">
          <h2>{sesion.nombre}</h2>
          <p style={{ fontSize:'0.78rem', color:'var(--text2)', marginTop:'2px' }}>{sesion.fecha}</p>
        </div>
        <div className="modal-body">
          <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'1rem' }}>
            {sesion.duracion_min > 0 && <span className="s-pill">⏱ {formatDur(sesion.duracion_min)}</span>}
            <span className="s-pill">💪 {sesion.ejercicios?.length ?? 0} ej.</span>
            <span className="s-pill">✓ {comp.length} series</span>
            {vol > 0 && <span className="s-pill accent">⚡ {vol>=1000?`${(vol/1000).toFixed(1)}t`:`${vol.toFixed(0)}kg`}</span>}
          </div>
          {sesion.ejercicios?.map((ej, i) => {
            const c = ej.series?.filter(s => s.completada) ?? []
            const max = c.length ? Math.max(...c.map(s => s.pesoReal ?? 0)) : 0
            return (
              <div key={i} className="detalle-ej">
                <div className="detalle-ej-head">
                  <span className="detalle-ej-nombre">{ej.nombre}</span>
                  <span className="detalle-ej-resumen">{c.length} series · {max > 0 ? `max ${max}kg` : 'peso corp.'}</span>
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
          <button className="btn btn-ghost btn-full" style={{ marginTop:'1rem' }} onClick={onCerrar}>Cerrar</button>
        </div>
      </div>
    </div>
  )
}

/* ── Tab: Progreso ── */
function TabProgreso({ userId }) {
  const { unidad, kgToDisplay } = useSettings()
  const toast = useToast()
  const [sesiones, setSesiones]   = useState([])
  const [pesos, setPesos]         = useState([])
  const [catMap, setCatMap]       = useState({})
  const [nuevoPeso, setNuevoPeso] = useState('')
  const [saving, setSaving]       = useState(false)
  const [loading, setLoading]     = useState(true)
  const [subTab, setSubTab]       = useState('historial')
  const [abierta, setAbierta]     = useState(null)
  const [ejSelec, setEjSelec]     = useState('')

  useEffect(() => {
    async function cargar() {
      const [{ data: ses }, { data: pes }, { data: cats }] = await Promise.all([
        supabase.from('sesiones').select('*').eq('user_id', userId).order('fecha', { ascending: false }),
        supabase.from('peso_corporal').select('peso, fecha, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
        supabase.from('ejercicios_predefinidos').select('nombre, categoria'),
      ])
      setSesiones(ses ?? [])
      setPesos(pes ?? [])
      const m = {}; for (const e of cats ?? []) m[e.nombre] = e.categoria
      setCatMap(m)
      setLoading(false)
    }
    cargar()
  }, [])

  async function registrarPeso(e) {
    e.preventDefault()
    if (!nuevoPeso) return
    setSaving(true)
    await supabase.from('peso_corporal').insert({ user_id: userId, peso: Number(nuevoPeso), fecha: new Date().toISOString().split('T')[0] })
    setNuevoPeso(''); setSaving(false)
    const { data } = await supabase.from('peso_corporal').select('peso, fecha, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
    setPesos(data ?? [])
  }

  async function borrarPeso(idx) {
    const e = pesos[idx]
    await supabase.from('peso_corporal').delete().eq('user_id', userId).eq('created_at', e.created_at)
    setPesos(p => p.filter((_, i) => i !== idx))
  }

  // Stats globales
  const totalVol = sesiones.reduce((a, s) =>
    a + (s.ejercicios?.reduce((b, ej) => b + (ej.series?.filter(x => x.completada).reduce((c, x) => c + (x.pesoReal??0)*(x.repsReal??0), 0)??0), 0)??0), 0)
  const totalMin = sesiones.reduce((a, s) => a + (s.duracion_min ?? 0), 0)
  const pesoActual = pesos[0]?.peso
  const pesoDiff = pesos.length > 1 ? (pesos[0].peso - pesos[1].peso).toFixed(1) : null
  const racha = calcRacha(sesiones)

  if (loading) return <div className="center-msg"><div className="spinner" /></div>

  return (
    <div>
      {/* Racha */}
      {racha > 0 && (
        <div className="streak-card">
          <span className="streak-flame">🔥</span>
          <div>
            <p className="streak-num">{racha} día{racha > 1 ? 's' : ''} seguido{racha > 1 ? 's' : ''}</p>
            <p className="streak-label">racha activa</p>
          </div>
        </div>
      )}

      {/* Mini stats */}
      <div className="pp-stats" style={{ marginBottom: '1rem' }}>
        {[
          { val: sesiones.length, label: 'Sesiones' },
          { val: totalVol>=1000?`${(totalVol/1000).toFixed(1)}t`:`${totalVol.toFixed(0)}kg`, label: 'Volumen' },
          { val: totalMin<60?`${totalMin}min`:`${Math.floor(totalMin/60)}h`, label: 'Tiempo' },
          { val: pesoActual ? `${pesoActual}kg` : '—', label: 'Peso' },
        ].map(({ val, label }) => (
          <div key={label} className="pp-stat">
            <span className="pp-stat-val">{val}</span>
            <span className="pp-stat-label">{label}</span>
          </div>
        ))}
      </div>

      {/* Sub-tabs + Export */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <div className="s-tabs" style={{ flex: 1, marginBottom: 0 }}>
          {[['historial','Historial'],['peso','Peso'],['graficas','Gráficas']].map(([k,l]) => (
            <button key={k} className={`s-tab${subTab===k?' active':''}`} onClick={() => setSubTab(k)}>{l}</button>
          ))}
        </div>
        {sesiones.length > 0 && (
          <button className="btn btn-ghost btn-sm" style={{ flexShrink: 0 }} title="Exportar CSV" onClick={() => exportarCSV(sesiones)}>
            ⬇ CSV
          </button>
        )}
      </div>

      {/* Historial */}
      {subTab === 'historial' && (
        sesiones.length === 0
          ? <p className="s-empty">Sin sesiones aún</p>
          : <>
              <Calendario sesiones={sesiones} />
              {sesiones.map(s => {
                const comp = s.ejercicios?.flatMap(e => e.series?.filter(x => x.completada)??[])??[]
                const vol  = comp.reduce((a,x) => a+(x.pesoReal??0)*(x.repsReal??0), 0)
                const dur  = formatDur(s.duracion_min)
                return (
                  <article key={s.id} className="s-post">
                    {s.foto_url && (
                      <div className="s-post-foto" onClick={() => setAbierta(s)} style={{ cursor:'pointer' }}>
                        <img src={s.foto_url} alt="sesión" />
                      </div>
                    )}
                    <div className="s-post-body" onClick={() => setAbierta(s)} style={{ cursor:'pointer' }}>
                      <p className="s-post-rutina">{s.nombre}</p>
                      <div className="s-post-pills">
                        {dur && <span className="s-pill">⏱ {dur}</span>}
                        <span className="s-pill">💪 {s.ejercicios?.length??0} ej.</span>
                        {comp.length > 0 && <span className="s-pill">✓ {comp.length}</span>}
                        {vol>0 && <span className="s-pill accent">⚡ {vol>=1000?`${(vol/1000).toFixed(1)}t`:`${vol.toFixed(0)}kg`}</span>}
                      </div>
                      <p style={{ margin:'0.35rem 0 0', fontSize:'0.7rem', color:'var(--text3)' }}>{s.fecha}</p>
                    </div>
                    <div style={{ padding: '0.4rem 1rem 0.6rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.75rem', color: 'var(--text2)' }}
                        onClick={() => {
                          const url = `${window.location.origin}/sesion/${s.id}`
                          navigator.clipboard.writeText(url)
                          toast('Enlace copiado 🔗', 'ok')
                        }}
                      >
                        🔗 Compartir
                      </button>
                    </div>
                  </article>
                )
              })}
            </>
      )}

      {/* Peso */}
      {subTab === 'peso' && (
        <div>
          {pesoActual != null && (
            <div className="peso-actual-card" style={{ marginBottom: '1rem' }}>
              <div>
                <p className="peso-actual-val">{pesoActual} <span>kg</span></p>
                <p className="peso-actual-fecha">Registrado el {pesos[0].fecha}</p>
              </div>
              {pesoDiff != null && (
                <span className={`peso-diff ${Number(pesoDiff)>0?'sube':Number(pesoDiff)<0?'baja':'igual'}`}>
                  {Number(pesoDiff)>0?'▲':Number(pesoDiff)<0?'▼':'='} {Math.abs(pesoDiff)} kg
                </span>
              )}
            </div>
          )}
          <form onSubmit={registrarPeso} className="peso-form">
            <input className="field" type="number" min="30" max="300" step="0.1"
              placeholder="Tu peso en kg" value={nuevoPeso} onChange={e => setNuevoPeso(e.target.value)} />
            <button className="btn btn-primary" type="submit" disabled={saving || !nuevoPeso}>
              {saving ? '…' : '+ Registrar'}
            </button>
          </form>
          {pesos.length > 0 && (
            <div className="peso-historial" style={{ marginTop: '1rem' }}>
              {pesos.map((p, i) => (
                <div key={i} className="peso-historial-item">
                  <span className="peso-historial-fecha">{p.fecha}</span>
                  <span className="peso-historial-val">{p.peso} kg</span>
                  <button className="btn-ghost btn-sm danger" onClick={() => borrarPeso(i)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Gráficas */}
      {subTab === 'graficas' && (() => {
        if (sesiones.length === 0) return <p className="s-empty">Sin sesiones aún</p>
        const volSemanal  = calcVolumenSemanal(sesiones)
        const pesosChart  = [...pesos].reverse().map(p => ({ label: p.fecha?.slice(5).replace('-', '/'), y: kgToDisplay(p.peso) }))
        const ejOpciones  = ejerciciosUnicos(sesiones)
        const ejActual    = ejSelec || ejOpciones[0] || ''
        const progrEj     = ejActual ? calcProgresiónEjercicio(sesiones, ejActual) : []
        const ultimo      = progrEj[progrEj.length - 1]
        const unRM        = ultimo && ultimo.reps > 0 && ultimo.reps < 30
          ? Math.round(ultimo.y * (1 + ultimo.reps / 30))
          : null
        const grupos      = calcGrupos(sesiones, catMap)

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

            {/* Volumen semanal */}
            <div className="chart-card">
              <p className="chart-title">Volumen semanal (toneladas)</p>
              <MiniBar data={volSemanal} color="#ec4899" height={90} unit="t" />
            </div>

            {/* Peso corporal */}
            {pesosChart.length >= 2 && (
              <div className="chart-card">
                <p className="chart-title">Evolución peso corporal ({unidad})</p>
                <MiniLine data={pesosChart} color="#34d399" height={90} unit={unidad} />
              </div>
            )}

            {/* Grupos musculares */}
            {grupos.length > 0 && (
              <div className="chart-card">
                <p className="chart-title">Músculos — últimos 7 días</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {grupos.map(({ cat, n, pct }) => (
                    <div key={cat} className="muscle-row">
                      <span className="muscle-name">{cat}</span>
                      <div className="muscle-bar-wrap">
                        <div className="muscle-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="muscle-val">{n} series</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Progresión por ejercicio + 1RM */}
            {ejOpciones.length > 0 && (
              <div className="chart-card">
                <p className="chart-title">Progresión por ejercicio</p>
                <select
                  className="field field-sm"
                  style={{ marginBottom: '0.75rem', textAlign: 'left' }}
                  value={ejActual}
                  onChange={e => setEjSelec(e.target.value)}
                >
                  {ejOpciones.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <MiniLine data={progrEj} color="#fbbf24" height={90} unit={` ${unidad}`} />
                {unRM && (
                  <div className="orm-card">
                    <span className="orm-label">1RM estimado</span>
                    <span className="orm-val">~{unRM} {unidad}</span>
                    <span className="orm-hint">Fórmula de Epley · {ultimo.y} {unidad} × {ultimo.reps} reps</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })()}

      {abierta && <SesionDetalle sesion={abierta} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

/* ── Tab: Conexiones ── */
function TabConexiones({ userId }) {
  const navigate  = useNavigate()
  const [siguiendo, setSiguiendo]   = useState([])
  const [seguidores, setSeguidores] = useState([])
  const [profiles, setProfiles]     = useState({})
  const [loading, setLoading]       = useState(true)
  const [confirmUnfollow, setConfirmUnfollow] = useState(null) // { id, username }
  const [subTab, setSubTab]         = useState('amigos')
  const [q, setQ]                   = useState('')
  const [results, setResults]       = useState([])
  const [searching, setSearching]   = useState(false)
  const timerRef = useState(null)[0]

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    const [{ data: sigo }, { data: segs }] = await Promise.all([
      supabase.from('follows').select('following_id').eq('follower_id', userId),
      supabase.from('follows').select('follower_id').eq('following_id', userId),
    ])
    const s = sigo ?? []; const g = segs ?? []
    setSiguiendo(s); setSeguidores(g)
    const ids = [...new Set([...s.map(f=>f.following_id), ...g.map(f=>f.follower_id)])]
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select('id, username').in('id', ids)
      const m = {}; (profs??[]).forEach(p => { m[p.id]=p }); setProfiles(m)
    }
    setLoading(false)
  }

  async function follow(profile) {
    await supabase.from('follows').insert({ follower_id: userId, following_id: profile.id })
    await cargar()
  }
  async function unfollow(id) {
    await supabase.from('follows').delete().eq('follower_id', userId).eq('following_id', id)
    await cargar()
  }

  // Búsqueda
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!q.trim()) { setResults([]); return }
      setSearching(true)
      const { data } = await supabase.from('profiles').select('id, username')
        .ilike('username', `%${q.trim()}%`).neq('id', userId).limit(20)
      setResults(data ?? []); setSearching(false)
    }, 350)
    return () => clearTimeout(t)
  }, [q])

  const sigSet = new Set(siguiendo.map(f => f.following_id))
  const segSet = new Set(seguidores.map(f => f.follower_id))
  const amigos   = siguiendo.filter(f => segSet.has(f.following_id))

  const secciones = [
    { key: 'amigos',     label: 'Amigos',     count: amigos.length },
    { key: 'siguiendo',  label: 'Siguiendo',  count: siguiendo.length },
    { key: 'seguidores', label: 'Seguidores', count: seguidores.length },
  ]

  if (loading) return <div className="center-msg"><div className="spinner" /></div>

  return (
    <div>
      {/* Buscador siempre visible */}
      <div className="s-search-wrap" style={{ marginBottom: '1rem' }}>
        <span className="s-search-icon">🔍</span>
        <input className="s-search" placeholder="Buscar y seguir usuarios…" value={q} onChange={e => setQ(e.target.value)} />
      </div>

      {/* Resultados de búsqueda */}
      {q.trim() && (
        <div style={{ marginBottom: '1rem' }}>
          {searching && <div className="center-msg"><div className="spinner" /></div>}
          {results.map(p => {
            const esSiguiendo = sigSet.has(p.id)
            const meSigue     = segSet.has(p.id)
            const esAmigo     = esSiguiendo && meSigue
            return (
              <div key={p.id} className="s-user-row">
                <Avatar username={p.username} size={38} />
                <span className="s-post-user" style={{ flex:1 }}>@{p.username}</span>
                {esAmigo
                  ? <button className="btn-follow amigo-btn" onClick={() => setConfirmUnfollow({ id: p.id, username: p.username })}>💚 Amigo</button>
                  : esSiguiendo
                    ? <button className="btn-follow following" onClick={() => setConfirmUnfollow({ id: p.id, username: p.username })}>Siguiendo</button>
                    : meSigue
                      ? <button className="btn-follow te-sigue" onClick={() => follow(p)}>Te sigue · Seguir</button>
                      : <button className="btn-follow" onClick={() => follow(p)}>Seguir</button>
                }
              </div>
            )
          })}
          {!searching && results.length === 0 && <p className="s-empty">No encontrado</p>}
        </div>
      )}

      {/* Tabs contadores — ocultos mientras se busca */}
      {!q.trim() && <div className="conexiones-stats" style={{ marginBottom: '1rem' }}>
        {secciones.map(s => (
          <button key={s.key} className={`conexion-stat${subTab===s.key?' active':''}`} onClick={() => setSubTab(s.key)}>
            <span className="conexion-num">{s.count}</span>
            <span className="conexion-label">{s.label}</span>
          </button>
        ))}
      </div>}

      {!q.trim() && subTab === 'amigos' && (
        amigos.length === 0
          ? <p className="s-empty">Cuando alguien te siga de vuelta aparecerá aquí 💚</p>
          : amigos.map(f => {
              const p = profiles[f.following_id] ?? { id: f.following_id, username: f.following_id.slice(0,8) }
              return (
                <div key={f.following_id} className="s-user-row">
                  <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', flex:1, cursor:'pointer' }} onClick={() => navigate(`/usuario/${f.following_id}`)}>
                    <Avatar username={p.username} size={38} />
                    <div className="s-user-info">
                      <span className="s-post-user">@{p.username}</span>
                      <span className="amigo-badge">💚 Amigo</span>
                    </div>
                  </div>
                  <button className="btn-follow following" onClick={() => setConfirmUnfollow({ id: f.following_id, username: profiles[f.following_id]?.username ?? '' })}>Siguiendo</button>
                </div>
              )
            })
      )}

      {!q.trim() && subTab === 'siguiendo' && (
        siguiendo.length === 0
          ? <p className="s-empty">Aún no sigues a nadie</p>
          : siguiendo.map(f => {
              const p = profiles[f.following_id] ?? { id: f.following_id, username: f.following_id.slice(0,8) }
              const esAmigo = segSet.has(f.following_id)
              return (
                <div key={f.following_id} className="s-user-row">
                  <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', flex:1, cursor:'pointer' }} onClick={() => navigate(`/usuario/${f.following_id}`)}>
                    <Avatar username={p.username} size={38} />
                    <div className="s-user-info">
                      <span className="s-post-user">@{p.username}</span>
                      {esAmigo && <span className="amigo-badge">💚 Amigo</span>}
                    </div>
                  </div>
                  <button className="btn-follow following" onClick={() => setConfirmUnfollow({ id: f.following_id, username: profiles[f.following_id]?.username ?? '' })}>Siguiendo</button>
                </div>
              )
            })
      )}

      {!q.trim() && subTab === 'seguidores' && (
        seguidores.length === 0
          ? <p className="s-empty">Nadie te sigue aún</p>
          : seguidores.map(f => {
              const p = profiles[f.follower_id] ?? { id: f.follower_id, username: f.follower_id.slice(0,8) }
              const esAmigo = sigSet.has(f.follower_id)
              return (
                <div key={f.follower_id} className="s-user-row">
                  <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', flex:1, cursor:'pointer' }} onClick={() => navigate(`/usuario/${f.follower_id}`)}>
                    <Avatar username={p.username} size={38} />
                    <div className="s-user-info">
                      <span className="s-post-user">@{p.username}</span>
                      {esAmigo ? <span className="amigo-badge">💚 Amigo</span> : <span className="s-user-bio">Te sigue</span>}
                    </div>
                  </div>
                  {!esAmigo && <button className="btn-follow" onClick={() => follow(p)}>Seguir</button>}
                </div>
              )
            })
      )}

      {/* Modal confirmar dejar de seguir */}
      {confirmUnfollow && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-header"><h2>Dejar de seguir</h2></div>
            <div className="modal-body">
              <p>¿Dejar de seguir a <strong>@{confirmUnfollow.username}</strong>?</p>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setConfirmUnfollow(null)}>Cancelar</button>
                <button className="btn btn-danger" onClick={() => { unfollow(confirmUnfollow.id); setConfirmUnfollow(null) }}>Dejar de seguir</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Principal ── */
export default function Perfil() {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const [tab, setTab]     = useState('progreso')
  const [profile, setProfile]               = useState(null)
  const [editingUsername, setEditingUsername] = useState(false)
  const [newUsername, setNewUsername]         = useState('')
  const [savingUsername, setSavingUsername]   = useState(false)
  const [editingBio, setEditingBio]           = useState(false)
  const [newBio, setNewBio]                   = useState('')
  const [savingBio, setSavingBio]             = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarInputRef = useRef(null)

  useEffect(() => {
    supabase.from('profiles').select('*').eq('id', user.id).single()
      .then(({ data }) => setProfile(data))
  }, [])

  async function guardarUsername(e) {
    e.preventDefault()
    if (!newUsername.trim()) return
    setSavingUsername(true)
    const { error } = await supabase.from('profiles').update({ username: newUsername.trim() }).eq('id', user.id)
    if (!error) { setProfile(p => ({ ...p, username: newUsername.trim() })); setEditingUsername(false) }
    else toast('Error al guardar username', 'error')
    setSavingUsername(false)
  }

  async function guardarBio(e) {
    e.preventDefault()
    setSavingBio(true)
    const { error } = await supabase.from('profiles').update({ bio: newBio.trim() }).eq('id', user.id)
    if (!error) { setProfile(p => ({ ...p, bio: newBio.trim() })); setEditingBio(false) }
    else toast('Error al guardar bio', 'error')
    setSavingBio(false)
  }

  async function onAvatarSelected(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingAvatar(true)
    const ext  = file.name.split('.').pop() || 'jpg'
    const path = `${user.id}/avatar.${ext}`
    const { error: upErr } = await supabase.storage
      .from('FotosPerfil').upload(path, file, { upsert: true, contentType: file.type })
    if (!upErr) {
      const { data: { publicUrl } } = supabase.storage.from('FotosPerfil').getPublicUrl(path)
      const url = `${publicUrl}?t=${Date.now()}` // cache-bust
      await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id)
      setProfile(p => ({ ...p, avatar_url: url }))
    }
    setUploadingAvatar(false)
  }

  return (
    <div className="page">
      {/* Cabecera con avatar clicable */}
      <div className="pp-header" style={{ marginBottom: '1rem' }}>
        <input ref={avatarInputRef} type="file" accept="image/*" style={{ display:'none' }} onChange={onAvatarSelected} />
        <AvatarComp
          username={profile?.username}
          avatarUrl={profile?.avatar_url}
          size={56}
          uploading={uploadingAvatar}
          onClick={() => avatarInputRef.current?.click()}
        />
        <div className="pp-info">
          {editingUsername ? (
            <form onSubmit={guardarUsername} style={{ display:'flex', gap:'0.5rem', alignItems:'center' }}>
              <input className="field" style={{ padding:'0.3rem 0.6rem', fontSize:'0.9rem' }}
                value={newUsername} onChange={e => setNewUsername(e.target.value)}
                placeholder="Nuevo username" autoFocus />
              <button className="btn btn-primary btn-sm" type="submit" disabled={savingUsername}>✓</button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setEditingUsername(false)}>✕</button>
            </form>
          ) : (
            <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
              <h2 className="pp-username">@{profile?.username ?? '…'}</h2>
              <button className="btn btn-ghost btn-sm" style={{ padding:'2px 6px', fontSize:'0.7rem' }}
                onClick={() => { setNewUsername(profile?.username ?? ''); setEditingUsername(true) }}>✏️</button>
            </div>
          )}
          <p className="pp-bio">{user?.email}</p>
          {/* Bio */}
          {editingBio ? (
            <form onSubmit={guardarBio} style={{ display: 'flex', gap: '0.4rem', alignItems: 'flex-start', marginTop: '0.4rem' }}>
              <textarea
                className="field"
                style={{ padding: '0.3rem 0.6rem', fontSize: '0.82rem', resize: 'none', minHeight: '54px' }}
                maxLength={160}
                value={newBio}
                onChange={e => setNewBio(e.target.value)}
                placeholder="Tu bio (máx. 160 caracteres)"
                autoFocus
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <button className="btn btn-primary btn-sm" type="submit" disabled={savingBio}>✓</button>
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => setEditingBio(false)}>✕</button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
              <p className="pp-bio" style={{ color: profile?.bio ? 'var(--text2)' : 'var(--text3)', fontStyle: profile?.bio ? 'normal' : 'italic' }}>
                {profile?.bio || 'Sin bio'}
              </p>
              <button
                className="btn btn-ghost btn-sm"
                style={{ padding: '1px 5px', fontSize: '0.65rem' }}
                onClick={() => { setNewBio(profile?.bio ?? ''); setEditingBio(true) }}
              >✏️</button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="s-tabs" style={{ marginBottom: '1.25rem' }}>
        {[['progreso','Progreso'],['conexiones','Conexiones'],['cuenta','Cuenta']].map(([k,l]) => (
          <button key={k} className={`s-tab${tab===k?' active':''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'progreso'   && <TabProgreso    userId={user.id} />}
      {tab === 'conexiones' && <TabConexiones  userId={user.id} />}
      {tab === 'cuenta'     && <TabCuenta user={user} signOut={signOut} />}
    </div>
  )
}

/* ── Tab Cuenta ── */
function TabCuenta({ user, signOut }) {
  const { unidad, setUnidad, descansoDefault, setDescansoDefault } = useSettings()
  const [currentPwd, setCurrentPwd]   = useState('')
  const [newPwd, setNewPwd]           = useState('')
  const [confirmPwd, setConfirmPwd]   = useState('')
  const [pwdMsg, setPwdMsg]           = useState(null) // { type: 'ok'|'err', text }
  const [savingPwd, setSavingPwd]     = useState(false)
  const [showPwdForm, setShowPwdForm] = useState(false)

  async function cambiarPassword(e) {
    e.preventDefault()
    setPwdMsg(null)
    if (newPwd.length < 6) { setPwdMsg({ type:'err', text:'La contraseña debe tener al menos 6 caracteres' }); return }
    if (newPwd !== confirmPwd) { setPwdMsg({ type:'err', text:'Las contraseñas no coinciden' }); return }
    setSavingPwd(true)
    const { error } = await supabase.auth.updateUser({ password: newPwd })
    if (error) {
      setPwdMsg({ type:'err', text: error.message })
    } else {
      setPwdMsg({ type:'ok', text:'Contraseña actualizada correctamente' })
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd('')
      setShowPwdForm(false)
    }
    setSavingPwd(false)
  }

  const miembro = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('es-ES', { year:'numeric', month:'long' })
    : '—'

  return (
    <div>
      <div className="perfil-menu">
        <div className="perfil-menu-item"><span>Email</span><span className="perfil-menu-val">{user?.email}</span></div>
        <div className="perfil-menu-item"><span>Miembro desde</span><span className="perfil-menu-val">{miembro}</span></div>
        <div className="perfil-menu-item">
          <span>Unidad de peso</span>
          <div className="unit-toggle">
            <button className={`unit-btn${unidad === 'kg' ? ' active' : ''}`} onClick={() => setUnidad('kg')}>kg</button>
            <button className={`unit-btn${unidad === 'lb' ? ' active' : ''}`} onClick={() => setUnidad('lb')}>lb</button>
          </div>
        </div>
        <div className="perfil-menu-item">
          <span>Descanso por defecto</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <input
              type="number" min="10" max="600" step="5"
              className="field field-sm"
              style={{ width: '64px', textAlign: 'center' }}
              value={descansoDefault}
              onChange={e => setDescansoDefault(e.target.value)}
            />
            <span style={{ fontSize: '0.8rem', color: 'var(--text2)' }}>seg</span>
          </div>
        </div>
      </div>

      {/* Cambiar contraseña */}
      <div className="cuenta-section">
        <button className="cuenta-row" onClick={() => setShowPwdForm(v => !v)}>
          <span>🔒 Cambiar contraseña</span>
          <span className="cuenta-arrow">{showPwdForm ? '▲' : '▼'}</span>
        </button>

        {showPwdForm && (
          <form onSubmit={cambiarPassword} className="pwd-form">
            <input className="field" type="password" placeholder="Nueva contraseña"
              value={newPwd} onChange={e => setNewPwd(e.target.value)} autoComplete="new-password" />
            <input className="field" type="password" placeholder="Confirmar nueva contraseña"
              value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} autoComplete="new-password" />
            {pwdMsg && (
              <p className={`pwd-msg ${pwdMsg.type}`}>{pwdMsg.text}</p>
            )}
            <button className="btn btn-primary btn-full" type="submit" disabled={savingPwd || !newPwd || !confirmPwd}>
              {savingPwd ? 'Guardando…' : 'Actualizar contraseña'}
            </button>
          </form>
        )}
      </div>

      <button className="btn btn-danger btn-full" style={{ marginTop:'1.5rem' }} onClick={signOut}>
        Cerrar sesión
      </button>
    </div>
  )
}
