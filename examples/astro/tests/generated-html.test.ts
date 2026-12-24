import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { JSDOM } from "jsdom";
import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { pages } from "../src/lib/pages";
import { publicOrigin } from "../src/lib/site";

function htmlAt(directory: string, path: string): string {
  return readFileSync(resolve(directory, `.${path}index.html`), "utf8");
}

function documentFrom(html: string): Document {
  return new JSDOM(html).window.document;
}

function selectOne(document: Document, selector: string, message?: string): Element {
  const elements = document.querySelectorAll(selector);
  expect(elements, message).toHaveLength(1);
  const [element] = elements;
  if (!element) throw new Error(`Expected one element for ${message ?? selector}`);
  return element;
}

function verifyPage(html: string, page: (typeof pages)[keyof typeof pages], preview: boolean) {
  const document = documentFrom(html);
  const canonical = new URL(page.path, publicOrigin).href;
  const title = selectOne(document, "title");
  expect(title.textContent).toBe(page.title);
  expect(
    Array.from(document.querySelectorAll("h1"), (element) => element.textContent ?? "").join(""),
  ).toBe(page.title);
  const description = document.querySelector("main > p");
  expect(description?.textContent ?? "").toBe(page.description);
  const metadata: Record<string, string> = {
    'meta[name="description"]': page.description,
    'meta[name="robots"]': preview ? "noindex, nofollow" : "index, follow",
    'meta[property="og:title"]': page.title,
    'meta[property="og:description"]': page.description,
    'meta[property="og:url"]': canonical,
    'meta[property="og:type"]': "website",
    'meta[property="og:image:type"]': "image/png",
    'meta[property="og:image:width"]': "1200",
    'meta[property="og:image:height"]': "630",
    'meta[property="og:image:alt"]': "An original geometric landscape in blue and green",
  };
  for (const [selector, value] of Object.entries(metadata)) {
    const element = selectOne(document, selector, selector);
    expect(element.getAttribute("content"), selector).toBe(value);
  }
  const canonicalLink = selectOne(document, 'link[rel="canonical"]');
  expect(canonicalLink.getAttribute("href")).toBe(canonical);
  const imageMeta = selectOne(document, 'meta[property="og:image"]');
  const image = new URL(imageMeta.getAttribute("content")!);
  expect(image.origin).toBe(publicOrigin);
  expect(image.pathname).toMatch(/\.png$/);

  // Only non-executable JSON-LD is permitted: no hydration, handlers or module preloads.
  expect(document.querySelectorAll("script")).toHaveLength(1);
  const script = selectOne(document, 'script[type="application/ld+json"]');
  expect(script.getAttribute("src")).toBeNull();
  const raw = script.innerHTML;
  expect(raw).not.toMatch(/[<>&\u2028\u2029]/);
  expect(JSON.parse(raw)).toEqual({
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${canonical}#webpage`,
    url: canonical,
    name: page.title,
    description: page.description,
  });
  expect(
    document.querySelectorAll("astro-island, link[rel=modulepreload], link[as=script]"),
  ).toHaveLength(0);
  for (const element of document.querySelectorAll("*")) {
    for (const attribute of Array.from(element.attributes)) {
      expect(attribute.name).not.toMatch(/^on/i);
      expect(attribute.value).not.toMatch(/^javascript:/i);
    }
  }

  const img = selectOne(document, "main img");
  expect(img.getAttribute("width")).toBe("1200");
  expect(img.getAttribute("height")).toBe("630");
  expect(img.getAttribute("alt")).toBeTruthy();
  expect(img.getAttribute("sizes")).toBe("(min-width: 50rem) 48rem, calc(100vw - 2rem)");
  const variants = img
    .getAttribute("srcset")!
    .split(",")
    .map((part) => part.trim().split(/\s+/));
  expect(variants.map(([, width]) => width)).toEqual(["360w", "720w", "1200w"]);
  expect(img.getAttribute("loading")).toBe(page.path === "/" ? "eager" : "lazy");
  if (page.path === "/") expect(img.getAttribute("fetchpriority")).toBe("high");
  else expect(img.getAttribute("fetchpriority")).not.toBe("high");
  return { image, variants, source: img.getAttribute("src")! };
}

function filesAt(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesAt(path) : [path];
  });
}

for (const [directory, preview] of [
  ["dist", false],
  ["dist-preview", true],
] as const) {
  describe(directory, () => {
    for (const page of Object.values(pages)) {
      test(`${page.path} has safe, unique metadata and native responsive images`, async () => {
        const { image, variants, source } = verifyPage(htmlAt(directory, page.path), page, preview);
        const png = readFileSync(resolve(directory, `.${image.pathname}`));
        expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
        expect(png.readUInt32BE(16)).toBe(1200);
        expect(png.readUInt32BE(20)).toBe(630);
        for (const url of [source, ...variants.map(([url]) => url!)]) {
          expect(url).toMatch(/^\/_astro\/.*\.webp$/);
          expect(statSync(resolve(directory, `.${url}`)).size).toBeGreaterThan(0);
        }
        for (const [url, descriptor] of variants) {
          const width = Number.parseInt(descriptor!, 10);
          const metadata = await sharp(resolve(directory, `.${url}`)).metadata();
          expect(metadata.format).toBe("webp");
          expect(metadata.width).toBe(width);
          expect(metadata.height).toBe(Math.round((width * 630) / 1200));
        }
      });
    }
    test("exactly two HTML routes and no browser JavaScript artifacts", () => {
      const files = filesAt(directory);
      expect(files.filter((file) => file.endsWith(".html")).sort()).toEqual([
        join(directory, "content/index.html"),
        join(directory, "index.html"),
      ]);
      expect(files.filter((file) => /\.(m?js)$/.test(file))).toEqual([]);
    });
  });
}

test("negative controls reject duplicate metadata, unsafe JSON-LD, image and indexing regressions", () => {
  const html = htmlAt("dist", "/");
  const mutations = [
    html.replace("</head>", "<title>Duplicate</title></head>"),
    html.replace("</head>", '<meta name="description" content="Duplicate"></head>'),
    html.replace("</head>", '<link rel="canonical" href="https://wrong.example"></head>'),
    html.replace("</head>", '<meta property="og:title" content="Duplicate"></head>'),
    html.replace("</head>", '<script>alert("injected")</script></head>'),
    html.replace("index, follow", "noindex, nofollow"),
    html.replace('loading="eager"', 'loading="lazy"'),
    html.replace('width="1200"', 'width="0"'),
  ];
  for (const mutated of mutations) {
    expect(mutated).not.toBe(html);
    expect(() => verifyPage(mutated, pages.home, false)).toThrow();
  }
  const hostile = htmlAt("dist", "/content/");
  const unsafe = hostile.replaceAll("\\u003c", "<");
  expect(unsafe).not.toBe(hostile);
  expect(() => verifyPage(unsafe, pages.content, false)).toThrow();
});
