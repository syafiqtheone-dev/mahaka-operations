import { useEffect, useState } from 'react'
import { LogIn, Loader2 } from 'lucide-react'
import { Button, Field, Input, Modal } from './ui'
import { signIn, signUp } from '../lib/auth'

/* ============================================================================
 * SIGN-IN DIALOG — editor authentication.
 * Preview visitors see the dashboard read-only; signing in unlocks editing.
 * ========================================================================== */

export function SignInDialog({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setError('')
      setBusy(false)
    }
  }, [open])

  const submit = async () => {
    setError('')
    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password)
        onSuccess('Signed in — editing enabled')
      } else {
        await signUp(email.trim(), password)
        onSuccess('Account created — check your email to confirm, then sign in')
      }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'signin' ? 'Editor Sign In' : 'Create Editor Account'}
      subtitle="Preview is read-only. Sign in to add and edit records."
      width="max-w-sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} icon={<LogIn className="h-4 w-4" />} onClick={submit}>
            {mode === 'signin' ? 'Sign in' : 'Sign up'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Email" required>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="editor@company.com" autoComplete="email" />
        </Field>
        <Field label="Password" required>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        </Field>
        {error && <p className="text-sm font-medium text-danger">{error}</p>}
        <button
          type="button"
          onClick={() => { setMode((m) => (m === 'signin' ? 'signup' : 'signin')); setError('') }}
          className="focus-ring text-xs font-medium text-accent hover:underline"
        >
          {mode === 'signin' ? 'Need an account? Create one' : 'Have an account? Sign in'}
        </button>
        {busy && <Loader2 className="hidden" />}
      </div>
    </Modal>
  )
}