import { Languages, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/stores/theme'

/** Theme and language switch buttons; shared by the login screen and the editor. */
export function TopBarActions() {
  const { t, i18n } = useTranslation()
  const { theme, toggle } = useTheme()
  const isTr = i18n.language.startsWith('tr')

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('actions.theme')}
        title={t('actions.theme')}
        onClick={toggle}
      >
        {theme === 'dark' ? <Sun /> : <Moon />}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('actions.language')}
        title={t('actions.language')}
        onClick={() => void i18n.changeLanguage(isTr ? 'en' : 'tr')}
      >
        <Languages />
        {isTr ? 'TR' : 'EN'}
      </Button>
    </>
  )
}
