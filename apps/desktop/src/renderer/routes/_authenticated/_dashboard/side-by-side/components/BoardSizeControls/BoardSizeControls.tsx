import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { LuMinus, LuPlus, LuScan } from "react-icons/lu";
import { HotkeyTooltip } from "renderer/hotkeys";

/**
 * How big the board is, as three buttons.
 *
 * They ride in the window's title bar, which on this screen is otherwise
 * empty — every tile draws its own tab bar inside itself, so nothing claims
 * the window's. That is the only place on this screen where a control costs
 * nothing: a strip of its own would take a row from every repository at
 * once, and a thing floating over a corner would sit on top of whichever
 * terminal happens to be there.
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
	 * no size to set. The slot is still filled, because what fills it is what
	 * the window is dragged by.
	 */
	canSize: boolean;
}) {
	const { t } = useLingui();
	return (
		<div className="flex h-full min-w-0 flex-1 items-center">
			{/* The window is dragged by this row, so the buttons take only its end. */}
			<div className="drag h-full min-w-0 flex-1" />
			<div
				className={cn(
					"flex shrink-0 items-center gap-0.5 pr-1",
					!canSize && "hidden",
				)}
			>
				<HotkeyTooltip id="SHRINK_BOARD">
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
				<HotkeyTooltip id="GROW_BOARD">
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
				<HotkeyTooltip id="FIT_BOARD">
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
		</div>
	);
}
