import React, { useState, useCallback, useEffect } from 'react';
import type {
	XiangqiGameState,
	XiangqiPosition,
	XiangqiPiece,
} from '../lib/xiangqi/types';
import {
	createInitialXiangqiGameState,
	selectSquare,
	resetGame,
} from '../lib/xiangqi/game';
import { getPossibleMoves } from '../lib/xiangqi/moves';
import {
	createInitialXiangqiBoard,
	getPieceAt,
	getRow,
} from '../lib/xiangqi/board';
import { createXiangqiAI } from '../lib/ai';
import {
	usePlayHistory,
	useAIConfigHydration,
	useAiMoveGenerationToken,
	useGameIdentityReset,
	useGameDebugOutcomes,
} from '../hooks';
import type { AIMove } from './ai/AIDebugDialog';
import XiangqiBoard from './XiangqiBoard';
import BoardSidePanel, { type Mode } from './game/BoardSidePanel';
import BoardColumn from './game/BoardColumn';
import GamePlayLayout from './game/GamePlayLayout';
import GameStartOverlay from './game/GameStartOverlay';
import AIStatusPanel from './game/AIStatusPanel';
import GameControls from './game/GameControls';
import DemoSelector from './game/DemoSelector';
import TutorialInstructions from './game/TutorialInstructions';
import AIGameInstructions from './game/AIGameInstructions';
import DebugOutcomeButtons from './game/DebugOutcomeButtons';
import { rehydrate as rehydrateAIConfig } from '../lib/ai/ai-config-store';
import { useAuth } from '../lib/auth';

interface XiangqiDemo {
	id: string;
	title: string;
	description: string;
	board: (XiangqiPiece | null)[][];
	focusSquare?: XiangqiPosition;
	highlightSquares?: XiangqiPosition[];
	explanation: string;
}

type XiangqiGameMode = Mode;

const XiangqiGame: React.FC = () => {
	const [gameMode, setGameMode] = useState<XiangqiGameMode>('ai');
	const [gameStarted, setGameStarted] = useState(false);
	const [gameState, setGameState] = useState<XiangqiGameState>(
		createInitialXiangqiGameState
	);
	const [currentDemo, setCurrentDemo] = useState<string>('basic-movement');
	const [aiPlayer, setAIPlayer] = useState<'red' | 'black'>('black');
	const {
		user,
		isAuthenticated,
		loading: authLoading,
		revalidated,
	} = useAuth();
	const {
		config: aiConfig,
		hydrateError,
		isRehydrating: aiConfigRehydrating,
		configPending,
		aiStarting,
	} = useAIConfigHydration({
		isAuthenticated,
		loading: authLoading,
		revalidated,
		isAiMode: gameMode === 'ai',
	});
	const [aiService] = useState(() => createXiangqiAI(aiConfig));
	const [isAIThinking, setIsAIThinking] = useState(false);
	const [isAiPaused, setIsAiPaused] = useState(false);
	const [aiError, setAiError] = useState<string | null>(null);
	const [aiDebugMoves, setAIDebugMoves] = useState<AIMove[]>([]);
	const [isDebugMode, setIsDebugMode] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	// Monotonic generation token for in-flight AI moves. Invalidated on
	// logout / identity change / mode switch / reset so a makeAIMove
	// callback still awaiting an AI response can detect it is stale and
	// skip its setGameState call — otherwise the resolved promise would
	// resurrect the pre-reset board position.
	const { genRef, invalidate, isStale } = useAiMoveGenerationToken();

	// On unmount, invalidate the generation token so any in-flight makeAIMove
	// callback belonging to this instance bails instead of writing to a
	// stale component.
	useEffect(() => () => invalidate(), [invalidate]);

	// Helper function to convert move history to debug format
	const createAIMove = useCallback(
		(
			move: string,
			isAI: boolean,
			thinking?: string,
			error?: string
		): AIMove => {
			const moveNumber = gameState.moveHistory.length + 1;
			const player =
				gameState.currentPlayer === 'red' ? 'Red (红方)' : 'Black (黑方)';

			return {
				moveNumber,
				player: `${isAI ? '🤖 AI ' : '👤 '}${player}`,
				move,
				timestamp: Date.now(),
				isAI,
				thinking,
				error,
			};
		},
		[gameState.moveHistory.length, gameState.currentPlayer]
	);

	const getWinnerColor = useCallback(
		() => (gameState.currentPlayer === 'red' ? 'black' : 'red'),
		[gameState.currentPlayer]
	);

	usePlayHistory({
		gameVariant: 'xiangqi',
		gameStatus: gameState.status,
		aiPlayer,
		aiConfig,
		moveCount: gameState.moveHistory.length,
		getWinnerColor,
		enabled: gameMode === 'ai' && gameStarted,
		isAuthenticated,
		userId: user?.id,
		debugVariantKey: 'XIANGQI',
	});

	const createCustomXiangqiBoard = useCallback(
		(setup: string): (XiangqiPiece | null)[][] => {
			const board: (XiangqiPiece | null)[][] = Array(10)
				.fill(null)
				.map(() => Array(9).fill(null));

			switch (setup) {
				case 'horse-moves':
					getRow(board, 5)[4] = { type: 'horse', color: 'red' };
					getRow(board, 3)[2] = { type: 'soldier', color: 'black' };
					getRow(board, 7)[6] = { type: 'soldier', color: 'black' };
					break;
				case 'cannon-demo':
					getRow(board, 9)[4] = { type: 'king', color: 'red' };
					getRow(board, 7)[4] = { type: 'cannon', color: 'red' };
					getRow(board, 5)[4] = { type: 'soldier', color: 'black' };
					getRow(board, 3)[4] = { type: 'king', color: 'black' };
					break;
				case 'palace-demo':
					getRow(board, 9)[4] = { type: 'king', color: 'red' };
					getRow(board, 9)[3] = { type: 'advisor', color: 'red' };
					getRow(board, 9)[5] = { type: 'advisor', color: 'red' };
					getRow(board, 0)[4] = { type: 'king', color: 'black' };
					break;
				case 'river-crossing':
					getRow(board, 6)[0] = { type: 'soldier', color: 'red' };
					getRow(board, 3)[0] = { type: 'soldier', color: 'red' };
					getRow(board, 9)[4] = { type: 'king', color: 'red' };
					getRow(board, 0)[4] = { type: 'king', color: 'black' };
					break;
				default:
					return createInitialXiangqiBoard();
			}

			return board;
		},
		[]
	);

	const xiangqiDemos: XiangqiDemo[] = [
		{
			id: 'basic-movement',
			title: 'Basic Piece Movement',
			description: 'Learn how different Xiangqi pieces move across the board',
			board: createInitialXiangqiBoard(),
			explanation:
				'Click on any piece to see its possible moves. Each piece has unique movement patterns specific to Xiangqi.',
		},
		{
			id: 'horse-moves',
			title: 'Horse Movement Pattern',
			description:
				'The horse moves in an L-shape but can be blocked by adjacent pieces',
			board: createCustomXiangqiBoard('horse-moves'),
			focusSquare: { row: 5, col: 4 },
			highlightSquares: [
				{ row: 3, col: 3 },
				{ row: 3, col: 5 },
				{ row: 4, col: 2 },
				{ row: 4, col: 6 },
				{ row: 6, col: 2 },
				{ row: 6, col: 6 },
				{ row: 7, col: 3 },
				{ row: 7, col: 5 },
			],
			explanation:
				'The horse moves like in chess but can be blocked by pieces on adjacent points. This is called "hobbling the horse".',
		},
		{
			id: 'cannon-demo',
			title: 'Cannon Special Attack',
			description:
				'Cannons jump over pieces to capture, but move freely when not capturing',
			board: createCustomXiangqiBoard('cannon-demo'),
			focusSquare: { row: 7, col: 4 },
			explanation:
				'The cannon needs exactly one piece to jump over when capturing. It can capture the black king by jumping over the soldier.',
		},
		{
			id: 'palace-demo',
			title: 'Palace and Advisor Rules',
			description:
				'Kings and advisors are confined to the palace (nine-point fortress)',
			board: createCustomXiangqiBoard('palace-demo'),
			focusSquare: { row: 9, col: 4 },
			highlightSquares: [
				{ row: 9, col: 3 },
				{ row: 9, col: 5 },
				{ row: 8, col: 3 },
				{ row: 8, col: 4 },
				{ row: 8, col: 5 },
				{ row: 7, col: 3 },
				{ row: 7, col: 4 },
				{ row: 7, col: 5 },
			],
			explanation:
				'The king and advisors cannot leave the palace. Advisors move diagonally one point within the palace.',
		},
		{
			id: 'river-crossing',
			title: 'River and Soldier Promotion',
			description: 'Soldiers gain lateral movement after crossing the river',
			board: createCustomXiangqiBoard('river-crossing'),
			focusSquare: { row: 3, col: 0 },
			explanation:
				'Once a soldier crosses the river (between rows 4-5), it can move sideways as well as forward. This soldier has crossed the river.',
		},
	];

	const getCurrentDemo = useCallback((): XiangqiDemo => {
		const found = xiangqiDemos.find(demo => demo.id === currentDemo);
		if (found) return found;
		const fallback = xiangqiDemos[0];
		if (!fallback) throw new Error('xiangqiDemos must not be empty');
		return fallback;
	}, [currentDemo, xiangqiDemos]);

	// AI setup and debug callback
	useEffect(() => {
		aiService.updateConfig({ ...aiConfig, debug: isDebugMode });

		// Set up debug callback
		if (isDebugMode) {
			aiService.setDebugCallback((type, message, data) => {
				// Skip if a reset/account-switch invalidated the in-flight
				// request that triggered this callback. Each makeMove call
				// stamps its gen into data.requestId, so a late callback
				// from a superseded request sees a stale requestId and
				// bails instead of appending to the new game's history.
				if (isStale(data?.requestId)) return;
				const thinking = type === 'ai-thinking' ? message : undefined;
				const error = type === 'ai-error' ? message : undefined;

				setAIDebugMoves(prev => [
					...prev,
					createAIMove(
						type === 'ai-move' ? message : `Debug: ${message}`,
						true,
						thinking,
						error
					),
				]);
			});
		}
	}, [aiService, aiConfig, createAIMove, isDebugMode, isStale]);

	// AI move handling
	useEffect(() => {
		if (
			gameMode === 'ai' &&
			gameStarted &&
			!configPending &&
			gameState.currentPlayer === aiPlayer &&
			(gameState.status === 'playing' || gameState.status === 'check') &&
			!isAIThinking &&
			!isAiPaused
		) {
			const makeAIMove = async () => {
				const gen = genRef.current;
				setIsAIThinking(true);
				setAiError(null);
				try {
					const aiResponse = await aiService.makeMove(gameState, gen);
					if (isStale(gen)) return;
					if (aiResponse) {
						const fromMove = aiResponse.move?.from;
						const toMove = aiResponse.move?.to;

						if (!fromMove || !toMove) {
							throw new Error('AI response missing move coordinates');
						}

						// Parse AI move from algebraic notation
						const fromPos = algebraicToPosition(fromMove);
						const toPos = algebraicToPosition(toMove);

						// Apply the move using xiangqi game logic
						const moveResult = selectSquare(gameState, fromPos);
						const hasSelectedPiece = Boolean(moveResult.selectedSquare);

						if (!hasSelectedPiece) {
							throw new Error(
								`AI move invalid: no selectable piece at ${fromMove}`
							);
						}

						const finalResult = selectSquare(moveResult, toPos);
						// selectSquare always returns a fresh spread object, so
						// reference inequality cannot detect a failed move. An
						// illegal destination (or re-clicking the origin) clears
						// selection but leaves the board, history, and turn
						// untouched - the same shape produced after a legal move.
						// Compare move history length instead: a valid move appends
						// exactly one entry; an illegal one appends none.
						const moveApplied =
							finalResult.moveHistory.length > moveResult.moveHistory.length;

						if (!moveApplied) {
							throw new Error(
								`AI move invalid: unable to apply ${fromMove} -> ${toMove}`
							);
						}

						setGameState(finalResult);
					} else {
						setAiError('AI did not return a valid response');
						setIsAiPaused(true);
					}
				} catch (error) {
					if (isStale(gen)) return;
					const message =
						error instanceof Error
							? error.message
							: 'Unknown AI error occurred';
					// eslint-disable-next-line no-console
					console.error('AI move failed:', error);
					setAiError(message || 'Please try again or change providers.');
					setIsAiPaused(true);
				} finally {
					if (!isStale(gen)) {
						setIsAIThinking(false);
					}
				}
			};

			const timer = setTimeout(makeAIMove, 1000);
			return () => clearTimeout(timer);
		}
	}, [
		gameState,
		gameMode,
		gameStarted,
		configPending,
		aiPlayer,
		aiService,
		isAIThinking,
		isAiPaused,
		genRef,
		isStale,
	]);

	const retryAIMove = useCallback(() => {
		setAiError(null);
		setIsAiPaused(false);
	}, []);

	const algebraicToPosition = useCallback(
		(algebraic: string): XiangqiPosition => {
			const normalized = algebraic?.trim().toLowerCase();
			const file = normalized?.[0];
			const rank = normalized?.slice(1);
			const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
			const ranks = ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1'];

			if (!file || !rank) {
				throw new Error(`Invalid algebraic notation: ${algebraic}`);
			}

			const col = files.indexOf(file);
			const row = ranks.indexOf(rank);

			if (col === -1 || row === -1) {
				throw new Error(`Invalid algebraic notation: ${algebraic}`);
			}

			return { col, row };
		},
		[]
	);

	const handleSquareClick = useCallback(
		(position: XiangqiPosition) => {
			if (gameMode === 'tutorial') {
				const demo = getCurrentDemo();
				const piece = getPieceAt(demo.board, position);

				if (piece) {
					const possibleMoves = getPossibleMoves(demo.board, position);
					setGameState(prev => ({
						...prev,
						board: demo.board,
						selectedSquare: position,
						possibleMoves,
					}));
				} else {
					setGameState(prev => ({
						...prev,
						board: demo.board,
						selectedSquare: null,
						possibleMoves: [],
					}));
				}
			} else if (gameMode === 'ai') {
				if (gameState.currentPlayer === aiPlayer || isAIThinking) {
					return;
				}
				const newGameState = selectSquare(gameState, position);
				setGameState(newGameState);
			}
		},
		[gameMode, gameState, getCurrentDemo, aiPlayer, isAIThinking]
	);

	const handleResetGame = useCallback(() => {
		// Invalidate any in-flight makeAIMove callback so it cannot
		// apply a stale setGameState after the reset. Clear isAIThinking
		// because the callback's finally-block skips on gen mismatch.
		invalidate();
		setIsAIThinking(false);
		setIsAiPaused(false);
		setAiError(null);
		setGameState(resetGame());
		setGameStarted(false);
		// Clear AI UI state so a logout or cross-account identity change
		// (handled by useGameIdentityReset) does not leave the previous
		// session's error message or debug move history visible.
		setErrorMsg(null);
		setAIDebugMoves([]);
	}, [invalidate]);

	// Reset local game state when authentication is lost (logout) OR when
	// the authenticated user identity changes (account switch in another
	// tab). The hook invalidates the AI move generation token so any
	// in-flight makeAIMove callback skips its setGameState calls.
	useGameIdentityReset({
		isAuthenticated,
		userId: user?.id,
		invalidate,
		onReset: () => {
			handleResetGame();
			setAIPlayer('black');
		},
	});

	const {
		triggerDebugWin,
		triggerDebugLoss,
		triggerDebugDraw,
		showDebugWinButton,
	} = useGameDebugOutcomes<'red' | 'black'>({
		aiPlayer,
		getHumanPlayer: ai => (ai === 'red' ? 'black' : 'red'),
		setOutcome: patch =>
			setGameState(prev => ({
				...prev,
				status: patch.status as XiangqiGameState['status'],
				...(patch.currentPlayer !== undefined
					? { currentPlayer: patch.currentPlayer }
					: {}),
			})),
		debugVariantKey: 'XIANGQI',
		winStatus: 'checkmate',
		drawStatus: 'stalemate',
		invalidate,
		onClearThinking: () => setIsAIThinking(false),
		onPrepareTriggerWin: () => {
			setGameStarted(true);
		},
	});

	// Local debug state mirror for E2E tests (not covered by shared hooks).
	useEffect(() => {
		if (!import.meta.env.DEV || typeof window === 'undefined') {
			return;
		}
		const global = window as unknown as {
			__PROCYON_DEBUG_XIANGQI_STATE__?: {
				gameMode: XiangqiGameMode;
				gameStarted: boolean;
				hasGameStarted: boolean;
				currentPlayer: XiangqiGameState['currentPlayer'];
				status: XiangqiGameState['status'];
			};
		};
		global.__PROCYON_DEBUG_XIANGQI_STATE__ = {
			gameMode,
			gameStarted,
			hasGameStarted: gameStarted || gameState.moveHistory.length > 0,
			currentPlayer: gameState.currentPlayer,
			status: gameState.status,
		};
	}, [
		gameMode,
		gameStarted,
		gameState.currentPlayer,
		gameState.status,
		gameState.moveHistory.length,
	]);

	// Calculate hasGameStarted before using it in callbacks
	const hasGameStarted = gameStarted || gameState.moveHistory.length > 0;

	const isGameOver =
		gameState.status === 'checkmate' ||
		gameState.status === 'stalemate' ||
		gameState.status === 'draw';

	// Lock AI-side select while a game is in progress (started and not over).
	const gameActive = hasGameStarted && !isGameOver;

	const handleStartOrReset = useCallback(() => {
		if (!hasGameStarted) {
			if (aiStarting) return; // config still loading; Start is disabled
			// Starting the game - ensure game state is properly initialized
			setGameState(resetGame());
			setGameStarted(true);
		} else {
			// Resetting the game
			handleResetGame();
		}
	}, [hasGameStarted, handleResetGame, aiStarting]);

	const toggleToMode = useCallback(
		(newMode: XiangqiGameMode) => {
			// Same-mode click (the active toggle is still rendered after a
			// game starts via BoardSidePanel): skip the unconditional reset
			// so re-clicking the active mode doesn't wipe the current game
			// and history.
			if (newMode === gameMode) return;
			// Invalidate any in-flight makeAIMove callback so a stale
			// AI response from the previous mode cannot overwrite the newly
			// selected game state.
			invalidate();
			setGameMode(newMode);
			setGameStarted(false);
			setIsAIThinking(false);
			setIsAiPaused(false);
			setAiError(null);
			setAIDebugMoves([]);
			setErrorMsg(null);

			if (newMode === 'tutorial') {
				const demo = getCurrentDemo();
				setGameState({
					board: demo.board,
					currentPlayer: 'red',
					status: 'playing',
					moveHistory: [],
					selectedSquare: null,
					possibleMoves: [],
				});
			} else {
				setGameState(resetGame());
			}
		},
		[getCurrentDemo, invalidate, gameMode]
	);

	const handleDemoChange = useCallback(
		(demoId: string) => {
			setCurrentDemo(demoId);
			const demo = xiangqiDemos.find(d => d.id === demoId);
			if (demo) {
				setGameState(prev => ({
					...prev,
					board: demo.board,
					selectedSquare: null,
					possibleMoves: [],
				}));
			}
		},
		[xiangqiDemos]
	);

	const getStatusMessage = (): string => {
		const playerName = gameState.currentPlayer === 'red' ? '红方' : '黑方';
		const playerNameEn = gameState.currentPlayer === 'red' ? 'Red' : 'Black';

		// Add AI/Human indicator in AI mode
		const playerType =
			gameMode === 'ai'
				? gameState.currentPlayer === aiPlayer
					? '🤖 AI'
					: '👤 Human'
				: '';

		switch (gameState.status) {
			case 'check':
				return `${playerName} (${playerNameEn}) is in check! 将军！`;
			case 'checkmate': {
				const winner =
					gameState.currentPlayer === 'red' ? '黑方 (Black)' : '红方 (Red)';
				return `Checkmate! ${winner} wins! 将死！`;
			}
			case 'stalemate':
				return 'Stalemate! The game is a draw. 和棋！';
			case 'draw':
				return 'The game is a draw. 和棋！';
			default:
				return gameMode === 'ai'
					? `${playerType} ${playerName} (${playerNameEn}) to move`
					: `${playerName} (${playerNameEn}) to move`;
		}
	};

	const currentBoard =
		gameMode === 'tutorial' ? getCurrentDemo().board : gameState.board;
	const currentHighlightSquares =
		gameMode === 'tutorial' ? getCurrentDemo().highlightSquares : undefined;

	const title =
		gameMode === 'tutorial'
			? 'Xiangqi Logic & Tutorials'
			: 'Chinese Chess (象棋)';
	const subtitle =
		gameMode === 'tutorial'
			? getCurrentDemo().description
			: hasGameStarted
				? getStatusMessage()
				: '';

	const errorBanner =
		errorMsg || (gameMode === 'ai' && hydrateError) ? (
			<div className='w-full max-w-4xl mx-auto mb-6 space-y-3'>
				{errorMsg && (
					<div
						className='flex items-start justify-between gap-4 rounded-lg border border-xiangqi/40 bg-xiangqi/10 px-4 py-3 text-ivory'
						role='alert'
					>
						<p className='text-sm'>{errorMsg}</p>
						<button
							type='button'
							className='text-xs font-semibold uppercase tracking-wide text-destructive hover:text-ivory'
							onClick={() => setErrorMsg(null)}
						>
							Dismiss
						</button>
					</div>
				)}
				{gameMode === 'ai' && hydrateError && (
					<div
						className='flex items-center justify-between gap-4 rounded-lg border border-xiangqi/40 bg-xiangqi/10 px-4 py-3 text-ivory'
						role='alert'
					>
						<p className='text-sm'>
							We couldn&rsquo;t load your AI settings. Check your connection and
							try again.
						</p>
						<button
							type='button'
							className='text-xs font-semibold uppercase tracking-wide text-brass hover:underline'
							onClick={() => void rehydrateAIConfig()}
							disabled={aiConfigRehydrating}
						>
							{aiConfigRehydrating ? 'Retrying…' : 'Retry'}
						</button>
					</div>
				)}
			</div>
		) : undefined;

	return (
		<GamePlayLayout
			title={title}
			subtitle={subtitle}
			banner={errorBanner}
			boardColumn={
				<BoardColumn
					board={
						<GameStartOverlay
							active={!hasGameStarted && gameMode !== 'tutorial'}
						>
							<XiangqiBoard
								board={currentBoard}
								selectedSquare={gameState.selectedSquare}
								possibleMoves={gameState.possibleMoves}
								onSquareClick={handleSquareClick}
								highlightSquares={currentHighlightSquares}
								disabled={!hasGameStarted && gameMode !== 'tutorial'}
							/>
						</GameStartOverlay>
					}
					controls={
						gameMode === 'ai' ? (
							<GameControls
								hasGameStarted={hasGameStarted}
								isGameOver={isGameOver}
								aiConfigured={aiConfig.enabled && !!aiConfig.apiKey}
								startDisabled={aiStarting}
								isDebugMode={isDebugMode}
								canExport={false}
								onStartOrReset={handleStartOrReset}
								onReset={handleResetGame}
								onToggleDebug={() => setIsDebugMode(!isDebugMode)}
							/>
						) : undefined
					}
					debugTools={
						import.meta.env.DEV &&
						showDebugWinButton &&
						hasGameStarted &&
						!isGameOver ? (
							<DebugOutcomeButtons
								onWin={triggerDebugWin}
								onLoss={triggerDebugLoss}
								onDraw={triggerDebugDraw}
							/>
						) : undefined
					}
					belowBoard={
						gameMode === 'ai' && gameState.moveHistory.length > 0 ? (
							<div className='text-sm text-ivory-dim text-center max-w-md mx-auto bg-ink-700 rounded-lg p-4 border border-line w-full'>
								<h3 className='font-semibold mb-2'>
									Move History ({gameState.moveHistory.length})
								</h3>
								<div className='max-h-32 overflow-y-auto'>
									{gameState.moveHistory.slice(-10).map((move, index) => {
										const moveNum =
											gameState.moveHistory.length - 10 + index + 1;
										const piece = move.piece;
										const symbol = piece.color === 'red' ? '红' : '黑';
										return (
											<div
												key={`${moveNum}-${move.from.row}-${move.from.col}`}
												className='flex justify-between text-xs'
											>
												<span>{moveNum}.</span>
												<span>
													{symbol} {String.fromCharCode(97 + move.from.col)}
													{10 - move.from.row} →{' '}
													{String.fromCharCode(97 + move.to.col)}
													{10 - move.to.row}
													{move.capturedPiece ? ' ×' : ''}
												</span>
											</div>
										);
									})}
								</div>
							</div>
						) : undefined
					}
				/>
			}
			sidePanel={
				<BoardSidePanel gameMode={gameMode} onModeChange={toggleToMode}>
					{gameMode === 'ai' ? (
						<>
							<div className='flex items-center justify-between gap-3'>
								<label
									htmlFor='xiangqi-ai-side'
									className='text-sm font-medium text-ivory-dim'
								>
									AI plays
								</label>
								<select
									id='xiangqi-ai-side'
									value={aiPlayer}
									onChange={e => setAIPlayer(e.target.value as 'red' | 'black')}
									disabled={gameActive}
									className='rounded-md border border-line bg-ink-800 px-2 py-1.5 text-sm text-ivory focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brass disabled:cursor-not-allowed disabled:opacity-50'
								>
									<option value='black'>AI plays Black (黑方)</option>
									<option value='red'>AI plays Red (红方)</option>
								</select>
							</div>
							<AIStatusPanel
								aiConfigured={aiConfig.enabled && !!aiConfig.apiKey}
								hasGameStarted={hasGameStarted}
								isAIThinking={isAIThinking}
								isAIPaused={isAiPaused}
								aiError={aiError}
								aiDebugMoves={aiDebugMoves}
								isDebugMode={isDebugMode}
								onRetry={retryAIMove}
							/>
							<AIGameInstructions
								variant='xiangqi'
								providerName={aiConfig.provider}
								modelName={aiConfig.model}
								aiConfigured={aiConfig.enabled && !!aiConfig.apiKey}
							>
								<div className='text-xs space-y-1 pt-2'>
									<p>
										<strong>Pieces:</strong> 帅/将=General, 仕/士=Advisor,
										相/象=Elephant
									</p>
									<p>马=Horse, 车=Chariot, 炮=Cannon, 兵/卒=Soldier</p>
									<p>
										<strong>Goal:</strong> Checkmate the opponent&apos;s General
										(King)
									</p>
								</div>
							</AIGameInstructions>
						</>
					) : (
						<>
							<DemoSelector
								demos={xiangqiDemos}
								currentDemo={currentDemo}
								onDemoChange={handleDemoChange}
							/>
							<TutorialInstructions
								title={getCurrentDemo().title}
								explanation={getCurrentDemo().explanation}
								tips={[
									'"Control the central files - they are key to launching attacks across the river."',
									'"Protect your palace at all costs - an exposed general is vulnerable to mating attacks."',
									'"Cannons are powerful when they have platforms - coordinate with other pieces."',
									'"Advance soldiers across the river to gain lateral movement and attack power."',
								]}
								tipsTitle='Xiangqi Wisdom'
							/>
						</>
					)}
				</BoardSidePanel>
			}
		/>
	);
};

export default XiangqiGame;
