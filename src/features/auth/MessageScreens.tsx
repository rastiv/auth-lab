import type { FaceExpression } from 'morphico'
import type { ReactNode } from 'react'
import { Button, LinkButton } from '@/ui/Button'
import { faceFor } from '@/ui/face/face-links'
import { FaceSlot } from '@/ui/face/FaceStage'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import styles from './AuthScreen.module.css'
import type { ScreenProps } from './screen-props'

/*
 * What a form leaves in its place once it's done: its own screens, so they
 * open over the form like any other screen (SignedOut). The address they
 * name is the shared one the form was sent with.
 */

/** A message screen: the face (in `mood`), a heading, the message and a way back. */
function Message({
  email,
  onEmailChange,
  mood,
  heading,
  back,
  children,
}: Omit<ScreenProps, 'onNavigate'> & {
  mood: FaceExpression
  heading: string
  /** The line under it, e.g. "Remembered it? Back to sign in". */
  back: ReactNode
  children: ReactNode
}) {
  const watched = useWatchedForm(email, onEmailChange, mood)
  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <FaceSlot {...watched.faceProps} />
        <h1 className={styles.heading}>{heading}</h1>
      </header>
      <div className={styles.done} role="status">
        {children}
      </div>
      <div className={styles.alternatives}>
        <p>{back}</p>
      </div>
    </div>
  )
}

function BackToSignIn({ onNavigate }: Pick<ScreenProps, 'onNavigate'>) {
  return (
    <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
      Back to sign in
    </LinkButton>
  )
}

/** Back to the empty form, to send it to another address. */
function DifferentEmail({
  onNavigate,
  onEmailChange,
  form,
}: Pick<ScreenProps, 'onNavigate' | 'onEmailChange'> & { form: 'sign-up' | 'forgot-password' | 'magic-link' }) {
  return (
    <LinkButton
      onClick={() => {
        onEmailChange('')
        onNavigate(form)
      }}
    >
      Use a different email
    </LinkButton>
  )
}

export function SignUpSent(props: ScreenProps) {
  return (
    <Message
      {...props}
      mood="excited"
      heading="Check your inbox"
      back={
        <>
          Already have an account?{' '}
          <LinkButton {...faceFor('smiling')} onClick={() => props.onNavigate('sign-in')}>
            Sign in
          </LinkButton>
        </>
      }
    >
      {/* The same whether or not the address already has an account
          (Better-Auth fakes the success), so no one can probe for accounts. */}
      <p>
        We sent a link to <strong>{props.email}</strong>.
        <br />
        Open it to confirm your address, and you're signed in.
      </p>
      <p className={styles.doneNote}>
        The link works for 1 hour.
        <br />
        Nothing there? Look in your spam folder.
      </p>
      <DifferentEmail {...props} form="sign-up" />
    </Message>
  )
}

export function ResetLinkSent(props: ScreenProps) {
  return (
    <Message
      {...props}
      mood="excited"
      heading="Check your inbox"
      back={
        <>
          Remembered it? <BackToSignIn {...props} />
        </>
      }
    >
      {/* The server answers the same for every address, so this can't say
          "we sent" outright: that would tell anyone who has an account. */}
      <p>
        If <strong>{props.email}</strong> has an account,
        <br />
        we sent it a link to choose a new password.
      </p>
      <p className={styles.doneNote}>
        The link works once, for 1 hour.
        <br />
        Nothing there? Look in your spam folder.
      </p>
      <DifferentEmail {...props} form="forgot-password" />
    </Message>
  )
}

export function PasswordChanged(props: ScreenProps) {
  return (
    // "Remembered it?" makes no sense once a new password is set.
    <Message {...props} mood="excited" heading="Password changed" back={<BackToSignIn {...props} />}>
      <p>
        Your password was changed
        <br />
        and every device was signed out.
        <br />
        Sign in with the new one.
      </p>
    </Message>
  )
}

export function ResetLinkDead(props: ScreenProps) {
  return (
    <Message
      {...props}
      mood="sad"
      heading="This link no longer works"
      back={
        <>
          Remembered it? <BackToSignIn {...props} />
        </>
      }
    >
      {/* Better-Auth deletes a used token, so "expired" and "used" look the
          same from here: the text covers both. */}
      <p>
        A reset link works once, for 1 hour.
        <br />
        This one has expired or was already used.
      </p>
      <Button fullWidth onClick={() => props.onNavigate('forgot-password')}>
        Send me a new link
      </Button>
    </Message>
  )
}

export function MagicLinkSent(props: ScreenProps) {
  return (
    <Message
      {...props}
      mood="excited"
      heading="Check your inbox"
      back={
        <>
          Prefer your password? <BackToSignIn {...props} />
        </>
      }
    >
      {/* Every address gets a link (a new one gets an account when it's
          opened), so "we sent" is true for all and tells no one anything. */}
      <p>
        We sent a sign-in link to <strong>{props.email}</strong>.
        <br />
        Open it, and you're signed in.
      </p>
      <p className={styles.doneNote}>
        The link works once, for 5 minutes.
        <br />
        Nothing there? Look in your spam folder.
      </p>
      <DifferentEmail {...props} form="magic-link" />
    </Message>
  )
}

/** Expired or already used (Better-Auth can't tell them apart). */
export function MagicLinkDead(props: ScreenProps) {
  return (
    <Message
      {...props}
      mood="sad"
      heading="This link no longer works"
      back={
        <>
          Prefer your password? <BackToSignIn {...props} />
        </>
      }
    >
      <p>
        A sign-in link works once, for 5 minutes.
        <br />
        This one has expired or was already used.
      </p>
      <Button fullWidth onClick={() => props.onNavigate('magic-link')}>
        Send me a new link
      </Button>
    </Message>
  )
}
