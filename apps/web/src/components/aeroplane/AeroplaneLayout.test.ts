import { expect, test } from 'bun:test';

test('uses flex gaps for Aeroplane containers with trailing live regions', async () => {
	const gameSource = await Bun.file(
		new URL('../AeroplaneGame.tsx', import.meta.url)
	).text();
	const rewardsSource = await Bun.file(
		new URL('./AeroplaneRewards.tsx', import.meta.url)
	).text();

	expect(gameSource).toContain("<div className='flex flex-col gap-8'>");
	expect(rewardsSource).toContain("<div className='flex flex-col gap-3 p-4'>");
});
