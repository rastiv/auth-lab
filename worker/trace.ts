import { AsyncLocalStorage } from "node:async_hooks";
import type { Metric, TraceStep } from "../shared/trace";

// The live trace: what the server did for one request, sent back in the
// standard Server-Timing header (anyone can see it in DevTools, under Timing)
// and kept with the request's event in the activity log, where "Recent
// activity" shows it as a table.
//
// Server-Timing is a timing side channel without the network's jitter, so
// two rules keep it from telling whether an account exists:
// - Only a fixed set of steps is reported, listed for each endpoint, and they
//   come from code that runs the same way for every account (e.g. sign-in
//   hashes the password for an unknown email too).
// - Only steps whose cost doesn't depend on the account get a duration. A
//   user lookup is reported without one; there is no total either.
//
// PBKDF2 gets no duration either, for another reason: Workers stop the clock
// during pure CPU work (a guard against Spectre-style timing attacks), so in
// production it always read 0 ms. Its cost is measured separately: about
// 15 ms of CPU per 100,000 rounds (CLAUDE.md, "Password hashing").

/** Shown in DevTools next to each step. No commas or semicolons: they separate entries and fields. */
const DESCRIPTIONS: Record<Metric, string> = {
  "rate-limit": "Rate limit (D1)",
  turnstile: "Bot check (Turnstile)",
  user: "User lookup in D1 (time not shown)",
  pbkdf2: "PBKDF2 (CPU work: Workers stop the clock)",
  hibp: "Breach check (Have I Been Pwned)",
  session: "New session (D1)",
  "two-factor": "Two-factor code needed",
  token: "One-time token or pending sign-in (D1)",
  code: "Two-factor code check (D1)",
  "provider-token": "Code swapped for a token (Google or GitHub)",
  "provider-profile": "Profile and email (GitHub)",
};

/** These cost the same for every account and wait on I/O, so the clock runs; the rest get no time. */
const TIMED = new Set<Metric>([
  "rate-limit",
  "turnstile",
  "hibp",
  "session",
  "token",
  "code",
  "provider-token",
  "provider-profile",
]);

// A code sent after a right password: whoever sends one already knows it, so
// these steps can be timed. The pending sign-in (and an emailed code) are in
// the verification table, the app's secret and the backup codes in two_factor.
const TWO_FACTOR_STEPS: Metric[] = ["rate-limit", "token", "user", "code", "session"];

// The provider's answer: the state (in the verification table) proves the
// sign-in began here, then its code is swapped for a token and a profile.
const OAUTH_STEPS: Metric[] = [
  "rate-limit",
  "token",
  "provider-token",
  "provider-profile",
  "user",
  "session",
];

/**
 * The endpoints that send a trace, each with the steps it may report: any
 * other work it does is left out. Each must report the same steps whether or
 * not the account exists (worker/trace.test.ts checks both ways).
 */
const TRACED_PATHS = new Map<string, ReadonlySet<Metric>>(
  Object.entries({
    "/api/auth/sign-in/email": ["rate-limit", "turnstile", "user", "pbkdf2", "two-factor", "session"],
    // A taken address is looked up, breach-checked and hashed too; saving a
    // new user isn't a step it may report.
    "/api/auth/sign-up/email": ["rate-limit", "turnstile", "user", "hibp", "pbkdf2"],
    "/api/auth/two-factor/verify-totp": TWO_FACTOR_STEPS,
    "/api/auth/two-factor/verify-otp": TWO_FACTOR_STEPS,
    "/api/auth/two-factor/verify-backup-code": TWO_FACTOR_STEPS,
    // A redirect: the browser never reads this header, but the activity log
    // keeps the trace. A new address gets an account first; saving it isn't
    // a step this may report.
    "/api/auth/magic-link/verify": ["rate-limit", "token", "user", "session"],
    // Also redirects. Google's profile comes inside its ID token, so only
    // GitHub reads one; a new account (or a new link) isn't a step.
    "/api/auth/callback/github": OAUTH_STEPS,
    "/api/auth/callback/google": OAUTH_STEPS,
    // The link from the sign-up email: a signed token, checked without the database.
    "/api/auth/verify-email": ["rate-limit", "user", "session"],
    // PBKDF2 twice (the current password, then the new one); other sessions
    // end and this one is renewed.
    "/api/auth/change-password": ["rate-limit", "user", "hibp", "pbkdf2", "session"],
    // Every session ends; signing in again is up to the user.
    "/api/auth/reset-password": ["rate-limit", "token", "user", "hibp", "pbkdf2"],
    // Our own route (worker/index.ts): a password for a Google, GitHub or
    // magic-link account.
    "/api/set-password": ["user", "hibp", "pbkdf2"],
  } satisfies Record<string, Metric[]>).map(([path, steps]) => [path, new Set(steps)]),
);

type Trace = {
  /** The steps this endpoint may report. */
  allowed: ReadonlySet<Metric>;
  /** Each step's time in ms so far, in the order they first ran. */
  times: Map<Metric, number>;
  /** The steps as the response reports them, once it is ready. */
  finished: Promise<TraceStep[] | undefined>;
};

const storage = new AsyncLocalStorage<Trace>();

/** Runs `work` as step `metric` of the current request's trace, if it has one. */
export async function measure<T>(metric: Metric, work: () => Promise<T>): Promise<T> {
  const trace = storage.getStore();
  if (!trace?.allowed.has(metric)) return work();
  const start = performance.now();
  try {
    return await work();
  } finally {
    trace.times.set(metric, (trace.times.get(metric) ?? 0) + performance.now() - start);
  }
}

/**
 * The current request's trace as its response reports it, for the activity
 * log to keep with the event. Undefined outside a traced request; the promise
 * gives undefined if the request throws.
 */
export function finishedTrace() {
  return storage.getStore()?.finished;
}

/** Runs one request; the traced endpoints answer with a Server-Timing header. */
export async function withTrace(request: Request, handle: () => Promise<Response>) {
  const allowed = TRACED_PATHS.get(new URL(request.url).pathname);
  if (!allowed) return handle();
  let finish!: (steps: TraceStep[] | undefined) => void;
  const trace: Trace = {
    allowed,
    times: new Map(),
    finished: new Promise((resolve) => (finish = resolve)),
  };
  let response: Response;
  try {
    response = await storage.run(trace, handle);
  } catch (error) {
    finish(undefined);
    throw error;
  }
  // Taken now: work still running in the background (emails, the activity
  // log) never makes it into the trace, however soon it finishes; the
  // activity log waits for this and keeps the same steps.
  const steps = finalSteps(trace, response);
  finish(steps);
  const traced = new Response(response.body, response);
  traced.headers.append("Server-Timing", serverTiming(steps));
  return traced;
}

function finalSteps({ allowed, times }: Trace, response: Response): TraceStep[] {
  const cookies = response.headers.getSetCookie();
  const steps = new Map(times);
  // A session counts only if the browser gets it: with two-factor on,
  // Better-Auth makes one and deletes it again, keeping a pending sign-in.
  if (!cookies.some((cookie) => SESSION_COOKIE.test(cookie))) steps.delete("session");
  if (allowed.has("two-factor") && cookies.some((cookie) => TWO_FACTOR_COOKIE.test(cookie))) {
    steps.set("two-factor", 0);
  }
  return [...steps].map(([metric, ms]) => ({
    metric,
    ms: TIMED.has(metric) ? Math.round(ms * 10) / 10 : null,
  }));
}

function serverTiming(steps: TraceStep[]) {
  return steps
    .map(({ metric, ms }) => {
      const timing = ms === null ? "" : `;dur=${ms.toFixed(1)}`;
      return `${metric};desc="${DESCRIPTIONS[metric]}"${timing}`;
    })
    .join(", ");
}

// Set with a value (deleting a cookie sets it empty), with or without the
// __Secure- prefix of https.
const SESSION_COOKIE = /^(?:__Secure-)?better-auth\.session_token=[^;]/;
const TWO_FACTOR_COOKIE = /^(?:__Secure-)?better-auth\.two_factor=[^;]/;

// --- The database: every query, sorted by the table it reads or writes ---

function metricOfSql(sql: string): Metric | undefined {
  if (sql.includes('"rate_limit"')) return "rate-limit";
  if (/^\s*insert into "session"/i.test(sql)) return "session";
  if (/^\s*select\b[\s\S]*\bfrom "(user|account)"/i.test(sql)) return "user";
  if (sql.includes('"verification"')) return "token";
  // Not "two_factor_enabled", a column of the user table: the quote ends the name.
  if (sql.includes('"two_factor"')) return "code";
  return undefined;
}

const RUNS = new Set<PropertyKey>(["first", "run", "all", "raw"]);
/** The real statement behind a traced one: D1's batch() takes only real ones. */
const UNTRACED = new WeakMap<D1PreparedStatement, D1PreparedStatement>();

/**
 * The D1 binding, timing the queries a trace reports. Takes the binding
 * through a function, read on first use: when a Worker is uploaded,
 * Cloudflare runs its global scope without bindings (env.DB is undefined
 * then), and a Proxy needs an object to wrap.
 */
export function traceD1(binding: () => D1Database): D1Database {
  return new Proxy({} as D1Database, {
    get(_, property) {
      const target = binding();
      if (property === "prepare") {
        return (sql: string) => {
          const statement = target.prepare(sql);
          const metric = metricOfSql(sql);
          return metric ? traceStatement(statement, metric) : statement;
        };
      }
      if (property === "batch") {
        return (statements: D1PreparedStatement[]) =>
          target.batch(statements.map((statement) => UNTRACED.get(statement) ?? statement));
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function traceStatement(statement: D1PreparedStatement, metric: Metric): D1PreparedStatement {
  const traced = new Proxy(statement, {
    get(target, property) {
      if (property === "bind") {
        return (...values: unknown[]) => traceStatement(target.bind(...values), metric);
      }
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      if (RUNS.has(property)) {
        return (...args: unknown[]) => measure(metric, () => value.apply(target, args));
      }
      return value.bind(target);
    },
  });
  UNTRACED.set(traced, statement);
  return traced;
}

// --- Services on the internet, by host ---

// Resend is left out on purpose: most emails go in the background, and the
// password reset one only to addresses that have an account. An email sent
// while the user waits (the magic link) is measured where it's sent.
const HOSTS: Record<string, Metric> = {
  "challenges.cloudflare.com": "turnstile",
  "api.pwnedpasswords.com": "hibp",
  "github.com": "provider-token",
  "api.github.com": "provider-profile",
  "oauth2.googleapis.com": "provider-token",
};

/**
 * Where the wrapped fetch passes calls on: the real fetch. Tests put their
 * fakes here, under the wrapper, so a trace times them as it would the real
 * services.
 */
export const outside = { fetch: globalThis.fetch.bind(globalThis) };

// Better-Auth's captcha and breach-check plugins call the global fetch and
// take no other, so it is wrapped once here. Outside a trace it only passes
// the call on.
globalThis.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const metric = HOSTS[new URL(url).host];
  const passOn = () => outside.fetch(input, init);
  return metric ? measure(metric, passOn) : passOn();
};
