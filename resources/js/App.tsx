import { useEffect } from 'react'
import { api } from '@/lib/api'
import { EditorPage } from '@/pages/EditorPage'
import { LoginPage } from '@/pages/LoginPage'
import { useAuth } from '@/stores/auth'
import type { User } from '@/stores/auth'

export default function App() {
  const token = useAuth((s) => s.token)
  const user = useAuth((s) => s.user)

  // Sayfa yenilendiğinde saklı token ile kullanıcıyı geri yükle.
  useEffect(() => {
    if (!token || user) return
    api
      .get<User>('/auth/me')
      .then(({ data }) => useAuth.setState({ user: data }))
      .catch(() => useAuth.getState().clear())
  }, [token, user])

  if (!token) return <LoginPage />
  if (!user) return <div className="h-dvh bg-background" />
  return <EditorPage />
}
