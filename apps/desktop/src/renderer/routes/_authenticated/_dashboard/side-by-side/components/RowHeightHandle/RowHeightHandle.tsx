import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { type PointerEvent, useRef, useState } from "react";

/** One press of an arrow key. Small enough to aim, large enough to feel. */
const STEP = 16;

/**
 * A row's bottom edge, dragged to set that row's height.
 *
 * Deliberately not a panel-group divider. Those share a fixed height between
 * the rows, so growing one always costs another — right when you want every
 * row on screen at once, wrong when you are working inside one of them. Here
 * the row simply becomes taller and the screen scrolls.
 */
export function RowHeightHandle({
	height,
	minHeight,
	onHeight,
}: {
	height: number;
	minHeight: number;
	onHeight: (next: number) => void;
}) {
	const { t } = useLingui();
	const from = useRef<{ y: number; height: number } | null>(null);
	const [dragging, setDragging] = useState(false);

	const begin = (event: PointerEvent<HTMLDivElement>) => {
		event.preventDefault();
		from.current = { y: event.clientY, height };
		setDragging(true);
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const move = (event: PointerEvent<HTMLDivElement>) => {
		const start = from.current;
		if (!start) return;
		onHeight(Math.max(minHeight, start.height + (event.clientY - start.y)));
	};

	const end = (event: PointerEvent<HTMLDivElement>) => {
		if (!from.current) return;
		from.current = null;
		setDragging(false);
		event.currentTarget.releasePointerCapture(event.pointerId);
	};

	return (
		// An `hr` rather than a div: it is a separator already, and a focusable
		// one has to say where it stands (`aria-valuenow`) and answer the arrow
		// keys — otherwise the keyboard can reach it and do nothing.
		<hr
			aria-orientation="horizontal"
			aria-label={t({ message: "Resize rows" })}
			aria-valuenow={Math.round(height)}
			aria-valuemin={minHeight}
			tabIndex={0}
			className={cn(
				// The line is one pixel; the part you can grab is taller, and
				// sits over the gap rather than stealing from the rows.
				"relative h-px shrink-0 cursor-row-resize border-0 bg-border outline-none",
				"after:-top-1.5 after:absolute after:inset-x-0 after:h-3.5 after:content-['']",
				"hover:bg-highlight/60 focus-visible:bg-highlight",
				dragging && "bg-highlight",
			)}
			onPointerDown={begin}
			onPointerMove={move}
			onPointerUp={end}
			onPointerCancel={end}
			onKeyDown={(event) => {
				if (event.key === "ArrowUp") {
					event.preventDefault();
					onHeight(Math.max(minHeight, height - STEP));
				}
				if (event.key === "ArrowDown") {
					event.preventDefault();
					onHeight(height + STEP);
				}
			}}
		/>
	);
}
