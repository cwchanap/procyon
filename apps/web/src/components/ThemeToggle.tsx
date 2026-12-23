import React, { useEffect, useSyncExternalStore } from 'react';
import {
	applyTheme,
	subscribeTheme,
	getThemeSnapshot,
	toggleTheme,
} from '../lib/theme';
import { cn } from '../lib/utils';
import { Icon } from './ui/Icon';

const ThemeToggle: React.FC = () => {
	// Subscribe to the shared theme store so the desktop rail and mobile
	// header toggles always reflect the same value. Toggling one updates the
	// other via the store's emit, so crossing the responsive breakpoint never
	// surfaces a stale label/icon or a no-op first click.
	const theme = useSyncExternalStore(
		subscribeTheme,
		getThemeSnapshot,
		getThemeSnapshot
	);

	useEffect(() => {
		// Apply the resolved theme to the DOM without persisting it. Writing to
		// localStorage here would stamp a user "choice" that didn't happen and
		// freeze out later OS-preference changes. Persistence is reserved for
		// the explicit toggle handler below.
		applyTheme(theme);
		// Mount-only: apply the resolved theme to the DOM once without
		// persisting it. Re-runs are unnecessary; the shared store drives
		// subsequent updates via useSyncExternalStore.
	}, []);

	const nextLabel = theme === 'dark' ? 'light' : 'dark';
	return (
		<button
			type='button'
			data-testid='theme-toggle'
			onClick={toggleTheme}
			aria-label={`Switch to ${nextLabel} mode`}
			title={`Switch to ${nextLabel} mode`}
			className={cn(
				'inline-flex size-11 items-center justify-center rounded-lg',
				'text-ivory-dim transition-colors hover:bg-ink-600 hover:text-ivory',
				'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brass'
			)}
		>
			<Icon name={theme === 'dark' ? 'sun' : 'moon'} />
		</button>
	);
};

export default ThemeToggle;
