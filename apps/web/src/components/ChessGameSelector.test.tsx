import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import { spriteUrl, tileIconUrl } from '../lib/aeroplane/assets';
import { GAME_ROUTES } from '../lib/game-id';
import ChessGameSelector from './ChessGameSelector';

setupReactDom();

const GAMES = [
	['Chess', GAME_ROUTES.chess],
	['Aeroplane', GAME_ROUTES.aeroplane],
	['Xiangqi', GAME_ROUTES.xiangqi],
	['Shogi', GAME_ROUTES.shogi],
	['Jungle', GAME_ROUTES.jungle],
] as const;

describe('ChessGameSelector', () => {
	test('is headed "Pick a board"', () => {
		const { getByRole } = render(<ChessGameSelector />);
		expect(getByRole('heading', { level: 1 }).textContent).toBe('Pick a board');
	});

	test('links the five games in order, each named by its game alone', () => {
		const { getAllByRole, getByRole } = render(<ChessGameSelector />);
		const links = getAllByRole('link');

		expect(links.map(link => link.getAttribute('href'))).toEqual(
			GAMES.map(([, href]) => href)
		);
		GAMES.forEach(([name], index) => {
			expect(getByRole('link', { name })).toBe(links[index]!);
		});
	});

	test('has no descriptions or separate play buttons', () => {
		const { container, queryByRole, queryByText } = render(
			<ChessGameSelector />
		);

		expect(queryByRole('button')).toBeNull();
		expect(queryByText(/^play /i)).toBeNull();
		expect(container.querySelector('p')).toBeNull();
		expect(container.querySelectorAll('h1, h2, h3')).toHaveLength(1);
	});

	test('draws hidden board art, with the served plane and tile assets', () => {
		const { getByRole } = render(<ChessGameSelector />);

		for (const [name] of GAMES) {
			const art = getByRole('link', { name }).querySelector('svg')!;
			expect(art.closest('[aria-hidden="true"]')).toBeTruthy();
		}
		const images = Array.from(
			getByRole('link', { name: 'Aeroplane' }).querySelectorAll('image'),
			image => image.getAttribute('href')
		);
		expect(images).toContain(spriteUrl('classic', 'red'));
		expect(images).toContain(tileIconUrl('airport'));
	});
});
