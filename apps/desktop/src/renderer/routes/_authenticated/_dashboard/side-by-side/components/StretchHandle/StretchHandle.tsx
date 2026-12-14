import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { type PointerEvent, useRef, useState } from "react";

/** One press of an arrow key. Small enough to aim, large enough to feel. */
const STEP = 16;

/**
 * The far edge of a tile or a row, dragged to make it bigger.
 *
 * Deliberately not a panel-group divider. Those share a fixed space between
 * the panels, so growing one always costs another — right when everything
 * has to stay on screen, wrong when you are working inside one of them.
 * Here the tile simply becomes larger and the screen scrolls to reach the
 * rest.
 */
export function StretchHandle({
	axis,
	size,
	minSize,
	onSize,
}: {
	/** "rows" sits between rows and is dragged down; "sides" between tiles. */
	axis: "rows" | "sides";
	size: number;
	minSize: number;
	onSize: (next: number) => void;
}) {
	const { t } = useLingui();
	const from = useRef<{ at: number; size: number } | null>(null);
	const [dragging, setDragging] = useState(false);
	const down = axis === "rows";
	const along = (event: PointerEvent<HTMLElement>) =>
		down ? event.clientY : event.clientX;

	const begin = (event: PointerEvent<HTMLElement>) => {
		event.preventDefault();
		from.current = { at: along(event), size };
		setDragging(true);
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const move = (event: PointerEvent<HTMLElement>) => {
		const start = from.current;
		if (!start) return;
		onSize(Math.max(minSize, start.size + (along(event) - start.at)));
	};

	const end = (event: PointerEvent<HTMLElement>) => {
		if (!from.current) return;
		from.current = null;
		setDragging(false);
		event.currentTarget.releasePointerCapture(event.pointerId);
	};

	const keys = down ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];

	return (
		// An `hr` rather than a div: it is a separator already, and a focusable
		// one has to say where it stands (`aria-valuenow`) and answer the arrow
		// keys — otherwise the keyboard can reach it and do nothing.
		<hr
			aria-orientation={down ? "horizontal" : "vertical"}
			aria-label={
				down ? t({ message: "Resize rows" }) : t({ message: "Resize sides" })
			}
			aria-valuenow={Math.round(size)}
			aria-valuemin={minSize}
			tabIndex={0}
			className={cn(
				// The line is one pixel; the part you can grab is wider, and sits
				// over the gap rather than stealing from what it separates.
				"relative shrink-0 border-0 bg-border outline-none",
				"after:absolute after:content-['']",
				down
					? "h-px cursor-row-resize after:-top-1.5 after:inset-x-0 after:h-3.5"
					: // `hr` is reset to `height: 0`, which for a line down the side
						// leaves nothing to see and nothing to grab. It has to be told
						// to take the row's height.
						"h-auto w-px cursor-col-resize self-stretch after:-left-1.5 after:inset-y-0 after:w-3.5",
				"hover:bg-highlight/60 focus-visible:bg-highlight",
				dragging && "bg-highlight",
			)}
			onPointerDown={begin}
			onPointerMove={move}
			onPointerUp={end}
			onPointerCancel={end}
			onKeyDown={(event) => {
				if (event.key === keys[0]) {
					event.preventDefault();
					onSize(Math.max(minSize, size - STEP));
				}
				if (event.key === keys[1]) {
					event.preventDefault();
					onSize(size + STEP);
				}
			}}
		/>
	);
}
