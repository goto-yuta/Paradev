import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { LuMinus, LuPlus, LuScan } from "react-icons/lu";
import { HotkeyTooltip } from "renderer/hotkeys";

/**
 * How big the board is, as three buttons: one thin strip along the bottom
 * of the board, which is the board's own and nothing else's.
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
 * The keys do the same work (`GROW_BOARD`, `SHRINK_BOARD`, `FIT_BOARD`) and
 * the tooltips say which, so the buttons teach them rather than replace
 * them.
 */
export function BoardSizeControls({
	onGrow,
	onShrink,
	onFit,
	canFit,
	canSize,
}: {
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
}) {
	const { t } = useLingui();
	if (!canSize) return null;
	return (
		<div className="flex h-7 shrink-0 items-center justify-end gap-0.5 border-border border-t bg-shell-frame px-1">
			<span className="mr-1 truncate text-muted-foreground text-xs">
				{t({ message: "Board size" })}
			</span>
			<HotkeyTooltip id="SHRINK_BOARD" side="top">
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label={t({ message: "Shrink the board" })}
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
					aria-label={t({ message: "Grow the board" })}
					onClick={onGrow}
				>
					<LuPlus aria-hidden="true" />
				</Button>
			</HotkeyTooltip>
			<HotkeyTooltip id="FIT_BOARD" side="top">
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					disabled={!canFit}
					aria-label={t({ message: "Fit the board to the window" })}
					onClick={onFit}
				>
					<LuScan aria-hidden="true" />
				</Button>
			</HotkeyTooltip>
		</div>
	);
}
