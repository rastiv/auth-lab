import { createContext } from 'react'
import type { Topic } from './flows'

/** The card the left panel explains right now, and how a card asks to be explained. */
export const ActiveCard = createContext<{ card: Topic | null; explain: (topic: Topic) => void }>({
  card: null,
  explain: () => {},
})

/** Steps inside a card (e.g. "Change" in the sign-in methods) belong to that card. */
export const CARD_OF: Partial<Record<Topic, Topic>> = {
  password: 'methods',
  'set-password': 'methods',
}
