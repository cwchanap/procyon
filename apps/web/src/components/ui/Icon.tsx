const PATHS = {
	play: 'M8 5.5v13l10.5-6.5z',
	puzzle: 'M9 5a2 2 0 1 1 4 0h5v5a2 2 0 1 0 0 4v5H5v-5a2 2 0 1 0 0-4V5z',
	history: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
	user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
	signOut: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
	sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
	moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
	chevron: 'M9 6l6 6-6 6',
};

export type IconName = keyof typeof PATHS;

/** Decorative stroke icon; the control holding it supplies the name. */
export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 24 24'
			fill='none'
			stroke='currentColor'
			strokeWidth={1.7}
			strokeLinecap='round'
			strokeLinejoin='round'
			aria-hidden='true'
			className='block shrink-0'
		>
			<path d={PATHS[name]} />
		</svg>
	);
}
