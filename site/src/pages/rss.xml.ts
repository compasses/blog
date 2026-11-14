import type { APIRoute } from 'astro';
import rss from '@astrojs/rss';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { postPath, sitePath } from '../lib/paths';
import { getPosts } from '../lib/posts';

export const GET: APIRoute = async ({ site }) => {
	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: new URL(sitePath(), site),
		items: (await getPosts()).map((post) => ({
			title: post.data.title,
			description: post.data.description,
			pubDate: post.data.pubDate,
			categories: post.data.tags,
			link: postPath(post.id),
		})),
		customData: '<language>zh-cn</language>',
	});
};
