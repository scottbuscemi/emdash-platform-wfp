import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { d1, r2, sandbox } from "@emdash-cms/cloudflare";
import { formsPlugin } from "@emdash-cms/plugin-forms";
import webhookNotifier from "@emdash-cms/plugin-webhook-notifier";
import { defineConfig, fontProviders } from "astro/config";
import emdash from "emdash/astro";

const g = (name, cssVariable, weights, fallbacks) => ({
	provider: fontProviders.google(),
	name,
	cssVariable,
	weights,
	fallbacks,
});

export default defineConfig({
	output: "server",
	adapter: cloudflare(),
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	integrations: [
		react(),
		emdash({
			database: d1({ binding: "DB", session: "auto" }),
			storage: r2({ binding: "MEDIA" }),
			plugins: [formsPlugin()],
			sandboxed: [webhookNotifier],
			sandboxRunner: sandbox(),
			marketplace: "https://marketplace.emdashcms.com",
		}),
	],
	// A palette of font families the template registry chooses from at runtime.
	// All @font-face sets are declared (Base.astro renders <Font> for each); the
	// browser only downloads the family the active theme actually uses.
	fonts: [
		g("Inter", "--font-inter", [400, 500, 600, 700], ["sans-serif"]),
		g("DM Sans", "--font-dmsans", [400, 500, 700], ["sans-serif"]),
		g("Poppins", "--font-poppins", [400, 500, 600, 700], ["sans-serif"]),
		g("Space Grotesk", "--font-space", [400, 500, 700], ["sans-serif"]),
		g("Archivo", "--font-archivo", [400, 600, 700], ["sans-serif"]),
		g("Fraunces", "--font-fraunces", [400, 500, 600, 700], ["serif"]),
		g("Playfair Display", "--font-playfair", [400, 600, 700], ["serif"]),
		g("Libre Baskerville", "--font-baskerville", [400, 700], ["serif"]),
		// Defaults used by EmDash chrome.
		g("Inter", "--font-sans", [400, 500, 600, 700], ["sans-serif"]),
		g("JetBrains Mono", "--font-mono", [400, 500], ["monospace"]),
	],
	devToolbar: { enabled: false },
});
