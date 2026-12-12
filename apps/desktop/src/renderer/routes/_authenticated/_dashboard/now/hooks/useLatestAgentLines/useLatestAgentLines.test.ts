import { describe, expect, it } from "bun:test";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { agentLineTargets } from "./useLatestAgentLines";

function row(
	id: string,
	over: Partial<AccessibleV2Workspace> = {},
): AccessibleV2Workspace {
	return {
		id,
		name: id,
		hostId: "this-mac",
		hostType: "local-device",
		seenMarks: { terminals: [], reportedAt: null },
		...over,
	} as AccessibleV2Workspace;
}

describe("agentLineTargets", () => {
	it("reads the terminal that wrote most recently", () => {
		const targets = agentLineTargets(
			[
				row("ws", {
					seenMarks: {
						terminals: [
							{ terminalId: "old", lastEventAt: 5 },
							{ terminalId: "new", lastEventAt: 50 },
						],
						reportedAt: null,
					},
				}),
			],
			"this-mac",
		);
		expect(targets).toEqual([
			{ workspaceId: "ws", terminalId: "new", lastEventAt: 50 },
		]);
	});

	it("skips a row with no agent terminal", () => {
		expect(agentLineTargets([row("ws")], "this-mac")).toEqual([]);
	});

	it("skips rows on another machine or in the cloud", () => {
		const targets = agentLineTargets(
			[
				row("remote", {
					hostId: "other-mac",
					hostType: "remote-device",
					seenMarks: {
						terminals: [{ terminalId: "t", lastEventAt: 1 }],
						reportedAt: null,
					},
				}),
				row("cloud", {
					hostId: "box",
					hostType: "cloud",
					seenMarks: {
						terminals: [{ terminalId: "t", lastEventAt: 1 }],
						reportedAt: null,
					},
				}),
			],
			"this-mac",
		);
		expect(targets).toEqual([]);
	});

	it("stops after the read cap so a long list does not flood the host", () => {
		const rows = Array.from({ length: 40 }, (_, index) =>
			row(`ws-${index}`, {
				seenMarks: {
					terminals: [{ terminalId: `t-${index}`, lastEventAt: index }],
					reportedAt: null,
				},
			}),
		);
		expect(agentLineTargets(rows, "this-mac")).toHaveLength(24);
	});
});
