// Template registry. Each entry maps to a visual preset baked into the bundle
// (see template-overrides/themes.css, keyed by `data-theme`). The generator
// picks the best-fit template for a prompt; a hosting platform grows this list
// over time. Adding a template = one entry here + one block in themes.css.

export interface TemplateDef {
	id: string;
	label: string;
	description: string;
	keywords: string[];
}

export const TEMPLATES: TemplateDef[] = [
	{
		id: "bistro",
		label: "Bistro",
		description: "Warm, inviting serif design with centered branding — for cafes, coffee shops, bakeries, and restaurants.",
		keywords: ["cafe", "coffee", "coffee shop", "roaster", "bakery", "restaurant", "bistro", "diner", "eatery", "food", "pastry", "deli", "pizzeria", "brunch"],
	},
	{
		id: "craft",
		label: "Craft",
		description: "Artisan, hand-made character — for breweries, distilleries, makers, roasters, and craft producers.",
		keywords: ["brewery", "taproom", "beer", "distillery", "winery", "maker", "artisan", "craft", "workshop", "ceramics", "woodworking", "chocolate"],
	},
	{
		id: "boutique",
		label: "Boutique",
		description: "Elegant editorial serif with refined spacing — for salons, spas, beauty, fashion boutiques, florists, and weddings.",
		keywords: ["salon", "spa", "beauty", "hair", "nails", "boutique", "fashion", "florist", "wedding", "jewelry", "interior", "luxury", "cosmetics"],
	},
	{
		id: "wellness",
		label: "Wellness",
		description: "Soft, rounded, calming design — for yoga, pilates, wellness, therapy, and health & mindfulness.",
		keywords: ["yoga", "pilates", "wellness", "meditation", "spa", "therapy", "massage", "health", "mindfulness", "nutrition", "wellbeing", "retreat"],
	},
	{
		id: "fit",
		label: "Fit",
		description: "High-energy, bold uppercase design — for gyms, CrossFit, martial arts, sports, and personal training.",
		keywords: ["gym", "fitness", "crossfit", "training", "trainer", "sports", "martial arts", "boxing", "cycling", "athletic", "strength", "bootcamp"],
	},
	{
		id: "studio",
		label: "Studio",
		description: "Bold modern sans with big type — for design agencies, photographers, architects, and creative studios.",
		keywords: ["agency", "studio", "design", "creative", "photography", "photographer", "architect", "branding", "marketing", "portfolio", "film", "video"],
	},
	{
		id: "tech",
		label: "Tech",
		description: "Modern startup look — for SaaS, software, apps, and technology companies.",
		keywords: ["saas", "software", "app", "tech", "startup", "ai", "platform", "developer", "cloud", "data", "api", "automation", "fintech"],
	},
	{
		id: "journal",
		label: "Journal",
		description: "Editorial, text-forward serif — for blogs, writers, newsletters, magazines, and publications.",
		keywords: ["blog", "writer", "newsletter", "magazine", "publication", "journal", "news", "editorial", "author", "essays", "stories", "podcast"],
	},
	{
		id: "hospitality",
		label: "Hospitality",
		description: "Refined, welcoming design — for hotels, bed & breakfasts, venues, and event spaces.",
		keywords: ["hotel", "bed and breakfast", "b&b", "inn", "venue", "events", "hospitality", "resort", "lodge", "rental", "catering", "banquet"],
	},
	{
		id: "classic",
		label: "Classic",
		description: "Clean, professional, versatile — for general businesses, services, consultants, and anything else.",
		keywords: ["business", "service", "consultant", "professional", "local", "shop", "store", "company", "office", "clinic", "law", "finance"],
	},
];

export const DEFAULT_TEMPLATE = "classic";

export function templateById(id: string | undefined | null): TemplateDef {
	return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE)!;
}

// Keyword-score fallback when the AI doesn't return a usable template id.
export function pickTemplateByKeywords(text: string): string {
	const hay = text.toLowerCase();
	let best = DEFAULT_TEMPLATE;
	let bestScore = 0;
	for (const t of TEMPLATES) {
		let score = 0;
		for (const kw of t.keywords) if (hay.includes(kw)) score += kw.includes(" ") ? 2 : 1;
		if (score > bestScore) {
			bestScore = score;
			best = t.id;
		}
	}
	return best;
}

// Compact list for the AI prompt.
export function templateMenu(): string {
	return TEMPLATES.map((t) => `- ${t.id}: ${t.description}`).join("\n");
}
