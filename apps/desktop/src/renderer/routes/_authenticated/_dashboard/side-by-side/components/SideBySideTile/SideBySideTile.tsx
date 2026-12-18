import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import { LuChevronDown, LuPlus, LuX } from "react-icons/lu";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import {
	NO_WORKSPACE_SEARCH,
	WorkspaceView,
} from "../../../workspace/$workspaceId/page";
import { WorkspaceProvider } from "../../../workspace/providers/WorkspaceProvider";
import { repoTintFor } from "../../utils/repoTint";
import { TileStart } from "../TileStart";

interface SideBySideTileProps {
	workspaceId: string | null;
	/** The side you are working in: keyboard shortcuts act on this one. */
	hasFocus: boolean;
	onTakeFocus: () => void;
	/** Everything that can be put in this tile, newest first. */
	choices: readonly AccessibleV2Workspace[];
	onPick: (workspaceId: string) => void;
	onAdd: () => void;
	canAdd: boolean;
	onRemove: () => void;
}

const noop = () => {};

/**
 * One side of the side-by-side screen: a strip saying which workspace this
 * is, and under it the ordinary workspace view. The view draws its own tab
 * bar here rather than the window's, so each tile keeps its own tabs — which
 * is the whole point of the screen.
 */
export function SideBySideTile({
	workspaceId,
	hasFocus,
	onTakeFocus,
	choices,
	onPick,
	onAdd,
	canAdd,
	onRemove,
}: SideBySideTileProps) {
	const { t } = useLingui();
	const { workspaces: hostWorkspaces } = useHostWorkspaces();
	const workspace = useMemo(
		() =>
			workspaceId === null
				? null
				: (hostWorkspaces.find((candidate) => candidate.id === workspaceId) ??
					null),
		[hostWorkspaces, workspaceId],
	);
	const row = choices.find((candidate) => candidate.id === workspaceId) ?? null;
	// Which repository this tile holds, said in a colour so a screen full of
	// tiles can be told apart at a glance. Keyed on the project, not on the
	// workspace: two worktrees of one repository are the same area of the
	// screen, so they wear the same frame. State keeps its own colours inside.
	const tint = repoTintFor(row?.projectId ?? null);
	/**
	 * Anything but work in progress wants a person: an agent that stopped to
	 * ask, one that finished a turn nobody has looked at, one that failed.
	 * Only `working` is left alone — it is the one state where waving at you
	 * would be wrong. The frame goes out by itself once the tile is read.
	 *
	 * Colour is the app's own word for it: amber is "needs input" and red is
	 * "it failed" wherever else they are said. The repository's colour never
	 * uses those arcs, so the frame saying who and the frame saying what
	 * cannot be confused.
	 */
	const status = row?.agentStatus ?? "idle";
	const waitsForYou = status !== "idle" && status !== "working";

	const picker = (trigger: React.ReactNode) => (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="max-h-[60vh] min-w-[18rem] overflow-y-auto"
			>
				{choices.map((candidate) => (
					<DropdownMenuItem
						key={candidate.id}
						onSelect={() => onPick(candidate.id)}
					>
						<WorkspaceProjectIcon
							projectName={candidate.projectName ?? candidate.name}
							iconUrl={candidate.projectIconUrl}
							size="sm"
						/>
						<span className="text-muted-foreground text-xs">
							{candidate.projectName}
						</span>
						<span className="font-medium">{candidate.name}</span>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);

	// The tile's own controls. With a workspace in the tile they ride in the
	// tab bar the view already draws — a second row of its own would cost
	// every tile another 48px for one name and two buttons.
	const nameChip = picker(
		<Button
			type="button"
			size="sm"
			variant="ghost"
			className="h-7 min-w-0 max-w-[24rem] gap-1.5 px-2"
		>
			{row !== null && (
				<WorkspaceProjectIcon
					projectName={row.projectName ?? row.name}
					iconUrl={row.projectIconUrl}
					size="sm"
				/>
			)}
			<span className="hidden truncate text-muted-foreground text-xs @3xl:inline">
				{row?.projectName}
			</span>
			<span className="truncate font-medium text-sm">
				{row?.name ?? t({ message: "Pick a workspace" })}
			</span>
			<LuChevronDown aria-hidden="true" />
		</Button>,
	);

	// Set apart by a line: in the tab bar the tab's own "+" is right there,
	// and "one more tab" and "one more tile" must not read as the same button.
	const tileButtons = (
		<div className="ml-0.5 flex items-center gap-0.5 border-border border-l pl-1">
			{canAdd && (
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label={t({ message: "Add a tile" })}
					onClick={onAdd}
				>
					<LuPlus aria-hidden="true" />
				</Button>
			)}
			<Button
				type="button"
				size="icon-sm"
				variant="ghost"
				aria-label={t({ message: "Close this tile" })}
				onClick={onRemove}
			>
				<LuX aria-hidden="true" />
			</Button>
		</div>
	);

	return (
		<section
			// Focus first, so a keystroke that follows a click lands here. Capture
			// phase: the pane underneath stops plenty of these on its own.
			onFocusCapture={onTakeFocus}
			onPointerDownCapture={onTakeFocus}
			className={cn(
				// A container, so what rides in the tab bar can give up its
				// less important words when this tile is the narrow one.
				"@container relative flex h-full min-h-0 min-w-0 grow flex-col",
				tint !== null && "border-2",
				// The frame says which repository; the inner line says which tile
				// answers the keyboard. Two marks, so neither reads as the other.
				hasFocus ? "ring-1 ring-highlight/60 ring-inset" : "opacity-80",
			)}
			style={tint === null ? undefined : { borderColor: tint.line }}
		>
			{waitsForYou && (
				<span
					aria-hidden="true"
					// The frame is drawn once and only its opacity loops, so the
					// blink costs the compositor and nothing else — it is on screen
					// for as long as the tile goes unanswered.
					className={cn(
						"pointer-events-none absolute inset-0 z-20 animate-pulse ring-2 ring-inset",
						status === "failed" ? "ring-destructive" : "ring-warning",
					)}
				/>
			)}
			{workspace === null ? (
				<>
					<div
						className="flex h-9 shrink-0 items-center gap-2 border-border border-b px-2"
						style={tint === null ? undefined : { backgroundColor: tint.soft }}
					>
						{nameChip}
						<span className="grow" />
						{tileButtons}
					</div>
					<div className="relative flex min-h-0 min-w-0 flex-1">
						{workspaceId === null ? (
							// An empty tile is where something new begins, so it holds the
							// sentence box rather than an apology.
							<TileStart onStarted={onPick} autoFocus={hasFocus} />
						) : (
							<div className="flex flex-1 items-center justify-center p-6 text-center text-muted-foreground text-sm">
								<Trans>That workspace is not on this device.</Trans>
							</div>
						)}
					</div>
				</>
			) : (
				<div className="relative flex min-h-0 min-w-0 flex-1">
					<WorkspaceProvider key={workspace.id} workspace={workspace}>
						<WorkspaceView
							search={NO_WORKSPACE_SEARCH}
							consumeSearch={noop}
							titleBarSlot={undefined}
							isWindowView={false}
							hasFocus={hasFocus}
							tabBarLeading={
								<div
									className="flex items-center pr-1 pl-2"
									style={
										tint === null ? undefined : { backgroundColor: tint.soft }
									}
								>
									{nameChip}
								</div>
							}
							tabBarTrailing={tileButtons}
						/>
					</WorkspaceProvider>
				</div>
			)}
		</section>
	);
}
