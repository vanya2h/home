import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("/", "routes/layout.tsx", [index("routes/home/index.tsx"), route("blog/:slug", "routes/blog/$slug.tsx")]),
  route("og", "routes/og.tsx"),
  route("robots.txt", "routes/robots-txt.ts"),
  route("sitemap.xml", "routes/sitemap-xml.ts"),
  route("cv.pdf", "routes/cv-pdf.tsx"),
] satisfies RouteConfig;
