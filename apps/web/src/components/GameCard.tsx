import React from 'react';
import { BoardArt } from './BoardArt';
import { Icon } from './ui/Icon';
import { GAME_ROUTES, type GameId } from '../lib/game-id';
import { cn } from '../lib/utils';

/**
 * Per-game badge and art crop. The crop classes place the board drawing inside
 * the card: the unprefixed set is for the phone grid, `lg:` for desktop.
 */
const CARD_LOOK: Record<
	GameId,
	{ glyph: string; badge: string; crop: string }
> = {
	chess: {
		glyph: '♞\uFE0E',
		badge: 'bg-chess text-[#0e0d0b]',
		crop: 'w-[118%] -left-[9%] -top-[52%] -rotate-7 lg:-top-[46%]',
	},
	aeroplane: {
		glyph: '✈\uFE0E',
		badge: 'bg-aeroplane text-[#0e0d0b]',
		crop: 'w-[150%] -left-[25%] -top-[30%] lg:w-[112%] lg:-left-[6%] lg:-top-[40%]',
	},
	xiangqi: {
		glyph: '象',
		badge: 'bg-xiangqi text-white',
		crop: 'w-[170%] -left-[35%] -top-[70%] rotate-7 lg:w-[126%] lg:-left-[13%] lg:-top-[52%]',
	},
	shogi: {
		glyph: '将',
		badge: 'bg-shogi-light text-[#0e0d0b]',
		crop: 'w-[180%] -left-[40%] -top-[82%] -rotate-7 lg:w-[126%] lg:-left-[13%] lg:-top-[62%]',
	},
	jungle: {
		glyph: '獸',
		badge: 'bg-jungle text-white',
		crop: 'w-[170%] -left-[35%] -top-[118%] rotate-6 lg:w-[120%] lg:-left-[10%] lg:-top-[74%]',
	},
};

export interface GameCardProps {
	name: string;
	gameId: GameId;
	/** Spans the phone grid; narrower phone cards have no room for a chevron. */
	wide?: boolean;
	className?: string;
}

const GameCard: React.FC<GameCardProps> = ({
	name,
	gameId,
	wide = false,
	className,
}) => {
	const { glyph, badge, crop } = CARD_LOOK[gameId];
	return (
		<a
			href={GAME_ROUTES[gameId]}
			className={cn(
				'flex min-h-0 flex-col overflow-hidden rounded-[14px] border border-line bg-card text-ivory transition-colors hover:border-line-brass',
				'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900',
				className
			)}
		>
			<span
				aria-hidden='true'
				className='relative min-h-0 flex-1 overflow-hidden'
			>
				<span className={cn('absolute block', crop)}>
					<BoardArt game={gameId} />
				</span>
			</span>
			<span className='flex items-center gap-2.5 p-2.5 lg:gap-3 lg:px-4 lg:py-3.5'>
				<span
					aria-hidden='true'
					className={cn(
						'flex size-8.5 shrink-0 items-center justify-center rounded-lg text-[19px] font-bold leading-none',
						badge
					)}
				>
					{glyph}
				</span>
				<span className='flex-1 font-display text-lg font-semibold leading-tight lg:text-[22px]'>
					{name}
				</span>
				<span className={cn('text-ivory-dim', !wide && 'max-lg:hidden')}>
					<Icon name='chevron' size={20} />
				</span>
			</span>
		</a>
	);
};

export default GameCard;
