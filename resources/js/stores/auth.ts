import { create } from 'zustand'

export interface User {
  id: number
  name: string
  email: string
  /** Ana listeyi (ortak katalog) düzenleyebilir. */
  is_admin?: boolean
  phone?: string | null
  /** Unvan (ör. Ağ uzmanı). */
  title?: string | null
  company_name?: string | null
  company_address?: string | null
  company_phone?: string | null
  company_email?: string | null
  company_website?: string | null
  /** Vergi dairesi / numarası. */
  company_tax?: string | null
  /** Yüklenen firma logosu; boşsa varsayılan logo kullanılır. */
  company_logo?: string | null
}

/** Çıktılarda kullanılan varsayılan logo. */
export const DEFAULT_LOGO = '/images/netarchitect-logo.svg'

/** Çıktılardaki firma bilgisi: logo, ad ve iletişim satırları. */
export function companyInfo(user: User | null) {
  return {
    logo: user?.company_logo || DEFAULT_LOGO,
    name: user?.company_name ?? '',
    lines: [
      user?.company_address,
      [user?.company_phone, user?.company_email, user?.company_website].filter(Boolean).join(' · '),
      user?.company_tax,
    ].filter((line): line is string => Boolean(line)),
    /** Antetteki "Hazırlayan": "Firma · Ad Soyad". */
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
