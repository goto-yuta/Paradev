import { type Dirent, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseGitHubRemote } from "@superset/shared/github-remote";

export interface LocalRepo {
	path: string;
	name: string;
	remoteUrl: string | null;
	repoOwner: string | null;
	repoName: string | null;
}

export interface FindLocalReposOptions {
	homeDir: string;
	/** Repo paths that are already projects; they are left out of the answer. */
	takenPaths?: ReadonlySet<string>;
	maxDepth?: number;
	maxResults?: number;
}

/**
 * Where people keep checkouts, relative to home. Walking all of `$HOME` is
 * both slow and wrong — it would wander into Library and cloud-synced
 * folders — so the search is a short list of the usual places plus home
 * itself at one level.
 */
const ROOTS: readonly { path: string; maxDepth: number }[] = [
	{ path: ".", maxDepth: 1 },
	{ path: "src", maxDepth: 3 },
	{ path: "code", maxDepth: 3 },
	{ path: "dev", maxDepth: 3 },
	{ path: "repos", maxDepth: 3 },
	{ path: "projects", maxDepth: 3 },
	{ path: "work", maxDepth: 3 },
	{ path: "git", maxDepth: 3 },
	{ path: "Developer", maxDepth: 3 },
	{ path: "Documents", maxDepth: 2 },
	{ path: "Desktop", maxDepth: 2 },
];

/** Big, never yours, or already covered by the repo they sit inside. */
const SKIPPED_DIR_NAMES = new Set([
	"node_modules",
	"Library",
	"Applications",
	"Pictures",
	"Music",
	"Movies",
	"Downloads",
	"vendor",
	"target",
	"venv",
	"dist",
	"build",
	"out",
	"tmp",
]);

const DEFAULT_MAX_RESULTS = 200;
const MAX_GIT_CONFIG_BYTES = 64 * 1024;

function readDir(path: string): Dirent[] {
	try {
		return readdirSync(path, { withFileTypes: true });
	} catch {
		return [];
	}
}

function isDirectory(parent: string, entry: Dirent): boolean {
	if (entry.isDirectory()) return true;
	// A checkout reached through a symlinked folder is still a checkout.
	if (!entry.isSymbolicLink()) return false;
	try {
		return statSync(join(parent, entry.name)).isDirectory();
	} catch {
		return false;
	}
}

/**
 * The origin URL, read straight out of `.git/config` — one small file per
 * repo instead of one `git` process per repo.
 */
function readRemoteUrl(repoPath: string): string | null {
	let config: string;
	try {
		config = readFileSync(join(repoPath, ".git", "config"), "utf8").slice(
			0,
			MAX_GIT_CONFIG_BYTES,
		);
	} catch {
		return null;
	}
	let section: string | null = null;
	let firstUrl: string | null = null;
	for (const raw of config.split(/\r?\n/)) {
		const line = raw.trim();
		const header = line.match(/^\[remote "(.+)"\]$/);
		if (header) {
			section = header[1] ?? null;
			continue;
		}
		if (line.startsWith("[")) {
			section = null;
			continue;
		}
		const url = line.match(/^url\s*=\s*(.+)$/)?.[1];
		if (url === undefined || section === null) continue;
		if (section === "origin") return url;
		firstUrl ??= url;
	}
	return firstUrl;
}

function toRepo(repoPath: string): LocalRepo {
	const remoteUrl = readRemoteUrl(repoPath);
	const parsed = remoteUrl === null ? null : parseGitHubRemote(remoteUrl);
	return {
		path: repoPath,
		name: basename(repoPath),
		remoteUrl,
		repoOwner: parsed?.owner ?? null,
		repoName: parsed?.name ?? null,
	};
}

/**
 * Git checkouts sitting on this machine that are not projects yet — the list
 * the create surface offers so adding a project is a click, not a file
 * dialog. A directory holding `.git` is a repo and is not descended into:
 * what lives inside a checkout belongs to that checkout.
 */
export function findLocalRepos({
	homeDir,
	takenPaths = new Set(),
	maxResults = DEFAULT_MAX_RESULTS,
}: FindLocalReposOptions): LocalRepo[] {
	const found = new Map<string, LocalRepo>();
	// Home is walked one level deep before the named roots under it, so a
	// directory can be reached twice — skip it only when the earlier visit
	// already went at least as deep.
	const walkedToDepth = new Map<string, number>();

	const walk = (path: string, depth: number): void => {
		if (found.size >= maxResults) return;
		const before = walkedToDepth.get(path);
		if (before !== undefined && before >= depth) return;
		walkedToDepth.set(path, depth);
		const entries = readDir(path);
		if (entries.some((entry) => entry.name === ".git")) {
			if (!takenPaths.has(path)) found.set(path, toRepo(path));
			return;
		}
		if (depth <= 0) return;
		for (const entry of entries) {
			if (entry.name.startsWith(".")) continue;
			if (SKIPPED_DIR_NAMES.has(entry.name)) continue;
			if (!isDirectory(path, entry)) continue;
			walk(join(path, entry.name), depth - 1);
			if (found.size >= maxResults) return;
		}
	};

	for (const root of ROOTS) {
		walk(root.path === "." ? homeDir : join(homeDir, root.path), root.maxDepth);
	}

	return [...found.values()].sort((left, right) =>
		left.name.localeCompare(right.name),
	);
}
