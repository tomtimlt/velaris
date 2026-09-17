import { useEffect } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useLocalState } from '@/components/macro/hooks'

type Theme = 'light' | 'dark'

function initialTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/** Day/night toggle. `index.html` sets `.dark` pre-paint; this just keeps it in sync. */
export default function ThemeToggle() {
  const [theme, setTheme] = useLocalState<Theme>('ui:theme', initialTheme())

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  return (
    <button
      type="button"
      title={theme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors duration-150 hover:bg-bg-input hover:text-text-primary"
    >
      {theme === 'dark' ? <Moon size={14} strokeWidth={2} /> : <Sun size={14} strokeWidth={2} />}
    </button>
  )
}
