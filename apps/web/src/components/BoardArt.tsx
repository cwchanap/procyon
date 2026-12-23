import React from 'react';
import {
	BOARD_BACKGROUND_URL,
	spriteUrl,
	tileIconUrl,
} from '../lib/aeroplane/assets';
import {
	HOME_PATHS,
	LAUNCH_PADS,
	TRACK_ANCHORS,
	type LayoutAnchor,
} from '../lib/aeroplane/layout';
import { TYCOON_TILES } from '../lib/aeroplane/tycoon';
import type { AeroplaneColor } from '../lib/aeroplane/types';
import type { GameId } from '../lib/game-id';

// Still pictures of each board for the home cards. Like the boards in play,
// they keep their own colours in both themes.

const range = (length: number) => Array.from({ length }, (_, index) => index);

/** Centre of a cell on the 10-unit grid the square boards are drawn on. */
const mid = (index: number) => index * 10 + 5;

function ArtSvg({
	width,
	height,
	children,
}: {
	width: number;
	height: number;
	children: React.ReactNode;
}) {
	return (
		<svg
			viewBox={`0 0 ${width} ${height}`}
			aria-hidden='true'
			focusable='false'
			className='block h-auto w-full'
		>
			{children}
		</svg>
	);
}

/** The Italian opening; capitals are White. */
const CHESS_ROWS = [
	'r.bqkb.r',
	'pppp.ppp',
	'..n..n..',
	'....p...',
	'..B.P...',
	'.....N..',
	'PPPP.PPP',
	'RNBQK..R',
];

const CHESS_GLYPHS: Record<string, string> = {
	k: '♚',
	q: '♛',
	r: '♜',
	b: '♝',
	n: '♞',
	p: '♟',
};

/** Asks for the text form of a symbol, which some platforms draw as emoji. */
const AS_TEXT = '\uFE0E';

function ChessArt() {
	return (
		<ArtSvg width={80} height={80}>
			<rect width={80} height={80} fill='#4A4030' />
			{range(64)
				.filter(i => (Math.floor(i / 8) + i) % 2 === 1)
				.map(i => (
					<rect
						key={i}
						x={(i % 8) * 10}
						y={Math.floor(i / 8) * 10}
						width={10}
						height={10}
						fill='#262019'
					/>
				))}
			{CHESS_ROWS.flatMap((row, r) =>
				[...row].map((piece, c) => {
					if (piece === '.') return null;
					const white = piece === piece.toUpperCase();
					return (
						<text
							key={`${r}-${c}`}
							x={mid(c)}
							y={r * 10 + 7.9}
							fontSize={8.2}
							textAnchor='middle'
							fontFamily="'DejaVu Sans','Segoe UI Symbol','Apple Symbols',sans-serif"
							fill={white ? '#F3ECDC' : '#0E0D0B'}
							stroke={white ? '#3A2F1E' : '#D9CDB4'}
							strokeWidth={white ? 0.25 : 0.45}
							paintOrder='stroke'
						>
							{CHESS_GLYPHS[piece.toLowerCase()]}
							{AS_TEXT}
						</text>
					);
				})
			)}
		</ArtSvg>
	);
}

function Disc({
	row,
	col,
	glyph,
	red,
}: {
	row: number;
	col: number;
	glyph: string;
	red: boolean;
}) {
	return (
		<>
			<circle
				cx={mid(col)}
				cy={mid(row)}
				r={4.2}
				fill={red ? '#C8402F' : '#1C1916'}
				stroke={red ? '#F0A08F' : '#8E8472'}
				strokeWidth={0.4}
			/>
			<text
				x={mid(col)}
				y={mid(row) + 1.5}
				fontSize={4.5}
				fontWeight={700}
				textAnchor='middle'
				fill='#F3ECDC'
				fontFamily="'Noto Serif CJK SC','Songti SC',SimSun,serif"
			>
				{glyph}
			</text>
		</>
	);
}

const XIANGQI_PIECES = [
	...[...'车马象士将士象马车'].map((glyph, col) => ({ row: 0, col, glyph })),
	...[1, 7].map(col => ({ row: 2, col, glyph: '炮' })),
	...[0, 2, 4, 6, 8].map(col => ({ row: 3, col, glyph: '卒' })),
	...[0, 2, 4, 6, 8].map(col => ({ row: 6, col, glyph: '兵' })),
	...[1, 7].map(col => ({ row: 7, col, glyph: '炮' })),
	...[...'车马相仕帅仕相马车'].map((glyph, col) => ({ row: 9, col, glyph })),
];

/** Grid lines; inner files stop at the river, and each palace is crossed. */
const XIANGQI_LINES = [
	...range(10).map(row => `M5 ${mid(row)}H85`),
	...range(9).map(col =>
		col % 8 ? `M${mid(col)} 5V45M${mid(col)} 55V95` : `M${mid(col)} 5V95`
	),
	'M35 5L55 25M55 5L35 25M35 95L55 75M55 95L35 75',
].join('');

function XiangqiArt() {
	return (
		<ArtSvg width={90} height={100}>
			<rect width={90} height={100} fill='#2F1A17' />
			<rect x={5} y={45} width={80} height={10} fill='#3D211B' />
			<path
				d={XIANGQI_LINES}
				fill='none'
				stroke='#C98A78'
				strokeOpacity={0.55}
				strokeWidth={0.3}
			/>
			{XIANGQI_PIECES.map(piece => (
				<Disc
					key={`${piece.row}-${piece.col}`}
					{...piece}
					red={piece.row > 4}
				/>
			))}
		</ArtSvg>
	);
}

const SHOGI_ROWS = [
	'香桂銀金王金銀桂香',
	' 飛     角 ',
	'歩歩歩歩歩歩歩歩歩',
	'         ',
	'         ',
	'         ',
	'歩歩歩歩歩歩歩歩歩',
	' 角     飛 ',
	'香桂銀金玉金銀桂香',
];

function ShogiArt() {
	return (
		<ArtSvg width={90} height={90}>
			<rect width={90} height={90} fill='#23283A' />
			<rect width={90} height={30} fill='#1C2030' />
			<rect y={60} width={90} height={30} fill='#1C2030' />
			<path
				d={range(10)
					.map(i => `M${i * 10} 0V90M0 ${i * 10}H90`)
					.join('')}
				stroke='#7BA0D6'
				strokeOpacity={0.4}
				strokeWidth={0.25}
			/>
			{SHOGI_ROWS.flatMap((row, r) =>
				[...row].map((glyph, c) =>
					glyph === ' ' ? null : (
						<g
							key={`${r}-${c}`}
							transform={`translate(${mid(c)} ${mid(r)}) rotate(${r < 4 ? 180 : 0})`}
						>
							<path
								d='M0 -4.2L2.9 -3.1L3.7 4H-3.7L-2.9 -3.1Z'
								fill='#D9BE86'
								stroke='#6B5327'
								strokeWidth={0.3}
							/>
							<text
								y={2.3}
								fontSize={5}
								fontWeight={700}
								textAnchor='middle'
								fill='#1B140A'
								fontFamily="'Noto Serif CJK JP','Hiragino Mincho ProN',serif"
							>
								{glyph}
							</text>
						</g>
					)
				)
			)}
		</ArtSvg>
	);
}

/** Blue's half as [row, column, animal]; Red mirrors it through the centre. */
const JUNGLE_PIECES: [number, number, string][] = [
	[0, 0, '獅'],
	[0, 6, '虎'],
	[1, 1, '狗'],
	[1, 5, '貓'],
	[2, 0, '鼠'],
	[2, 2, '豹'],
	[2, 4, '狼'],
	[2, 6, '象'],
];

const JUNGLE_DENS = ['0-3', '8-3'];
const JUNGLE_TRAPS = ['0-2', '0-4', '1-3', '7-3', '8-2', '8-4'];

function JungleArt() {
	return (
		<ArtSvg width={70} height={90}>
			<rect width={70} height={90} fill='#1F3029' />
			{range(63).map(i => {
				const r = Math.floor(i / 7);
				const c = i % 7;
				const water = r >= 3 && r <= 5 && c % 3 !== 0;
				const square = `${r}-${c}`;
				return (
					<React.Fragment key={square}>
						<rect
							x={c * 10 + 0.3}
							y={r * 10 + 0.3}
							width={9.4}
							height={9.4}
							rx={0.8}
							fill={
								water
									? '#1B4552'
									: JUNGLE_DENS.includes(square)
										? '#5A3A1E'
										: JUNGLE_TRAPS.includes(square)
											? '#3B3A26'
											: '#2A4238'
							}
						/>
						{water && (
							<path
								d={`M${c * 10 + 2} ${mid(r)}q1.5 -1.5 3 0t3 0`}
								fill='none'
								stroke='#7FB9C9'
								strokeOpacity={0.55}
								strokeWidth={0.5}
							/>
						)}
					</React.Fragment>
				);
			})}
			{JUNGLE_PIECES.flatMap(([r, c, glyph]) =>
				[
					{ row: r, col: c, red: false },
					{ row: 8 - r, col: 6 - c, red: true },
				].map(({ row, col, red }) => (
					<React.Fragment key={`${row}-${col}`}>
						<circle
							cx={mid(col)}
							cy={mid(row)}
							r={4}
							fill={red ? '#C8402F' : '#3E5C8A'}
							stroke={red ? '#F0A08F' : '#A9C6F0'}
							strokeWidth={0.4}
						/>
						<text
							x={mid(col)}
							y={mid(row) + 1.7}
							fontSize={4.7}
							fontWeight={700}
							textAnchor='middle'
							fill='#F3ECDC'
							fontFamily="'Noto Serif CJK TC','Songti TC',serif"
						>
							{glyph}
						</text>
					</React.Fragment>
				))
			)}
		</ArtSvg>
	);
}

/** A mid-race position: planes waiting in each hangar and out on the track. */
const FLEETS: {
	color: AeroplaneColor;
	fill: string;
	waiting: number;
	track: number[];
}[] = [
	{ color: 'red', fill: '#D65B63', waiting: 3, track: [9] },
	{ color: 'yellow', fill: '#D7B34A', waiting: 2, track: [20, 27] },
	{ color: 'blue', fill: '#4F8FD8', waiting: 3, track: [36] },
	{ color: 'green', fill: '#4EAE7C', waiting: 3, track: [46] },
];

const RED_CORNER: LayoutAnchor[] = [
	{ x: 10.5, y: 10.5 },
	{ x: 19.5, y: 10.5 },
	{ x: 10.5, y: 19.5 },
	{ x: 19.5, y: 19.5 },
];

/** Hangars sit in the corners here, clear of the track. */
function corner(turns: number): LayoutAnchor[] {
	return RED_CORNER.map(anchor => {
		let { x, y } = anchor;
		for (let turn = 0; turn < turns; turn++) [x, y] = [100 - y, x];
		return { x, y };
	});
}

/** An asset centred on a board point. */
function Sprite({
	href,
	at,
	size,
	turn = 0,
}: {
	href: string;
	at: LayoutAnchor;
	size: number;
	turn?: number;
}) {
	return (
		<image
			href={href}
			x={at.x - size / 2}
			y={at.y - size / 2}
			width={size}
			height={size}
			transform={turn ? `rotate(${turn} ${at.x} ${at.y})` : undefined}
		/>
	);
}

function AeroplaneArt() {
	return (
		<ArtSvg width={100} height={100}>
			<image href={BOARD_BACKGROUND_URL} width={100} height={100} />
			<circle
				cx={50}
				cy={50}
				r={26}
				fill='none'
				stroke='#4F8FD8'
				strokeOpacity={0.14}
				strokeWidth={4}
			/>
			{TRACK_ANCHORS.map((anchor, index) => (
				<circle
					key={index}
					cx={anchor.x}
					cy={anchor.y}
					r={1.7}
					fill={index % 13 === 0 ? '#C8A24B' : '#2F4967'}
					stroke='#A6C4E8'
					strokeOpacity={0.35}
					strokeWidth={0.35}
				/>
			))}
			{FLEETS.map(({ color, fill }, turns) => (
				<React.Fragment key={color}>
					{corner(turns).map((slot, index) => (
						<circle
							key={index}
							cx={slot.x}
							cy={slot.y}
							r={4}
							fill='#17263A'
							fillOpacity={0.72}
							stroke={fill}
							strokeWidth={0.6}
						/>
					))}
					<circle
						cx={LAUNCH_PADS[color].x}
						cy={LAUNCH_PADS[color].y}
						r={4.3}
						fill={fill}
						fillOpacity={0.25}
						stroke={fill}
						strokeWidth={0.7}
					/>
					{/* The sixth home cell is the shared centre, drawn below. */}
					{HOME_PATHS[color].slice(0, 5).map((cell, index) => (
						<circle
							key={index}
							cx={cell.x}
							cy={cell.y}
							r={1.5}
							fill={fill}
							fillOpacity={0.6}
						/>
					))}
				</React.Fragment>
			))}
			<circle cx={50} cy={50} r={3.4} fill='#C8A24B' />
			<path
				d='M50 48.1l.6 1.25 1.35.18-1 .95.25 1.35-1.2-.65-1.2.65.25-1.35-1-.95 1.35-.18z'
				fill='#17263A'
			/>
			{[...TYCOON_TILES].map(([index, kind]) => (
				<Sprite
					key={index}
					href={tileIconUrl(kind)}
					at={TRACK_ANCHORS[index]!}
					size={3.9}
				/>
			))}
			{FLEETS.map(({ color, waiting, track }, turns) => (
				<React.Fragment key={color}>
					{corner(turns)
						.slice(0, waiting)
						.map((slot, index) => (
							<Sprite
								key={index}
								href={spriteUrl('classic', color)}
								at={slot}
								size={6.4}
							/>
						))}
					{track.map(index => (
						<Sprite
							key={index}
							href={spriteUrl('classic', color)}
							at={TRACK_ANCHORS[index]!}
							size={6.8}
							turn={(index / TRACK_ANCHORS.length) * 360 + 90}
						/>
					))}
				</React.Fragment>
			))}
		</ArtSvg>
	);
}

const ART: Record<GameId, React.FC> = {
	chess: ChessArt,
	aeroplane: AeroplaneArt,
	xiangqi: XiangqiArt,
	shogi: ShogiArt,
	jungle: JungleArt,
};

/** Decorative drawing of one game's board with its pieces. */
export function BoardArt({ game }: { game: GameId }) {
	const Art = ART[game];
	return <Art />;
}
