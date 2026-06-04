import { createContext, useContext, useState } from 'react'

const SettingsCtx = createContext(null)
export const useSettings = () => useContext(SettingsCtx)

export function SettingsProvider({ children }) {
  const [unidad, setUnidadState] = useState(() => localStorage.getItem('wg_unidad') ?? 'kg')

  function setUnidad(val) {
    setUnidadState(val)
    localStorage.setItem('wg_unidad', val)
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
    <SettingsCtx.Provider value={{ unidad, setUnidad, kgToDisplay, displayToKg }}>
      {children}
    </SettingsCtx.Provider>
  )
}
