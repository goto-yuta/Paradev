import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	LuLayoutGrid,
	LuMaximize,
	LuMinus,
	LuPlus,
	LuScan,
	LuZoomIn,
	LuZoomOut,
} from "react-icons/lu";
import { HotkeyTooltip } from "renderer/hotkeys";

/**
 * How big the board is and how big it is drawn, as one thin strip along the
 * bottom of the board, which is the board's own and nothing else's.
 *
 * The window's title bar would have cost no room at all, and that is where
 * these first went. It is not the board's to use: every tile draws a
 * right-pane area, and each one measures its own pane into the one shared
 * `sideWidth`, so the slot a board control would sit in can be squeezed to
 * nothing by whichever tile measured last. Floating over a corner was the
 * other way, and that sits on top of whichever terminal is under it.
 *
 * So: a strip, once for the whole board rather than once per repository,
 * and only while there is more than one tile to size.
 *
 * Two groups, because they are two different things and the names for them
 * are easily confused. Size gives the tiles more room and is what the board
 * then is. Zoom only draws it nearer or further off — nothing reflows, no
 * terminal changes its columns — which is the only way to see a board that
 * has been grown past the window. The percentage is the one place either is
 * written down, which is why it is a button: pressing it is life size.
 *
 * The keys do the same work (`GROW_BOARD`, `SHRINK_BOARD`, `FIT_BOARD`,
 * `ZOOM_BOARD_IN`, `ZOOM_BOARD_OUT`, `ZOOM_BOARD_FIT`) and the tooltips say
 * which, so the buttons teach them rather than replace them.
 *
 * At the other end of the strip is the one thing on the board that is not
 * about its size: how many terminals have stopped and are waiting on an
 * answer. It is a button, because knowing there are three is no use
 * without being able to get to them — pressing it walks round them one at
 * a time, as `GO_TO_WAITING` does.
 */
export function BoardSizeControls({
	waitingCount,
	onTidy,
	onGoToWaiting,
	onGrow,
	onShrink,
	onFit,
	canFit,
	canSize,
	zoom,
	onZoomIn,
	onZoomOut,
	onActualSize,
	onFitWhole,
}: {
	/** Terminals on the board whose agent has stopped and is waiting. */
	waitingCount: number;
	/** Walk to the next one. */
	onGoToWaiting: () => void;
	/** Gather every tile back into rows, keeping each one's width. */
	onTidy: () => void;
	onGrow: () => void;
	onShrink: () => void;
	onFit: () => void;
	/** False while nothing has been dragged or grown: there is nothing to undo. */
	canFit: boolean;
	/**
	 * False for a board of one tile, which simply fills the window: there is
	 * no size to set, so the strip is not there to be explained away.
	 */
	canSize: boolean;
	/** What the board is drawn at. 1 is life size. */
	zoom: number;
	onZoomIn: () => void;
	onZoomOut: () => void;
	onActualSize: () => void;
	onFitWhole: () => void;
}) {
	const { t } = useLingui();
	// Nothing to size and nobody waiting: no strip. A board of one tile
	// fills the window, so there is no size to set and nothing to explain.
	if (!canSize && waitingCount === 0) return null;
	return (
		<div className="flex h-7 shrink-0 items-center gap-0.5 border-border border-t bg-shell-frame px-1">
			{waitingCount > 0 && (
				<HotkeyTooltip id="GO_TO_WAITING" side="top">
					<Button
						type="button"
						size="sm"
						variant="ghost"
						className="h-6 gap-1.5 px-1.5 text-xs"
						aria-label={t({
							message: "Go to the Next Terminal Waiting on You",
						})}
						onClick={onGoToWaiting}
					>
						<span
							aria-hidden="true"
							className="size-1.5 shrink-0 rounded-full bg-warning"
						/>
						{t({ message: "Your turn" })}
						<span className="font-medium tabular-nums">{waitingCount}</span>
					</Button>
				</HotkeyTooltip>
			)}
			<span className="grow" />
			{canSize && (
				<>
					<span className="mr-1 truncate text-muted-foreground text-xs">
						{t({ message: "Board size" })}
					</span>
					<HotkeyTooltip id="SHRINK_BOARD" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Shrink the Board" })}
							onClick={onShrink}
						>
							<LuMinus aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					<HotkeyTooltip id="GROW_BOARD" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Grow the Board" })}
							onClick={onGrow}
						>
							<LuPlus aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					<HotkeyTooltip id="TIDY_BOARD" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Tidy the Board" })}
							onClick={onTidy}
						>
							<LuLayoutGrid aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					<HotkeyTooltip id="FIT_BOARD" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							disabled={!canFit}
							aria-label={t({ message: "Fit the Board to the Window" })}
							onClick={onFit}
						>
							<LuScan aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					<span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
					<HotkeyTooltip id="ZOOM_BOARD_OUT" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Zoom the Board Out" })}
							onClick={onZoomOut}
						>
							<LuZoomOut aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					{/* Not a readout with a reset beside it: the number is the button,
			    the way it is in the drawing programs. */}
					<Button
						type="button"
						size="sm"
						variant="ghost"
						className="h-6 px-1.5 font-normal text-muted-foreground text-xs tabular-nums"
						aria-label={t({ message: "Actual Size" })}
						onClick={onActualSize}
					>
						{`${Math.round(zoom * 100)}%`}
					</Button>
					<HotkeyTooltip id="ZOOM_BOARD_IN" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Zoom the Board In" })}
							onClick={onZoomIn}
						>
							<LuZoomIn aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
					<HotkeyTooltip id="ZOOM_BOARD_FIT" side="top">
						<Button
							type="button"
							size="icon-sm"
							variant="ghost"
							aria-label={t({ message: "Fit the Whole Board in the Window" })}
							onClick={onFitWhole}
						>
							<LuMaximize aria-hidden="true" />
						</Button>
					</HotkeyTooltip>
				</>
			)}
		</div>
	);
}
