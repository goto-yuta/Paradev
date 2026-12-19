import { createContext, useContext } from "react";

/**
 * Whether what is being drawn stands in a tile on the board.
 *
 * The board shows several workspaces at once and you are not reading all
 * of them, so a terminal that has finished its turn has to say so by
 * itself. On the workspace screen you are looking straight at the thing,
 * and the same mark would be noise — hence a scope rather than a setting:
 * the tile turns it on for everything inside it, and nothing else has to
 * know the board exists.
 */
export const OnBoardContext = createContext(false);

export function useOnBoard(): boolean {
	return useContext(OnBoardContext);
}
