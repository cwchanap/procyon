import type { ReactNode } from 'react';
import { cn } from '../lib/utils';
import { Icon, type IconName } from './ui/Icon';

export interface NavItem {
	label: string;
	href: string;
	icon: IconName;
}

export const PUBLIC_NAV: NavItem[] = [
	{ label: 'Play', href: '/', icon: 'play' },
	{ label: 'Puzzles', href: '/puzzles', icon: 'puzzle' },
];

const FOCUS_RING =
	'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brass';

export function HomeLink({ className }: { className: string }) {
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

interface NavLinksProps {
	items: NavItem[];
	path: string;
}

export function NavLinks({
	items,
	path,
	className,
}: NavLinksProps & { className: string }) {
	const isActive = (href: string) =>
		href === '/' ? path === '/' : path.startsWith(href);

	return items.map(item => (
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
}

/**
 * The desktop left rail. Layout.astro also renders it, without scripts, to
 * stand in until the app shell has loaded.
 */
export function NavRail({
	items,
	path,
	children,
}: NavLinksProps & { children?: ReactNode }) {
	return (
		<aside className='fixed inset-y-0 left-0 z-50 hidden w-21 flex-col items-center border-r border-line bg-ink-800 py-5 lg:flex'>
			<HomeLink className='mb-7' />
			<nav aria-label='Main navigation' className='flex flex-col gap-1.5'>
				<NavLinks
					items={items}
					path={path}
					className='h-15 w-17 gap-[5px] hover:bg-ink-600 aria-[current=page]:bg-ink-600'
				/>
			</nav>
			{children}
		</aside>
	);
}
