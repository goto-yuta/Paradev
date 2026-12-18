import { Trans, useLingui } from "@lingui/react/macro";
import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import { LuChevronDown, LuGripVertical, LuPlus, LuX } from "react-icons/lu";
import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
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
	/** The side you are looking at: it wears the ring and holds the caret. */
	hasFocus: boolean;
	/**
	 * The side the workspace keys act on. The same tile as `hasFocus`,
	 * except while an empty one is focused — an empty tile can answer none
	 * of them, so they go to a tile that can.
	 */
	hasKeyboard: boolean;
	onTakeFocus: () => void;
	/** Everything that can be put in this tile, newest first. */
	choices: readonly AccessibleV2Workspace[];
	onPick: (workspaceId: string) => void;
	onAdd: () => void;
	canAdd: boolean;
	onRemove: () => void;
	/** This tile is the one being carried, so it steps back while it moves. */
	isCarried: boolean;
	/** The side a carried tile would land on, drawn as a line. */
	landingSide: "left" | "right" | null;
	onCarry: () => void;
	/** One place left or right, for the keyboard. */
	onMoveBy: (step: number) => void;
	onCarryOver: (side: "left" | "right") => void;
	onCarryEnd: () => void;
	onDropCarried: () => void;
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
	hasKeyboard,
	onTakeFocus,
	choices,
	onPick,
	onAdd,
	canAdd,
	onRemove,
	isCarried,
	landingSide,
	onCarry,
	onMoveBy,
	onCarryOver,
	onCarryEnd,
	onDropCarried,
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
	 * Whether this tile is waiting on a person, read from what its agents
	 * last did rather than from the workspace's status.
	 *
	 * The status would be wrong here: `review` is cleared the moment the
	 * terminal is looked at, so the tile you are reading is never marked as
	 * waiting — which is exactly the tile that is. Waiting ends when the
	 * agent starts working again, not when you glance at it.
	 *
	 * Anything but a turn in progress counts: stopped (its turn is over and
	 * yours has begun), asking for permission, or failed. An agent that has
	 * only just attached has not had a turn, so it waits for nothing.
	 */
	const bindings = useTerminalAgentBindings(workspaceId ?? "", {
		enabled: workspaceId !== null,
	});
	const waiting = useMemo(() => {
		let wants = false;
		for (const binding of bindings.values()) {
			const was = agentStatusFromEvent(binding.lastEventType);
			if (was === "failed") return "failed" as const;
			if (was === "permission" || was === "review") wants = true;
		}
		return wants ? ("yours" as const) : null;
	}, [bindings]);
	/**
	 * The tile's own frame does the blinking, in the colour it already wears
	 * — a failure excepted, which is red wherever the app says it. While it
	 * blinks the frame underneath is held back, so what you see is one frame
	 * going on and off rather than two frames of slightly different size.
	 */
	const waitingColor =
		waiting === "failed"
			? "var(--color-destructive)"
			: (tint?.line ?? "var(--color-warning)");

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

	/**
	 * What you take hold of to move the tile.
	 *
	 * A handle of its own rather than the name beside it: the name opens the
	 * picker, and a control that both opens a menu and starts a drag does
	 * neither well. The rows are read off the order of the tiles, so moving
	 * one far enough is also how it leaves a row and takes the next one.
	 */
	const grip = (
		<button
			type="button"
			draggable
			aria-label={t({ message: "Move this tile" })}
			className="-ml-1 flex h-7 cursor-grab items-center px-0.5 text-muted-foreground/60 outline-none hover:text-foreground focus-visible:text-foreground active:cursor-grabbing"
			onDragStart={(event) => {
				// Something has to be carried or Electron drops the drag on the
				// floor; the index is held in React, not here.
				event.dataTransfer.setData("text/plain", "tile");
				event.dataTransfer.effectAllowed = "move";
				onCarry();
			}}
			onDragEnd={onCarryEnd}
			// A handle that can only be dragged is no handle at all for the
			// keyboard, so the arrows move the tile one place at a time.
			onKeyDown={(event) => {
				if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
				event.preventDefault();
				onMoveBy(event.key === "ArrowLeft" ? -1 : 1);
			}}
		>
			<LuGripVertical aria-hidden="true" className="size-3.5" />
		</button>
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
		// The drag handlers below make this a place a tile can be dropped,
		// which is not a control: the handle in the tab bar is the control,
		// and its arrow keys do the same job without a pointer.
		// biome-ignore lint/a11y/noStaticElementInteractions: see above — a drop target, not a control.
		<section
			// Focus first, so a keystroke that follows a click lands here. Capture
			// phase: the pane underneath stops plenty of these on its own.
			onFocusCapture={onTakeFocus}
			onPointerDownCapture={onTakeFocus}
			// A tile is its own drop target: which half the pointer is over
			// decides which side of it the carried tile would land on.
			onDragOver={(event) => {
				event.preventDefault();
				event.dataTransfer.dropEffect = "move";
				const box = event.currentTarget.getBoundingClientRect();
				onCarryOver(
					event.clientX < box.left + box.width / 2 ? "left" : "right",
				);
			}}
			onDrop={(event) => {
				event.preventDefault();
				onDropCarried();
			}}
			className={cn(
				// A container, so what rides in the tab bar can give up its
				// less important words when this tile is the narrow one.
				"@container relative flex h-full min-h-0 min-w-0 grow flex-col",
				tint !== null && "border-2",
				// The frame says which repository; the inner line says which tile
				// answers the keyboard. Two marks, so neither reads as the other.
				hasFocus ? "ring-1 ring-highlight/60 ring-inset" : "opacity-80",
				// While it is being carried it steps back, so what you are
				// looking at is the gap it would leave.
				isCarried && "opacity-40",
			)}
			style={
				tint === null
					? undefined
					: { borderColor: waiting === null ? tint.line : "transparent" }
			}
		>
			{landingSide !== null && (
				<span
					aria-hidden="true"
					// Where it would land: a line down the edge it would go
					// against, over everything, in the way of nothing.
					className={cn(
						"pointer-events-none absolute inset-y-0 z-30 w-[3px] bg-highlight",
						landingSide === "left" ? "left-0" : "right-0",
					)}
				/>
			)}
			{waiting !== null && (
				<span
					aria-hidden="true"
					// Sits exactly where the frame is — a shadow 2px wide around the
					// box, which is the border's own place — and only its opacity
					// loops, so the blink costs the compositor and nothing else.
					className="pointer-events-none absolute inset-0 z-20 animate-[board-tile-waiting_1.4s_ease-in-out_infinite]"
					style={{ boxShadow: `0 0 0 2px ${waitingColor}` }}
				/>
			)}
			{workspace === null ? (
				<>
					<div
						className="flex h-9 shrink-0 items-center gap-2 border-border border-b px-2"
						style={tint === null ? undefined : { backgroundColor: tint.soft }}
					>
						{grip}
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
							hasFocus={hasKeyboard}
							tabBarLeading={
								<div
									className="flex items-center pr-1 pl-2"
									style={
										tint === null ? undefined : { backgroundColor: tint.soft }
									}
								>
									{grip}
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
