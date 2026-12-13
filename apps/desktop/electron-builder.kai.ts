/**
 * Electron Builder Configuration - Kai build
 *
 * The improved fork, packaged under its own name and bundle id so it installs
 * beside a stable Paradev. It never publishes: updates come from rebuilding
 * this checkout, not from upstream releases.
 *
 * @see https://www.electron.build/configuration/configuration
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Configuration } from "electron-builder";
import baseConfig, {
	legacyAppName,
	toInstallerFileName,
} from "./electron-builder";
import pkg from "./package.json";
import { builderProductName } from "./scripts/builder-product-name";
import { localizeMacDisplayName } from "./scripts/localize-display-name";
import { normalizeLinuxFileModes } from "./scripts/normalize-linux-file-modes";

const productName = "Paradev Kai";
const legacyProductName = `${legacyAppName} Kai`;
const displayName = productName;
const kaiMacIconPath = join(pkg.resources, "build/icons/icon-kai.icns");

const config: Configuration = {
	...baseConfig,
	appId: "com.superset.desktop.kai",
	productName: builderProductName({ productName, legacyProductName }),
	afterPack: async (context) => {
		await localizeMacDisplayName(displayName, legacyProductName)(context);
		await normalizeLinuxFileModes(context);
	},

	publish: null,
	generateUpdatesFilesForAllChannels: false,

	dmg: {
		...baseConfig.dmg,
		title: displayName,
		artifactName: `${toInstallerFileName(displayName)}-\${version}-\${arch}.\${ext}`,
	},

	mac: {
		...baseConfig.mac,
		...(existsSync(kaiMacIconPath) ? { icon: kaiMacIconPath } : {}),
		notarize: false,
		artifactName: `Paradev-Kai-\${version}-\${arch}.\${ext}`,
		extendInfo: {
			...baseConfig.mac?.extendInfo,
			CFBundleName: productName,
			CFBundleExecutable: legacyProductName,
			CFBundleDisplayName: legacyProductName,
		},
	},
};

export default config;
