// @ts-check

import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import remarkReadingStats from './src/plugins/remark-reading-stats.mjs';

// https://astro.build/config
export default defineConfig({
	site: 'https://compasses.github.io',
	base: '/blog',
	output: 'static',
	trailingSlash: 'always',
	markdown: {
		processor: unified({
			remarkPlugins: [remarkMath, remarkReadingStats],
			rehypePlugins: [rehypeKatex],
		}),
	},
	integrations: [
		mdx(),
		sitemap({ filter: (page) => !/\/404(?:\/|\.html)?$/.test(new URL(page).pathname) }),
	],
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Atkinson',
			cssVariable: '--font-atkinson',
			fallbacks: ['sans-serif'],
			options: {
				variants: [
					{
						src: ['./src/assets/fonts/atkinson-regular.woff'],
						weight: 400,
						style: 'normal',
						display: 'swap',
					},
					{
						src: ['./src/assets/fonts/atkinson-bold.woff'],
						weight: 700,
						style: 'normal',
						display: 'swap',
					},
				],
			},
		},
	],
});
