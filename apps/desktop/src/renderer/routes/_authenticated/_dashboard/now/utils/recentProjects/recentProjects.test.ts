import { describe, expect, it } from "bun:test";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { recentProjectIds } from "./recentProjects";

function workspace(
	overrides: Partial<AccessibleV2Workspace>,
): AccessibleV2Workspace {
	return {
		id: "w",
		name: "w",
		branch: "main",
		type: "worktree",
		createdAt: new Date(0),
		createdByUserId: null,
		createdByName: null,
		createdByImage: null,
		isCreatedByCurrentUser: true,
		projectId: "p",
		projectName: "p",
		projectIconUrl: null,
		hostId: "h",
		hostName: "h",
		hostIsOnline: true,
		hostType: "local",
		isInSidebar: false,
		pr: null,
		agentStatus: "idle",
		lastAgentEventAt: null,
		diffStats: null,
		sandboxStatus: null,
		seenMarks: {},
		archivedAt: null,
		archiveReason: null,
		...overrides,
	} as AccessibleV2Workspace;
}

describe("recentProjectIds", () => {
	it("orders projects by their newest agent event", () => {
		expect(
			recentProjectIds([
				workspace({ id: "a", projectId: "p1", lastAgentEventAt: 100 }),
				workspace({ id: "b", projectId: "p2", lastAgentEventAt: 300 }),
				workspace({ id: "c", projectId: "p1", lastAgentEventAt: 400 }),
			]),
		).toEqual(["p1", "p2"]);
	});

	it("falls back to when the workspace was made", () => {
		expect(
			recentProjectIds([
				workspace({ id: "a", projectId: "p1", createdAt: new Date(50) }),
				workspace({ id: "b", projectId: "p2", createdAt: new Date(80) }),
			]),
		).toEqual(["p2", "p1"]);
	});

	it("leaves out archived workspaces and sessions", () => {
		expect(
			recentProjectIds([
				workspace({
					id: "a",
					projectId: "p1",
					archivedAt: 1,
					lastAgentEventAt: 900,
				}),
				workspace({ id: "b", projectId: null, lastAgentEventAt: 800 }),
				workspace({ id: "c", projectId: "p2", lastAgentEventAt: 10 }),
			]),
		).toEqual(["p2"]);
	});
});
