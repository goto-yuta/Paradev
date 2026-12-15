import { useEffect, useState } from "react";

/**
 * The kintsuba board, which is where this fork's mail actually lives: the
 * drafts, the one-at-a-time writing desk, and what has been sent.
 *
 * It runs on this machine. The port is pinned to the board's own default so
 * nothing has to be configured to make the tab work; `board-origin` in
 * localStorage overrides it for a board served somewhere else. The renderer's
 * CSP already allows `http://127.0.0.1:*` for both frames and fetches.
 *
 * `board-origin` is read here and never written, which is why it is not in
 * PERSISTED_KEY_REGISTRY — that registry bounds what this app writes. It is
 * set by hand, in the devtools console, on the rare machine that needs it.
 */
const DEFAULT_BOARD_ORIGIN = "http://127.0.0.1:7777";
const ORIGIN_KEY = "board-origin";

export function boardOrigin(): string {
	try {
		const saved = localStorage.getItem(ORIGIN_KEY);
		if (saved) return saved.replace(/\/+$/, "");
	} catch {
		// Private windows and cleared site data throw rather than return null.
	}
	return DEFAULT_BOARD_ORIGIN;
}

export interface BoardMailBadge {
	/** Drafts not sent, plus a full-marks letter not yet placed in the copy. */
	unsent: number;
	/** Replies from a person that have not been answered. */
	toAnswer: number;
	total: number;
}

/** How often the rail asks the board whether anything is waiting. */
const POLL_MS = 30_000;

/**
 * What the board says is waiting on you. Null while unknown — the board not
 * running is not an error here, it just means no lamp: a tab that shouts
 * because a local server is down would be worse than a dark one.
 */
export function useBoardMailBadge(): BoardMailBadge | null {
	const [badge, setBadge] = useState<BoardMailBadge | null>(null);

	useEffect(() => {
		let alive = true;
		const controllers = new Set<AbortController>();
		const read = async () => {
			const controller = new AbortController();
			controllers.add(controller);
			try {
				const response = await fetch(`${boardOrigin()}/mail/badge.json`, {
					signal: controller.signal,
				});
				if (!response.ok) throw new Error(String(response.status));
				const data = (await response.json()) as {
					unsent?: number;
					to_answer?: number;
					total?: number;
				};
				if (!alive) return;
				setBadge({
					unsent: Number(data.unsent ?? 0),
					toAnswer: Number(data.to_answer ?? 0),
					total: Number(data.total ?? 0),
				});
			} catch {
				if (alive) setBadge(null);
			} finally {
				controllers.delete(controller);
			}
		};
		void read();
		const timer = setInterval(read, POLL_MS);
		return () => {
			alive = false;
			clearInterval(timer);
			for (const controller of controllers) controller.abort();
		};
	}, []);

	return badge;
}
