import { PERSON, SITE } from "@/lib/site";

function resolveSiteUrl(): string {
  const override = import.meta.env.VITE_SITE_URL;
  if (override) return override.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "https://vanya2h.me";
}

export function siteUrlFromMatches(
  matches: ReadonlyArray<{ id: string; data?: unknown } | undefined>,
): string | undefined {
  const data = matches.find((m) => m?.id === "root")?.data;
  if (data && typeof data === "object" && "siteUrl" in data) {
    const siteUrl = (data as { siteUrl?: unknown }).siteUrl;
    if (typeof siteUrl === "string") return siteUrl;
  }
  return undefined;
}

const BUILD_VERSION = typeof __CV_BUILD_VERSION__ !== "undefined" ? __CV_BUILD_VERSION__ : "dev";

function ogImageUrl({
  siteUrl,
  title,
  description,
  seed,
}: {
  siteUrl: string;
  title: string;
  description: string;
  seed?: string;
}): string {
  const params = new URLSearchParams({ title, description, v: BUILD_VERSION });
  if (seed) params.set("seed", seed);
  return `${siteUrl}/og?${params.toString()}`;
}

interface SeoInput {
  siteUrl?: string;
  title: string;
  description: string;
  /** Pathname (e.g. "/blog/my-post"). Used for og:url and canonical. */
  path?: string;
  /** Explicit image URL; when omitted the generative 1200x630 /og card is used. */
  image?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageAlt?: string;
  /** Text rendered on the /og card (defaults to the page title/description). */
  card?: { title: string; description: string };
  /** Seeds the generative OG gradient (e.g. a post slug) for a stable look. */
  seed?: string;
  type?: "website" | "article";
  /** e.g. "noindex, follow". Omitted = indexable. */
  robots?: string;
}

// The generative /og card is always 1200x630 — the size social networks expect.
const OG_IMAGE = { width: 1200, height: 630 } as const;

export function buildMeta({
  siteUrl = resolveSiteUrl(),
  title,
  description,
  path = "/",
  image,
  imageWidth,
  imageHeight,
  imageAlt,
  card,
  seed,
  type = "website",
  robots,
}: SeoInput) {
  const url = `${siteUrl}${path}`;

  const resolvedImage =
    image ??
    ogImageUrl({
      siteUrl,
      title: card?.title ?? title,
      description: card?.description ?? description,
      seed: seed ?? path,
    });
  const absoluteImage = resolvedImage.startsWith("http") ? resolvedImage : `${siteUrl}${resolvedImage}`;
  const width = imageWidth ?? OG_IMAGE.width;
  const height = imageHeight ?? OG_IMAGE.height;
  const alt = imageAlt ?? title;

  return [
    { title },
    { name: "description", content: description },
    ...(robots ? [{ name: "robots", content: robots }] : []),

    // Open Graph
    { property: "og:type", content: type },
    { property: "og:site_name", content: SITE.name },
    { property: "og:locale", content: SITE.locale },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:image", content: absoluteImage },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:width", content: String(width) },
    { property: "og:image:height", content: String(height) },
    { property: "og:image:alt", content: alt },

    // Twitter
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:site", content: SITE.twitterHandle },
    { name: "twitter:creator", content: SITE.twitterHandle },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: absoluteImage },
    { name: "twitter:image:alt", content: alt },

    { tagName: "link", rel: "canonical", href: url },
  ];
}

/** schema.org `Person` + `WebSite` for the homepage, as a React Router meta descriptor. */
export function buildHomeJsonLd(siteUrl: string = resolveSiteUrl()) {
  const personId = `${siteUrl}/#person`;

  return {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Person",
          "@id": personId,
          name: PERSON.name,
          alternateName: PERSON.alternateName,
          url: `${siteUrl}/`,
          image: ogImageUrl({ siteUrl, ...SITE.card, seed: "/" }),
          jobTitle: PERSON.jobTitle,
          email: `mailto:${PERSON.email}`,
          sameAs: [...PERSON.sameAs],
        },
        {
          "@type": "WebSite",
          "@id": `${siteUrl}/#website`,
          name: SITE.name,
          url: `${siteUrl}/`,
          description: SITE.description,
          inLanguage: "en",
          publisher: { "@id": personId },
        },
      ],
    },
  };
}
