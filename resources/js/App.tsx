import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '@/lib/api'
import { EditorPage } from '@/pages/EditorPage'
import { LoginPage } from '@/pages/LoginPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { useAuth } from '@/stores/auth'
import type { User } from '@/stores/auth'

export default function App() {
  const { t } = useTranslation()
  const token = useAuth((s) => s.token)
  const user = useAuth((s) => s.user)
  // The only address besides the editor: the link from the "reset your password" email.
  const [resetting, setResetting] = useState(() => window.location.pathname === '/reset-password')
  const [notice, setNotice] = useState<string | null>(null)

  // Sayfa yenilendiğinde saklı token ile kullanıcıyı geri yükle.
  useEffect(() => {
    if (!token || user) return
    api
      .get<User>('/auth/me')
      .then(({ data }) => useAuth.setState({ user: data }))
      .catch(() => useAuth.getState().clear())
  }, [token, user])

  if (resetting) {
    const leave = (message: string | null) => {
      window.history.replaceState(null, '', '/')
      // A new password ends any session open in this browser; sign in again with it.
      if (message) useAuth.getState().clear()
      setNotice(message)
      setResetting(false)
    }
    return <ResetPasswordPage onDone={() => leave(t('reset.done'))} onCancel={() => leave(null)} />
  }
  if (!token) return <LoginPage notice={notice} />
  if (!user) return <div className="h-dvh bg-background" />
  return <EditorPage />
}
