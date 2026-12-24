import { useEffect } from 'react';
import { recheckSession, useAuth } from '../lib/auth';
import ThemeToggle from './ThemeToggle';
import {
	HomeLink,
	NavLinks,
	NavRail,
	PUBLIC_NAV,
	type NavItem,
} from './NavRail';
import {
	hydrate as hydrateAIConfig,
	resetAIConfigStore,
} from '../lib/ai/ai-config-store';
import { isAIConfigGamePath } from '../lib/game-id';

const GUEST_NAV: NavItem[] = [{ label: 'Login', href: '/login', icon: 'user' }];

const AUTHED_NAV: NavItem[] = [
	{ label: 'History', href: '/play-history', icon: 'history' },
	{ label: 'Profile', href: '/profile', icon: 'user' },
];

export function AppShell() {
	const { isAuthenticated, loading, revalidated } = useAuth();
	// Only ever rendered in the browser (client:only), so this is right from the
	// first frame.
	const path = window.location.pathname;

	// Hydrate the AI config store on game pages for authenticated users.
	// Aeroplane is not one of them: it has no provider consumer.
	// /ai-config/:id/full returns the user's raw provider API key, so we
	// avoid calling it on non-game pages (puzzles, profile, history) where
	// no consumer needs it. Gate on auth: /ai-config is protected, so
	// hydrating for anonymous visitors guarantees a 401 and a console error
	// with no consumer. Also gate on `revalidated`: a stale `sharedAuthUser`
	// snapshot can mark the hook authenticated with loading=false before
	// the background `fetchSession()` confirms the session, and hydrating
	// on that unconfirmed state fetches/refreshes the raw key against a
	// possibly expired cookie. Waiting for revalidation avoids an
	// unnecessary 401 and keeps raw-key fetches tied to a confirmed
	// session.
	useEffect(() => {
		if (loading || !isAuthenticated || !revalidated) return;
		if (!isAIConfigGamePath(window.location.pathname)) return;
		void hydrateAIConfig();
	}, [loading, isAuthenticated, revalidated]);

	// Back can bring a page back frozen, with its old session and AI key in
	// memory, after a sign-out or an AI change on Profile. Load both again,
	// session first: the game must know its player before it gets their key.
	useEffect(() => {
		const onPageShow = async (event: PageTransitionEvent) => {
			if (!event.persisted) return;
			resetAIConfigStore();
			const signedIn = await recheckSession();
			if (
				signedIn &&
				isAuthenticated &&
				isAIConfigGamePath(window.location.pathname)
			) {
				void hydrateAIConfig();
			}
		};
		window.addEventListener('pageshow', onPageShow);
		return () => window.removeEventListener('pageshow', onPageShow);
	}, [isAuthenticated]);

	useEffect(() => {
		if (loading) return;
		// Signal to Layout.astro CSS that the React nav has hydrated and is
		// ready to be displayed.  The server-rendered static nav is hidden via
		// `html.procyon-auth-hydrated #procyon-server-auth-nav { display:none }`.
		document.documentElement.classList.add('procyon-auth-hydrated');
		document.documentElement.classList.remove('procyon-auth-client-pending');
	}, [loading]);

	// History and Profile require authentication, so neither they nor Login
	// appear until the auth state resolves.
	const navItems = loading
		? PUBLIC_NAV
		: [...PUBLIC_NAV, ...(isAuthenticated ? AUTHED_NAV : GUEST_NAV)];

	return (
		<>
			{/* Desktop left rail */}
			<NavRail items={navItems} path={path}>
				<div className='mt-auto'>
					<ThemeToggle />
				</div>
			</NavRail>

			{/* Mobile top bar (fills the pt-16 space left by the server-rendered
			    fallback nav, which is hidden post-hydration) */}
			<header className='fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between bg-ink-900 px-4 lg:hidden'>
				<HomeLink className='-ml-0.5 size-11' />
				<ThemeToggle />
			</header>

			{/* Mobile bottom tab bar */}
			<nav
				aria-label='Main navigation'
				className='fixed inset-x-0 bottom-0 z-50 flex border-t border-line bg-ink-800 px-2 pt-1.5 pb-3.5 lg:hidden'
			>
				<NavLinks
					items={navItems}
					path={path}
					className='h-13 flex-1 gap-[3px]'
				/>
			</nav>
		</>
	);
}

export default AppShell;
