// @ts-check

/** @typedef {{ type: string, value?: string, children?: ReadingNode[] }} ReadingNode */

export const READING_UNITS_PER_MINUTE = 300;
const ignoredNodes = new Set([
	'code', 'math', 'inlineMath', 'image', 'imageReference', 'definition',
	'mdxjsEsm', 'mdxFlowExpression', 'mdxTextExpression',
]);
const blockNodes = new Set(['paragraph', 'heading', 'listItem', 'tableCell', 'tableRow', 'blockquote']);
/** @type {Record<string, string>} */
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** @param {string} html */
function htmlText(html) {
	return html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<(script|style|pre)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]+));/gi, (_match, decimal, hex, named) => {
			if (named) return entities[String(named).toLowerCase()] ?? ' ';
			const code = Number.parseInt(decimal ?? hex, decimal ? 10 : 16);
			return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
		});
}

/** @param {ReadingNode} node @returns {string} */
function readableText(node) {
	if (ignoredNodes.has(node.type)) return ' ';
	let text;
	if (node.type === 'text' || node.type === 'inlineCode') text = node.value ?? '';
	else if (node.type === 'html') text = htmlText(node.value ?? '');
	else text = (node.children ?? []).map(readableText).join('');
	return blockNodes.has(node.type) ? text + '\n' : text;
}

/** @param {ReadingNode} tree */
export function getReadingStats(tree) {
	const text = readableText(tree).replace(/https?:\/\/[^\s<>"'，。！？、；（）]+/gi, ' ');
	const chinese = text.match(/\p{Script=Han}/gu)?.length ?? 0;
	const words = text.replace(/\p{Script=Han}/gu, ' ')
		.match(/[\p{L}\p{N}]+(?:['’_.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
	const wordCount = chinese + words;
	return {
		wordCount,
		readingMinutes: Math.max(1, Math.ceil(wordCount / READING_UNITS_PER_MINUTE)),
	};
}

/** Add derived statistics to Astro's rendered metadata, without editing source files. */
export default function remarkReadingStats() {
	/** @param {ReadingNode} tree @param {{ data: Record<string, any> }} file */
	function transform(tree, file) {
		file.data.astro ??= {};
		file.data.astro.frontmatter ??= {};
		Object.assign(file.data.astro.frontmatter, getReadingStats(tree));
	}
	return transform;
}
