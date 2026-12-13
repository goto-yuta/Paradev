/**
 * Which project a sentence is about.
 *
 * The create surface starts from whichever project you picked last, so the
 * first thing you do after typing is fix the project. A sentence almost always
 * names its own project ("kintsuba の帯を直す"), so read it off the sentence and
 * keep the last-touched project only as the fallback.
 */

export interface GuessableProject {
	id: string;
	name: string;
	repoName: string | null;
}

export interface ProjectGuess {
	projectId: string;
	/** `sentence`: a word named it. `recent`: it is only the one you touched last. */
	from: "sentence" | "recent";
	/** The word that named it; null when recency chose it. */
	matched: string | null;
}

const WORD_CHARACTER = /[a-z0-9]/;
const NON_WORD = /[^a-z0-9]+/;
/** Below this a name is too generic to read as a mention ("ui", "db"). */
const SHORTEST_ALIAS = 3;

function aliasesOf(project: GuessableProject): string[] {
	const aliases = new Set<string>();
	for (const source of [project.name, project.repoName]) {
		if (source === null || source === "") continue;
		const lower = source.toLowerCase();
		aliases.add(lower);
		for (const part of lower.split(NON_WORD)) aliases.add(part);
	}
	return [...aliases].filter((alias) => alias.length >= SHORTEST_ALIAS);
}

/**
 * The alias has to stand as its own word, so `site` does not match `sitemap`.
 * Japanese particles are not word characters, so `kintsuba の板` still counts.
 */
function namesIt(sentence: string, alias: string): boolean {
	for (let from = 0; ; ) {
		const at = sentence.indexOf(alias, from);
		if (at === -1) return false;
		const before = at === 0 ? "" : (sentence[at - 1] ?? "");
		const after = sentence[at + alias.length] ?? "";
		if (!WORD_CHARACTER.test(before) && !WORD_CHARACTER.test(after))
			return true;
		from = at + 1;
	}
}

/**
 * `recentProjectIds` is most-recent-first: it breaks ties between two equally
 * long mentions, and answers on its own when the sentence names nothing.
 */
export function guessProject(
	sentence: string,
	projects: readonly GuessableProject[],
	recentProjectIds: readonly string[] = [],
): ProjectGuess | null {
	const haystack = sentence.toLowerCase();
	const recencyOf = new Map(recentProjectIds.map((id, index) => [id, index]));
	const rank = (id: string) => recencyOf.get(id) ?? Number.MAX_SAFE_INTEGER;
	let best: { project: GuessableProject; alias: string } | null = null;
	for (const project of projects) {
		for (const alias of aliasesOf(project)) {
			if (!namesIt(haystack, alias)) continue;
			if (best === null || alias.length > best.alias.length) {
				best = { project, alias };
				continue;
			}
			if (alias.length < best.alias.length) continue;
			if (rank(project.id) < rank(best.project.id)) best = { project, alias };
		}
	}
	if (best !== null) {
		return {
			projectId: best.project.id,
			from: "sentence",
			matched: best.alias,
		};
	}
	const known = new Set(projects.map((project) => project.id));
	const fallback = recentProjectIds.find((id) => known.has(id));
	return fallback === undefined
		? null
		: { projectId: fallback, from: "recent", matched: null };
}
