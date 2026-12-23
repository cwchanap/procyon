import { test, expect, type Page } from '@playwright/test';
import { AuthHelper } from './utils/auth-helpers';

const escapeRegex = (value: string) =>
	value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const waitForProfileReady = async (page: Page, authenticated = true) => {
	const selector = authenticated
		? '[data-testid="profile-page"][data-auth-ready="true"][data-authenticated="true"]'
		: '[data-testid="profile-page"][data-auth-ready="true"]';

	await page.locator(selector).waitFor({ state: 'visible', timeout: 15000 });
};

const waitForLoginFormReady = async (page: Page) => {
	await page
		.locator('[data-testid="google-signin-button"]')
		.waitFor({ state: 'visible', timeout: 15000 });
};

const gameCard = (page: Page, name: string) =>
	page.getByTestId('game-cards').getByRole('link', { name, exact: true });

const waitForHomepageGameCardsReady = async (page: Page) => {
	await expect(gameCard(page, 'Chess')).toBeVisible({ timeout: 15000 });
	await expect(gameCard(page, 'Xiangqi')).toBeVisible({ timeout: 15000 });
	await page
		.locator('[data-testid="game-cards"][data-hydrated="true"]')
		.waitFor({ state: 'visible', timeout: 15000 });
};

const waitForModelOption = async (page: Page, label: string) => {
	const modelSelect = page
		.locator('label', { hasText: 'Model' })
		.locator('xpath=..')
		.locator('select');

	await expect(modelSelect).toBeVisible({ timeout: 15000 });
	await modelSelect
		.locator('option')
		.filter({ hasText: new RegExp(`^${escapeRegex(label)}$`) })
		.first()
		.waitFor({ state: 'attached', timeout: 15000 });
};

const waitForPlayHistoryGuestReady = async (page: Page) => {
	await page
		.locator('[data-testid="play-history-guest"][data-hydrated="true"]')
		.waitFor({ state: 'visible', timeout: 15000 });
};

const waitForPuzzleListReady = async (page: Page) => {
	await expect(
		page.getByRole('heading', { name: 'Chess Puzzles' })
	).toBeVisible();
	await expect(page.getByText('Loading puzzles…')).not.toBeVisible({
		timeout: 15000,
	});
};

const waitForShogiReady = async (page: Page) => {
	await page.waitForFunction(() => {
		const global = window as unknown as {
			__PROCYON_DEBUG_SHOGI_STATE__?: unknown;
		};
		return !!global.__PROCYON_DEBUG_SHOGI_STATE__;
	});
};

/**
 * Profile loads the active config into its form in the background, so wait for
 * those requests before changing the form.
 */
const openProfile = async (page: Page) => {
	await page.goto('/profile', { waitUntil: 'networkidle' });
	await waitForProfileReady(page);
};

const saveAIConfiguration = async (page: Page) => {
	await page.getByRole('button', { name: 'Save Configuration' }).click();
	await expect(
		page.getByText('✓ Configuration saved successfully')
	).toBeVisible();
};

/** Start a Shogi game with the AI moving first, and return its move request. */
const startShogiAndCaptureRequest = async (
	page: Page,
	providerUrl: string,
	playingAgainst: RegExp
) => {
	await page.goto('/shogi');
	await waitForShogiReady(page);
	await expect(page.getByText(playingAgainst)).toBeVisible({ timeout: 15000 });

	const aiPlayerSelect = page.locator('#shogi-ai-side');
	await expect(aiPlayerSelect).toHaveValue('gote');
	await aiPlayerSelect.selectOption('sente');

	// Only the request matters here, so the provider answers with an error.
	await page.route(providerUrl, route =>
		route.fulfill({ status: 500, body: '' })
	);
	const request = page.waitForRequest(providerUrl);
	await page.getByRole('button', { name: '▶️ Start' }).click();
	return request;
};

test.describe('Critical user journeys', () => {
	test('homepage routes users to puzzles and core game pages', async ({
		page,
	}) => {
		await page.goto('/');
		await waitForHomepageGameCardsReady(page);
		await expect(
			page.getByRole('heading', { name: 'Pick a board' })
		).toBeVisible();

		await page.getByRole('link', { name: 'Puzzles' }).first().click();
		await expect(page).toHaveURL('/puzzles');
		await expect(
			page.getByRole('heading', { name: 'Chess Puzzles' })
		).toBeVisible();

		const routes = [
			{ linkName: 'Chess', path: '/chess' },
			{ linkName: 'Xiangqi', path: '/xiangqi' },
			{ linkName: 'Shogi', path: '/shogi' },
			{ linkName: 'Jungle', path: '/jungle' },
		];

		for (const route of routes) {
			await page.goto('/');
			await waitForHomepageGameCardsReady(page);
			await gameCard(page, route.linkName).click();
			await expect(page).toHaveURL(route.path, { timeout: 15000 });
			await expect(page.getByRole('button', { name: '▶️ Start' })).toBeVisible({
				timeout: 15000,
			});
		}

		await page.goto('/');
		await waitForHomepageGameCardsReady(page);
		await gameCard(page, 'Aeroplane').click();
		await expect(page).toHaveURL('/aeroplane', { timeout: 15000 });
		await expect(
			page.getByRole('heading', { name: 'Aeroplane Chess', exact: true })
		).toBeVisible({ timeout: 15000 });
	});

	test('profile prompts unauthenticated users to log in', async ({ page }) => {
		await page.goto('/profile');
		await waitForProfileReady(page, false);
		await expect(
			page.getByRole('heading', { name: 'Access Denied' })
		).toBeVisible();
		await expect(
			page.getByText('Please log in to view your profile.')
		).toBeVisible();

		await page.getByRole('button', { name: 'Go to Login' }).click();
		await expect(page).toHaveURL('/login');
		await waitForLoginFormReady(page);
	});

	test('play history prompts unauthenticated users to log in', async ({
		page,
	}) => {
		await page.goto('/play-history');
		await expect(
			page.getByRole('heading', { name: 'Sign in to view your play history' })
		).toBeVisible();
		await expect(
			page.getByText(
				'Your recent games and results will appear here once you are logged in.'
			)
		).toBeVisible();
		await waitForPlayHistoryGuestReady(page);

		await page.getByRole('button', { name: 'Go to Login' }).click();
		await expect(page).toHaveURL('/login', { timeout: 15000 });
		await waitForLoginFormReady(page);
	});

	test('puzzles load and anonymous users can open a puzzle', async ({
		page,
	}) => {
		await page.goto('/puzzles');
		await waitForPuzzleListReady(page);
		await expect(
			page.getByRole('button', { name: /Back Rank Mate/i })
		).toBeVisible({ timeout: 15000 });
		await expect(
			page.getByRole('button', { name: /Smothered Mate/i })
		).toBeVisible({ timeout: 15000 });

		await page.getByRole('button', { name: /Back Rank Mate/i }).click();
		await expect(
			page.getByRole('button', { name: 'Back to puzzles' })
		).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Back Rank Mate' })
		).toBeVisible();
		await expect(
			page.getByText(/Find the best move for white\./i)
		).toBeVisible();
		await expect(page.getByRole('button', { name: 'Hint' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
		await expect(page.getByText('to save your progress.')).toBeVisible();
	});

	test('authenticated users with no games see an empty play history state', async ({
		page,
	}) => {
		const authHelper = new AuthHelper(page);
		const testUser = AuthHelper.generateTestUser();

		await authHelper.register(testUser);
		await authHelper.expectAuthenticated(testUser.username, testUser.email);

		await page.goto('/play-history');
		await expect(
			page.getByRole('heading', { name: 'Play History' })
		).toBeVisible();
		await expect(
			page.getByText('You have not recorded any games yet.')
		).toBeVisible();
		await expect(
			page.getByText('Play against an AI or a friend to start your history.')
		).toBeVisible();
	});

	test('saved AI configuration is available from a real game page', async ({
		page,
	}) => {
		const authHelper = new AuthHelper(page);
		const testUser = AuthHelper.generateTestUser();

		await authHelper.register(testUser);
		await authHelper.expectAuthenticated(testUser.username, testUser.email);

		await openProfile(page);
		await page
			.getByPlaceholder('Enter your API key')
			.fill('gemini-test-key-12345');
		await saveAIConfiguration(page);

		// Reload so no load of the Gemini config is still in flight.
		await openProfile(page);
		await expect(page.getByPlaceholder('Enter your API key')).toHaveValue(
			'gemini-test-key-12345'
		);
		await page.getByLabel('Provider').selectOption({ label: 'OpenAI' });
		await waitForModelOption(page, 'GPT-4o');
		await page.getByLabel('Model').selectOption({ label: 'GPT-4o' });
		await page
			.getByPlaceholder('Enter your API key')
			.fill('openai-test-key-12345');
		await saveAIConfiguration(page);

		const openAiRequest = await startShogiAndCaptureRequest(
			page,
			'https://api.openai.com/v1/chat/completions',
			/Playing against openai \(gpt-4o\)/
		);
		expect(openAiRequest.headers().authorization).toBe(
			'Bearer openai-test-key-12345'
		);
		expect(openAiRequest.postDataJSON().model).toBe('gpt-4o');

		// Switch the active provider back with its saved key.
		await openProfile(page);
		await expect(page.getByLabel('Provider')).toHaveValue('openai');
		await page.getByLabel('Provider').selectOption({ label: 'Google Gemini' });
		await expect(page.getByPlaceholder('Enter your API key')).toHaveValue(
			'gemini-test-key-12345'
		);
		await saveAIConfiguration(page);

		const geminiRequest = await startShogiAndCaptureRequest(
			page,
			'https://generativelanguage.googleapis.com/**',
			/Playing against gemini /
		);
		expect(geminiRequest.url()).toContain('key=gemini-test-key-12345');
	});
});
