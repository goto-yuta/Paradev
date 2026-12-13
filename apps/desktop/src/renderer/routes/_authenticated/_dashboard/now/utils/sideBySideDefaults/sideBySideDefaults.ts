import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";

export interface SideBySideDefaults {
	/** The screen's tile list, comma-separated. */
	ids?: string;
}

function touchedAt(workspace: AccessibleV2Workspace): number {
	return workspace.lastAgentEventAt ?? workspace.createdAt.getTime();
}

/**
 * Which two workspaces the side-by-side screen opens on: the one you touched
 * last, and the newest one from a different project — the pairing the screen
 * exists for. Falls back to the next most recent when everything is in one
 * project.
 */
export function sideBySideDefaults(
	workspaces: readonly AccessibleV2Workspace[],
): SideBySideDefaults {
	const recent = workspaces
		.filter((workspace) => workspace.archivedAt === null)
		.slice()
		.sort((a, b) => touchedAt(b) - touchedAt(a));
	const first = recent[0];
	if (first === undefined) return {};
	const other = recent
		.slice(1)
		.find((workspace) => workspace.projectId !== first.projectId);
	const second = other ?? recent[1];
	return { ids: [first.id, second?.id ?? ""].join(",") };
}
