import { onAuthStateChanged, type User } from 'firebase/auth'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { conferirEnvios, refUsuario, useColetasRecentes, useDocumento, useRotas, type Item } from './dados'
import type { Coleta, Rota, Usuario } from './dominio'
import { auth } from './firebase'

export function useSessao() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u)
    if (u) {
      conferirEnvios()
      // Pede ao navegador para não apagar os dados quando faltar espaço no aparelho.
      navigator.storage?.persist?.().catch(() => {})
    }
  }), [])
  const perfil = useDocumento<Usuario>(user ? refUsuario(user.uid) : null)
  return { user, perfil }
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const mudar = () => setOnline(navigator.onLine)
    addEventListener('online', mudar)
    addEventListener('offline', mudar)
    return () => { removeEventListener('online', mudar); removeEventListener('offline', mudar) }
  }, [])
  return online
}

interface DadosMotorista {
  rotas: Item<Rota>[]
  coletas: Item<Coleta>[]
  carregando: boolean
  erro: string
}
const Contexto = createContext<DadosMotorista>({ rotas: [], coletas: [], carregando: true, erro: '' })
export const useDadosMotorista = () => useContext(Contexto)

/** Mantém as rotas e coletas recentes no aparelho, mesmo as que ainda não foram abertas. */
export function ProvedorMotorista({ uid, children }: { uid: string; children: ReactNode }) {
  const r = useRotas(uid)
  const c = useColetasRecentes(uid)
  return (
    <Contexto.Provider value={{ rotas: r.itens, coletas: c.itens, carregando: r.carregando || c.carregando, erro: r.erro || c.erro }}>
      {children}
    </Contexto.Provider>
  )
}
