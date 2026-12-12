import { describe, expect, it } from "bun:test";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { nowSectionCounts, nowSections } from "./nowSections";

function workspace(
	over: Partial<AccessibleV2Workspace> & { id: string },
): AccessibleV2Workspace {
	return {
		name: over.id,
		branch: "main",
		type: "worktree",
		createdAt: new Date(0),
		createdByUserId: null,
		createdByName: null,
		createdByImage: null,
		isCreatedByCurrentUser: true,
		projectId: "p1",
		projectName: "kintsuba",
		projectIconUrl: null,
		hostId: "h1",
		hostName: "mac",
		hostIsOnline: true,
		hostType: "local-device",
		isInSidebar: true,
		pr: null,
		agentStatus: "idle",
		lastAgentEventAt: null,
		diffStats: null,
		sandboxStatus: null,
		seenMarks: { terminals: [], reportedAt: null },
		archivedAt: null,
		archiveReason: null,
		...over,
		id: over.id,
	} as AccessibleV2Workspace;
}

describe("nowSections", () => {
	it("files a permission prompt and a failure under waiting", () => {
		const sections = nowSections([
			workspace({ id: "asks", agentStatus: "permission" }),
			workspace({ id: "broke", agentStatus: "failed" }),
		]);
		expect(nowSectionCounts(sections).waiting).toBe(2);
	});

	it("separates working from finished-unread", () => {
		const sections = nowSections([
			workspace({ id: "runs", agentStatus: "working" }),
			workspace({ id: "done", agentStatus: "review" }),
		]);
		const counts = nowSectionCounts(sections);
		expect(counts.working).toBe(1);
		expect(counts.finished).toBe(1);
	});

	it("leaves idle, in-review and archived rows to the full list", () => {
		const sections = nowSections([
			workspace({ id: "quiet" }),
			workspace({
				id: "reviewing",
				pr: { state: "open" } as AccessibleV2Workspace["pr"],
			}),
			workspace({ id: "gone", archivedAt: 1 }),
		]);
		expect(nowSectionCounts(sections)).toEqual({
			waiting: 0,
			working: 0,
			finished: 0,
		});
	});

	it("puts the most recent event first", () => {
		const sections = nowSections([
			workspace({ id: "older", agentStatus: "working", lastAgentEventAt: 10 }),
			workspace({ id: "newer", agentStatus: "working", lastAgentEventAt: 99 }),
		]);
		const working = sections.find((section) => section.key === "working");
		expect(working?.rows.map((row) => row.id)).toEqual(["newer", "older"]);
	});

	it("orders rows with no event by name so the list does not jitter", () => {
		const sections = nowSections([
			workspace({ id: "b", agentStatus: "working" }),
			workspace({ id: "a", agentStatus: "working" }),
		]);
		const working = sections.find((section) => section.key === "working");
		expect(working?.rows.map((row) => row.id)).toEqual(["a", "b"]);
	});
});
