import { test, expect, type Page } from '@playwright/test';

const GAMES = [
	{ name: 'Chess', path: '/chess' },
	{ name: 'Aeroplane', path: '/aeroplane' },
	{ name: 'Xiangqi', path: '/xiangqi' },
	{ name: 'Shogi', path: '/shogi' },
	{ name: 'Jungle', path: '/jungle' },
];

test.describe('Homepage', () => {
	test('should load the homepage successfully', async ({ page }) => {
		await page.goto('/');

		await expect(page).toHaveTitle('Chess Games');
		await expect(
			page.getByRole('heading', { name: 'Pick a board' })
		).toBeVisible();
	});

	test('should display chess game options', async ({ page }) => {
		await page.goto('/');
		const links = page.getByTestId('game-cards').getByRole('link');

		await expect(links).toHaveCount(GAMES.length);
		for (const [index, game] of GAMES.entries()) {
			await expect(links.nth(index)).toHaveAccessibleName(game.name);
			await expect(links.nth(index)).toHaveAttribute('href', game.path);
		}
	});

	test('should show the desktop rail before the app shell loads, in the same place', async ({
		browser,
		page,
	}) => {
		const railBoxes = async (target: Page) => {
			const nav = target.getByRole('navigation', { name: 'Main navigation' });
			await expect(nav).toBeVisible({ timeout: 15000 });
			await expect(nav.getByRole('link', { name: 'Puzzles' })).toHaveAttribute(
				'aria-current',
				'page'
			);
			const links = [
				target.getByRole('link', { name: 'Procyon home' }),
				nav.getByRole('link', { name: 'Play' }),
				nav.getByRole('link', { name: 'Puzzles' }),
			];
			return Promise.all(links.map(link => link.boundingBox()));
		};

		// Without scripts only the server-rendered page is there.
		const context = await browser.newContext({ javaScriptEnabled: false });
		const serverOnly = await context.newPage();
		await serverOnly.goto('/puzzles');
		const before = await railBoxes(serverOnly);
		await context.close();

		await page.goto('/puzzles');
		await page.locator('html.procyon-auth-hydrated').waitFor();
		expect(await railBoxes(page)).toEqual(before);
	});

	test('should fill every card with its board on tall and large screens', async ({
		page,
	}) => {
		for (const viewport of [
			{ width: 390, height: 844 },
			{ width: 768, height: 1024 },
			{ width: 1024, height: 1366 },
			{ width: 1440, height: 900 },
			{ width: 2200, height: 1300 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto('/');
			const art = page
				.getByTestId('game-cards')
				.locator('a > span:first-child');
			await expect(art).toHaveCount(GAMES.length);
			// Every corner of the picture area must show the board drawing.
			const gaps = await art.evaluateAll(areas =>
				areas.flatMap(area => {
					const box = area.getBoundingClientRect();
					const svg = area.querySelector('svg')!;
					const inverse = svg.getScreenCTM()!.inverse();
					const { width, height } = svg.viewBox.baseVal;
					return [
						[box.left, box.top],
						[box.right, box.top],
						[box.left, box.bottom],
						[box.right, box.bottom],
					]
						.map(([x, y]) => new DOMPoint(x, y).matrixTransform(inverse))
						.filter(p => p.x < 0 || p.y < 0 || p.x > width || p.y > height)
						.map(
							p => `${area.parentElement!.getAttribute('href')} ${p.x},${p.y}`
						);
				})
			);
			expect(gaps, `${viewport.width}x${viewport.height}`).toEqual([]);
		}
	});

	test('should keep the phone heading clear of the theme button', async ({
		page,
	}) => {
		// 240px is a small phone zoomed in.
		for (const width of [240, 320, 390]) {
			await page.setViewportSize({ width, height: 568 });
			await page.goto('/');
			const header = page.getByRole('banner');
			const toggle = header.getByRole('button', { name: /switch to/i });
			await expect(toggle).toBeVisible({ timeout: 15000 });
			const heading = page.getByRole('heading', { name: 'Pick a board' });
			const box = (await heading.boundingBox())!;
			expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(
				(await toggle.boundingBox())!.x
			);
		}
	});

	for (const viewport of [
		{ width: 390, height: 844 },
		{ width: 1440, height: 900 },
	]) {
		test(`should fit all five boards on a ${viewport.width}x${viewport.height} screen`, async ({
			page,
		}) => {
			await page.setViewportSize(viewport);
			await page.goto('/');
			await page
				.locator('[data-testid="game-cards"][data-hydrated="true"]')
				.waitFor({ state: 'visible', timeout: 15000 });
			// The rail on desktop, the bottom tabs on phones.
			const nav = page.getByRole('navigation', { name: 'Main navigation' });
			await expect(nav).toBeVisible({ timeout: 15000 });

			const size = await page.evaluate(() => ({
				width: document.documentElement.scrollWidth,
				height: document.documentElement.scrollHeight,
			}));
			expect(size.width).toBeLessThanOrEqual(viewport.width);
			expect(size.height).toBeLessThanOrEqual(viewport.height);

			const links = page.getByTestId('game-cards').getByRole('link');
			await expect(links).toHaveCount(GAMES.length);
			// Phone tabs cover the bottom of the screen; the desktop rail does not.
			const bottom =
				viewport.width < 1024 ? (await nav.boundingBox())!.y : viewport.height;
			for (const link of await links.all()) {
				await expect(link).toBeInViewport({ ratio: 1 });
				const box = (await link.boundingBox())!;
				expect(box.y + box.height).toBeLessThanOrEqual(bottom);
			}
		});
	}
});
