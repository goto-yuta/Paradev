import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";

interface NowRowProps {
	workspace: AccessibleV2Workspace;
	line: string | null;
	dotClassName: string;
	onOpen: () => void;
}

export function NowRow({ workspace, line, dotClassName, onOpen }: NowRowProps) {
	const { formatCompactRelativeTime } = useFormat();
	return (
		<button
			type="button"
			onClick={onOpen}
			className="flex w-full items-center gap-2.5 bg-sidebar px-4 py-3 text-left hover:bg-tertiary-active"
		>
			<span
				className={cn("size-2 shrink-0 rounded-full", dotClassName)}
				aria-hidden="true"
			/>
			<WorkspaceProjectIcon
				projectName={workspace.projectName ?? workspace.name}
				iconUrl={workspace.projectIconUrl}
				size="sm"
			/>
			<span className="shrink-0 text-xs text-muted-foreground">
				{workspace.projectName}
			</span>
			<span className="shrink-0 font-medium text-sm">{workspace.name}</span>
			<span className="min-w-0 grow truncate text-muted-foreground text-sm">
				{line}
			</span>
			{workspace.diffStats !== null && (
				<span className="shrink-0 font-mono text-xs">
					<span className="text-success">+{workspace.diffStats.additions}</span>{" "}
					<span className="text-destructive">
						−{workspace.diffStats.deletions}
					</span>
				</span>
			)}
			{workspace.lastAgentEventAt !== null && (
				<span className="shrink-0 text-muted-foreground text-xs">
					{formatCompactRelativeTime(workspace.lastAgentEventAt)}
				</span>
			)}
		</button>
	);
}
