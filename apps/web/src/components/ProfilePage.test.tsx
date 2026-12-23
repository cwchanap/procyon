import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import { __resetSharedAuthUserForTests } from '../lib/auth';
import type { AuthUser } from '../lib/auth-helpers';
import ProfilePage from './ProfilePage';

setupReactDom();

const USER: AuthUser = {
	id: 'profile-test-user',
	email: 'profile@example.com',
	username: 'tester',
};

const SAVED = [
	{ id: 1, provider: 'gemini', modelName: 'gemini-2.5-pro', isActive: true },
	{ id: 2, provider: 'openai', modelName: 'gpt-4o', isActive: false },
];

type TestWindow = Window &
	typeof globalThis & { __PROCYON_INITIAL_AUTH_USER__?: AuthUser | null };

let originalFetch: typeof globalThis.fetch;
let originalAlert: typeof globalThis.alert;
let alerts: string[];
let posts: Array<{ url: string; body: unknown }>;
let logoutStatus: number;

describe('ProfilePage', () => {
	beforeEach(() => {
		__resetSharedAuthUserForTests();
		(window as unknown as TestWindow).__PROCYON_INITIAL_AUTH_USER__ = USER;
		originalFetch = globalThis.fetch;
		originalAlert = globalThis.alert;
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			value: window.localStorage,
		});
		alerts = [];
		posts = [];
		logoutStatus = 200;
		globalThis.alert = (message?: unknown) => {
			alerts.push(String(message));
		};
		globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (init?.method === 'POST') {
				posts.push({
					url,
					body: init.body ? JSON.parse(String(init.body)) : null,
				});
				const status = url.endsWith('/auth/logout') ? logoutStatus : 200;
				return Promise.resolve(new Response('{}', { status }));
			}
			const full = SAVED.find(c => url.endsWith(`/ai-config/${c.id}/full`));
			if (full) {
				return Promise.resolve(
					Response.json({ ...full, apiKey: `${full.provider}-key` })
				);
			}
			if (url.endsWith('/ai-config')) {
				return Promise.resolve(
					Response.json({
						configurations: SAVED.map(c => ({ ...c, hasApiKey: true })),
					})
				);
			}
			return Promise.resolve(Response.json({ ratings: [] }));
		}) as typeof fetch;
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		globalThis.alert = originalAlert;
		delete (window as unknown as TestWindow).__PROCYON_INITIAL_AUTH_USER__;
		delete (globalThis as Record<string, unknown>).localStorage;
		__resetSharedAuthUserForTests();
	});

	test('signs out from an icon button', async () => {
		const { getByRole, findByRole } = render(<ProfilePage />);
		const signOut = getByRole('button', { name: 'Sign Out' });
		expect(signOut.getAttribute('title')).toBe('Sign Out');

		fireEvent.click(signOut);

		expect(await findByRole('heading', { name: 'Access Denied' })).toBeTruthy();
		expect(posts.map(p => p.url.replace(/^.*\/api/, ''))).toEqual([
			'/auth/logout',
		]);
		expect(alerts).toEqual([]);
	});

	test('stays signed in and says so when sign out fails', async () => {
		logoutStatus = 500;
		const { getByRole } = render(<ProfilePage />);

		fireEvent.click(getByRole('button', { name: 'Sign Out' }));

		await waitFor(() =>
			expect(alerts).toEqual(['Failed to sign out. Please try again.'])
		);
		expect(getByRole('button', { name: 'Sign Out' })).toBeTruthy();
	});

	test('switches the active provider to another one with a saved key', async () => {
		const { getByLabelText, getByPlaceholderText, getByRole } = render(
			<ProfilePage />
		);
		const apiKey = () =>
			getByPlaceholderText('Enter your API key') as HTMLInputElement;
		await waitFor(() => expect(apiKey().value).toBe('gemini-key'));

		fireEvent.change(getByLabelText('Provider'), {
			target: { value: 'openai' },
		});
		await waitFor(() => expect(apiKey().value).toBe('openai-key'));
		fireEvent.click(getByRole('button', { name: 'Save Configuration' }));

		await waitFor(() =>
			expect(posts.map(p => p.body)).toEqual([
				{
					provider: 'openai',
					modelName: 'gpt-4o',
					apiKey: 'openai-key',
					isActive: true,
				},
			])
		);
	});
});
