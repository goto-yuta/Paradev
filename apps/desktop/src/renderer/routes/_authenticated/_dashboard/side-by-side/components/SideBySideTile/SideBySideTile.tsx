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
import { type PointerEvent as ReactPointerEvent, useMemo } from "react";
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
	/** True while this tile is the one being carried about the canvas. */
	isMoving: boolean;
	/** The handle was taken hold of; the board follows the pointer from here. */
	onGrab: (event: ReactPointerEvent<HTMLElement>) => void;
	/** A step on the canvas, for the keyboard. */
	onNudge: (by: { x: number; y: number }) => void;
}

const noop = () => {};

/** One press of an arrow on the handle: far enough to see it move. */
const NUDGE = 24;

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
	isMoving,
	onGrab,
	onNudge,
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
	 * What you take hold of to move the tile about the canvas.
	 *
	 * A handle of its own rather than the name beside it: the name opens
	 * the picker, and a control that both opens a menu and starts a drag
	 * does neither well. The board does the tracking — it is the one that
	 * knows what the canvas is drawn at — so this only hands over the
	 * pointer.
	 */
	const grip = (
		<button
			type="button"
			aria-label={t({ message: "Move this tile" })}
			className={cn(
				// Wide enough to catch: the board is often drawn at half size
				// or less, and a handle that is six pixels on the glass is not
				// a handle.
				"-ml-1 flex h-full w-5 touch-none items-center justify-center text-muted-foreground/60 outline-none hover:bg-fill-hover hover:text-foreground focus-visible:text-foreground",
				isMoving ? "cursor-grabbing text-foreground" : "cursor-grab",
			)}
			onPointerDown={onGrab}
			// A handle that can only be dragged is no handle at all for the
			// keyboard, so the arrows walk the tile around the canvas.
			onKeyDown={(event) => {
				const step: Record<string, { x: number; y: number }> = {
					ArrowLeft: { x: -NUDGE, y: 0 },
					ArrowRight: { x: NUDGE, y: 0 },
					ArrowUp: { x: 0, y: -NUDGE },
					ArrowDown: { x: 0, y: NUDGE },
				};
				const by = step[event.key];
				if (!by) return;
				event.preventDefault();
				onNudge(by);
			}}
		>
			<LuGripVertical aria-hidden="true" className="size-4" />
		</button>
	);

	// Set apart by a line: in the tab bar the tab's own "+" is right there,
	// and "one more tab" and "one more tile" must not read as the same button.
	/**
	 * The strip the project's name rides on, which is also somewhere to take
	 * hold of the tile — the handle alone is a small target on a board drawn
	 * at half size. Only the strip itself answers: a press that lands on the
	 * name, or on a button, belongs to that control.
	 */
	const grabSurface = {
		onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
			if (event.target !== event.currentTarget) return;
			onGrab(event);
		},
		className: isMoving ? "cursor-grabbing" : "cursor-grab",
	};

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
				// While it is being carried it lifts off the canvas a little,
				// the way a thing you have picked up does.
				isMoving && "shadow-2xl",
			)}
			style={
				tint === null
					? undefined
					: { borderColor: waiting === null ? tint.line : "transparent" }
			}
		>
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
						className={cn(
							"flex h-9 shrink-0 items-center gap-2 border-border border-b px-2",
							grabSurface.className,
						)}
						onPointerDown={grabSurface.onPointerDown}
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
									className={cn(
										"flex items-center self-stretch pr-2 pl-1",
										grabSurface.className,
									)}
									onPointerDown={grabSurface.onPointerDown}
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
