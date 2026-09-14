import { type FormEvent, useState } from 'react'
import { trpc } from '@/providers/trpc'
import BrandMark from '@/components/BrandMark'
import { writeBetaSession } from '@/lib/beta'

export default function BetaLogin({ onEnter }: { onEnter: () => void }) {
  const [uuid, setUuid] = useState('')
  const [error, setError] = useState('')
  const login = trpc.auth.login.useMutation({
    onSuccess: (data) => {
      writeBetaSession(data.id)
      onEnter()
    },
    onError: (err) => {
      setError(err.message || 'Unknown access key.')
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const value = uuid.trim()
    if (!value) {
      setError('Enter the access key you were given.')
      return
    }
    setError('')
    login.mutate({ uuid: value })
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg-app px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(ellipse 70% 50% at 50% 0%, rgb(109 40 217 / 0.22), transparent 60%)',
        }}
      />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-accent-solid text-white shadow-[0_0_24px_rgb(109_40_217_/_0.55)]">
            <BrandMark className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-[13px] font-bold uppercase tracking-[0.18em] text-text-primary">
            FuckTrader
          </h1>
          <p className="mt-5 text-[22px] font-extrabold uppercase tracking-[0.12em] text-accent">
            BETA TESTING VERSION !
          </p>
          <p className="mt-2 max-w-[34ch] text-body text-text-secondary">
            Invite only. Paste the UUID you received to open the terminal.
          </p>
        </div>

        <form onSubmit={submit} className="ui-card p-5">
          <label className="flex flex-col gap-1.5">
            <span className="text-section-label uppercase text-text-secondary">Access key</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              value={uuid}
              onChange={(e) => {
                setUuid(e.target.value)
                if (error) setError('')
              }}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="h-10 rounded-md border border-border bg-bg-input px-3 font-mono text-[12px] text-text-primary outline-none transition-colors placeholder:text-text-disabled focus:border-border-strong"
            />
          </label>
          {error ? <p className="mt-2 text-mono-sm text-down">{error}</p> : null}
          <button
            type="submit"
            disabled={login.isPending}
            className="mt-4 h-10 w-full rounded-md bg-accent-solid text-[12px] font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-50"
          >
            {login.isPending ? 'Checking' : 'Enter terminal'}
          </button>
        </form>
      </div>
    </div>
  )
}