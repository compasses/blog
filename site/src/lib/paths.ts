const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Keep navigation, feeds and public assets under the GitHub Pages base path. */
export function sitePath(path = ''): string {
	return base + '/' + path.replace(/^\/+/, '');
}

export function postPath(id: string): string {
	return sitePath('posts/' + id.split('/').map(encodeURIComponent).join('/') + '/');
}

export function tagPath(tag: string): string {
	return sitePath('tags/' + encodeURIComponent(tag) + '/');
}
