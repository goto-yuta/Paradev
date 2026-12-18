import { describe, expect, test } from "bun:test";
import {
	isRailDestinationPinned,
	resolveRailOrder,
	sanitizeRailPins,
	withRailOrder,
	withRailPin,
} from "./railPinsStore";

describe("isRailDestinationPinned", () => {
	test("uses the default until the user overrides it", () => {
		expect(isRailDestinationPinned({}, "workspaces")).toBe(true);
		expect(isRailDestinationPinned({}, "chat")).toBe(false);
	});

	test("an override wins over the default in both directions", () => {
		const overrides = { workspaces: false, chat: true };
		expect(isRailDestinationPinned(overrides, "workspaces")).toBe(false);
		expect(isRailDestinationPinned(overrides, "chat")).toBe(true);
	});
});

describe("withRailPin", () => {
	test("drops the override when the choice matches the default again", () => {
		const unpinned = withRailPin({}, "board", false);
		expect(unpinned).toEqual({ board: false });
		expect(withRailPin(unpinned, "board", true)).toEqual({});
	});
});

describe("withRailOrder", () => {
	test("reorders the visible sections and leaves hidden ones in their slot", () => {
		const order = withRailOrder(
			[],
			["tasks", "workspaces", "pages", "automations", "pullRequests"],
		);
		expect(order).toEqual([
			// Not in the visible list, so each keeps its own slot.
			"mail",
			"tasks",
			"board",
			"chat",
			"workspaces",
			"plugins",
			"pages",
			"automations",
			"pullRequests",
		]);
	});

	test("stores nothing when the order is the default again", () => {
		const moved = withRailOrder([], ["chat", "workspaces"]);
		// The two that were swapped sit in each other's slots; everything
		// between them — the board — stays where it was.
		const order = resolveRailOrder(moved);
		expect([order[1], order[3]]).toEqual(["chat", "workspaces"]);
		expect(withRailOrder(moved, ["workspaces", "chat"])).toEqual([]);
	});
});

describe("sanitizeRailPins", () => {
	test("falls back to the defaults when the saved value has the wrong shape", () => {
		expect(sanitizeRailPins(null)).toEqual({ pinOverrides: {}, order: [] });
		expect(sanitizeRailPins({ pinOverrides: null, order: "tasks" })).toEqual({
			pinOverrides: {},
			order: [],
		});
	});

	test("drops unknown sections, wrong value types and repeated ids", () => {
		const { pinOverrides, order } = sanitizeRailPins({
			pinOverrides: { tasks: false, chat: "yes", removed: true },
			order: ["tasks", "removed", "tasks", 3, "workspaces"],
		});
		expect(pinOverrides).toEqual({ tasks: false });
		expect(order.slice(0, 2)).toEqual(["tasks", "workspaces"]);
		expect(new Set(order).size).toBe(order.length);
	});
});
