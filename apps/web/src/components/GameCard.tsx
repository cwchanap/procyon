import React from 'react';
import { BoardArt } from './BoardArt';
import { Icon } from './ui/Icon';
import { GAME_ROUTES, type GameId } from '../lib/game-id';
import { cn } from '../lib/utils';

/**
 * Per-game badge and art crop. The crop classes size and shift the board
 * drawing inside the card: the unprefixed set is for the phone grid, `lg:` for
 * desktop. The shift is a share of the drawing, and the `cqh` width keeps the
 * drawing taller than the card, so that it fills a card of any shape.
 */
const CARD_LOOK: Record<
	GameId,
	{ glyph: string; badge: string; crop: string }
> = {
	chess: {
		glyph: '♞\uFE0E',
		badge: 'bg-chess text-[#0e0d0b]',
		crop: 'w-[max(118%,140cqh)] -translate-y-[21%] -rotate-7',
	},
	aeroplane: {
		glyph: '✈\uFE0E',
		badge: 'bg-aeroplane text-[#0e0d0b]',
		crop: 'w-[max(150%,130cqh)] -translate-y-[19%] lg:w-[max(112%,130cqh)]',
	},
	xiangqi: {
		glyph: '象',
		badge: 'bg-xiangqi text-white',
		crop: 'w-[max(170%,155cqh)] -translate-y-[36%] rotate-7 lg:w-[max(126%,135cqh)] lg:-translate-y-[26%]',
	},
	shogi: {
		glyph: '将',
		badge: 'bg-shogi-light text-[#0e0d0b]',
		crop: 'w-[max(180%,185cqh)] -translate-y-[43%] -rotate-7 lg:w-[max(126%,165cqh)] lg:-translate-y-[34%]',
	},
	jungle: {
		glyph: '獸',
		badge: 'bg-jungle text-white',
		crop: 'w-[max(170%,175cqh)] -translate-y-[52%] rotate-6 lg:w-[max(120%,130cqh)] lg:-translate-y-[34%]',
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
				className='relative min-h-0 flex-1 overflow-hidden [container-type:size]'
			>
				<span className={cn('absolute left-1/2 block -translate-x-1/2', crop)}>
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
