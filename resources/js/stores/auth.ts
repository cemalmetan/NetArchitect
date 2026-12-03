import { create } from 'zustand'

export interface User {
  id: number
  name: string
  email: string
  /** Ana listeyi (ortak katalog) düzenleyebilir. */
  is_admin?: boolean
}

const KEY = 'na.token'

interface AuthState {
  token: string | null
  user: User | null
  setSession: (token: string, user: User) => void
  setToken: (token: string) => void
  clear: () => void
}

export const useAuth = create<AuthState>((set) => ({
  token: localStorage.getItem(KEY),
  user: null,
  setSession: (token, user) => {
    localStorage.setItem(KEY, token)
    set({ token, user })
  },
  setToken: (token) => {
    localStorage.setItem(KEY, token)
    set({ token })
  },
  clear: () => {
    localStorage.removeItem(KEY)
    set({ token: null, user: null })
  },
}))
