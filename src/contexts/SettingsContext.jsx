import { createContext, useContext, useState } from 'react'

const SettingsCtx = createContext(null)
export const useSettings = () => useContext(SettingsCtx)

export function SettingsProvider({ children }) {
  const [unidad, setUnidadState] = useState(() => localStorage.getItem('wg_unidad') ?? 'kg')
  const [descansoDefault, setDescansoState] = useState(() => Number(localStorage.getItem('wg_descanso') ?? 90))

  function setUnidad(val) {
    setUnidadState(val)
    localStorage.setItem('wg_unidad', val)
  }

  function setDescansoDefault(val) {
    const n = Math.max(10, Math.min(600, Number(val)))
    setDescansoState(n)
    localStorage.setItem('wg_descanso', String(n))
  }

  function kgToDisplay(kg) {
    if (unidad === 'lb') return Math.round(kg * 2.20462 * 10) / 10
    return kg
  }

  function displayToKg(val) {
    if (unidad === 'lb') return Math.round((val / 2.20462) * 10) / 10
    return val
  }

  return (
    <SettingsCtx.Provider value={{ unidad, setUnidad, kgToDisplay, displayToKg, descansoDefault, setDescansoDefault }}>
      {children}
    </SettingsCtx.Provider>
  )
}
