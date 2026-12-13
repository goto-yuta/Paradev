/**
 * A colour per repository, so a screen full of tiles says which repository
 * each one is without being read.
 *
 * Two rules decide the whole thing.
 *
 * **Colour says who, not how.** The app already spends colour on state:
 * `--success` (hue 148), `--warning` (86), `--destructive` (27). If a
 * repository could be amber, an amber frame stops meaning "this one needs
 * you". So identity takes the hues state leaves free, and it lands on the
 * frame and the strip — never on the state marks inside the tile.
 *
 * **One repository is always the same colour.** A colour that moves between
 * runs is worse than no colour: you would have to read the name anyway, and
 * the glance would lie. So it comes from the project's id, not from the
 * tile's place in the row or from the order things loaded.
 *
 * Five is the ceiling. A sixth hue would have to sit next to green or amber,
 * and at 2px nobody wins that comparison. Past five, repositories share, and
 * the name in the strip is what tells them apart — colour narrows the field,
 * it does not replace the label. (That is also why the frame is never the
 * only cue: the project's name and icon are right there.)
 */

export interface RepoTint {
	/** The tile's 2px frame. */
	line: string;
	/** The strip's fill: the same hue, thin enough to sit under text. */
	soft: string;
}

/**
 * Evenly spread across the arc that state does not use, and kept away from
 * `--link` (256) by enough to not read as a link.
 */
const HUES = [190, 230, 270, 310, 350] as const;

/**
 * One set of values for both themes. Mid lightness carries against the dark
 * ground and the light one, and the fill is the same colour at low alpha, so
 * it tints whatever is underneath instead of painting over it — which is what
 * keeps a single palette honest in light mode and dark mode alike.
 */
const LINE_LIGHTNESS = 0.72;
const LINE_CHROMA = 0.14;
const SOFT_ALPHA = 0.14;

export const REPO_TINTS: readonly RepoTint[] = HUES.map((hue) => ({
	line: `oklch(${LINE_LIGHTNESS} ${LINE_CHROMA} ${hue})`,
	soft: `oklch(${LINE_LIGHTNESS} ${LINE_CHROMA} ${hue} / ${SOFT_ALPHA})`,
}));

/** FNV-1a. Small, and the same answer on every machine and every run. */
function hashKey(key: string): number {
	let hash = 2166136261;
	for (let at = 0; at < key.length; at += 1) {
		hash ^= key.charCodeAt(at);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

/**
 * The colour for a repository, or nothing when the tile belongs to no
 * repository — an empty tile, or a session workspace with no project. Those
 * get the ordinary border: a frame with no repository behind it would be
 * claiming something.
 */
export function repoTintFor(projectId: string | null): RepoTint | null {
	if (projectId === null || projectId === "") return null;
	return REPO_TINTS[hashKey(projectId) % REPO_TINTS.length] ?? null;
}
