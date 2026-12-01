import { expect, mock, test } from 'bun:test';
import { render } from '@testing-library/react';
import React from 'react';
import { setupReactDom } from '../test/reactSetup';
import type { XiangqiPiece } from '../lib/xiangqi/types';
import { XIANGQI_COLS, XIANGQI_ROWS } from '../lib/xiangqi/types';
import XiangqiBoard from './XiangqiBoard';

setupReactDom();

test('disabled squares do not carry conflicting cursor utilities', () => {
	const board: (XiangqiPiece | null)[][] = Array.from(
		{ length: XIANGQI_ROWS },
		() => Array(XIANGQI_COLS).fill(null)
	);
	const { container } = render(
		<XiangqiBoard
			board={board}
			selectedSquare={null}
			possibleMoves={[]}
			disabled={true}
			onSquareClick={mock(() => {})}
		/>
	);
	const square = container.querySelector('button[aria-label="Square 0-0"]');

	expect(square?.className).toContain('cursor-not-allowed');
	expect(square?.className).not.toContain('cursor-pointer');
});
