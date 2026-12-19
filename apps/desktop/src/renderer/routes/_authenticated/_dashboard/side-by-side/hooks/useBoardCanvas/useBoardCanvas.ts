import {
	type PointerEvent as ReactPointerEvent,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { anchoredScroll } from "../../utils/anchoredScroll";

/**
 * How far out and how far in the board may be drawn. Out is for looking at
 * a board grown past the window; in is for reading one terminal from a
 * little further back than usual.
 */
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
/** One press of a zoom key or button: a fifth larger, a fifth smaller. */
const STEP = 1.2;
/** Where the drawn size is kept between runs. */
const ZOOM_KEY = "side-by-side-zoom";
/**
 * How much empty canvas is added when the board is pushed to an edge, and
 * how close to that edge counts as reaching it. The canvas has no end: you
 * keep going and there is always more of it, as there is in a drawing
 * program. The paper is only ever added where you went, so a board nobody
 * wanders around stays small.
 */
const GROW = 600;
const EDGE = 240;

const clamp = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

function readZoom(): number {
	try {
		const saved = Number(localStorage.getItem(ZOOM_KEY));
		return Number.isFinite(saved) && saved > 0 ? clamp(saved) : 1;
	} catch {
		// Storage shut off: the board opens at life size and forgets again.
		return 1;
	}
}

export interface BoardCanvas {
	/** What the board is drawn at. 1 is life size. */
	zoom: number;
	/**
	 * The board's size in its own pixels — what it would measure at life
	 * size, whatever it is currently drawn at.
	 */
	natural: { width: number; height: number };
	/**
	 * Empty canvas on each side of the tiles, in the board's own pixels.
	 * It grows as the board is pushed about, so the canvas never ends.
	 * The scrolled area is the board plus this, times the zoom.
	 */
	pad: { left: number; top: number; right: number; bottom: number };
	zoomIn: () => void;
	zoomOut: () => void;
	/** Back to life size, which is where the terminals are sharpest. */
	actualSize: () => void;
	/** Draw the whole board small enough to be seen at once. */
	fitWhole: () => void;
	/**
	 * Put one tile in the middle of the window, in the board's own pixels.
	 * Nothing is moved and nothing is redrawn: this is the view walking
	 * over to it.
	 */
	reveal: (frame: {
		x: number;
		y: number;
		width: number;
		height: number;
	}) => void;
	/** True while the board is being dragged about. */
	panning: boolean;
	/** Spread onto the element that scrolls. */
	viewportHandlers: {
		onScroll: () => void;
		onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
		onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
		onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
		onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
	};
}

/**
 * The board as a canvas: drawn at whatever size you ask for, and dragged
 * about under the window.
 *
 * Zoom here is not the window's zoom and not the terminal's font size. It
 * scales the picture and leaves the layout alone: the tiles keep the widths
 * and heights they were given, the terminals keep their columns, and
 * nothing reflows when you pull back to look. That is the whole point —
 * once the board has been grown past the window, the only way to see all of
 * it at once is to draw it smaller, and seeing it must not rearrange it.
 *
 * The cost is that the picture is scaled rather than redrawn, so text away
 * from life size is soft, and a terminal first opened while the board is
 * drawn small measures its character cell through the scale and can start
 * with the wrong number of columns. Both go away at life size, which is one
 * key or one click.
 *
 * Gestures follow the drawing programs rather than the editors: pinch (or a
 * wheel with ⌘ or ctrl held) zooms about the pointer, a plain two-finger
 * scroll moves the board, and a drag with the middle button — or with the
 * left button on the canvas beside the board — moves it too. The space bar
 * is deliberately not a pan: a terminal always has the focus here, and a
 * held space would be typed into it.
 */
export function useBoardCanvas({
	viewport,
	content,
	margin,
}: {
	/** The element that scrolls. Its size is the window onto the board. */
	viewport: RefObject<HTMLDivElement | null>;
	/** The element that is scaled. Measured unscaled, as layout sees it. */
	content: RefObject<HTMLDivElement | null>;
	/**
	 * Empty canvas kept on every side of the tiles, in the board's own
	 * pixels. It is what makes this a canvas rather than a page: there is
	 * somewhere to push the board to, in every direction, and the tiles do
	 * not live pinned in a corner.
	 */
	margin: number;
}): BoardCanvas {
	const [zoom, setZoom] = useState(readZoom);
	const [natural, setNatural] = useState({ width: 0, height: 0 });
	const [pad, setPad] = useState({
		left: margin,
		top: margin,
		right: margin,
		bottom: margin,
	});
	const [panning, setPanning] = useState(false);
	// The gestures run outside React's render, so they read the live values
	// from refs rather than from a closure that may be a frame behind.
	const zoomRef = useRef(zoom);
	zoomRef.current = zoom;
	const naturalRef = useRef(natural);
	naturalRef.current = natural;
	const padRef = useRef(pad);
	padRef.current = pad;
	// Where the board has to be scrolled to once the new size is laid out.
	// Setting it before that would clamp against the old extent.
	const pending = useRef<{ left: number; top: number } | null>(null);
	const drag = useRef<{ id: number; x: number; y: number } | null>(null);

	useEffect(() => {
		try {
			localStorage.setItem(ZOOM_KEY, String(zoom));
		} catch {
			// Same as above: it still zooms, it just forgets.
		}
	}, [zoom]);

	// `scrollWidth` and `scrollHeight` are layout, not paint, so a transformed
	// element still reports the size it would have at life size. Measured on
	// every render because the rows and tiles are sized from state, and
	// compared before it is stored so the measuring cannot feed itself.
	const measure = useCallback(() => {
		const node = content.current;
		if (!node) return;
		const width = node.scrollWidth;
		const height = node.scrollHeight;
		setNatural((current) =>
			current.width === width && current.height === height
				? current
				: { width, height },
		);
	}, [content]);
	useLayoutEffect(measure);
	useLayoutEffect(() => {
		const node = content.current;
		if (!node) return;
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	}, [content, measure]);

	// The scrolled area takes its new size in the same commit as the zoom, so
	// by the time this runs there is somewhere to scroll to.
	// biome-ignore lint/correctness/useExhaustiveDependencies: neither is read here — they are what this runs after.
	useLayoutEffect(() => {
		const view = viewport.current;
		const want = pending.current;
		pending.current = null;
		if (!view || !want) return;
		view.scrollLeft = want.left;
		view.scrollTop = want.top;
	}, [viewport, zoom, pad]);

	/**
	 * More canvas, wherever the board has been pushed to.
	 *
	 * Paper added on the left or above moves everything right and down by
	 * the same amount, so the scroll is wound on to match and nothing on
	 * screen stirs — all that changes is that there is more room to carry
	 * on into. Paper is only ever added where you went, so a board nobody
	 * wanders around stays small.
	 */
	const onScroll = useCallback(() => {
		const view = viewport.current;
		if (!view) return;
		const air = padRef.current;
		const grown = { ...air };
		const by = GROW * zoomRef.current;
		let woundLeft = 0;
		let woundTop = 0;
		if (view.scrollLeft < EDGE) {
			grown.left += GROW;
			woundLeft = by;
		} else if (view.scrollLeft + view.clientWidth > view.scrollWidth - EDGE) {
			grown.right += GROW;
		}
		if (view.scrollTop < EDGE) {
			grown.top += GROW;
			woundTop = by;
		} else if (view.scrollTop + view.clientHeight > view.scrollHeight - EDGE) {
			grown.bottom += GROW;
		}
		if (
			grown.left === air.left &&
			grown.top === air.top &&
			grown.right === air.right &&
			grown.bottom === air.bottom
		) {
			return;
		}
		if (woundLeft > 0 || woundTop > 0) {
			pending.current = {
				left: view.scrollLeft + woundLeft,
				top: view.scrollTop + woundTop,
			};
		}
		padRef.current = grown;
		setPad(grown);
	}, [viewport]);

	/**
	 * Scale about a point, so whatever is under the pointer stays under it.
	 * With no point given — a key or a button — that point is the middle of
	 * the window, which is what you were looking at.
	 */
	const zoomAbout = useCallback(
		(by: number, clientX?: number, clientY?: number) => {
			const view = viewport.current;
			if (!view) return;
			const from = zoomRef.current;
			const to = clamp(from * by);
			if (to === from) return;
			touched.current = true;
			const box = view.getBoundingClientRect();
			const atX = (clientX ?? box.left + box.width / 2) - box.left;
			const atY = (clientY ?? box.top + box.height / 2) - box.top;
			pending.current = {
				left: anchoredScroll({ from, to, scroll: view.scrollLeft, at: atX }),
				top: anchoredScroll({ from, to, scroll: view.scrollTop, at: atY }),
			};
			setZoom(to);
		},
		[viewport],
	);

	// React's own `onWheel` cannot stop the window from zooming, so the
	// listener is placed by hand: not passive, and ahead of the terminals,
	// which otherwise eat the wheel before it is seen here.
	useEffect(() => {
		const view = viewport.current;
		if (!view) return;
		const onWheel = (event: WheelEvent) => {
			touched.current = true;
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			// Taken here and nowhere else: without this the terminal under the
			// pointer also scrolls its scrollback while the board is zooming.
			event.stopPropagation();
			// A pinch arrives as a long run of small deltas; an exponent keeps
			// the whole gesture smooth and symmetric in and out.
			zoomAbout(Math.exp(-event.deltaY / 220), event.clientX, event.clientY);
		};
		view.addEventListener("wheel", onWheel, { passive: false, capture: true });
		return () => view.removeEventListener("wheel", onWheel, { capture: true });
	}, [viewport, zoomAbout]);

	const zoomIn = useCallback(() => zoomAbout(STEP), [zoomAbout]);
	const zoomOut = useCallback(() => zoomAbout(1 / STEP), [zoomAbout]);
	const actualSize = useCallback(
		() => zoomAbout(1 / zoomRef.current),
		[zoomAbout],
	);

	/**
	 * Where the board sits when it is put in the middle: the whole ground is
	 * the tiles plus the canvas on each side, so halving what is left
	 * over centres the tiles themselves.
	 */
	const middle = useCallback(
		(at: number) => {
			const view = viewport.current;
			const { width, height } = naturalRef.current;
			if (!view) return { left: 0, top: 0 };
			const air = padRef.current;
			return {
				left: Math.max(
					0,
					((width + air.left + air.right) * at - view.clientWidth) / 2,
				),
				top: Math.max(
					0,
					((height + air.top + air.bottom) * at - view.clientHeight) / 2,
				),
			};
		},
		[viewport],
	);

	/**
	 * Opened: the tiles in the middle of the window rather than hard against
	 * its corner.
	 *
	 * It keeps re-centring while the board settles — a tile's size arrives a
	 * frame or two after the first measure, and centring once on the first
	 * number lands the board eighty pixels off. The moment you push, zoom or
	 * scroll the board yourself, it stops: where the board sits is yours
	 * from then on.
	 */
	const touched = useRef(false);
	useLayoutEffect(() => {
		const view = viewport.current;
		if (touched.current || !view) return;
		if (natural.width <= 0 || natural.height <= 0) return;
		const to = middle(zoomRef.current);
		view.scrollLeft = to.left;
		view.scrollTop = to.top;
	}, [viewport, natural.width, natural.height, middle]);

	const fitWhole = useCallback(() => {
		const view = viewport.current;
		const { width, height } = naturalRef.current;
		if (!view || width <= 0 || height <= 0) return;
		touched.current = true;
		// The board is laid out at the window's width, so at life size it is
		// only ever too tall — unless a tile has been dragged past the edge,
		// which is why the width is asked as well. Never larger than life:
		// "see all of it" is not a reason to magnify a board that already fits.
		const to = clamp(
			Math.min(1, view.clientWidth / width, view.clientHeight / height),
		);
		// Already there: centre it and leave the size alone. Asking for a size
		// it is already at would leave the scroll waiting for a commit that
		// never comes, and it would land on the next zoom instead.
		if (to === zoomRef.current) {
			view.scrollTo(middle(to));
			return;
		}
		pending.current = middle(to);
		setZoom(to);
	}, [viewport, middle]);

	/**
	 * A drag moves the board when it starts on the middle button, or on the
	 * canvas beside the board — never on a tile, where the left button
	 * belongs to the terminal.
	 */
	const begin = (event: ReactPointerEvent<HTMLDivElement>) => {
		const onCanvas =
			event.target instanceof HTMLElement &&
			event.target.hasAttribute("data-board-canvas");
		if (event.button !== 1 && !(event.button === 0 && onCanvas)) return;
		event.preventDefault();
		touched.current = true;
		drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
		setPanning(true);
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const move = (event: ReactPointerEvent<HTMLDivElement>) => {
		const from = drag.current;
		const view = viewport.current;
		if (!from || !view || from.id !== event.pointerId) return;
		view.scrollLeft -= event.clientX - from.x;
		view.scrollTop -= event.clientY - from.y;
		drag.current = { id: from.id, x: event.clientX, y: event.clientY };
	};

	const end = (event: ReactPointerEvent<HTMLDivElement>) => {
		if (!drag.current || drag.current.id !== event.pointerId) return;
		drag.current = null;
		setPanning(false);
		event.currentTarget.releasePointerCapture(event.pointerId);
	};

	/**
	 * Walk the view over to one tile.
	 *
	 * The board is drawn from the canvas's top left, so a tile's own
	 * coordinates have the canvas on the near sides added to them and are
	 * then scaled — the same sum the tiles themselves are placed with. The
	 * view counts as touched afterwards: it has been put somewhere on
	 * purpose, and the opening centre must not take it back.
	 */
	const reveal = useCallback(
		(frame: { x: number; y: number; width: number; height: number }) => {
			const view = viewport.current;
			if (!view) return;
			touched.current = true;
			const at = zoomRef.current;
			const air = padRef.current;
			const to = (near: number, middle: number, window: number) =>
				Math.max(0, (near + middle) * at - window / 2);
			view.scrollLeft = to(
				air.left,
				frame.x + frame.width / 2,
				view.clientWidth,
			);
			view.scrollTop = to(
				air.top,
				frame.y + frame.height / 2,
				view.clientHeight,
			);
		},
		[viewport],
	);

	return {
		zoom,
		natural,
		pad,
		zoomIn,
		zoomOut,
		actualSize,
		fitWhole,
		reveal,
		panning,
		viewportHandlers: {
			onScroll,
			onPointerDown: begin,
			onPointerMove: move,
			onPointerUp: end,
			onPointerCancel: end,
		},
	};
}
