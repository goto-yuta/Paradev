import { useContext, useLayoutEffect } from "react";
import { BareContentCardContext } from "../../context";

/**
 * While mounted, the content card around this screen is plain frame with no
 * border. A no-op outside the redesigned shell.
 *
 * `enabled` is for a screen that renders the same view more than once (the
 * side-by-side tiles): the card belongs to the screen, so only one caller
 * claims it.
 */
export function useBareContentCard(enabled = true): void {
	const setIsBare = useContext(BareContentCardContext);
	useLayoutEffect(() => {
		if (!setIsBare || !enabled) return;
		setIsBare(true);
		return () => setIsBare(false);
	}, [setIsBare, enabled]);
}
