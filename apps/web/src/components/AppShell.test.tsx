import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { act, render, waitFor, within } from '@testing-library/react';
import React, { Profiler } from 'react';
import { setupReactDom } from '../test/reactSetup';
import { getConfigSlice, resetAIConfigStore } from '../lib/ai/ai-config-store';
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
let sessionFails: boolean;
/** The API's answer for a signed-in user; null means signed out. */
let savedConfig: { provider: string; modelName: string; apiKey: string } | null;

/** The browser shows a page again from its back/forward cache. */
const restorePage = (wait = 10) =>
	act(async () => {
		const event = new window.Event('pageshow');
		Object.defineProperty(event, 'persisted', { value: true });
		window.dispatchEvent(event);
		await new Promise(resolve => setTimeout(resolve, wait));
	});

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
		savedConfig = null;
		sessionFails = false;
		globalThis.fetch = (async (input: RequestInfo | URL) => {
			const url = String(input);
			if (url.endsWith('/auth/session')) {
				// Listed once answered, to show what did not wait for it.
				await new Promise(resolve => setTimeout(resolve, 2));
				requests.push(url);
				if (sessionFails) return new Response('{}', { status: 503 });
				return savedConfig
					? Response.json({ user: USER })
					: new Response('{}', { status: 401 });
			}
			requests.push(url);
			if (url.endsWith('/full')) {
				return Promise.resolve(Response.json(savedConfig));
			}
			return Promise.resolve(
				Response.json({
					configurations: savedConfig
						? [{ ...savedConfig, id: 1, hasApiKey: true, isActive: true }]
						: [],
				})
			);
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

	test('marks the current page from the first frame', () => {
		const frames: string[][] = [];
		testWindow().happyDOM.setURL('http://localhost:3500/puzzles');
		testWindow().__PROCYON_INITIAL_AUTH_USER__ = USER;
		render(
			<Profiler
				id='shell'
				onRender={() =>
					frames.push([
						...new Set(currentLinks(document.body).map(text => text ?? '')),
					])
				}
			>
				<AppShell />
			</Profiler>
		);

		expect(frames[0]).toEqual(['Puzzles']);
	});

	test('loads the AI config on a strategy game page', async () => {
		renderShell(USER, '/shogi');

		await waitFor(() =>
			expect(requests.some(url => url.endsWith('/ai-config'))).toBe(true)
		);
	});

	test('loads the AI config again when Back restores a game page', async () => {
		savedConfig = {
			provider: 'gemini',
			modelName: 'gemini-2.5-pro',
			apiKey: 'old',
		};
		renderShell(USER, '/shogi');
		await waitFor(() => expect(getConfigSlice().config.apiKey).toBe('old'));

		savedConfig = { provider: 'openai', modelName: 'gpt-4o', apiKey: 'new' };
		requests = [];
		await restorePage();

		expect(getConfigSlice().config.provider).toBe('openai');
		expect(getConfigSlice().config.apiKey).toBe('new');
		// The key waits until the session check has said who is signed in.
		expect(requests.map(url => url.split('/api')[1])).toEqual([
			'/auth/session',
			'/ai-config',
			'/ai-config/1/full',
		]);
	});

	test('on Back, waits for a failing session check to work before it loads the AI key', async () => {
		savedConfig = {
			provider: 'gemini',
			modelName: 'gemini-2.5-pro',
			apiKey: 'old',
		};
		renderShell(USER, '/shogi');
		await waitFor(() => expect(getConfigSlice().config.apiKey).toBe('old'));

		savedConfig = { ...savedConfig, apiKey: 'new' };
		requests = [];
		sessionFails = true;
		// Skip the seconds between two checks.
		const realSetTimeout = globalThis.setTimeout;
		globalThis.setTimeout = ((fn: () => void, delay?: number) =>
			realSetTimeout(
				fn,
				delay && delay >= 1000 ? 0 : delay
			)) as typeof setTimeout;
		try {
			await restorePage(50);
			expect(requests.length).toBeGreaterThan(4);
			expect(requests.some(url => url.includes('/ai-config'))).toBe(false);
			expect(getConfigSlice().config.apiKey).toBe('');

			sessionFails = false;
			await act(() => new Promise<void>(done => realSetTimeout(done, 50)));
			expect(getConfigSlice().config.apiKey).toBe('new');
		} finally {
			sessionFails = false;
			globalThis.setTimeout = realSetTimeout;
		}
	});

	test('drops the session and the AI key when Back restores a page after sign out', async () => {
		savedConfig = {
			provider: 'gemini',
			modelName: 'gemini-2.5-pro',
			apiKey: 'old',
		};
		const { railNav } = renderShell(USER, '/shogi');
		await waitFor(() => expect(getConfigSlice().config.apiKey).toBe('old'));

		savedConfig = null;
		await restorePage();

		expect(getConfigSlice().config.apiKey).toBe('');
		expect(linkTexts(railNav)).toEqual(['Play', 'Puzzles', 'Login']);
	});

	test('uses only the answer to the last check when Back restores a page twice', async () => {
		savedConfig = {
			provider: 'gemini',
			modelName: 'gemini-2.5-pro',
			apiKey: 'old',
		};
		const { railNav } = renderShell(USER, '/shogi');
		await waitFor(() => expect(getConfigSlice().config.apiKey).toBe('old'));

		const answers: Array<(response: Response) => void> = [];
		const apiFetch = globalThis.fetch;
		globalThis.fetch = ((input: RequestInfo | URL) =>
			String(input).endsWith('/auth/session')
				? new Promise<Response>(resolve => answers.push(resolve))
				: apiFetch(input)) as typeof fetch;
		await restorePage();
		await restorePage();
		expect(answers.length).toBe(2);

		await act(async () => answers[0]!(Response.json({ user: USER })));
		await act(() => new Promise<void>(done => setTimeout(done, 10)));
		expect(getConfigSlice().config.apiKey).toBe('');

		await act(async () => answers[1]!(new Response('{}', { status: 401 })));
		await waitFor(() =>
			expect(linkTexts(railNav)).toEqual(['Play', 'Puzzles', 'Login'])
		);
		expect(getConfigSlice().config.apiKey).toBe('');
	});

	test('does not load the AI config on other pages', async () => {
		const { railNav } = renderShell(USER, '/profile');

		await waitFor(() => expect(currentLinks(railNav)).toEqual(['Profile']));
		expect(requests.some(url => url.includes('/ai-config'))).toBe(false);
	});
});
