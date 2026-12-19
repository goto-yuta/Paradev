import { describe, expect, test } from "bun:test";
import { nextTurn, type WaitingTurn, waitingTurns } from "./waitingTurns";

const board = ["work-a", null, "work-b"];
const waiting = { "work-a": ["t1", "t2"], "work-b": ["t3"], "work-c": ["t9"] };

describe("waitingTurns", () => {
	test("lists every waiting terminal, tile by tile", () => {
		expect(waitingTurns(board, waiting)).toEqual([
			{ index: 0, workspaceId: "work-a", terminalId: "t1" },
			{ index: 0, workspaceId: "work-a", terminalId: "t2" },
			{ index: 2, workspaceId: "work-b", terminalId: "t3" },
		]);
	});

	test("a workspace that is not on the board is not counted", () => {
		expect(
			waitingTurns(board, waiting).some(
				(turn) => turn.workspaceId === "work-c",
			),
		).toBe(false);
	});

	test("a workspace standing in two tiles is counted once", () => {
		expect(waitingTurns(["work-b", "work-b"], waiting)).toEqual([
			{ index: 0, workspaceId: "work-b", terminalId: "t3" },
		]);
	});

	test("an empty board waits for nothing", () => {
		expect(waitingTurns([null, null], waiting)).toEqual([]);
	});
});

describe("nextTurn", () => {
	const turns = waitingTurns(board, waiting);
	const first = turns[0] as WaitingTurn;

	test("starts at the top", () => {
		expect(nextTurn(turns, null)).toEqual(first);
	});

	test("moves on, and comes round at the end", () => {
		const second = nextTurn(turns, first) as WaitingTurn;
		expect(second.terminalId).toBe("t2");
		const third = nextTurn(turns, second) as WaitingTurn;
		expect(third.terminalId).toBe("t3");
		expect(nextTurn(turns, third)).toEqual(first);
	});

	test("one that has answered since sends you back to the top", () => {
		expect(
			nextTurn(turns, {
				index: 9,
				workspaceId: "work-z",
				terminalId: "gone",
			}),
		).toEqual(first);
	});

	test("nothing waiting, nowhere to go", () => {
		expect(nextTurn([], null)).toBeNull();
	});
});
