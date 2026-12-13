import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@superset/ui/resizable";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useBareContentCard } from "renderer/routes/_authenticated/_dashboard/components/ContentCard";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { SideBySideTile } from "./components/SideBySideTile";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/side-by-side/",
)({
	component: SideBySidePage,
	validateSearch: (
		raw: Record<string, unknown>,
	): { left?: string; right?: string } => ({
		left: typeof raw.left === "string" ? raw.left : undefined,
		right: typeof raw.right === "string" ? raw.right : undefined,
	}),
});

/**
 * Two workspaces at once. A split inside one workspace can only ever show
 * that workspace's worktree, so watching two repositories at the same time
 * has to happen a level up — here, where each side is a whole workspace view
 * with its own tabs and its own splits.
 */
function SideBySidePage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { left, right } = Route.useSearch();
	const { all } = useAccessibleWorkspaces();
	// Shortcuts are global, so exactly one side answers them. The side you
	// last touched is that side; a split lands where you are looking.
	const [focusedSide, setFocusedSide] = useState<"left" | "right">("left");
	useBareContentCard();

	// Only local rows: a tile renders the device's own workspace view.
	const choices = useMemo(
		() =>
			all
				.filter((workspace) => workspace.archivedAt === null)
				.slice()
				.sort(
					(a, b) =>
						(b.lastAgentEventAt ?? b.createdAt.getTime()) -
						(a.lastAgentEventAt ?? a.createdAt.getTime()),
				),
		[all],
	);

	const setSide = (side: "left" | "right", workspaceId: string | undefined) => {
		void navigate({
			to: "/side-by-side",
			search: (prev) => ({ ...prev, [side]: workspaceId }),
			replace: true,
		});
	};

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 grow flex-col">
			<header className="flex h-10 shrink-0 items-center gap-3 border-border border-b px-4">
				<h1 className="font-semibold text-sm tracking-tight">
					<Trans>Side by side</Trans>
				</h1>
				<span className="text-muted-foreground text-xs">
					<Trans>Two workspaces, each with its own tabs.</Trans>
				</span>
				<span className="grow" />
				<Button asChild size="sm" variant="outline">
					<Link to="/now">
						<Trans>Now</Trans>
					</Link>
				</Button>
			</header>

			<ResizablePanelGroup
				direction="horizontal"
				autoSaveId="side-by-side"
				className="min-h-0 flex-1"
			>
				<ResizablePanel defaultSize={50} minSize={25}>
					<SideBySideTile
						workspaceId={left ?? null}
						hasFocus={focusedSide === "left"}
						onTakeFocus={() => setFocusedSide("left")}
						choices={choices}
						onPick={(workspaceId) => setSide("left", workspaceId)}
						onClear={() => setSide("left", undefined)}
					/>
				</ResizablePanel>
				<ResizableHandle
					withHandle
					aria-label={t({ message: "Resize sides" })}
				/>
				<ResizablePanel defaultSize={50} minSize={25}>
					<SideBySideTile
						workspaceId={right ?? null}
						hasFocus={focusedSide === "right"}
						onTakeFocus={() => setFocusedSide("right")}
						choices={choices}
						onPick={(workspaceId) => setSide("right", workspaceId)}
						onClear={() => setSide("right", undefined)}
					/>
				</ResizablePanel>
			</ResizablePanelGroup>
		</div>
	);
}
