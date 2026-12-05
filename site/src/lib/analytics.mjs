// @ts-check

/** @param {string | undefined} value @returns {string | undefined} */
export function goatCounterEndpoint(value) {
	const configured = value?.trim();
	if (!configured) return undefined;
	let url;
	try {
		url = new URL(configured);
	} catch {
		throw new Error('PUBLIC_GOATCOUNTER_URL 应为 https://你的站点名.goatcounter.com。');
	}
	if (
		url.protocol !== 'https:' || !url.hostname.endsWith('.goatcounter.com') ||
		url.username || url.password || url.port || url.search || url.hash ||
		!['/', '/count', '/count/'].includes(url.pathname)
	) {
		throw new Error('PUBLIC_GOATCOUNTER_URL 必须是 GoatCounter 的 HTTPS 站点地址。');
	}
	return url.origin + '/count';
}
