import axios from 'axios'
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

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Süresi dolmuş / geçersiz token: oturumu kapat (giriş isteğinin kendi 401'i hariç).
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.endsWith('/auth/login')
    ) {
      useAuth.getState().clear()
    }
    return Promise.reject(error)
  },
)
