import { describe, expect, it } from "bun:test";
import { latestAgentLine } from "./latestAgentLine";

describe("latestAgentLine", () => {
	it("takes the last line the agent wrote", () => {
		const text = ["● Reading mailsend.py", "● Which .env should hold it?"].join(
			"\n",
		);
		expect(latestAgentLine(text)).toBe("Which .env should hold it?");
	});

	it("walks past a bare prompt and blank padding", () => {
		const text = [
			"● 7 passed in 1.42s",
			"",
			"goto@land-on-the-board % ",
			"",
		].join("\n");
		expect(latestAgentLine(text)).toBe("7 passed in 1.42s");
	});

	it("walks past spinner and box-drawing filler", () => {
		const text = ["Running tests 14/23", "─────────────", "⣷"].join("\n");
		expect(latestAgentLine(text)).toBe("Running tests 14/23");
	});

	it("clamps a long line", () => {
		expect(latestAgentLine(`● ${"x".repeat(200)}`, 10)).toBe("xxxxxxxxx…");
	});

	it("has nothing to show for an empty transcript", () => {
		expect(latestAgentLine("\n\n  \n")).toBeNull();
	});
});
