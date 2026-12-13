import { describe, expect, it } from "bun:test";
import { type GuessableProject, guessProject } from "./guessProject";

const project = (
	id: string,
	name: string,
	repoName: string | null = null,
): GuessableProject => ({ id, name, repoName });

const PROJECTS = [
	project("p1", "kintsuba", "kintsuba"),
	project("p2", "paradev-kai", "paradev"),
	project("p3", "site", "site"),
];

describe("guessProject", () => {
	it("reads the project off a Japanese sentence", () => {
		expect(guessProject("kintsuba の帯の × を直す", PROJECTS)).toEqual({
			projectId: "p1",
			from: "sentence",
			matched: "kintsuba",
		});
	});

	it("prefers the longest name when two match", () => {
		expect(
			guessProject("paradev-kai のサイドバーを消す", PROJECTS)?.projectId,
		).toBe("p2");
	});

	it("does not match a name buried inside another word", () => {
		expect(guessProject("sitemap を作り直す", PROJECTS)).toBeNull();
	});

	it("falls back to the project you touched last", () => {
		expect(guessProject("テストを通す", PROJECTS, ["p3", "p1"])).toEqual({
			projectId: "p3",
			from: "recent",
			matched: null,
		});
	});

	it("ignores a remembered project the host no longer serves", () => {
		expect(
			guessProject("テストを通す", PROJECTS, ["gone", "p1"])?.projectId,
		).toBe("p1");
	});

	it("answers nothing when the sentence names nothing and there is no history", () => {
		expect(guessProject("テストを通す", PROJECTS)).toBeNull();
	});

	it("breaks a tie between equal-length names by recency", () => {
		const projects = [project("a", "alpha"), project("b", "bravo")];
		expect(
			guessProject("alpha と bravo を揃える", projects, ["b", "a"])?.projectId,
		).toBe("b");
	});
});
