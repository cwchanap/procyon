import React, { useEffect, useState } from 'react';
import GameCard, { type GameCardProps } from './GameCard';

// Phones: Chess across, then two by two. Desktop: two wide cards over three.
const GAMES: GameCardProps[] = [
	{
		gameId: 'chess',
		name: 'Chess',
		wide: true,
		className: 'col-span-2 lg:col-span-3',
	},
	{ gameId: 'aeroplane', name: 'Aeroplane', className: 'lg:col-span-3' },
	{ gameId: 'xiangqi', name: 'Xiangqi', className: 'lg:col-span-2' },
	{ gameId: 'shogi', name: 'Shogi', className: 'lg:col-span-2' },
	{ gameId: 'jungle', name: 'Jungle', className: 'lg:col-span-2' },
];

const ChessGameSelector: React.FC = () => {
	const [isHydrated, setIsHydrated] = useState(false);

	useEffect(() => {
		setIsHydrated(true);
	}, []);

	return (
		// The phone height leaves out the shell's top bar (4rem) and tabs (5rem).
		<div
			data-testid='game-cards'
			data-hydrated={isHydrated ? 'true' : 'false'}
			className='mx-auto flex min-h-[calc(100dvh-9rem)] w-full max-w-[1320px] flex-col px-4 py-2 lg:min-h-dvh lg:gap-6.5 lg:px-11 lg:pt-9 lg:pb-10'
		>
			{/* On phones the heading sits in the shell's top bar, between the crown
			    and the button on the right, and never takes a tap from either. */}
			<h1 className='font-display text-[28px] font-semibold leading-none text-ivory max-lg:pointer-events-none max-lg:fixed max-lg:top-0 max-lg:right-16 max-lg:left-17 max-lg:z-50 max-lg:truncate max-lg:leading-16 lg:text-[42px] lg:leading-[1.1]'>
				Pick a board
			</h1>
			<div className='grid flex-1 grid-cols-2 grid-rows-[repeat(3,minmax(9.5rem,1fr))] gap-3 lg:grid-cols-6 lg:grid-rows-[minmax(15rem,1.15fr)_minmax(13rem,1fr)] lg:gap-5'>
				{GAMES.map(game => (
					<GameCard key={game.gameId} {...game} />
				))}
			</div>
		</div>
	);
};

export default ChessGameSelector;
