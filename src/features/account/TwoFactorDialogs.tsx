import { useState, type FormEvent, type ReactNode } from 'react'
import { renderSVG } from 'uqr'
import { oneTimeCodeSchema, validate } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { CodeField } from '@/ui/CodeField'
import { Dialog } from '@/ui/Dialog'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { PasswordField } from '@/ui/TextField'
import styles from './Dialogs.module.css'

// The server's answers, shown under the field they are about. Short: a
// field's error slot holds one line.
const ERRORS: Record<string, string> = {
  INVALID_PASSWORD: "That isn't your password.",
  // Usually a leftover entry from an earlier setup: apps keep both under the same name.
  INVALID_CODE: "Doesn't match. Use the newest auth-lab entry in your app.",
}

function messageOf(error: { code?: string; status?: number }) {
  if (error.code && ERRORS[error.code]) return ERRORS[error.code]
  return error.status === 429 ? 'Too many tries. Wait a few seconds.' : "That didn't work. Try again."
}

const keepEmail = () => {}

type Watched = ReturnType<typeof useWatchedForm>

/** Face, heading and a line under it, then the step's content: like the sign-in screens. */
function Step({
  watched,
  heading,
  lead,
  children,
}: {
  watched: Watched
  heading: string
  lead: ReactNode
  children: ReactNode
}) {
  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h2 className={styles.heading}>{heading}</h2>
        <p className={styles.lead}>{lead}</p>
      </header>
      {children}
    </div>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div className={styles.submit}>
      <Button type="submit" fullWidth busy={busy}>
        {children}
      </Button>
    </div>
  )
}

type Setup = { totpURI: string; backupCodes: string[] }

/**
 * Turning 2FA on: pick the method and confirm with the password; for an
 * authenticator app, scan the QR code and prove it with a code (2FA stays
 * off until then); then save the backup codes, shown only this once.
 */
export function TurnOnTwoFactorDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [step, setStep] = useState<'choose' | 'scan' | 'codes' | 'email-on'>('choose')
  const [method, setMethod] = useState<'app' | 'email'>('app')
  const [setup, setSetup] = useState<Setup>()
  const [passwordError, setPasswordError] = useState<string>()
  const [codeError, setCodeError] = useState<string>()
  const busy = useBusy()
  const watched = useWatchedForm(email, keepEmail)

  async function handleChoose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (!password) {
      setPasswordError('Enter your password.')
      return watched.fail()
    }
    setPasswordError(undefined)
    busy.start()
    const { data, error } = await authClient.twoFactor.enable({
      password,
      method: method === 'email' ? 'otp' : 'totp',
    })
    await busy.stop()
    if (error) {
      setPasswordError(messageOf(error))
      if (error.code === 'INVALID_PASSWORD') watched.clearPassword()
      return watched.fail()
    }
    if (data.method === 'totp') {
      setSetup(data)
      setStep('scan')
    } else {
      // Email codes are on right away.
      setStep('email-on')
      void watched.succeed()
    }
  }

  async function handleCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code'))
    const invalid = validate(oneTimeCodeSchema, { code }).code
    setCodeError(invalid)
    if (invalid) return watched.fail()
    busy.start()
    const { error } = await authClient.twoFactor.verifyTotp({ code })
    await busy.stop()
    if (error) {
      setCodeError(messageOf(error))
      if (error.code === 'INVALID_CODE') watched.clearCode()
      return watched.fail()
    }
    setStep('codes')
    void watched.succeed()
  }

  let content
  if (step === 'choose') {
    content = (
      <Step
        watched={watched}
        heading="Turn on two-factor authentication"
        lead="After your password, signing in will also ask for a code."
      >
        <form
          {...watched.formProps}
          className={styles.form}
          onSubmit={handleChoose}
          // Typing again: the last error is over.
          onChange={() => {
            watched.edited()
            setPasswordError(undefined)
          }}
          noValidate
        >
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Where should the code come from?</legend>
            <label className={`${styles.choice} ${method === 'app' ? styles.chosen : ''}`}>
              <input
                type="radio"
                name="method"
                checked={method === 'app'}
                onChange={() => setMethod('app')}
              />
              <span>
                <span className={styles.choiceTitle}>Authenticator app (recommended)</span>
                <span className={styles.choiceText}>
                  An app on your phone. Someone who gets into your email still can't sign in.
                </span>
              </span>
            </label>
            <label className={`${styles.choice} ${method === 'email' ? styles.chosen : ''}`}>
              <input
                type="radio"
                name="method"
                checked={method === 'email'}
                onChange={() => setMethod('email')}
              />
              <span>
                <span className={styles.choiceTitle}>Code by email (weaker)</span>
                <span className={styles.choiceText}>
                  Nothing to install, but whoever controls your inbox has both factors.
                </span>
              </span>
            </label>
          </fieldset>
          <input type="email" name="username" value={email} autoComplete="username" hidden readOnly />
          <PasswordField
            {...watched.passwordProps}
            label="Your password"
            name="password"
            autoComplete="current-password"
            error={passwordError}
          />
          <Submit busy={busy.active}>
            {busy.active ? 'Checking…' : 'Continue'}
          </Submit>
        </form>
      </Step>
    )
  } else if (step === 'scan' && setup) {
    content = (
      <Step
        watched={watched}
        heading="Scan the QR code"
        lead="In your authenticator app, add an account and scan this. No app yet? Google Authenticator, 2FAS and Bitwarden Authenticator are free."
      >
        <form
          {...watched.formProps}
          className={styles.form}
          onSubmit={handleCode}
          // Typing again: the last error is over.
          onChange={() => {
            watched.edited()
            setCodeError(undefined)
          }}
          noValidate
        >
          <QrCode totpURI={setup.totpURI} />
          <CodeField
            {...watched.codeProps}
            // A new key after a wrong code: empty boxes (see clearCode).
            key={watched.codeResets}
            autoFocus
            label="The 6-digit code the app shows"
            name="code"
            mask="999999"
            error={codeError}
          />
          <Submit busy={busy.active}>
            {busy.active ? 'Checking…' : 'Turn on'}
          </Submit>
        </form>
      </Step>
    )
  } else if (step === 'codes' && setup) {
    content = (
      <Step
        watched={watched}
        heading="Save your backup codes"
        lead="Two-factor authentication is on. If you lose your phone, each code signs you in once. They won't be shown again."
      >
        <BackupCodes codes={setup.backupCodes} onDone={onClose} />
      </Step>
    )
  } else {
    content = (
      <Step
        watched={watched}
        heading="Two-factor authentication is on"
        lead={
          <>
            From now on, signing in with your password also asks for a code we email to{' '}
            <strong>{email}</strong>.
          </>
        }
      >
        <Button fullWidth onClick={onClose}>
          Done
        </Button>
      </Step>
    )
  }

  return (
    <Dialog label="Turn on two-factor authentication" onClose={onClose}>
      {content}
    </Dialog>
  )
}

/** Turning 2FA off asks for the password, so a stolen session alone can't do it. */
export function TurnOffTwoFactorDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [passwordError, setPasswordError] = useState<string>()
  const busy = useBusy()
  const watched = useWatchedForm(email, keepEmail)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    if (!password) {
      setPasswordError('Enter your password.')
      return watched.fail()
    }
    setPasswordError(undefined)
    busy.start()
    const { error } = await authClient.twoFactor.disable({ password })
    await busy.stop()
    if (error) {
      setPasswordError(messageOf(error))
      if (error.code === 'INVALID_PASSWORD') watched.clearPassword()
      return watched.fail()
    }
    onClose()
  }

  return (
    <Dialog label="Turn off two-factor authentication" onClose={onClose}>
      <Step
        watched={watched}
        heading="Turn off two-factor authentication"
        lead="Signing in will ask only for your password. Your backup codes stop working."
      >
        <form
          {...watched.formProps}
          className={styles.form}
          onSubmit={handleSubmit}
          // Typing again: the last error is over.
          onChange={() => {
            watched.edited()
            setPasswordError(undefined)
          }}
          noValidate
        >
          <input type="email" name="username" value={email} autoComplete="username" hidden readOnly />
          <PasswordField
            {...watched.passwordProps}
            label="Your password"
            name="password"
            autoComplete="current-password"
            error={passwordError}
            autoFocus
          />
          <Submit busy={busy.active}>
            {busy.active ? 'Turning off…' : 'Turn off'}
          </Submit>
        </form>
      </Step>
    </Dialog>
  )
}

/** The QR code, and its key spelled out for when scanning isn't possible. */
function QrCode({ totpURI }: { totpURI: string }) {
  // An <img> with a data URI, not injected markup: the SVG can't run script.
  const image = `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(totpURI))}`
  const secret = new URL(totpURI).searchParams.get('secret') ?? ''
  return (
    <div className={styles.qr}>
      <img src={image} alt="QR code for your authenticator app" width={168} height={168} />
      <span className={styles.secretLabel}>Can't scan it? Enter this key:</span>
      <code className={styles.secret}>{secret.replace(/(.{4})/g, '$1 ').trim()}</code>
    </div>
  )
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(codes.join('\n'))
    setCopied(true)
  }

  return (
    <>
      <ul className={styles.codes}>
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <Button variant="secondary" fullWidth onClick={copy}>
          {copied ? 'Copied' : 'Copy all'}
        </Button>
        <Button fullWidth onClick={onDone}>
          I've saved them
        </Button>
      </div>
    </>
  )
}
