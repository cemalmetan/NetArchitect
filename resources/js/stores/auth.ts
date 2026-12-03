import { create } from 'zustand'

export interface User {
  id: number
  name: string
  email: string
  /** Can edit the main list (the shared catalog). */
  is_admin?: boolean
  phone?: string | null
  /** Job title (e.g. Network engineer). */
  title?: string | null
  company_name?: string | null
  company_address?: string | null
  company_phone?: string | null
  company_email?: string | null
  company_website?: string | null
  /** Tax office / number. */
  company_tax?: string | null
  /** Uploaded company logo; the default logo is used when empty. */
  company_logo?: string | null
}

/** Default logo used in outputs. */
export const DEFAULT_LOGO = '/images/netarchitect-logo.svg'

/** Company info on outputs: logo, name and contact lines. */
export function companyInfo(user: User | null) {
  return {
    logo: user?.company_logo || DEFAULT_LOGO,
    name: user?.company_name ?? '',
    lines: [
      user?.company_address,
      [user?.company_phone, user?.company_email, user?.company_website].filter(Boolean).join(' · '),
      user?.company_tax,
    ].filter((line): line is string => Boolean(line)),
    /** The letterhead's "Prepared by": "Company · Full name". */
    preparer: [user?.company_name, user?.name].filter(Boolean).join(' · '),
  }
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
