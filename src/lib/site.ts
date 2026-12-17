/**
 * Site-wide identity and SEO copy. Edit the homepage title/description here —
 * they feed <title>, meta description, Open Graph/Twitter tags and JSON-LD.
 */
export const SITE = {
  name: "Ivan Koriakovtcev (Vanya2h)",
  title: "Ivan Koriakovtcev (Vanya2h) — Senior TypeScript & Web3 Engineer",
  description:
    "Ivan Koriakovtcev (Vanya2h), senior engineer with 10+ years building DeFi apps, SDKs and APIs on Ethereum. Founding engineer based in Lisbon. Open to work.",
  /** Text on the homepage's 1200x630 social card (rendered by /og). */
  card: {
    title: "Ivan Koriakovtcev (Vanya2h)",
    description: "Senior TypeScript & Web3 Engineer · DeFi, SDKs and APIs on Ethereum · Lisbon",
  },
  locale: "en_US",
  twitterHandle: "@vanya2h4u",
} as const;

export const PERSON = {
  name: "Ivan Koriakovtcev",
  alternateName: "Vanya2h",
  jobTitle: "Senior TypeScript & Web3 Engineer",
  email: "hi@vanya2h.me",
  sameAs: [
    "https://github.com/vanya2h",
    "https://x.com/vanya2h4u",
    "https://telegram.me/kv9991",
    "https://linkedin.com/in/koryakovtsev",
  ],
} as const;

/**
 * Blog posts are kept out of search for now (noindex + excluded from the sitemap).
 * Flip to `true` once posts are ready to be indexed.
 */
export const INDEX_BLOG_POSTS = false;
