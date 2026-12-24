import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { env } from './env';
import {
	resolveApiBaseUrl,
	parseGoogleLoginBody,
	type AuthUser,
	type GoogleLoginResult,
} from './auth-helpers';
import { clearAIConfig } from './ai/storage';
import { resetAIConfigStore } from './ai/ai-config-store';

const API_BASE_URL = resolveApiBaseUrl(env.PUBLIC_API_URL);

/**
 * Maximum number of delayed retries after a transient `/auth/session`
 * revalidation failure (5xx, network error, unparseable body) on the
 * optimistic sharedUser path. A transient failure leaves `revalidated`
 * false, which blocks AI config hydration and Start — without a retry,
 * the user would need a full page reload or auth cycle to recover. The
 * retry is bounded to avoid hammering the server if the failure is
 * persistent.
 */
const REVALIDATE_MAX_RETRIES = 3;
const REVALIDATE_RETRY_DELAY_MS = 5_000;

declare global {
	interface Window {
		__PROCYON_INITIAL_AUTH_USER__?: AuthUser | null;
	}
}

/**
 * Custom event name used to synchronise auth state across independent React
 * islands in Astro's island architecture.  Each `useAuth()` hook instance
 * dispatches this event on login/logout and listens for it so that all
 * mounted islands stay in sync without a shared React context.
 */
export const AUTH_CHANGE_EVENT = 'procyon-auth-change';

/**
 * Tells every island that the session is being checked again, so none of them
 * may trust its user until the next {@link AUTH_CHANGE_EVENT}.
 */
export const SESSION_RECHECK_EVENT = 'procyon-session-recheck';

interface AuthChangeDetail {
	user: AuthUser | null;
}

/**
 * Module-level snapshot of the latest auth user, updated on every
 * {@link dispatchAuthChange}. Late-mounting React islands read this on
 * mount via {@link getSharedAuthUser} to recover auth state from a
 * sibling island whose AUTH_CHANGE_EVENT fired before this island
 * registered its listener — DOM events are not replayable, so without
 * this snapshot a late island whose own fetchSession() transiently
 * fails would never learn the user is authenticated.
 */
let sharedAuthUser: AuthUser | null = null;

export function getSharedAuthUser(): AuthUser | null {
	return sharedAuthUser;
}

/**
 * Resets the shared auth snapshot. Intended only for test isolation —
 * the module-level variable persists across renderHook instances.
 */
export function __resetSharedAuthUserForTests(): void {
	sharedAuthUser = null;
}

function dispatchAuthChange(user: AuthUser | null): void {
	sharedAuthUser = user;
	try {
		globalThis.dispatchEvent(
			new CustomEvent<AuthChangeDetail>(AUTH_CHANGE_EVENT, { detail: { user } })
		);
	} catch {
		// ignore (SSR / test environments without DOM)
	}
}

/**
 * Returns auth headers for API requests.
 * In the cookie-only auth model, auth is handled by HttpOnly cookies
 * sent automatically with `credentials: 'include'`. This function
 * returns empty headers for backward compatibility with existing callers.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
	return {};
}

/**
 * Outcome of a `/auth/session` revalidation request.
 *
 * - `ok` — the server confirmed an authenticated session and returned the
 *   user.
 * - `unauthenticated` — the server returned 401, confirming the session is
 *   genuinely gone (expired/signed out). Callers may safely sign out local
 *   state and broadcast to sibling islands.
 * - `error` — a transient failure (non-401 non-2xx response, network error,
 *   or unparseable body). The session's true state is unknown, so callers
 *   that hold an optimistic user must preserve it rather than treat this as
 *   a confirmed sign-out.
 */
type SessionResult =
	| { status: 'ok'; user: AuthUser }
	| { status: 'unauthenticated' }
	| { status: 'error' };

async function fetchSession(): Promise<SessionResult> {
	try {
		const res = await fetch(`${API_BASE_URL}/auth/session`, {
			credentials: 'include',
		});
		// 401 is the only status the endpoint uses to signal a confirmed
		// missing/expired session. Any other non-2xx (e.g. 500) is a
		// transient server error — must not be treated as sign-out.
		if (res.status === 401) return { status: 'unauthenticated' };
		if (!res.ok) return { status: 'error' };
		try {
			const data = (await res.json()) as { user: AuthUser };
			return { status: 'ok', user: data.user };
		} catch {
			return { status: 'error' };
		}
	} catch {
		return { status: 'error' };
	}
}

let lastRecheck = 0;

/**
 * Check the session again and tell every island the answer. For a page that
 * the browser brought back from its back/forward cache, where the user may
 * have signed out or in since. Until the server answers, `revalidated` is
 * false everywhere and the AI key is gone. A transient failure is retried
 * until then: giving up would leave a restored game without its AI, and a
 * reload would lose the game. Only the last check counts: a newer one stops
 * the ones before it.
 */
export async function recheckSession(): Promise<void> {
	const recheck = ++lastRecheck;
	resetAIConfigStore();
	globalThis.dispatchEvent(new Event(SESSION_RECHECK_EVENT));
	let result = await fetchSession();
	while (result.status === 'error' && recheck === lastRecheck) {
		await new Promise(resolve =>
			setTimeout(resolve, REVALIDATE_RETRY_DELAY_MS)
		);
		if (recheck === lastRecheck) result = await fetchSession();
	}
	if (recheck !== lastRecheck) return;
	if (result.status === 'unauthenticated') {
		clearAIConfig();
		resetAIConfigStore();
	}
	dispatchAuthChange(result.status === 'ok' ? result.user : null);
}

async function postGoogleLogin(idToken: string): Promise<GoogleLoginResult> {
	try {
		const res = await fetch(`${API_BASE_URL}/auth/google`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			credentials: 'include',
			body: JSON.stringify({ id_token: idToken }),
		});
		const bodyText = await res.text();
		return parseGoogleLoginBody(res.status, bodyText);
	} catch {
		return { success: false, error: 'Network error. Please try again.' };
	}
}

async function postLogout(): Promise<boolean> {
	try {
		const res = await fetch(`${API_BASE_URL}/auth/logout`, {
			method: 'POST',
			credentials: 'include',
		});
		return res.ok;
	} catch {
		return false;
	}
}

export interface UseAuthOptions {
	initialUser?: AuthUser | null;
}

/**
 * The session fields feature hooks consume from `useAuth()`. Callers share a
 * single `useAuth()` result with several hooks so each one does not mount its
 * own `/auth/session` fetch.
 */
export interface AuthSnapshot {
	user: AuthUser | null;
	loading: boolean;
	revalidated: boolean;
	isAuthenticated: boolean;
}

interface InitialAuthState {
	user: AuthUser | null;
	hasServerSnapshot: boolean;
}

function getInitialAuthState(options?: UseAuthOptions): InitialAuthState {
	if (options && 'initialUser' in options) {
		return {
			user: options.initialUser ?? null,
			hasServerSnapshot: true,
		};
	}

	if (
		typeof window !== 'undefined' &&
		'__PROCYON_INITIAL_AUTH_USER__' in window
	) {
		return {
			user: window.__PROCYON_INITIAL_AUTH_USER__ ?? null,
			hasServerSnapshot: true,
		};
	}

	return { user: null, hasServerSnapshot: false };
}

export function useAuth(options?: UseAuthOptions) {
	const initialAuthState = getInitialAuthState(options);
	const [user, setUser] = useState<AuthUser | null>(
		() => initialAuthState.user
	);
	const [loading, setLoading] = useState(() => {
		if (initialAuthState.user) return false;
		return true;
	});
	// Whether the current `user` (or its confirmed absence) has been
	// validated by a server-side check — SSR snapshot, a successful
	// `fetchSession()`, a login, or a sibling AUTH_CHANGE_EVENT — rather
	// than merely adopted from the module-level `sharedAuthUser` snapshot.
	// The shared snapshot is per-tab and goes stale on cross-tab sign-out
	// or passive cookie expiry; adopting it sets `user`/`loading=false`
	// immediately, which previously let `useAIConfigHydration` reuse an
	// already-hydrated AI config store and send the previous user's raw
	// API key to an AI provider before the background `fetchSession()`
	// returned 401 and reset the store. AI hydration/start must gate on
	// this flag so a stale snapshot cannot authorize key use.
	const [revalidated, setRevalidated] = useState(
		() => initialAuthState.hasServerSnapshot
	);

	useEffect(() => {
		let mounted = true;
		// Tracks whether an AUTH_CHANGE_EVENT from a sibling island arrived
		// before this island's own fetchSession() resolved. If so, the event
		// already set the user, and a late-arriving fetch result (e.g. null
		// from a transient network failure) must not clobber it.
		let eventReceived = false;
		// Timer handle for the sharedUser revalidation retry. Cleared on
		// cleanup and when a sibling AUTH_CHANGE_EVENT supersedes the
		// revalidation.
		let revalidateTimer: ReturnType<typeof setTimeout> | null = null;

		const shouldFetchSession = !initialAuthState.user;

		if (shouldFetchSession) {
			// Check the shared auth snapshot before fetching. A sibling
			// island may have dispatched AUTH_CHANGE_EVENT before this
			// island mounted — the DOM event is not replayable, so read
			// the module-level snapshot to recover. Without this, a late
			// island whose own fetchSession() transiently fails would
			// never learn the user is authenticated, permanently
			// suppressing features like play-history save.
			//
			// The snapshot is an optimization, not a substitute for
			// revalidation: sharedAuthUser is module-level (per-tab), so
			// cross-tab sign-out or session expiry leaves it stale. Apply
			// the snapshot optimistically to avoid a flash of
			// unauthenticated UI, then revalidate via fetchSession() in
			// the background. If revalidation confirms the session is gone
			// (401), clear state, wipe the cached AI config (so a later
			// anonymous/shared-browser session can't reuse the previous
			// user's raw API key), and broadcast so sibling islands also
			// learn. If revalidation fails transiently (network error,
			// 5xx, unparseable body), the session's true state is unknown
			// — preserve the optimistic user and do NOT broadcast, so a
			// temporary /auth/session failure doesn't log out every
			// mounted island. If a sibling AUTH_CHANGE_EVENT arrives during
			// revalidation, trust the event (it may be from a fresher
			// login) and skip the revalidation result.
			const sharedUser = getSharedAuthUser();
			if (sharedUser) {
				setUser(sharedUser);
				setLoading(false);
				// The shared snapshot is unconfirmed — it is per-tab and
				// goes stale on cross-tab sign-out or passive cookie expiry.
				// Mark `revalidated=false` even if an SSR snapshot had set
				// it true (SSR may have confirmed *absence* while the
				// snapshot still holds a prior user), so AI hydration/start
				// stay gated until `fetchSession()` confirms the session.
				setRevalidated(false);
				let revalidateAttempt = 0;
				const runRevalidation = () => {
					fetchSession().then(result => {
						if (!mounted) return;
						if (eventReceived) return;
						if (result.status === 'ok') {
							// If the confirmed session belongs to a different
							// user than the optimistic sharedUser snapshot
							// (account switch in another tab, or A's session
							// expired and B signed in on a shared browser),
							// reset the AI config store before adopting the new
							// identity. Without this, hydrate() short-circuits
							// on its module-level `hydrated` flag and leaves the
							// previous user's raw API key in the store — the new
							// user's game would then send that key to an AI
							// provider. The store is module-level (shared across
							// all islands in this tab), so resetting it here
							// also covers sibling islands that learn about B via
							// the dispatchAuthChange below. A same-user
							// revalidation skips the reset so the existing valid
							// config isn't wiped unnecessarily.
							if (result.user.id !== sharedUser.id) {
								clearAIConfig();
								resetAIConfigStore();
							}
							setUser(result.user);
							setRevalidated(true);
							dispatchAuthChange(result.user);
						} else if (result.status === 'unauthenticated') {
							setUser(null);
							// The session's absence is now confirmed by the
							// server, so mark revalidated — `user` is null and
							// isAuthenticated is false, so this only matters
							// for consistency.
							setRevalidated(true);
							dispatchAuthChange(null);
							// Mirror logout()'s cleanup: a confirmed passive
							// sign-out must also drop the cached AI config and
							// reset the in-memory store (including the raw API
							// key fetched by hydrate and the `hydrated` flag).
							// Without this, an anonymous game or a subsequent
							// login reuses the previous user's key because
							// hydrate short-circuits on the stale `hydrated`
							// flag.
							clearAIConfig();
							resetAIConfigStore();
						} else {
							// result.status === 'error': transient failure. The
							// session's true state is unknown — preserve the
							// optimistic sharedUser already in state and do not
							// broadcast, so sibling islands aren't logged out by a
							// temporary /auth/session failure. Leave
							// `revalidated=false` so AI key use stays blocked
							// until a successful revalidation confirms the
							// session: a transient failure must not authorize
							// reusing a potentially stale snapshot's key.
							// Schedule a bounded delayed retry so a transient
							// 5xx or network error doesn't permanently block AI
							// start (which gates on `revalidated`) until a full
							// page reload.
							if (revalidateAttempt < REVALIDATE_MAX_RETRIES) {
								revalidateAttempt++;
								revalidateTimer = setTimeout(
									runRevalidation,
									REVALIDATE_RETRY_DELAY_MS
								);
							}
						}
					});
				};
				runRevalidation();
			} else {
				fetchSession()
					.then(result => {
						if (mounted && !eventReceived) {
							if (result.status === 'ok') {
								setUser(result.user);
								setRevalidated(true);
								// Broadcast to sibling islands so an island
								// whose own fetchSession() transiently failed
								// can still learn the user is authenticated.
								// Without this, a transient fetch failure in
								// one island permanently suppresses features
								// (like play-history save) that depend on
								// isAuthenticated. Only dispatch for a
								// confirmed user — dispatching null could
								// clobber a sibling's authenticated state if
								// event ordering is unlucky, and a transient
								// error must not be treated as sign-out.
								dispatchAuthChange(result.user);
							} else if (result.status === 'unauthenticated') {
								// Confirmed 401 on the initial-load path (no
								// prior user to preserve). Mirror logout()'s
								// and the sharedUser branch's cleanup: clear
								// the cached AI config and reset the in-memory
								// store so a subsequent anonymous/shared-browser
								// session can't reuse the previous user's raw
								// API key. Do not broadcast null — there is no
								// optimistic state to protect, and dispatching
								// null could clobber a sibling's authenticated
								// state if event ordering is unlucky.
								setUser(null);
								setRevalidated(true);
								clearAIConfig();
								resetAIConfigStore();
							} else {
								// Transient error (non-401 non-2xx, network
								// error, unparseable body) on the initial-load
								// path. The session's true state is unknown —
								// set null (there is no optimistic state to
								// protect) but do NOT clear the AI config, since
								// the user may still be authenticated and a
								// transient /auth/session failure should not
								// wipe their saved settings. Do not broadcast.
								// Leave `revalidated` as-is (false without an
								// SSR snapshot): user is null so AI gating is
								// unaffected, and we cannot confirm either way.
								setUser(null);
							}
						}
					})
					.finally(() => {
						if (mounted) setLoading(false);
					});
			}
		} else {
			setLoading(false);
		}

		const handleAuthChange = (e: Event) => {
			if (!mounted) return;
			eventReceived = true;
			// Cancel any pending revalidation retry — the sibling event
			// supersedes the optimistic revalidation, and a late retry
			// fetch would be a wasted request (its result is ignored via
			// the eventReceived guard).
			if (revalidateTimer) {
				clearTimeout(revalidateTimer);
				revalidateTimer = null;
			}
			const { user: newUser } = (e as CustomEvent<AuthChangeDetail>).detail;
			setUser(newUser);
			// A sibling AUTH_CHANGE_EVENT only fires after that sibling's
			// own `fetchSession()` confirmed a session (ok dispatches the
			// user; 401 dispatches null) or after a login/logout. Either
			// way the state is server-confirmed, so mark revalidated.
			setRevalidated(true);
			setLoading(false);
		};

		// At once: a restored page must drop its keys before it can be used, and
		// the later answer must not merge with this into no change at all. This
		// also supersedes this island's own request from before the page froze.
		const handleRecheck = () => {
			eventReceived = true;
			if (revalidateTimer) {
				clearTimeout(revalidateTimer);
				revalidateTimer = null;
			}
			flushSync(() => setRevalidated(false));
		};

		globalThis.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
		globalThis.addEventListener(SESSION_RECHECK_EVENT, handleRecheck);

		return () => {
			mounted = false;
			if (revalidateTimer) {
				clearTimeout(revalidateTimer);
				revalidateTimer = null;
			}
			globalThis.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
			globalThis.removeEventListener(SESSION_RECHECK_EVENT, handleRecheck);
		};
	}, []);

	const signInWithGoogle = useCallback(
		async (idToken: string): Promise<GoogleLoginResult> => {
			const result = await postGoogleLogin(idToken);
			if (result.success) {
				setUser(result.user);
				setRevalidated(true);
				dispatchAuthChange(result.user);
			}
			return result;
		},
		[]
	);

	const logout = useCallback(async (): Promise<{ success: boolean }> => {
		const success = await postLogout();
		if (success) {
			setUser(null);
			setRevalidated(false);
			dispatchAuthChange(null);
			// Wipe any cached AI config so a subsequent anonymous/shared-browser
			// session can't reuse the previous user's provider preferences or
			// a legacy-cached API key. clearAIConfig drops the localStorage
			// cache; resetAIConfigStore also clears the in-memory
			// ai-config-store (which holds the raw API key fetched by hydrate)
			// and resets the `hydrated` flag so a later hydrate for a new user
			// actually re-fetches instead of short-circuiting on stale state.
			clearAIConfig();
			resetAIConfigStore();
		}
		return { success };
	}, []);

	return {
		user,
		loading,
		revalidated,
		signInWithGoogle,
		logout,
		isAuthenticated: !!user,
	};
}
