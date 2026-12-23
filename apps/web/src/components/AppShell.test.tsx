import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { render, waitFor, within } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import { resetAIConfigStore } from '../lib/ai/ai-config-store';
import { __resetSharedAuthUserForTests } from '../lib/auth';
import type { AuthUser } from '../lib/auth-helpers';
import { resetThemeStore } from '../lib/theme';
import AppShell from './AppShell';

setupReactDom();

const USER: AuthUser = {
	id: 'app-shell-test-user',
	email: 'shell@example.com',
	username: 'tester',
};

type TestWindow = Window &
	typeof globalThis & {
		__PROCYON_INITIAL_AUTH_USER__?: AuthUser | null;
		happyDOM: { setURL: (url: string) => void };
	};

const testWindow = () => window as unknown as TestWindow;

let originalFetch: typeof globalThis.fetch;
let requests: string[];

function renderShell(user: AuthUser | null, path = '/') {
	testWindow().happyDOM.setURL(`http://localhost:3500${path}`);
	testWindow().__PROCYON_INITIAL_AUTH_USER__ = user;
	const view = render(<AppShell />);
	const rail = view.container.querySelector('aside')!;
	const [railNav, tabBar] = Array.from(
		view.container.querySelectorAll<HTMLElement>(
			'nav[aria-label="Main navigation"]'
		)
	);
	return { ...view, rail, railNav: railNav!, tabBar: tabBar! };
}

const linkTexts = (scope: HTMLElement) =>
	within(scope)
		.queryAllByRole('link')
		.map(link => link.textContent);

const currentLinks = (scope: HTMLElement) =>
	Array.from(scope.querySelectorAll('[aria-current="page"]')).map(
		link => link.textContent
	);

describe('AppShell', () => {
	beforeEach(() => {
		resetAIConfigStore();
		__resetSharedAuthUserForTests();
		resetThemeStore();
		originalFetch = globalThis.fetch;
		requests = [];
		// storage.ts reads the bare global while hydrating.
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			value: window.localStorage,
		});
		globalThis.fetch = ((input: RequestInfo | URL) => {
			const url = String(input);
			requests.push(url);
			if (url.endsWith('/auth/session')) {
				return Promise.resolve(new Response('{}', { status: 401 }));
			}
			return Promise.resolve(Response.json({ configurations: [] }));
		}) as typeof fetch;
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		delete testWindow().__PROCYON_INITIAL_AUTH_USER__;
		delete (globalThis as Record<string, unknown>).localStorage;
		resetAIConfigStore();
		__resetSharedAuthUserForTests();
	});

	test('offers Play, Puzzles and Login to guests, in the rail and the tabs', async () => {
		const { railNav, tabBar } = renderShell(null);

		await waitFor(() =>
			expect(linkTexts(railNav)).toEqual(['Play', 'Puzzles', 'Login'])
		);
		expect(linkTexts(tabBar)).toEqual(['Play', 'Puzzles', 'Login']);
		expect(
			within(tabBar).getByRole('link', { name: 'Login' }).getAttribute('href')
		).toBe('/login');
	});

	test('offers History and Profile instead of Login once signed in', async () => {
		const { railNav, tabBar } = renderShell(USER);

		const expected = ['Play', 'Puzzles', 'History', 'Profile'];
		await waitFor(() => expect(linkTexts(railNav)).toEqual(expected));
		expect(linkTexts(tabBar)).toEqual(expected);
	});

	test('shows only Play and Puzzles while auth is still loading', () => {
		globalThis.fetch = (() =>
			new Promise<Response>(() => {})) as unknown as typeof fetch;
		const { railNav, tabBar } = renderShell(null);

		expect(linkTexts(railNav)).toEqual(['Play', 'Puzzles']);
		expect(linkTexts(tabBar)).toEqual(['Play', 'Puzzles']);
	});

	test.each([
		['a guest', null],
		['a signed-in user', USER],
	])(
		'holds only navigation and the theme toggle for %s',
		async (_label, user) => {
			const { container, queryByRole, queryByText, rail } = renderShell(
				user,
				'/chess'
			);

			await waitFor(() =>
				expect(
					within(rail).queryByRole('link', {
						name: user ? 'Profile' : 'Login',
					})
				).toBeTruthy()
			);
			expect(queryByRole('button', { name: /sign out/i })).toBeNull();
			expect(queryByRole('button', { name: /ai config/i })).toBeNull();
			expect(container.querySelector('select')).toBeNull();
			expect(queryByText(/procyon/i)).toBeNull();
			expect(
				within(rail).getByRole('button', { name: /switch to/i })
			).toBeTruthy();
			const home = within(rail).getByRole('link', { name: 'Procyon home' });
			expect(home.getAttribute('href')).toBe('/');
			expect(home.getAttribute('title')).toBe('Procyon home');
		}
	);

	test('marks only the current page in the rail and the tabs', async () => {
		const { railNav, tabBar } = renderShell(USER, '/puzzles');

		await waitFor(() => expect(currentLinks(railNav)).toEqual(['Puzzles']));
		expect(currentLinks(tabBar)).toEqual(['Puzzles']);
	});

	test('loads the AI config on a strategy game page', async () => {
		renderShell(USER, '/shogi');

		await waitFor(() =>
			expect(requests.some(url => url.endsWith('/ai-config'))).toBe(true)
		);
	});

	test('does not load the AI config on other pages', async () => {
		const { railNav } = renderShell(USER, '/profile');

		await waitFor(() => expect(currentLinks(railNav)).toEqual(['Profile']));
		expect(requests.some(url => url.includes('/ai-config'))).toBe(false);
	});
});
