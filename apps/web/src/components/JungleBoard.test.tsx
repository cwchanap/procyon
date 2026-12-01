import { expect, mock, test } from 'bun:test';
import { render } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import { createInitialBoard } from '../lib/jungle/board';
import { createInitialTerrain } from '../lib/jungle/types';
import JungleBoard from './JungleBoard';

setupReactDom();

function renderBoard(options?: {
	selectedSquare?: { row: number; col: number } | null;
	possibleMoves?: { row: number; col: number }[];
	highlightSquares?: { row: number; col: number }[];
	disabled?: boolean;
}) {
	return render(
		<JungleBoard
			board={createInitialBoard()}
			terrain={createInitialTerrain()}
			selectedSquare={options?.selectedSquare ?? null}
			possibleMoves={options?.possibleMoves ?? []}
			highlightSquares={options?.highlightSquares}
			disabled={options?.disabled}
			onSquareClick={mock(() => {})}
		/>
	);
}

function square(container: HTMLElement, row: number, col: number): HTMLElement {
	const element = container.querySelector(
		`button[aria-label="Square ${row}-${col}"]`
	);
	expect(element).not.toBeNull();
	return element as HTMLElement;
}

test('state rings use Tailwind v4 opacity modifiers', () => {
	const { container } = renderBoard({
		selectedSquare: { row: 0, col: 0 },
		possibleMoves: [{ row: 1, col: 0 }],
		highlightSquares: [{ row: 2, col: 0 }],
	});

	expect(square(container, 0, 0).className).toContain('ring-brass/75');
	expect(square(container, 1, 0).className).toContain('ring-jungle/75');
	expect(square(container, 2, 0).className).toContain('ring-shogi/75');
	for (const element of container.querySelectorAll('button')) {
		expect(element.className).not.toContain('ring-opacity-');
	}
});

test('disabled squares do not carry conflicting cursor utilities', () => {
	const { container } = renderBoard({ disabled: true });

	expect(square(container, 0, 0).className).toContain('cursor-not-allowed');
	expect(square(container, 0, 0).className).not.toContain('cursor-pointer');
});
