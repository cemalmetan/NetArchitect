import axios from 'axios'
import type { InternalAxiosRequestConfig } from 'axios'
import { useAuth } from '@/stores/auth'

export const api = axios.create({
  baseURL: '/api',
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = useAuth.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Aynı anda birden fazla istek 401 alırsa tek bir yenileme isteği paylaşılır.
let refreshing: Promise<string> | null = null

function refreshToken(): Promise<string> {
  refreshing ??= api
    .post<{ access_token: string }>('/auth/refresh')
    .then(({ data }) => {
      useAuth.getState().setToken(data.access_token)
      return data.access_token
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = axios.isAxiosError(error)
      ? (error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined)
      : undefined
    const url = config?.url ?? ''
    const isAuthCall = url.endsWith('/auth/login') || url.endsWith('/auth/refresh')

    if (!config || error.response?.status !== 401 || isAuthCall) return Promise.reject(error)

    // Erişim token'ının süresi dolmuş olabilir: bir kez yenileyip isteği tekrarla.
    // Yenileme de reddedilirse oturum gerçekten bitmiştir.
    if (!config.retried && useAuth.getState().token) {
      config.retried = true
      try {
        await refreshToken()
        return api(config)
      } catch {
        // aşağıda oturumu kapat
      }
    }
    useAuth.getState().clear()
    return Promise.reject(error)
  },
)
