// The live trace's vocabulary: what the server did for one request
// (worker/trace.ts), as its Server-Timing header and the activity log report it.

/** The steps a trace can report, a fixed set: nothing else ever leaves the server. */
export type Metric =
  | 'rate-limit'
  | 'turnstile'
  | 'user'
  | 'pbkdf2'
  | 'hibp'
  | 'session'
  | 'two-factor'
  | 'token'
  | 'code'
  | 'provider-token'
  | 'provider-profile'

/**
 * One step of a finished trace, in the order the steps first ran: its time in
 * ms, or null where none is given (a time that could depend on the account).
 */
export type TraceStep = { metric: Metric; ms: number | null }
