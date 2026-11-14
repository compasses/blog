import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

export async function getPosts(): Promise<Post[]> {
	return (await getCollection('blog')).sort(
		(a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf(),
	);
}

export async function getTags() {
	const tags = new Map<string, Post[]>();
	for (const post of await getPosts()) {
		for (const name of new Set(post.data.tags)) {
			const posts = tags.get(name) ?? [];
			posts.push(post);
			tags.set(name, posts);
		}
	}
	return [...tags.entries()]
		.sort(([a], [b]) => a.localeCompare(b, 'zh-CN'))
		.map(([name, posts]) => ({ name, posts }));
}
