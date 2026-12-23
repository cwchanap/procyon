import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/utils';
import ThemeToggle from './ThemeToggle';
import { Icon, type IconName } from './ui/Icon';
import { hydrate as hydrateAIConfig } from '../lib/ai/ai-config-store';
import { isAIConfigGamePath } from '../lib/game-id';

interface NavItem {
	label: string;
	href: string;
	icon: IconName;
}

const PUBLIC_NAV: NavItem[] = [
	{ label: 'Play', href: '/', icon: 'play' },
	{ label: 'Puzzles', href: '/puzzles', icon: 'puzzle' },
];

const GUEST_NAV: NavItem[] = [{ label: 'Login', href: '/login', icon: 'user' }];

const AUTHED_NAV: NavItem[] = [
	{ label: 'History', href: '/play-history', icon: 'history' },
	{ label: 'Profile', href: '/profile', icon: 'user' },
];

const FOCUS_RING =
	'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brass';

function HomeLink({ className }: { className: string }) {
	return (
		<a
			href='/'
			aria-label='Procyon home'
			title='Procyon home'
			className={cn(
				'flex shrink-0 items-center justify-center rounded-full',
				FOCUS_RING,
				className
			)}
		>
			<span
				aria-hidden='true'
				className='flex size-10 items-center justify-center rounded-full bg-brass text-[22px] leading-none text-ink-900'
			>
				♔
			</span>
		</a>
	);
}

export function AppShell() {
	const { isAuthenticated, loading, revalidated } = useAuth();
	const [path, setPath] = useState('/');

	useEffect(() => {
		setPath(window.location.pathname);
	}, []);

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

	useEffect(() => {
		if (loading) return;
		// Signal to Layout.astro CSS that the React nav has hydrated and is
		// ready to be displayed.  The server-rendered static nav is hidden via
		// `html.procyon-auth-hydrated #procyon-server-auth-nav { display:none }`.
		document.documentElement.classList.add('procyon-auth-hydrated');
		document.documentElement.classList.remove('procyon-auth-client-pending');
	}, [loading]);

	const isActive = (href: string) =>
		href === '/' ? path === '/' : path.startsWith(href);

	// History and Profile require authentication, so neither they nor Login
	// appear until the auth state resolves.
	const navItems = loading
		? PUBLIC_NAV
		: [...PUBLIC_NAV, ...(isAuthenticated ? AUTHED_NAV : GUEST_NAV)];

	const navLinks = (className: string) =>
		navItems.map(item => (
			<a
				key={item.href}
				href={item.href}
				aria-current={isActive(item.href) ? 'page' : undefined}
				className={cn(
					'flex flex-col items-center justify-center rounded-[10px] text-[13px] font-medium transition-colors',
					FOCUS_RING,
					className,
					isActive(item.href) ? 'text-brass' : 'text-ivory-dim hover:text-ivory'
				)}
			>
				<Icon name={item.icon} />
				{item.label}
			</a>
		));

	return (
		<>
			{/* Desktop left rail */}
			<aside className='fixed inset-y-0 left-0 z-50 hidden w-21 flex-col items-center border-r border-line bg-ink-800 py-5 lg:flex'>
				<HomeLink className='mb-7' />
				<nav aria-label='Main navigation' className='flex flex-col gap-1.5'>
					{navLinks(
						'h-15 w-17 gap-[5px] hover:bg-ink-600 aria-[current=page]:bg-ink-600'
					)}
				</nav>
				<div className='mt-auto'>
					<ThemeToggle />
				</div>
			</aside>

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
				{navLinks('h-13 flex-1 gap-[3px]')}
			</nav>
		</>
	);
}

export default AppShell;
