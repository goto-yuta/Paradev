import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import { cn } from "@superset/ui/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { LuPlus } from "react-icons/lu";
import { useHotkey } from "renderer/hotkeys";
import { useBareContentCard } from "renderer/routes/_authenticated/_dashboard/components/ContentCard";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { BoardSizeControls } from "./components/BoardSizeControls";
import { SideBySideTile } from "./components/SideBySideTile";
import { useBoardCanvas } from "./hooks/useBoardCanvas";
import { readLastTiles, writeLastTiles } from "./utils/lastTiles";
import {
	boardExtent,
	cappedFrame,
	clearedFrame,
	defaultFrame,
	MIN_TILE_WIDTH,
	movedFrame,
	resizedFrame,
	stretchedFrame,
	TILE_GAP,
	type TileFrame,
	untangledFrames,
} from "./utils/tileFrames";
import {
	MAX_TILES,
	parseTileIds,
	serializeTileIds,
	withTileAdded,
	withTileAddedAfter,
	withTileAt,
	withTileRemoved,
} from "./utils/tileIds";
import { tileWidthKey } from "./utils/tileWidthKeys";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/side-by-side/",
)({
	component: SideBySidePage,
	validateSearch: (
		raw: Record<string, unknown>,
	): { ids?: string; left?: string; right?: string } => ({
		ids: typeof raw.ids === "string" ? raw.ids : undefined,
		// The screen used to hold exactly two. Router history is replayed at
		// boot, so an old entry still has to open.
		left: typeof raw.left === "string" ? raw.left : undefined,
		right: typeof raw.right === "string" ? raw.right : undefined,
	}),
});

/** One press of grow or shrink. Enough to see, small enough to aim. */
const BOARD_STEP = 120;
/**
 * The empty canvas the tiles start with on every side, in the board's own
 * pixels. It is what makes this a canvas rather than a page: the board can
 * be pushed in any direction, and what you are working on sits in the
 * middle of the window instead of pinned against its top left corner. Push
 * the board to an edge and the canvas grows there, so it never ends.
 */
const CANVAS_MARGIN = 900;

/**
 * The window, as the board needs to know it.
 *
 * Nothing here decides where a tile goes any more — a tile carries its own
 * place. This is only what a tile that has never been placed is born with:
 * the window's size, shared the way the board used to share it, so a board
 * opened for the first time looks like the one you already know.
 */
function useScreenful(ref: React.RefObject<HTMLDivElement | null>) {
	const [box, setBox] = useState<{ width: number; height: number } | null>(
		null,
	);
	useLayoutEffect(() => {
		const node = ref.current;
		if (!node) return;
		setBox({ width: node.clientWidth, height: node.clientHeight });
		const observer = new ResizeObserver(([entry]) => {
			if (entry)
				setBox({
					width: entry.contentRect.width,
					height: entry.contentRect.height,
				});
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [ref]);
	const width = box?.width ?? window.innerWidth;
	const height = box?.height ?? window.innerHeight;
	return {
		boxWidth: Math.round(width),
		boxHeight: Math.round(height),
		perRow: Math.max(1, Math.floor(width / MIN_TILE_WIDTH)),
	};
}

/** Where the places you have put the tiles are kept between runs. */
const FRAMES_KEY = "side-by-side-frames";

function isFrame(value: unknown): value is TileFrame {
	if (typeof value !== "object" || value === null) return false;
	const frame = value as Record<string, unknown>;
	return (["x", "y", "width", "height"] as const).every(
		(side) => typeof frame[side] === "number" && Number.isFinite(frame[side]),
	);
}

function readFrames(): Record<string, TileFrame> {
	try {
		const saved = localStorage.getItem(FRAMES_KEY);
		if (!saved) return {};
		const parsed: unknown = JSON.parse(saved);
		if (typeof parsed !== "object" || parsed === null) return {};
		return Object.fromEntries(
			Object.entries(parsed as Record<string, unknown>).filter(([, value]) =>
				isFrame(value),
			) as [string, TileFrame][],
		);
	} catch {
		// Unreadable or shut off: the tiles are laid out fresh. Nothing is
		// lost but where you had put them.
		return {};
	}
}

/**
 * Several workspaces at once. A split inside one workspace can only ever
 * show that workspace's worktree, so watching more than one repository at a
 * time has to happen a level up — here, where every tile is a whole
 * workspace view with its own tabs and its own splits.
 */
function SideBySidePage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const search = Route.useSearch();
	// `status` asks each host what its agents are doing — one query per host,
	// not one per tile. Without it the rows come back permanently idle, which
	// is what a board of tiles that never lit up was: the frames were right
	// and the state behind them was never fetched. Diff totals stay off; the
	// board shows no churn numbers.
	const { all } = useAccessibleWorkspaces({ liveState: "status" });
	// Shortcuts are global, so exactly one tile answers them. The tile you
	// last touched is that tile; a split lands where you are looking.
	const [focusedIndex, setFocusedIndex] = useState(0);
	const boxRef = useRef<HTMLDivElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	/** Where the canvas was last right-clicked, in the board's own pixels. */
	const openedAt = useRef<{ x: number; y: number } | null>(null);
	const { boxWidth, boxHeight, perRow } = useScreenful(boxRef);
	// Sizing the board and drawing it are two different things: the keys and
	// the edges above give the tiles their room, and this draws whatever they
	// came to, at whatever size you can see it at.
	const canvas = useBoardCanvas({
		viewport: boxRef,
		content: contentRef,
		margin: CANVAS_MARGIN,
	});
	useBareContentCard();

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

	const tiles = useMemo(() => {
		const fromIds = parseTileIds(search.ids);
		if (fromIds.length > 0) return fromIds;
		const legacy = [search.left ?? null, search.right ?? null];
		if (legacy.some((id) => id !== null)) return legacy;
		// The address says nothing — opened from the rail, or the app was
		// started again, which is the same thing from here. Pick the board
		// back up where it was left rather than handing over an empty one.
		const remembered = parseTileIds(readLastTiles() ?? undefined);
		if (remembered.some((id) => id !== null)) return remembered;
		// Nothing was left either. An empty board is a dead end — no pane to
		// split, no terminal to type in, nothing the keys can act on — so it
		// opens holding the workspace you were last in, the way the key that
		// brings you here does.
		return [choices[0]?.id ?? null, null];
	}, [search.ids, search.left, search.right, choices[0]?.id]);

	const setTiles = (next: (string | null)[]) => {
		void navigate({
			to: "/side-by-side",
			search: { ids: serializeTileIds(next) },
			replace: true,
		});
	};

	// The same key that brought you here adds one more half, beside the one
	// you are working in. The empty tile starts out focused, so the sentence
	// box has the caret and you can simply type.
	useHotkey("SPLIT_WITH_NEW_PROJECT", () => {
		if (tiles.length >= MAX_TILES) return;
		const at = Math.min(focusedIndex, tiles.length - 1);
		setTiles(withTileAddedAfter(tiles, at));
		setFocusedIndex(at + 1);
	});

	/**
	 * The tile the workspace keys act on.
	 *
	 * Focus and the keys part company here. An empty tile holds the caret —
	 * it has a sentence box to type into — but it has no panes, no tabs and
	 * no terminal, so a split or a close pressed while it is focused would
	 * fall on the floor and read as a broken key. The keys go to the first
	 * tile that can answer them instead, while the ring stays where you are
	 * actually working.
	 */
	const workingIndex =
		tiles[focusedIndex] != null
			? focusedIndex
			: tiles.findIndex((id) => id !== null);

	const tileAt = (index: number) => (
		<SideBySideTile
			workspaceId={tiles[index] ?? null}
			hasFocus={focusedIndex === index}
			hasKeyboard={workingIndex === index}
			onTakeFocus={() => setFocusedIndex(index)}
			choices={choices}
			onPick={(workspaceId) => setTiles(withTileAt(tiles, index, workspaceId))}
			canAdd={tiles.length < MAX_TILES}
			onAdd={() => setTiles(withTileAddedAfter(tiles, index))}
			onRemove={() => {
				setTiles(withTileRemoved(tiles, index));
				setFocusedIndex((focused) => (focused > index ? focused - 1 : focused));
			}}
			isMoving={gesture?.index === index && gesture.kind === "move"}
			onGrab={(event) => beginGesture(index, "move", event)}
			onNudge={(by) =>
				setFrames((current) => ({
					...current,
					[frameKeyAt(index)]: clearedFrame(
						movedFrame(frameAt(index), by),
						tiles
							.map((_tile, at) => (at === index ? null : frameAt(at)))
							.filter((frame): frame is TileFrame => frame !== null),
					),
				}))
			}
		/>
	);

	/**
	 * Start something on the canvas beside the board.
	 *
	 * It lays down an empty tile and gives it the caret — which is the
	 * sentence box, the same one the "Now" screen opens with: say what you
	 * want and it finds the project, or pick one, or make a new one from
	 * that picker. Asking which project first, in a window over the board,
	 * would be asking the one question the box was built to stop asking.
	 */
	const startOnCanvas = () => {
		if (tiles.length >= MAX_TILES) return;
		const at = openedAt.current;
		if (at) {
			// It lands where you asked for it, which on a canvas is where you
			// right-clicked — not at the end of a queue.
			setFrames((current) => ({
				...current,
				[tileWidthKey({ projectId: null, index: tiles.length })]: {
					...defaultFrame({ index: 0, perRow, boxWidth, boxHeight }),
					x: Math.max(0, Math.round(at.x)),
					y: Math.max(0, Math.round(at.y)),
				},
			}));
		}
		setTiles(withTileAdded(tiles));
		setFocusedIndex(tiles.length);
	};

	/**
	 * Where each tile sits, kept under the same name as its width used to
	 * be: the project it is showing, so a tile keeps its place and its size
	 * wherever it is opened, and a tile with nothing in it keeps the place
	 * it was put down in.
	 */
	const [frames, setFrames] = useState(readFrames);
	const frameKeyAt = useCallback(
		(index: number) => {
			const id = tiles[index] ?? null;
			const project =
				id === null
					? null
					: (choices.find((candidate) => candidate.id === id)?.projectId ??
						null);
			return tileWidthKey({ projectId: project, index });
		},
		[tiles, choices],
	);
	const frameAt = useCallback(
		(index: number): TileFrame =>
			frames[frameKeyAt(index)] ??
			defaultFrame({ index, perRow, boxWidth, boxHeight }),
		[frames, frameKeyAt, perRow, boxWidth, boxHeight],
	);
	useEffect(() => {
		try {
			localStorage.setItem(FRAMES_KEY, JSON.stringify(frames));
		} catch {
			// A browser with storage shut off still moves tiles; it just
			// forgets where they were put.
		}
	}, [frames]);
	// Left behind for the rail: what was standing on the board when you went
	// somewhere else.
	useEffect(() => {
		writeLastTiles(serializeTileIds(tiles));
	}, [tiles]);

	/**
	 * Moving and resizing, done to the element rather than to React.
	 *
	 * A tile holds a live terminal, so re-rendering the board on every
	 * pointer move would drag like treacle. The gesture writes the new
	 * place straight onto the tile's own box and tells React once, when the
	 * pointer comes up — which is also the only moment worth remembering.
	 */
	const boxes = useRef(new Map<number, HTMLDivElement | null>());
	const [gesture, setGesture] = useState<{
		index: number;
		kind: "move" | "right" | "bottom" | "corner";
	} | null>(null);

	/**
	 * Boards saved before the tiles knew to stay off each other open with
	 * overlaps in them, and a covered tile is one you cannot read while its
	 * agent works on. So the board is untangled once, when it opens.
	 *
	 * Once, and only once: it waits for the rows, because until they are in
	 * a tile cannot say which project it belongs to and the places would be
	 * filed under the wrong names. Nothing you do afterwards can make an
	 * overlap, so nothing has to watch for one.
	 */
	const untangled = useRef(false);
	useEffect(() => {
		if (untangled.current || tiles.length === 0) return;
		const waitingForRows =
			tiles.some((id) => id !== null) && choices.length === 0;
		if (waitingForRows) return;
		untangled.current = true;
		setFrames((current) => {
			const next = { ...current };
			const settled = untangledFrames(
				tiles.map((_tile, index) => frameAt(index)),
			);
			let moved = false;
			settled.forEach((frame, index) => {
				const was = frameAt(index);
				if (frame.x === was.x && frame.y === was.y) return;
				next[frameKeyAt(index)] = frame;
				moved = true;
			});
			return moved ? next : current;
		});
	}, [tiles, choices.length, frameAt, frameKeyAt]);

	/**
	 * The pointer is followed from the window, not from the handle.
	 *
	 * The handle would be the obvious place — `setPointerCapture` and be
	 * done — but taking hold of a tile also tells React that this one is
	 * moving, and that redraw builds the handle again. The capture dies
	 * with the old element and the tile stops two pixels in. The window
	 * outlives every redraw, so the gesture lives there.
	 */
	const beginGesture = (
		index: number,
		kind: "move" | "right" | "bottom" | "corner",
		event: ReactPointerEvent<HTMLElement>,
	) => {
		event.preventDefault();
		event.stopPropagation();
		const start = frameAt(index);
		const from = { x: event.clientX, y: event.clientY };
		const key = frameKeyAt(index);
		// Everything else standing on the board, as it is now. A tile being
		// moved slides off these rather than landing on top of them: the one
		// underneath would still be live and you could not see it.
		const others = tiles
			.map((_tile, at) => (at === index ? null : frameAt(at)))
			.filter((frame): frame is TileFrame => frame !== null);
		// The pointer moves in the window's pixels and the board is drawn at
		// whatever size you left it, so every delta is converted back.
		const framedAt = (at: { clientX: number; clientY: number }): TileFrame => {
			const by = {
				x: (at.clientX - from.x) / canvas.zoom,
				y: (at.clientY - from.y) / canvas.zoom,
			};
			return kind === "move"
				? clearedFrame(movedFrame(start, by), others)
				: cappedFrame(resizedFrame(start, by, kind), others);
		};

		const draw = (moved: PointerEvent) => {
			const node = boxes.current.get(index);
			if (!node) return;
			const next = framedAt(moved);
			node.style.left = `${next.x}px`;
			node.style.top = `${next.y}px`;
			node.style.width = `${next.width}px`;
			node.style.height = `${next.height}px`;
		};
		const finish = (ended: PointerEvent) => {
			window.removeEventListener("pointermove", draw);
			window.removeEventListener("pointerup", finish);
			window.removeEventListener("pointercancel", finish);
			setGesture(null);
			setFrames((current) => ({ ...current, [key]: framedAt(ended) }));
		};
		window.addEventListener("pointermove", draw);
		window.addEventListener("pointerup", finish);
		window.addEventListener("pointercancel", finish);

		setGesture({ index, kind });
		setFocusedIndex(index);
	};

	/**
	 * Grow or shrink every tile in one stroke.
	 *
	 * Dragging a corner is for one tile, and wanting more room is usually
	 * not about one tile — it is the board that is too tight. Places stay
	 * where they are: this is about size, and moving everything as well
	 * would be a different wish.
	 */
	const stretchBoard = (by: number) => {
		setFrames((current) => {
			const next = { ...current };
			for (let index = 0; index < tiles.length; index += 1) {
				next[frameKeyAt(index)] = stretchedFrame(frameAt(index), by);
			}
			return next;
		});
	};

	// Back to the beginning: nobody has placed anything, so every tile is
	// laid out again the way a new board lays them out.
	const fitBoard = () => setFrames({});
	const isStretched = Object.keys(frames).length > 0;

	/** The board reaches as far as the tiles standing on it. */
	const extent = useMemo(
		() => boardExtent(tiles.map((_tile, index) => frameAt(index))),
		[tiles, frameAt],
	);

	useHotkey("GROW_BOARD", () => stretchBoard(BOARD_STEP));
	useHotkey("SHRINK_BOARD", () => stretchBoard(-BOARD_STEP));
	useHotkey("FIT_BOARD", fitBoard);
	useHotkey("ZOOM_BOARD_IN", canvas.zoomIn);
	useHotkey("ZOOM_BOARD_OUT", canvas.zoomOut);
	useHotkey("ZOOM_BOARD_FIT", canvas.fitWhole);

	/**
	 * One tile in its place on the canvas, with the edges you take hold of
	 * to make it bigger. The handles sit on the tile's own box rather than
	 * between tiles: nothing is shared any more, so widening one takes
	 * nothing from its neighbour.
	 */
	const placedTile = (index: number) => {
		const frame = frameAt(index);
		const grip = (edge: "right" | "bottom" | "corner", className: string) => (
			<button
				type="button"
				aria-label={t({ message: "Resize this tile" })}
				className={cn(
					"absolute z-20 bg-transparent outline-none hover:bg-highlight/40 focus-visible:bg-highlight/60",
					className,
				)}
				onPointerDown={(event) => beginGesture(index, edge, event)}
			/>
		);
		return (
			<div
				key={`${tiles[index] ?? "empty"}-${index}`}
				ref={(node) => {
					boxes.current.set(index, node);
				}}
				className={cn(
					"absolute",
					// The one you are working in sits over the others, which is
					// also what makes an overlap usable rather than a trap.
					focusedIndex === index ? "z-10" : "z-0",
					gesture?.index === index && "opacity-90",
				)}
				style={{
					left: `${frame.x}px`,
					top: `${frame.y}px`,
					width: `${frame.width}px`,
					height: `${frame.height}px`,
				}}
			>
				{tileAt(index)}
				{grip("right", "top-0 right-0 h-full w-1.5 cursor-col-resize")}
				{grip("bottom", "bottom-0 left-0 h-1.5 w-full cursor-row-resize")}
				{grip("corner", "right-0 bottom-0 size-3 cursor-nwse-resize")}
			</div>
		);
	};

	return (
		// The strip sits outside what scrolls, so it stays put while the board
		// is sent up and down past it.
		<div className="flex h-full min-h-0 w-full min-w-0 grow flex-col">
			{/* The window onto the board. Beyond the board is canvas — bare
			    while the board is drawn smaller than the window — and a drag
			    there moves the board, so the attribute marks it as such. */}
			<ContextMenu>
				<ContextMenuTrigger asChild>
					{/* The handlers here are the canvas itself — a drag moves it,
					    a right-click asks it where it was clicked — not a control
					    offered to anyone. Everything that can be operated sits on
					    the tiles. */}
					{/* biome-ignore lint/a11y/noStaticElementInteractions: see above — this is the canvas, not a control. */}
					<div
						ref={boxRef}
						data-board-canvas=""
						className={cn(
							// No scrollbars: the canvas has no end, so a bar measuring
							// how far along it you are would be measuring nothing.
							"hide-scrollbar min-h-0 w-full min-w-0 grow overflow-auto bg-board-canvas",
							canvas.panning && "cursor-grabbing select-none",
						)}
						{...canvas.viewportHandlers}
						onContextMenu={(event) => {
							const ground = contentRef.current?.getBoundingClientRect();
							openedAt.current = ground
								? {
										x: (event.clientX - ground.left) / canvas.zoom,
										y: (event.clientY - ground.top) / canvas.zoom,
									}
								: null;
						}}
					>
						{/* What is scrolled is the canvas: as much ground as the tiles
						    reach, times what it is all drawn at. The ground inside is
						    scaled from its top left, so scrolling and scaling never have
						    to agree on an origin. */}
						<div
							data-board-canvas=""
							className="relative"
							style={{
								width: `${Math.round((canvas.natural.width + canvas.pad.left + canvas.pad.right) * canvas.zoom)}px`,
								height: `${Math.round((canvas.natural.height + canvas.pad.top + canvas.pad.bottom) * canvas.zoom)}px`,
							}}
						>
							{/* The right-click handler is a boundary, not a control: it
							    keeps the canvas's menu from opening over a tile, and the
							    menus inside the tiles have already had the event by then. */}
							{/* biome-ignore lint/a11y/noStaticElementInteractions: see above — this stops a menu rather than offering one. */}
							<div
								ref={contentRef}
								onContextMenu={(event) => event.stopPropagation()}
								data-board-canvas=""
								className="absolute"
								style={{
									// Set in by however much canvas has been made on each
									// side, so there is always somewhere further to push the
									// board into.
									left: `${Math.round(canvas.pad.left * canvas.zoom)}px`,
									top: `${Math.round(canvas.pad.top * canvas.zoom)}px`,
									// The ground the tiles stand on, as far as they reach. It
									// is never laid out from the window's size any more: a tile
									// keeps the place and the size you gave it, whatever the
									// window does and whatever the board is drawn at.
									width: `${extent.width}px`,
									height: `${extent.height}px`,
									transform: `scale(${canvas.zoom})`,
									transformOrigin: "0 0",
								}}
							>
								{tiles.length === 0 ? (
									<div
										className="absolute flex flex-col items-center gap-3 text-muted-foreground text-sm"
										style={{ left: `${TILE_GAP}px`, top: `${TILE_GAP}px` }}
									>
										<Trans>No tiles. Add one to get started.</Trans>
										<Button
											type="button"
											size="sm"
											onClick={() => setTiles(withTileAdded(tiles))}
										>
											<LuPlus aria-hidden="true" />
											<Trans>Add a tile</Trans>
										</Button>
									</div>
								) : (
									tiles.map((_tile, index) => placedTile(index))
								)}
							</div>
						</div>
					</div>
				</ContextMenuTrigger>
				{/* Only the canvas opens this: the board itself keeps its own
				    right-click, so a terminal's menu is still a terminal's. */}
				<ContextMenuContent>
					<ContextMenuItem
						disabled={tiles.length >= MAX_TILES}
						onSelect={startOnCanvas}
					>
						<LuPlus aria-hidden="true" />
						<Trans>Start something here</Trans>
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>
			<BoardSizeControls
				onGrow={() => stretchBoard(BOARD_STEP)}
				onShrink={() => stretchBoard(-BOARD_STEP)}
				onFit={fitBoard}
				canFit={isStretched}
				canSize={tiles.length > 0}
				zoom={canvas.zoom}
				onZoomIn={canvas.zoomIn}
				onZoomOut={canvas.zoomOut}
				onActualSize={canvas.actualSize}
				onFitWhole={canvas.fitWhole}
			/>
		</div>
	);
}
