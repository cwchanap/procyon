import { expect, test } from 'bun:test';

test('interactive controls keep the pointer cursor in Tailwind v4', async () => {
	const css = await Bun.file(new URL('./global.css', import.meta.url)).text();

	expect(css).toMatch(
		/button:not\(:disabled\),\s*\[role=["']button["']\]:not\(:disabled\)\s*\{\s*cursor:\s*pointer;?\s*\}/
	);
});
