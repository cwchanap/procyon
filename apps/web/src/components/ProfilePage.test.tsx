import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import { __resetSharedAuthUserForTests, recheckSession } from '../lib/auth';
import type { AuthUser } from '../lib/auth-helpers';
import ProfilePage from './ProfilePage';

setupReactDom();

const USER: AuthUser = {
	id: 'profile-test-user',
	email: 'profile@example.com',
	username: 'tester',
};

interface Row {
	id: number;
	provider: string;
	modelName: string;
	apiKey: string;
	isActive: boolean;
}

const row = (
	id: number,
	provider: string,
	modelName: string,
	apiKey: string,
	isActive = false
): Row => ({ id, provider, modelName, apiKey, isActive });

type TestWindow = Window &
	typeof globalThis & {
		__PROCYON_INITIAL_AUTH_USER__?: AuthUser | null;
		happyDOM: {
			setURL: (url: string) => void;
			settings: { navigation: { disableMainFrameNavigation: boolean } };
		};
	};

const testWindow = () => window as unknown as TestWindow;

let originalFetch: typeof globalThis.fetch;
let originalAlert: typeof globalThis.alert;
let alerts: string[];
let rows: Row[];
let requests: string[];
let posts: unknown[];
let held: Map<string, Promise<void>>;
let logoutStatus: number;
let sessionUser: AuthUser;
let listStatus: number;

/** Keep responses to `request` waiting until the returned function is called. */
function hold(request: string): () => void {
	let release = () => {};
	held.set(request, new Promise(resolve => (release = resolve)));
	return release;
}

/** Behaves like the API: one row per provider and model, saved row active. */
function respond(path: string, init?: RequestInit): Response {
	if (path === '/auth/logout') {
		return new Response('{}', { status: logoutStatus });
	}
	if (path === '/ai-config' && init?.method === 'POST') {
		const body = JSON.parse(String(init.body)) as Omit<Row, 'id'>;
		posts.push(body);
		let saved = rows.find(
			r => r.provider === body.provider && r.modelName === body.modelName
		);
		if (!saved) {
			saved = { ...body, id: rows.length + 1 };
			rows.push(saved);
		}
		for (const r of rows) r.isActive = false;
		Object.assign(saved, body);
		return Response.json({});
	}
	if (path === '/auth/session') return Response.json({ user: sessionUser });
	const full = rows.find(r => path === `/ai-config/${r.id}/full`);
	if (full) return Response.json(full);
	if (path === '/ai-config') {
		if (listStatus !== 200) return new Response('{}', { status: listStatus });
		return Response.json({
			configurations: rows.map(r => ({ ...r, apiKey: '***' })),
		});
	}
	return Response.json({ ratings: [] });
}

/**
 * react-dom loads before the test DOM exists, so it ignores typing events on
 * text inputs: call the input's change handler itself.
 */
function type(input: HTMLInputElement, value: string) {
	const [, props] = Object.entries(input).find(([key]) =>
		key.startsWith('__reactProps')
	)!;
	const { onChange } = props as React.InputHTMLAttributes<HTMLInputElement>;
	act(() => {
		onChange!({ target: { value } } as React.ChangeEvent<HTMLInputElement>);
	});
}

/** Let every response that is not held reach the component. */
const settle = () =>
	act(async () => {
		await new Promise(resolve => setTimeout(resolve, 10));
	});

function renderProfile() {
	const view = render(<ProfilePage />);
	const select = (name: string) =>
		view.getByLabelText(name) as HTMLSelectElement;
	const keyInput = () =>
		view.getByPlaceholderText('Enter your API key') as HTMLInputElement;
	const saveButton = () =>
		view.getByRole('button', {
			name: 'Save Configuration',
		}) as HTMLButtonElement;

	return {
		...view,
		keyInput,
		saveButton,
		form: () => ({
			provider: select('Provider').value,
			model: select('Model').value,
			apiKey: keyInput().value,
		}),
		pick: (name: 'Provider' | 'Model', value: string) =>
			fireEvent.change(select(name), { target: { value } }),
		typeKey: (value: string) => type(keyInput(), value),
		save: () => fireEvent.click(saveButton()),
	};
}

describe('ProfilePage', () => {
	beforeEach(() => {
		__resetSharedAuthUserForTests();
		testWindow().__PROCYON_INITIAL_AUTH_USER__ = USER;
		testWindow().happyDOM.settings.navigation.disableMainFrameNavigation = true;
		testWindow().happyDOM.setURL('http://localhost:3500/profile');
		originalFetch = globalThis.fetch;
		originalAlert = globalThis.alert;
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			value: window.localStorage,
		});
		alerts = [];
		rows = [
			row(1, 'gemini', 'gemini-2.5-pro', 'gemini-key', true),
			row(2, 'openai', 'gpt-4o', 'openai-key'),
		];
		requests = [];
		posts = [];
		held = new Map();
		logoutStatus = 200;
		sessionUser = USER;
		listStatus = 200;
		globalThis.alert = (message?: unknown) => {
			alerts.push(String(message));
		};
		globalThis.fetch = (async (
			input: RequestInfo | URL,
			init?: RequestInit
		) => {
			const path = String(input).replace(/^.*\/api/, '');
			const request = `${init?.method ?? 'GET'} ${path}`;
			requests.push(request);
			// Answered as of now, even if the answer arrives later.
			const response = respond(path, init);
			await held.get(request);
			return response;
		}) as typeof fetch;
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		globalThis.alert = originalAlert;
		delete testWindow().__PROCYON_INITIAL_AUTH_USER__;
		delete (globalThis as Record<string, unknown>).localStorage;
		__resetSharedAuthUserForTests();
	});

	test('signs out from an icon button and goes home', async () => {
		const { getByRole } = renderProfile();
		const signOut = getByRole('button', { name: 'Sign Out' });
		expect(signOut.getAttribute('title')).toBe('Sign Out');

		fireEvent.click(signOut);

		await waitFor(() => expect(window.location.pathname).toBe('/'));
		expect(requests).toContain('POST /auth/logout');
		expect(alerts).toEqual([]);
		expect(document.body.textContent).not.toContain('Access Denied');
	});

	test('sends one sign-out request for a double click', async () => {
		const { getByRole } = renderProfile();
		const signOut = getByRole('button', { name: 'Sign Out' });

		fireEvent.click(signOut);
		fireEvent.click(signOut);

		await waitFor(() => expect(window.location.pathname).toBe('/'));
		expect(requests.filter(r => r === 'POST /auth/logout')).toHaveLength(1);
	});

	test('stays signed in and says so when sign out fails', async () => {
		logoutStatus = 500;
		const { getByRole } = renderProfile();

		fireEvent.click(getByRole('button', { name: 'Sign Out' }));

		await waitFor(() =>
			expect(alerts).toEqual(['Failed to sign out. Please try again.'])
		);
		expect(window.location.pathname).toBe('/profile');
		expect(getByRole('button', { name: 'Sign Out' })).toBeTruthy();
	});

	test('loads no key when the list arrives after sign out', async () => {
		const releaseList = hold('GET /ai-config');
		const { getByRole } = renderProfile();

		fireEvent.click(getByRole('button', { name: 'Sign Out' }));
		await waitFor(() => expect(window.location.pathname).toBe('/'));
		await settle();
		releaseList();
		await settle();

		expect(requests.filter(r => r.endsWith('/full'))).toEqual([]);
	});

	test("drops the last account's key when another account is signed in", async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));

		sessionUser = { ...USER, id: 'other-user', username: 'other' };
		rows = [row(3, 'openai', 'gpt-4o', 'other-key', true)];
		const releaseList = hold('GET /ai-config');
		await act(recheckSession);

		expect(view.form().apiKey).toBe('');
		releaseList();
		await waitFor(() => expect(view.form().apiKey).toBe('other-key'));
		expect(view.form().provider).toBe('openai');
	});

	test('switches the active provider to another one with a saved key', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));

		view.pick('Provider', 'openai');
		await waitFor(() => expect(view.form().apiKey).toBe('openai-key'));
		view.save();
		await settle();

		expect(posts).toEqual([
			{
				provider: 'openai',
				modelName: 'gpt-4o',
				apiKey: 'openai-key',
				isActive: true,
			},
		]);
	});

	test('saves the model shown for a provider with no saved key', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));

		view.pick('Provider', 'openrouter');
		await settle();
		expect(view.form()).toEqual({
			provider: 'openrouter',
			model: 'gpt-4o-mini',
			apiKey: '',
		});
		view.typeKey('router-key');
		view.save();
		await settle();

		expect(posts).toEqual([
			{
				provider: 'openrouter',
				modelName: 'gpt-4o-mini',
				apiKey: 'router-key',
				isActive: true,
			},
		]);
	});

	test("shows a provider's last row, then its active one, also after a reload", async () => {
		rows = [
			row(1, 'gemini', 'gemini-2.5-pro', 'gemini-key', true),
			row(2, 'openai', 'gpt-4o', 'key-4o'),
			row(3, 'openai', 'gpt-4-turbo', 'key-turbo'),
		];
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));

		view.pick('Provider', 'openai');
		await settle();
		expect(view.form()).toEqual({
			provider: 'openai',
			model: 'gpt-4-turbo',
			apiKey: 'key-turbo',
		});

		view.pick('Model', 'gpt-4o');
		view.typeKey('key-4o-new');
		view.save();
		await settle();
		const saved = {
			provider: 'openai',
			model: 'gpt-4o',
			apiKey: 'key-4o-new',
		};
		expect(view.form()).toEqual(saved);

		view.pick('Provider', 'gemini');
		await settle();
		view.pick('Provider', 'openai');
		await settle();
		expect(view.form()).toEqual(saved);

		view.unmount();
		const reloaded = renderProfile();
		await settle();
		expect(reloaded.form()).toEqual(saved);
	});

	test("cannot save until the picked provider's key has loaded", async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const releaseKey = hold('GET /ai-config/2/full');

		view.pick('Provider', 'openai');
		await settle();
		expect(view.form().apiKey).toBe('');
		expect(view.saveButton().disabled).toBe(true);

		releaseKey();
		await settle();
		expect(view.form().apiKey).toBe('openai-key');
		expect(view.saveButton().disabled).toBe(false);
	});

	test('ignores a key that arrives after another provider was picked', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const releaseKey = hold('GET /ai-config/2/full');

		view.pick('Provider', 'openai');
		view.pick('Provider', 'openrouter');
		releaseKey();
		await settle();

		expect(view.form()).toEqual({
			provider: 'openrouter',
			model: 'gpt-4o-mini',
			apiKey: '',
		});
	});

	test('locks the form until a save and the new list are done', async () => {
		rows = [
			row(1, 'gemini', 'gemini-2.5-pro', 'gemini-key', true),
			row(2, 'openai', 'gpt-4o', 'openai-key'),
		];
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const form = view.getByLabelText('Provider').closest('fieldset')!;
		const releaseSave = hold('POST /ai-config');
		const releaseList = hold('GET /ai-config');

		view.pick('Model', 'gemini-2.5-flash');
		view.save();
		await settle();
		expect(form.disabled).toBe(true);
		releaseSave();
		await settle();
		expect(form.disabled).toBe(true);
		releaseList();
		await waitFor(() => expect(form.disabled).toBe(false));

		view.pick('Provider', 'openai');
		await settle();
		view.pick('Provider', 'gemini');
		await settle();
		expect(view.form().model).toBe('gemini-2.5-flash');
	});

	test("keeps the form locked when an earlier save's message times out", async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const form = view.getByLabelText('Provider').closest('fieldset')!;
		// The message lasts a tenth of a second instead of three.
		const realSetTimeout = globalThis.setTimeout;
		globalThis.setTimeout = ((fn: () => void, delay?: number) =>
			realSetTimeout(fn, delay === 3000 ? 100 : delay)) as typeof setTimeout;
		try {
			view.save();
			await view.findByText(/saved successfully/i);

			const releaseList = hold('GET /ai-config');
			view.pick('Model', 'gemini-2.5-flash');
			view.save();
			await act(() => new Promise<void>(done => realSetTimeout(done, 200)));
			expect(posts.length).toBe(2);
			expect(form.disabled).toBe(true);

			releaseList();
			await waitFor(() => expect(form.disabled).toBe(false));
			// The last save's own message still goes away.
			await waitFor(() =>
				expect(view.queryAllByText(/saved successfully/i).length).toBe(0)
			);
		} finally {
			globalThis.setTimeout = realSetTimeout;
		}
	});

	test('offers Retry when the list fails to load after a save', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		listStatus = 500;
		view.pick('Model', 'gemini-2.5-flash');
		view.save();
		const retry = await view.findByRole('button', { name: 'Retry' });

		listStatus = 200;
		fireEvent.click(retry);
		await waitFor(() =>
			expect(view.form()).toEqual({
				provider: 'gemini',
				model: 'gemini-2.5-flash',
				apiKey: 'gemini-key',
			})
		);
	});

	test('drops the key and locks the form while the session is checked again', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const form = view.getByLabelText('Provider').closest('fieldset')!;
		// A key that is still loading must not come back either.
		const releaseKey = hold('GET /ai-config/2/full');
		view.pick('Provider', 'openai');
		rows[0]!.apiKey = 'new-gemini-key';
		const releaseSession = hold('GET /auth/session');

		let checked = Promise.resolve();
		await act(async () => void (checked = recheckSession()));
		releaseKey();
		await settle();
		expect(view.form().apiKey).toBe('');
		expect(form.disabled).toBe(true);

		releaseSession();
		await act(() => checked);
		await waitFor(() => expect(view.form().apiKey).toBe('new-gemini-key'));
		expect(form.disabled).toBe(false);
	});

	test('keeps a key typed while the saved one is still loading', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		const releaseKey = hold('GET /ai-config/2/full');

		view.pick('Provider', 'openai');
		view.typeKey('typed-key');
		releaseKey();
		await settle();

		expect(view.form().apiKey).toBe('typed-key');
	});

	test('ignores the saved list of an account that is no longer signed in', async () => {
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));

		// The refresh after this save answers with the first account's rows.
		const releaseOldList = hold('GET /ai-config');
		view.save();
		await settle();
		held.clear();
		sessionUser = { ...USER, id: 'other-user', username: 'other' };
		rows = [row(3, 'openai', 'gpt-4o', 'other-key', true)];
		await act(recheckSession);
		await waitFor(() => expect(view.form().apiKey).toBe('other-key'));
		releaseOldList();
		await settle();

		view.pick('Provider', 'gemini');
		await settle();
		view.pick('Provider', 'openai');
		await settle();
		expect(view.form().apiKey).toBe('other-key');
		expect(requests).not.toContain('GET /ai-config/2/full');
	});

	test('starts the form over for another account', async () => {
		rows = [row(1, 'openai', 'gpt-4-turbo', 'openai-key', true)];
		const view = renderProfile();
		await waitFor(() => expect(view.form().apiKey).toBe('openai-key'));
		fireEvent.click(view.getByRole('button', { name: '👁️' }));
		expect(view.keyInput().type).toBe('text');

		sessionUser = { ...USER, id: 'other-user', username: 'other' };
		rows = [];
		await act(recheckSession);
		await settle();

		expect(view.form()).toEqual({
			provider: 'gemini',
			model: 'gemini-2.0-flash',
			apiKey: '',
		});
		expect(view.keyInput().type).toBe('password');
	});

	test('offers Retry instead of an empty form when the list fails to load', async () => {
		listStatus = 500;
		const view = renderProfile();
		const retry = await view.findByRole('button', { name: 'Retry' });
		expect(view.queryByLabelText('Provider')).toBeNull();

		listStatus = 200;
		fireEvent.click(retry);

		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
		expect(view.queryByRole('button', { name: 'Retry' })).toBeNull();
	});

	test('locks the form until the saved list arrived', async () => {
		const releaseList = hold('GET /ai-config');
		const view = renderProfile();
		const form = view.getByLabelText('Provider').closest('fieldset')!;
		expect(form.disabled).toBe(true);

		releaseList();
		await waitFor(() => expect(form.disabled).toBe(false));
		await waitFor(() => expect(view.form().apiKey).toBe('gemini-key'));
	});
});
