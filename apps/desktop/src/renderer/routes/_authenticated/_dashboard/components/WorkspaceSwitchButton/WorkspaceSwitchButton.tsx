import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { LuChevronsUpDown } from "react-icons/lu";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";

/** Long enough to cover a working week, short enough to read at a glance. */
const SHOWN = 18;

interface WorkspaceSwitchButtonProps {
	/** The one you are in; it is not worth offering again. */
	currentWorkspaceId: string;
}

function touchedAt(workspace: AccessibleV2Workspace): number {
	return workspace.lastAgentEventAt ?? workspace.createdAt.getTime();
}

/**
 * The way out of a workspace. With no project tree down the side, a
 * workspace screen was a dead end: the only way to another one was back
 * through the home screen.
 */
export function WorkspaceSwitchButton({
	currentWorkspaceId,
}: WorkspaceSwitchButtonProps) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { all } = useAccessibleWorkspaces();

	// Grouped by project, projects in the order you last worked in them —
	// the same order the home screen reads in.
	const groups = useMemo(() => {
		const byProject = new Map<string, AccessibleV2Workspace[]>();
		for (const workspace of all) {
			if (workspace.archivedAt !== null) continue;
			if (workspace.id === currentWorkspaceId) continue;
			const key = workspace.projectId ?? "";
			const rows = byProject.get(key) ?? [];
			rows.push(workspace);
			byProject.set(key, rows);
		}
		return [...byProject.values()]
			.map((rows) => rows.sort((a, b) => touchedAt(b) - touchedAt(a)))
			.sort((a, b) => touchedAt(b[0]) - touchedAt(a[0]))
			.slice(0, SHOWN);
	}, [all, currentWorkspaceId]);

	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					size="sm"
					variant="ghost"
					className="h-6 gap-1 px-1.5"
					aria-label={t({ message: "Open another workspace" })}
				>
					<LuChevronsUpDown aria-hidden="true" />
					<span className="hidden @3xl:inline">
						<Trans>Open another</Trans>
					</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				className="max-h-[60vh] min-w-[18rem] overflow-y-auto"
			>
				{groups.length === 0 && (
					<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
						<Trans>Nothing else is open.</Trans>
					</DropdownMenuLabel>
				)}
				{groups.map((rows) => (
					<div key={rows[0]?.projectId ?? "sessions"}>
						<DropdownMenuLabel className="flex items-center gap-1.5 font-semibold text-[10px] text-muted-foreground/70 uppercase tracking-wider">
							<WorkspaceProjectIcon
								projectName={rows[0]?.projectName ?? ""}
								iconUrl={rows[0]?.projectIconUrl ?? null}
								size="sm"
							/>
							{rows[0]?.projectName ?? <Trans>No project</Trans>}
						</DropdownMenuLabel>
						{rows.map((workspace) => (
							<DropdownMenuItem
								key={workspace.id}
								onSelect={() => {
									void navigateToWorkspace(workspace.id, navigate);
								}}
							>
								{workspace.name}
							</DropdownMenuItem>
						))}
					</div>
				))}
				<DropdownMenuSeparator />
				<DropdownMenuItem
					onSelect={() => {
						void navigate({ to: "/workspaces" });
					}}
				>
					<Trans>Everything else</Trans>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
