import type { Route } from "./+types/sitemap-xml";

import { posts } from "@/lib/blog";
import { INDEX_BLOG_POSTS } from "@/lib/site";

interface SitemapEntry {
  path: string;
  lastmod?: string;
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function loader({ context }: Route.LoaderArgs) {
  const entries: SitemapEntry[] = [
    { path: "/" },
    // Blog posts are noindex for now; flipping INDEX_BLOG_POSTS lists them again.
    ...(INDEX_BLOG_POSTS ? posts.map((post) => ({ path: `/blog/${post.slug}`, lastmod: post.date })) : []),
  ];

  const urls = entries
    .map(({ path, lastmod }) =>
      [
        "  <url>",
        `    <loc>${escapeXml(`${context.siteUrl}${path}`)}</loc>`,
        ...(lastmod ? [`    <lastmod>${escapeXml(lastmod)}</lastmod>`] : []),
        "  </url>",
      ].join("\n"),
    )
    .join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
