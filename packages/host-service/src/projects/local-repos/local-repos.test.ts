import { afterAll, describe, expect, it } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findLocalRepos } from "./local-repos";

const homes: string[] = [];
afterAll(() => {
	for (const dir of homes) rmSync(dir, { recursive: true, force: true });
});

function makeHome(): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), "local-repos-")));
	homes.push(dir);
	return dir;
}

function makeRepo(path: string, remoteUrl?: string): string {
	mkdirSync(join(path, ".git"), { recursive: true });
	if (remoteUrl !== undefined) {
		writeFileSync(
			join(path, ".git", "config"),
			`[core]\n\tbare = false\n[remote "origin"]\n\turl = ${remoteUrl}\n`,
		);
	}
	return path;
}

describe("findLocalRepos", () => {
	it("finds checkouts under ~/src and straight under home", () => {
		const homeDir = makeHome();
		makeRepo(join(homeDir, "src", "kintsuba"));
		makeRepo(join(homeDir, "loose-repo"));
		mkdirSync(join(homeDir, "src", "not-a-repo"), { recursive: true });

		expect(findLocalRepos({ homeDir }).map((repo) => repo.name)).toEqual([
			"kintsuba",
			"loose-repo",
		]);
	});

	it("reads the GitHub owner and name off origin", () => {
		const homeDir = makeHome();
		makeRepo(
			join(homeDir, "src", "paradev"),
			"git@github.com:paradevai/paradev.git",
		);

		const [repo] = findLocalRepos({ homeDir });
		expect(repo?.repoOwner).toBe("paradevai");
		expect(repo?.repoName).toBe("paradev");
		expect(repo?.remoteUrl).toBe("git@github.com:paradevai/paradev.git");
	});

	it("does not descend into a checkout it already found", () => {
		const homeDir = makeHome();
		makeRepo(join(homeDir, "src", "outer"));
		makeRepo(join(homeDir, "src", "outer", "nested"));

		expect(findLocalRepos({ homeDir }).map((repo) => repo.name)).toEqual([
			"outer",
		]);
	});

	it("leaves out repos that are already projects", () => {
		const homeDir = makeHome();
		const taken = makeRepo(join(homeDir, "src", "taken"));
		makeRepo(join(homeDir, "src", "free"));

		expect(
			findLocalRepos({ homeDir, takenPaths: new Set([taken]) }).map(
				(repo) => repo.name,
			),
		).toEqual(["free"]);
	});

	it("skips hidden and heavy folders", () => {
		const homeDir = makeHome();
		makeRepo(join(homeDir, ".paradev", "worktrees", "hidden"));
		makeRepo(join(homeDir, "src", "app", "node_modules", "dep"));
		makeRepo(join(homeDir, "Library", "cached"));

		expect(findLocalRepos({ homeDir })).toEqual([]);
	});

	it("stops once it has enough", () => {
		const homeDir = makeHome();
		for (const name of ["a", "b", "c"]) makeRepo(join(homeDir, "src", name));

		expect(findLocalRepos({ homeDir, maxResults: 2 })).toHaveLength(2);
	});
});
