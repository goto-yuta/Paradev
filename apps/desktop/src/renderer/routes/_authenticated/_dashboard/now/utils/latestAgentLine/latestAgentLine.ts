const SPINNER_CHARS = "⣾⣽⣻⢿⡿⣟⣯⣷⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏|/-\\";

/** A shell prompt with nothing typed after it, e.g. "goto@ws %" or "$". */
const BARE_PROMPT = /(^|[\s>])[%$#>]\s*$/;

function isNoise(line: string): boolean {
	if (line.length === 0) return true;
	if (BARE_PROMPT.test(line) && line.replace(/[^%$#>]/g, "").length <= 2) {
		return true;
	}
	for (const char of line) {
		if (
			!SPINNER_CHARS.includes(char) &&
			!"─━│┃┌┐└┘├┤┬┴┼╭╮╯╰═║╔╗╚╝▁▂▃▄▅▆▇█░▒▓·•.…·".includes(char) &&
			char !== " "
		) {
			return false;
		}
	}
	return true;
}

/**
 * The last line of a terminal transcript worth showing on a list row. Lines
 * are walked from the end because the interesting one is whatever the agent
 * said last, and a transcript's tail is padding as often as not.
 */
export function latestAgentLine(text: string, maxLength = 160): string | null {
	const lines = text.split("\n");
	for (let index = lines.length - 1; index >= 0; index -= 1) {
		const line = lines[index]?.trim() ?? "";
		if (isNoise(line)) continue;
		const cleaned = line.replace(/^[●⏺✳✶✻✽*]\s*/, "").trim();
		if (cleaned.length === 0) continue;
		return cleaned.length > maxLength
			? `${cleaned.slice(0, maxLength - 1)}…`
			: cleaned;
	}
	return null;
}
