import {
  BellRing,
  Cookie,
  Database,
  FileKey,
  Fingerprint,
  History,
  Hourglass,
  KeyRound,
  Link2,
  LockKeyhole,
  LogOut,
  Mail,
  MailCheck,
  MapPin,
  MonitorSmartphone,
  QrCode,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlink,
  UserRound,
} from 'lucide-react'
import { AUTH_EVENT_RETENTION_DAYS } from '@shared/auth-events'
import type { Flow } from '@/ui/FlowDiagram'

/**
 * What the left panel explains: the part of the page in use (the nearest
 * element with data-topic around the focus or the click).
 */
export type Topic =
  | 'session'
  | 'methods'
  | 'password'
  | 'set-password'
  | 'two-factor'
  | 'alerts'
  | 'devices'
  | 'activity'

// What the server really does, step by step. Keep in sync with worker/.
export const ACCOUNT_FLOWS: Record<Topic, Flow> = {
  session: {
    title: "You're signed in",
    subtitle: 'How every request from this page proves it is you.',
    steps: [
      {
        icon: Cookie,
        title: 'Session cookie',
        caption: "Sent with every request. HttpOnly, so scripts on the page can't read it.",
      },
      {
        icon: Database,
        title: 'Session looked up',
        caption: 'Found in the database. It lasts 7 days and renews once a day while you use it.',
      },
      {
        icon: UserRound,
        title: 'Your data only',
        caption: 'The server takes the user from the session, never from what the page sends.',
      },
      {
        icon: LogOut,
        title: 'Signing out',
        caption: 'Deletes the session on the server, so even a copied cookie stops working.',
      },
    ],
  },
  methods: {
    title: 'Your sign-in methods',
    subtitle: 'Several ways in, one account.',
    steps: [
      {
        icon: UserRound,
        title: 'One account',
        caption: 'Password, Google and GitHub are all linked to the same user.',
      },
      {
        icon: Link2,
        title: 'Linked by email',
        caption: 'Signing in with Google or GitHub using this verified address adds it here.',
      },
      {
        icon: LockKeyhole,
        title: 'Provider tokens',
        caption: "Stored encrypted. Google's ID token is not kept at all.",
      },
      {
        icon: Unlink,
        title: 'Removing a method',
        caption: "Needs a sign-in within the last day. Your only method can't be removed.",
      },
      {
        icon: Mail,
        title: 'Magic links',
        caption: "They always work with your verified email, so they aren't listed.",
      },
    ],
  },
  password: {
    title: 'Changing your password',
    subtitle: 'Why it asks for the current one first.',
    steps: [
      {
        icon: LockKeyhole,
        title: 'Current password',
        caption: "Checked first, so someone with only your session can't lock you out.",
      },
      {
        icon: ScanSearch,
        title: 'Breach check',
        caption: 'Passwords leaked in known breaches are refused. Only 5 characters of a hash leave.',
      },
      {
        icon: Fingerprint,
        title: 'New hash',
        caption: 'A new PBKDF2 hash replaces the old one. The password itself is never stored.',
      },
      {
        icon: LogOut,
        title: 'Other devices signed out',
        caption: 'Their sessions are deleted. This one stays signed in.',
      },
      {
        icon: MailCheck,
        title: 'Email to you',
        caption: "If it wasn't you who changed it, you find out right away.",
      },
    ],
  },
  'set-password': {
    title: 'Adding a password',
    subtitle: 'For accounts made with Google, GitHub or a magic link.',
    steps: [
      {
        icon: UserRound,
        title: 'Already signed in',
        caption: 'Signing in proved the email is yours, so no link is needed.',
      },
      {
        icon: Hourglass,
        title: 'A recent sign-in',
        caption: "Within the last day, so an old stolen session can't add one.",
      },
      {
        icon: KeyRound,
        title: 'Your new password',
        caption: 'At least 15 characters, checked against known breaches, stored as a PBKDF2 hash.',
      },
      {
        icon: MailCheck,
        title: 'Email to you',
        caption: "If it wasn't you, a password reset takes the account back.",
      },
      {
        icon: Smartphone,
        title: 'Two-factor unlocked',
        caption: 'It protects password sign-in, so it needs a password first.',
      },
    ],
  },
  'two-factor': {
    title: 'Two-factor authentication',
    subtitle: 'A second proof after the password.',
    steps: [
      {
        icon: LockKeyhole,
        title: 'Password to change it',
        caption: 'Turning it on or off asks for your password, not just a session.',
      },
      {
        icon: QrCode,
        title: 'Shared secret',
        caption: 'The QR code holds a secret only your app and the server know. Stored encrypted.',
      },
      {
        icon: Smartphone,
        title: 'A code proves the scan',
        caption: 'It turns on only after a code from your app matches.',
      },
      {
        icon: FileKey,
        title: 'Backup codes',
        caption: '10 one-time codes for a lost phone. Shown once, stored encrypted.',
      },
      {
        icon: ShieldAlert,
        title: 'Password sign-in only',
        caption: 'Google and GitHub have their own 2FA; magic links rely on your inbox.',
      },
    ],
  },
  alerts: {
    title: 'Sign-in alerts',
    subtitle: 'How a new browser is spotted.',
    steps: [
      {
        icon: Cookie,
        title: 'A token per browser',
        caption: 'A random token in a cookie, renewed at each sign-in, kept up to 400 days.',
      },
      {
        icon: Database,
        title: 'Only its hash stored',
        caption: 'The server keeps a SHA-256 of it, linked to your account.',
      },
      {
        icon: ScanSearch,
        title: 'Unknown token',
        caption: 'A new browser, a private window or cleared cookies: none has a known token.',
      },
      {
        icon: BellRing,
        title: 'Email to you',
        caption: 'Which device, roughly where and how, so you can act if it was not you.',
      },
    ],
  },
  devices: {
    title: "Where you're signed in",
    subtitle: 'Each row is a session in the database.',
    steps: [
      {
        icon: MonitorSmartphone,
        title: 'A session per browser',
        caption: 'Shown by browser and system only. Its token never reaches this page.',
      },
      {
        icon: LogOut,
        title: 'Signing a device out',
        caption: 'Deletes its session. Its cookie stops working on its next request.',
      },
      {
        icon: ShieldCheck,
        title: 'Everywhere else',
        caption: 'Deletes every session but this one. Changing your password does it too.',
      },
    ],
  },
  activity: {
    title: 'Recent activity',
    subtitle: "Your account's security log.",
    steps: [
      {
        icon: History,
        title: 'Every security event',
        caption: 'Sign-ins, failed attempts and setting changes, recorded as they happen.',
      },
      {
        icon: MapPin,
        title: 'Approximate place',
        caption: "From Cloudflare's network data. With a VPN you see the VPN's location.",
      },
      {
        icon: ShieldAlert,
        title: 'Wrong 2FA code',
        caption: 'Someone knew your password. If it was not you, change it.',
      },
      {
        icon: Trash2,
        title: `Kept ${AUTH_EVENT_RETENTION_DAYS} days`,
        caption: 'A daily job deletes older entries.',
      },
    ],
  },
}
