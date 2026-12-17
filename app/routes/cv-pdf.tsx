import { renderToBuffer } from "@react-pdf/renderer";
import type { LoaderFunctionArgs } from "react-router";

import { CvPdfDocument } from "@/cv/CvPdfDocument";

// The CV is compiled into the build, so its bytes only change on deploy.
// Render once per process and version the validators by build.
const BUILD_VERSION = typeof __CV_BUILD_VERSION__ !== "undefined" ? __CV_BUILD_VERSION__ : "dev";
const ETAG = `"cv-${BUILD_VERSION}"`;
const LAST_MODIFIED = new Date(BUILD_VERSION === "dev" ? Date.now() : Number.parseInt(BUILD_VERSION, 36)).toUTCString();

const HEADERS = {
  "Content-Type": "application/pdf",
  "Content-Disposition": 'inline; filename="Ivan_Koriakovtcev_CV.pdf"',
  // Cacheable, but every use revalidates — a deploy is picked up immediately,
  // and unchanged copies cost a 304 instead of a full download.
  "Cache-Control": "public, max-age=0, must-revalidate",
  ETag: ETAG,
  "Last-Modified": LAST_MODIFIED,
};

let pdfPromise: Promise<Uint8Array> | undefined;

function renderCv() {
  pdfPromise ??= renderToBuffer(<CvPdfDocument />).then(
    (buffer) => new Uint8Array(buffer),
    (error: unknown) => {
      pdfPromise = undefined; // retry on the next request
      throw error;
    },
  );
  return pdfPromise;
}

function isFresh(request: Request) {
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch) {
    return ifNoneMatch.split(",").some((tag) => tag.trim().replace(/^W\//, "") === ETAG || tag.trim() === "*");
  }
  const ifModifiedSince = request.headers.get("If-Modified-Since");
  if (ifModifiedSince) {
    const since = Date.parse(ifModifiedSince);
    return !Number.isNaN(since) && Date.parse(LAST_MODIFIED) <= since;
  }
  return false;
}

export async function loader({ request }: LoaderFunctionArgs) {
  if (isFresh(request)) {
    return new Response(null, { status: 304, headers: HEADERS });
  }

  return new Response((await renderCv()) as unknown as BodyInit, { headers: HEADERS });
}
