// Runs on Cloudflare for the few addresses listed in wrangler.jsonc; everything
// else is served straight from the built files.
//
// Google and Facebook need each episode's own title, description and picture in
// the page as it is sent, so they are written into the site's HTML here.

import { episodeMeta, episodePath, parseEpisodeId, SITE, type EpisodeInfo } from "../src/lib/episode-meta";

type Env = {
  ASSETS: { fetch(input: Request | URL): Promise<Response> };
  API_URL: string;
};

type Episode = EpisodeInfo & {
  thumbnailUrl?: string | null;
  youtubeUrl?: string | null;
  primaryServerUrl?: string | null;
  backupServerUrl?: string | null;
  createdAt?: string;
};

/** null = the episode or list does not exist. Throws when the server can't be asked. */
async function api<T>(env: Env, path: string): Promise<T | null> {
  const response = await fetch(env.API_URL + path, {
    signal: AbortSignal.timeout(4000),
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 120, "404": 10, "500-599": 0 } },
  } as RequestInit);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API answered ${response.status}`);
  return (await response.json()) as T;
}

/** The site's own page, ready to be changed. */
async function shell(url: URL, env: Env, status = 200) {
  const page = await env.ASSETS.fetch(new URL("/", url));
  const headers = new Headers(page.headers);
  headers.delete("etag"); // it named the unchanged file
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  return new Response(page.body, { status: page.ok ? status : page.status, headers });
}

const attribute = (name: string, value: string) => ({
  element(el: Element) {
    el.setAttribute(name, value);
  },
});
const remove = {
  element(el: Element) {
    el.remove();
  },
};

const youtubeId = (episode: Episode) =>
  [episode.youtubeUrl, episode.primaryServerUrl, episode.backupServerUrl]
    .map((s) => /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(s ?? "")?.[1])
    .find(Boolean);

// Facebook and Messenger show a picture on a link's first share only when the
// page states its size. Cloudinary can make a small copy of a known size.
const CARD = { width: 1200, height: 675 };
function cardImage(src: string) {
  const [, base, file] = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(src) ?? [];
  if (!base) return null;
  // padded rather than cropped, so no part of the thumbnail is cut off
  return `${base}c_pad,b_black,w_${CARD.width},h_${CARD.height},q_auto:good,f_jpg/${file}`;
}

function withEpisode(page: Response, episode: Episode) {
  const { title, description } = episodeMeta(episode);
  const url = SITE.url + episodePath(episode.id, episode);
  const thumbnail = episode.thumbnailUrl?.startsWith("https://") ? episode.thumbnailUrl : null;
  const video = youtubeId(episode);

  let rewriter = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(title);
      },
    })
    .on('meta[name="description"]', attribute("content", description))
    .on('link[rel="canonical"]', attribute("href", url))
    .on('meta[property="og:url"]', attribute("content", url))
    .on('meta[property="og:title"]', attribute("content", title))
    .on('meta[property="og:description"]', attribute("content", description))
    .on('meta[name="twitter:title"]', attribute("content", title))
    .on('meta[name="twitter:description"]', attribute("content", description))
    .on("script#faq-data", remove); // the questions belong to the home page

  if (thumbnail) {
    const card = cardImage(thumbnail);
    rewriter = rewriter
      .on('meta[property="og:image"]', attribute("content", card ?? thumbnail))
      .on('meta[name="twitter:image"]', attribute("content", card ?? thumbnail))
      .on('meta[property="og:image:alt"]', attribute("content", title))
      // the sizes in the file describe the site's own picture; a wrong one is worse than none
      .on('meta[property="og:image:width"]', card ? attribute("content", String(CARD.width)) : remove)
      .on('meta[property="og:image:height"]', card ? attribute("content", String(CARD.height)) : remove);
  }

  if (thumbnail && video && episode.createdAt) {
    const data = {
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: title,
      description,
      thumbnailUrl: [thumbnail],
      uploadDate: episode.createdAt,
      embedUrl: `https://www.youtube.com/embed/${video}`,
      url,
    };
    // "<" is escaped so that a title can never close the script tag
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    rewriter = rewriter.on("head", {
      element(el) {
        el.append(`<script type="application/ld+json">${json}</script>`, { html: true });
      },
    });
  }

  return rewriter.transform(page);
}

async function sitemap(url: URL, env: Env) {
  try {
    const episodes = await api<Episode[]>(env, "/api/episodes");
    if (!episodes) throw new Error("no episode list");
    const day = (date?: string) => (date ? `<lastmod>${date.slice(0, 10)}</lastmod>` : "");
    const newest = episodes.map((e) => e.createdAt ?? "").sort().pop();
    const rows = [
      `<url><loc>${SITE.url}/</loc>${day(newest)}</url>`,
      `<url><loc>${SITE.url}/privacy</loc></url>`,
      `<url><loc>${SITE.url}/terms</loc></url>`,
      ...episodes.map((e) => `<url><loc>${SITE.url}${episodePath(e.id, e)}</loc>${day(e.createdAt)}</url>`),
    ];
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`,
      { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" } },
    );
  } catch {
    return env.ASSETS.fetch(new URL("/sitemap.xml", url)); // the short, fixed one
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap.xml") return sitemap(url, env);

    // these pages would otherwise tell Google they are copies of the home page
    if (url.pathname === "/privacy" || url.pathname === "/terms") {
      return new HTMLRewriter()
        .on('link[rel="canonical"]', attribute("href", SITE.url + url.pathname))
        .transform(await shell(url, env));
    }

    const id = parseEpisodeId(url.pathname);
    if (id === null) return env.ASSETS.fetch(request);

    try {
      const episode = await api<Episode>(env, `/api/episodes/${id}`);
      if (!episode) {
        return new HTMLRewriter()
          .on('meta[name="robots"]', attribute("content", "noindex, follow"))
          .transform(await shell(url, env, 404));
      }
      return withEpisode(await shell(url, env), episode);
    } catch {
      return shell(url, env); // the server is unreachable: the plain page still works
    }
  },
};
