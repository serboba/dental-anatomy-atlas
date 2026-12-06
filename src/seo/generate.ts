// Build-time generator for the static, crawlable pages (one per structure / tooth / landmark, hubs,
// sitemap, robots). Runs inside Vite's build (see vite.config.ts) — plain strings, no React, no DOM.
// The 3D app stays at "/"; every page links into it with `/#s=<id>`.
import { DENTAL_NOTES, LANDMARK_NOTES, TEETH_FACTS, palmerOf, universalOf } from '../atlas/dental';
import { WIKI_DROP_SECTIONS, fixLines, paragraphs, parseDefinition, splitSource } from '../atlas/definition';
import { SITE } from '../atlas/site';
import { resolveGuides, type Guide } from '../atlas/guides';
import { TOUR, TOUR_IMAGES } from '../atlas/tour';
import { NEIGHBOUR_UNRELIABLE, SYSTEMS } from '../atlas/systems';
import type { LandmarkEntry, Manifest, StructureEntry, SystemId } from '../atlas/types';
import { SITE_URL, landmarkBase, pagePath, toothDisplayName } from './slug';

export interface NeighbourData {
  inside: string[];
  touches: string[];
  near: string[];
}
export interface GenerateInput {
  manifest: Manifest;
  neighbours: Record<string, NeighbourData>;
  /** ids that have a picture at /shots/<id>.jpg */
  shots: Set<string>;
  /** ISO date for sitemap lastmod */
  date: string;
  /** "<guide>-<step>" that have a picture at /shots/guides/<guide>-<step>.jpg */
  guideShots: Set<string>;
}

// ---------------------------------------------------------------- page model

interface Page {
  path: string;
  kind: 'structure' | 'tooth' | 'landmark';
  name: string; // display name
  base: string; // key for notes
  system: SystemId | 'landmarks';
  entries: (StructureEntry | LandmarkEntry)[];
  rep: StructureEntry | LandmarkEntry; // entry used for picture, 3D link, neighbours
}

/** Single, midline landmarks (the rest are paired; the model often shows one side only). */
const MIDLINE_LANDMARKS =
  /^(Mandibular symphysis|Symphysis|Gnathion|Pogonion|Menton|Mental protuberance|Anterior nasal spine|Posterior nasal spine|Incisive foramen|Incisive fossa|Nasion|Glabella|External occipital protuberance|Internal occipital protuberance|Pharyngeal tubercle|Tuberculum sellae|Dorsum sellae|Sella turcica|Hypophysial fossa|Clivus|Nasal spine of frontal bone|Crista galli|Foramen magnum|Vomer|Genial tubercles?|Mental spines?|Intermaxillary suture|Median palatine suture)/i;

/** Hub path and wording per system. Intros are general anatomy (not clinical advice). */
const HUBS: Record<SystemId | 'landmarks', { slug: string; title: string; intro: string }> = {
  bones: { slug: 'bones', title: 'Bones of the skull and jaws', intro: 'The skull bones that carry the teeth and the muscles of mastication — mandible, maxilla, palatine, sphenoid, temporal and the rest of the facial skeleton — with the hyoid bone.' },
  teeth: { slug: 'teeth', title: 'Permanent teeth', intro: 'All 32 permanent teeth with FDI numbers, root and cusp counts and eruption ages (third molars shown as approximate models).' },
  nerves: { slug: 'nerves', title: 'Nerves of the head and neck for dentistry', intro: 'The trigeminal nerve and its maxillary (V2) and mandibular (V3) branches that supply the teeth, the nerves blocked in dental local anaesthesia, the facial nerve and its branches, and the lower cranial nerves.' },
  muscles: { slug: 'muscles', title: 'Muscles of the head and neck', intro: 'Muscles of mastication (masseter, temporalis, medial and lateral pterygoid), muscles of facial expression, the floor of the mouth, the tongue and the neck.' },
  attachments: { slug: 'attachments', title: 'Muscle attachments', intro: '' },
  vessels: { slug: 'vessels', title: 'Arteries and veins of the head and neck', intro: 'The maxillary artery and its alveolar and palatine branches, the facial artery and vein, the carotid and jugular vessels, and the veins that matter for local anaesthesia and oral surgery.' },
  lymph: { slug: 'lymph-nodes', title: 'Lymph nodes of the head and neck', intro: 'Submental, submandibular and deep cervical lymph nodes — the drainage routes examined in every dental extra-oral examination.' },
  joints: { slug: 'tmj', title: 'Temporomandibular joint (TMJ) and ligaments', intro: 'The TMJ capsule, articular disc and the ligaments that guide and limit mandibular movement.' },
  soft: { slug: 'glands-and-soft-tissue', title: 'Salivary glands and soft tissues', intro: 'Parotid, submandibular and sublingual glands and their ducts, the tongue, gingiva and palate.' },
  regions: { slug: 'regions', title: 'Regions of the face and triangles of the neck', intro: 'Facial regions and neck triangles — the surface map used to describe swellings and the spread of dental infections.' },
  landmarks: { slug: 'landmarks', title: 'Bony landmarks for dentistry', intro: 'Foramina, processes and ridges used for local anaesthesia, surgery and radiographs — mandibular and mental foramina, lingula, coronoid process, retromolar triangle, greater palatine and incisive foramina and more.' },
};

const SYSTEM_LABEL = Object.fromEntries(SYSTEMS.map((s) => [s.id, s.label])) as Record<SystemId, string>;
const sideRank = (e: { name: string }) => (/\(left\)$/.test(e.name) ? 0 : /\(right\)$/.test(e.name) ? 2 : 1);

function buildPages(m: Manifest): Page[] {
  const pages = new Map<string, Page>();
  for (const s of m.structures) {
    const path = pagePath(s);
    if (!path) continue;
    let p = pages.get(path);
    if (!p) {
      p = { path, kind: s.system === 'teeth' ? 'tooth' : 'structure', name: s.system === 'teeth' ? toothDisplayName(s.base) : s.base.replace(/[.\s]+$/, ''), base: s.base, system: s.system, entries: [], rep: s };
      pages.set(path, p);
    }
    p.entries.push(s);
  }
  for (const l of m.landmarks.filter((x) => !x.hidden)) {
    const path = pagePath(l, true)!;
    let p = pages.get(path);
    if (!p) {
      p = { path, kind: 'landmark', name: landmarkBase(l.name), base: landmarkBase(l.name), system: 'landmarks', entries: [], rep: l };
      pages.set(path, p);
    }
    p.entries.push(l);
  }
  for (const p of pages.values()) {
    p.entries.sort((a, b) => sideRank(a) - sideRank(b));
    p.rep = p.entries[0];
  }
  return [...pages.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- helpers

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const titleCase = (s: string) => s.replace(/\b([a-z])([a-z]*)/g, (w, a: string, b: string) => (/^(of|and|the|to|in|for|with|from|on)$/.test(w) ? w : a.toUpperCase() + b));
function clip(s: string, n: number) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20)).replace(/[,;:.\s]+$/, '') + '…';
}

/** Whole sentences up to n characters (never cut mid-sentence; falls back to a word cut). */
function sentences(s: string, n: number) {
  // whole sentences, or clauses ending in ";" (turned into a full stop)
  const parts = (s.match(/[^.!?;]+[.!?;]+(\s|$)/g) ?? [s]).map((x) => x.replace(/;(\s|$)/, '.$1'));
  let out = '';
  for (const p of parts) {
    if ((out + p).trim().length > n) break;
    out += p;
  }
  return out.trim() || clip(s, n);
}

const PLURAL: Record<string, string> = { 'Bony landmark': 'bony landmarks', 'TMJ & ligaments': 'TMJ structures', 'Glands & soft tissue': 'glands & soft tissues', 'Regions & triangles': 'regions & triangles', 'Lymph nodes': 'lymph nodes' };


const universal = universalOf;
const palmer = palmerOf;
const QUADRANT: Record<number, string> = { 1: 'upper right', 2: 'upper left', 3: 'lower left', 4: 'lower right' };

function noteFor(p: Page) {
  if (p.kind === 'landmark') return LANDMARK_NOTES[p.base];
  return DENTAL_NOTES[p.base];
}

// ---------------------------------------------------------------- layout

interface LayoutOpts {
  path: string;
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  crumbs: { name: string; path: string }[];
  body: string;
  jsonld?: object[];
  type?: 'article' | 'website';
  /** thin pages: noindex,follow (kept for visitors, left out of the sitemap) */
  noindex?: boolean;
  /** 404 page: no canonical / og:url / JSON-LD */
  bare?: boolean;
  /** where "Open 3D atlas" goes (this structure / guide in 3D) */
  appLink?: string;
}

function layout(o: LayoutOpts) {
  const url = SITE_URL + o.path;
  const img = SITE_URL + (o.image ?? '/og-image.jpg');
  const crumbsLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: o.crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE_URL + c.path })),
  };
  const ld = [crumbsLd, ...(o.jsonld ?? [])];
  const crumbs = o.crumbs
    .map((c, i) => (i === o.crumbs.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="${c.path}">${esc(c.name)}</a>`))
    .join('<span class="sep" aria-hidden="true">›</span>');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
${o.noindex || o.bare ? '<meta name="robots" content="noindex,follow">\n' : ''}${o.bare ? '' : `<link rel="canonical" href="${url}">\n`}
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#1f6f8b">
<meta property="og:type" content="${o.type ?? 'article'}">
<meta property="og:site_name" content="Odont">
<meta property="og:title" content="${esc(o.title.replace(/ \| Odont$/, ''))}">
<meta property="og:description" content="${esc(o.description)}">
${o.bare ? '' : `<meta property="og:url" content="${url}">\n`}<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
${o.imageAlt ? `<meta property="og:image:alt" content="${esc(o.imageAlt)}">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static.css">
${o.bare ? '' : `<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>`}
</head>
<body>
<header class="top">
  <a class="brand" href="/"><span class="logo" aria-hidden="true"></span><span><strong>Odont</strong><small>3D dental anatomy atlas</small></span></a>
  <nav aria-label="Main"><a href="/guides/">Guides</a><a href="/anatomy/">Anatomy</a><a href="/teeth/">Teeth</a><a class="btn" href="${o.appLink ?? '/'}">Open 3D atlas</a></nav>
</header>
<main>
<nav class="crumbs" aria-label="Breadcrumb">${crumbs}</nav>
${o.body}
</main>
<footer class="foot">
  <p><strong>Odont</strong> is a free, non-profit 3D atlas of the head and jaws for dental students. No ads, no tracking, no sign-up.</p>
  <p>Educational use only — not medical advice. 3D models: <a href="https://github.com/Z-Anatomy/Models-of-human-anatomy" rel="noopener">Z-Anatomy</a> (CC BY-SA 4.0), based on <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" rel="noopener">BodyParts3D</a> © DBCLS (CC BY 4.0). Anatomy text adapted from Wikipedia (CC BY-SA 4.0). Pictures on this site: CC BY-SA 4.0.</p>
  <nav aria-label="Site"><a href="/how-to-use/">How to use</a><a href="/guides/">Visual guides</a><a href="/anatomy/">All structures</a><a href="/teeth/">Teeth &amp; numbering</a><a href="/anatomy/nerves/">Nerves</a><a href="/anatomy/muscles/">Muscles</a><a href="/anatomy/landmarks/">Landmarks</a><a href="/#about">About &amp; licences</a></nav>
</footer>
</body>
</html>
`;
}

const linkList = (pages: Page[]) =>
  `<ul class="links">${pages.map((p) => `<li><a href="${p.path}">${esc(p.name)}</a></li>`).join('')}</ul>`;

// ---------------------------------------------------------------- structure / tooth / landmark page

interface Ctx {
  pages: Page[];
  byId: Map<string, Page>;
  input: GenerateInput;
  /** pages whose imported text is identical to another page's → that page */
  dupText: Map<string, Page>;
  guides: Guide[];
}

function renderPage(p: Page, ctx: Ctx) {
  const { input } = ctx;
  const rep = p.rep;
  const isLm = p.kind === 'landmark';
  const s = isLm ? null : (rep as StructureEntry);
  const lm = isLm ? (rep as LandmarkEntry) : null;
  const { text, url: wikiUrl } = splitSource(rep.definition ?? '');
  const parsed = parseDefinition(text);
  // Tooth pages: the imported texts are about tooth classes in mammals (and partly wrong) — we use our own.
  const useWiki = p.kind !== 'tooth' && !ctx.dupText.has(p.path);
  const summary = useWiki ? fixLines(p.base, parsed.summary) : [];
  const sections = useWiki && !WIKI_DROP_SECTIONS.has(p.base) ? parsed.sections.map((sec) => ({ ...sec, blocks: sec.blocks.map((b) => (b.kind === 'p' ? { ...b, lines: fixLines(p.base, b.lines) } : b)) })) : [];
  const lead = paragraphs(summary.filter((l) => !/mammal|vertebrate|animals|species/i.test(l)), 3);
  const note = noteFor(p);
  const hub = HUBS[p.system];
  const sysLabel = p.system === 'landmarks' ? 'Bony landmark' : SYSTEM_LABEL[p.system];
  const hasShot = input.shots.has(rep.id);
  const image = hasShot ? `/shots/${rep.id}.jpg` : undefined;
  // Landmarks often exist on one side only in the model although the structure is paired.
  const sides =
    p.entries.length > 1 ? 'Paired (left and right)' : s?.side ? `${cap(s.side)} side` : lm ? (MIDLINE_LANDMARKS.test(lm.name) ? 'Midline' : 'Paired (one side shown)') : 'Single';
  const deep = `/#s=${encodeURIComponent(rep.id)}`;

  // Tooth facts
  const fdis = p.entries.map((e) => (e as StructureEntry).fdi).filter((x): x is number => !!x).sort();
  const facts = s && p.kind === 'tooth' ? TEETH_FACTS[s.base.toLowerCase().replace(' tooth', '')] : undefined;
  const upper = /^upper/i.test(p.name);
  const jawWord = upper ? 'Maxillary' : 'Mandibular';
  const altName = p.kind === 'tooth' ? `${jawWord} ${p.name.replace(/^(upper|lower) /i, '')}` : '';

  // Neighbours (measured on the model), mapped to pages, without self and attachment areas.
  const nb = input.neighbours[rep.id];
  const group = (ids: string[] | undefined, seen: Set<string>) => {
    const out: Page[] = [];
    for (const id of ids ?? []) {
      const q = ctx.byId.get(id);
      if (!q || q === p || seen.has(q.path) || NEIGHBOUR_UNRELIABLE.has(q.base)) continue;
      if (p.kind === 'tooth' && !['teeth', 'bones', 'nerves', 'soft', 'landmarks'].includes(q.system)) continue;
      seen.add(q.path);
      out.push(q);
    }
    return out;
  };
  const seen = new Set<string>();
  const nInside = group(nb?.inside, seen);
  const nTouch = group(nb?.touches, seen);
  const nNear = group(nb?.near, seen);

  // ---- title & description (titles ≲ 65 chars; "Dental Relevance" only when the page has a dental note)
  const tName = titleCase(p.name).replace(/\s*—\s*/g, ' – ');
  const dental = !!(note || facts);
  let title: string;
  let description: string;
  const fill = ' Rotate, isolate and study it — free, no sign-up, works on phones.';
  // prefix + as many whole sentences of our note (or the lead) as fit in ~155 characters
  const withText = (prefix: string, text: string) => {
    const room = 155 - prefix.length - 1;
    let body = room > 30 ? sentences(text, room) : '';
    if (body.endsWith('…')) body = '';
    const d = `${prefix} ${body}`.trim();
    return d.length < 90 && d.length + fill.length <= 158 ? d + fill : d;
  };
  if (p.kind === 'tooth') {
    title = `${p.name} (FDI ${fdis.join(', ')}) – 3D Tooth Anatomy | Odont`;
    description = withText(`${p.name} in free 3D: FDI ${fdis.join(' & ')} = Universal ${fdis.map((f) => '#' + universal(f)).join(' & ')}.`, facts ? `${facts.roots}. Erupts at ${facts.eruption}.` : '');
  } else if (isLm) {
    title = `${tName} – ${dental ? 'Location & Dental Relevance' : 'Location in 3D'} | Odont`;
    description = withText(`Where is the ${p.name.toLowerCase()}? See it on a free 3D skull.`, note ?? lead[0] ?? '');
  } else {
    title = `${tName} – 3D Anatomy${dental ? ' & Dental Relevance' : ''} | Odont`;
    description = withText(`${p.name} in free 3D for dental students.`, note ?? lead[0] ?? '');
  }
  for (const [a, b] of [[' – Location & Dental Relevance', ' – Location in 3D'], [' & Dental Relevance', ''], [' – 3D Tooth Anatomy', ' – 3D'], [' – Location in 3D', ''], [' – 3D Anatomy', '']]) {
    if (title.length > 66) title = title.replace(a, b);
  }

  // ---- body
  const chips = [
    `<a class="chip" href="${p.kind === 'tooth' ? '/teeth/' : `/anatomy/${hub.slug}/`}">${esc(sysLabel)}</a>`,
    ...(fdis.length ? [`<span class="chip quiet">FDI ${fdis.join(' · ')}</span>`] : []),
    `<span class="chip quiet">${sides}</span>`,
    ...(s?.note === 'schematic' ? ['<span class="chip warn" title="Drawn along its typical course; not taken from scan data">Schematic path</span>'] : []),
    ...(s?.note === 'misplaced' ? ['<span class="chip warn" title="The source data places this structure away from its textbook position">Position not reliable</span>'] : []),
    ...(s?.note === 'added' ? ['<span class="chip warn" title="Not in the source data: approximated from the neighbouring tooth">Approximate model</span>'] : []),
    ...(lm?.computed ? ['<span class="chip warn" title="Position computed from the 3D model">Computed position</span>'] : []),
    ...(lm?.approx ? ['<span class="chip warn" title="Source data placed this point off the bone; moved to the nearest bone surface">Approximate position</span>'] : []),
  ].join('');

  const figure = hasShot
    ? `<figure class="shot"><a href="${deep}" aria-label="Open ${esc(p.name)} in the interactive 3D atlas"><img src="${image}" width="1200" height="630" alt="${esc(`${p.name} highlighted on a 3D model of the skull and jaws`)}" fetchpriority="high"></a>
<figcaption>${esc(p.name)} on the 3D model. <a href="${deep}">Rotate, zoom and isolate it in 3D →</a></figcaption></figure>`
    : '';

  const toothTable =
    p.kind === 'tooth'
      ? `<section><h2>${esc(p.name)} at a glance</h2>
<table class="facts"><tbody>
${p.entries
  .map((e) => {
    const f = (e as StructureEntry).fdi!;
    return `<tr><th scope="row">${cap(QUADRANT[Math.floor(f / 10)])}</th><td><span class="nw">FDI <strong>${f}</strong></span> · <span class="nw">Universal <strong>#${universal(f)}</strong></span> · <span class="nw">Palmer <strong>${palmer(f)}</strong></span></td></tr>`;
  })
  .join('\n')}
${facts ? `<tr><th scope="row">Roots</th><td>${esc(facts.roots)}</td></tr>
<tr><th scope="row">Crown</th><td>${esc(facts.cusps)}</td></tr>
<tr><th scope="row">Eruption</th><td>${esc(facts.eruption)} (typical; varies)</td></tr>
<tr><th scope="row">Clinical note</th><td>${esc(facts.note)}</td></tr>` : ''}
</tbody></table>
<p class="small">Numbering converted from FDI. <a href="/teeth/">Full tooth numbering chart (FDI, Universal, Palmer) →</a></p></section>`
      : '';

  const toothLead =
    p.kind === 'tooth'
      ? `<section class="lead"><p>The ${esc(p.name.toLowerCase())} (${esc(altName.toLowerCase())}) is numbered ${fdis.map((f) => `${f} (${[2, 3].includes(Math.floor(f / 10)) ? 'left' : 'right'})`).join(' and ')} in FDI notation — ${fdis.map((f) => `#${universal(f)}`).join(' and ')} in the Universal system.${facts ? ` Roots: ${esc(facts.roots.charAt(0).toLowerCase() + facts.roots.slice(1))}. Crown: ${esc(facts.cusps.charAt(0).toLowerCase() + facts.cusps.slice(1))}. It usually erupts at ${esc(facts.eruption)}.` : ''} On the 3D model you can turn it, see it inside the jaw bone and find the nerves and teeth next to it.</p></section>`
      : '';

  const noteBlock = note
    ? `<section class="note"><h2>Why the ${esc(p.kind === 'tooth' ? p.name.toLowerCase() : p.name.replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase()))} matters in dentistry</h2><p>${esc(note)}</p><p class="small">Written for Odont from standard dental anatomy texts and under review by a dental student; typical values vary between people. Not clinical advice.</p></section>`
    : '';

  const nbBlock =
    nInside.length + nTouch.length + nNear.length
      ? `<section><h2>Neighbouring structures</h2>
<p class="small">Measured on the 3D model (one averaged adult anatomy) — a guide to relations, not exact distances.</p>
<dl class="nb">
${nInside.length ? `<dt>Runs inside</dt><dd>${linkList(nInside)}</dd>` : ''}
${nTouch.length ? `<dt>Touches</dt><dd>${linkList(nTouch.slice(0, 14))}</dd>` : ''}
${nNear.length ? `<dt>Close by (within 4 mm)</dt><dd>${linkList(nNear.slice(0, 12))}</dd>` : ''}
</dl></section>`
      : '';

  const secBlock = sections.length
    ? `<section><h2>Anatomy in detail</h2>
${sections
  .slice(0, 5)
  .map(
    (sec) => `<details><summary>${esc(sec.title)}</summary>${sec.blocks
      .map((b) => (b.kind === 'h' ? `<h3>${esc(b.text)}</h3>` : paragraphs(b.lines, 4).map((t) => `<p>${esc(t)}</p>`).join('')))
      .join('')}</details>`,
  )
  .join('\n')}
</section>`
    : '';

  const inGuides = ctx.guides
    .map((g) => ({ g, n: g.steps.findIndex((st) => p.entries.some((e) => st.colorOf[e.id] || st.landmarkColor[e.id])) }))
    .filter((x) => x.n >= 0);
  const guideBlock = inGuides.length
    ? `<section><h2>See it in a visual guide</h2><ul class="links">${inGuides.map(({ g, n }) => `<li><a href="/guides/${g.id}/#step-${n + 1}">${esc(g.title)}</a></li>`).join('')}</ul></section>`
    : '';
  const related = ctx.pages.filter((q) => q.system === p.system && q !== p);
  // Nearby in alphabetical order keeps links stable and spreads link equity across the hub.
  const i = related.findIndex((q) => q.name.localeCompare(p.name) > 0);
  const start = Math.max(0, Math.min(related.length - 10, (i < 0 ? related.length : i) - 5));
  const relBlock = related.length
    ? `<section><h2>More ${esc(PLURAL[sysLabel] ?? sysLabel.toLowerCase())}</h2>${linkList(related.slice(start, start + 10))}<p><a href="${p.kind === 'tooth' ? '/teeth/' : `/anatomy/${hub.slug}/`}">All ${esc(PLURAL[sysLabel] ?? sysLabel.toLowerCase())} →</a></p></section>`
    : '';

  const body = `<article>
<header class="page-head">
<div class="chips">${chips}</div>
<h1>${esc(p.name)}</h1>
${altName ? `<p class="alt">${esc(altName)} · tooth ${fdis.join(' / ')}</p>` : ''}
</header>
${figure}
<div class="cta"><a class="btn big" href="${deep}">Explore in 3D</a><span>Free · works on phones · no sign-up</span></div>
${toothLead}
${toothTable}
${noteBlock}
${lead.length ? `<section class="lead">${lead.map((t) => `<p>${esc(t)}</p>`).join('')}${wikiUrl ? `<p class="small">Text adapted from <a href="${esc(wikiUrl)}" rel="noopener">Wikipedia</a> (CC BY-SA 4.0).</p>` : ''}</section>` : ''}
${ctx.dupText.has(p.path) ? `<section class="lead"><p class="small">For the general description see <a href="${ctx.dupText.get(p.path)!.path}">${esc(ctx.dupText.get(p.path)!.name)}</a>.</p></section>` : ''}
${guideBlock}
${nbBlock}
${secBlock}
${relBlock}
</article>`;

  const about: Record<string, unknown> = {
    '@type': p.system === 'bones' ? 'Bone' : p.system === 'nerves' ? 'Nerve' : p.system === 'muscles' ? 'Muscle' : p.system === 'vessels' ? (/vein|plexus/i.test(p.name) ? 'Vein' : 'Artery') : 'AnatomicalStructure',
    name: p.name,
  };
  // sameAs only when the Wikipedia article is about exactly this structure (not e.g. "Molar (tooth)")
  if (wikiUrl && useWiki) {
    const art = decodeURIComponent(wikiUrl.split('/wiki/')[1] ?? '').replace(/_/g, ' ').replace(/ \(.*\)$/, '').toLowerCase();
    if (art === p.name.toLowerCase().replace(/ \((left|right)\)$/, '')) about.sameAs = wikiUrl;
  }
  const jsonld: object[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'MedicalWebPage',
      name: p.name,
      url: SITE_URL + p.path,
      description,
      inLanguage: 'en',
      isAccessibleForFree: true,
      audience: { '@type': 'EducationalAudience', educationalRole: 'student', audienceType: 'Dental students' },
      about,
      isPartOf: { '@type': 'WebSite', name: 'Odont', url: SITE_URL + '/' },
      license: 'https://creativecommons.org/licenses/by-sa/4.0/',
      ...(hasShot
        ? {
            primaryImageOfPage: {
              '@type': 'ImageObject',
              contentUrl: SITE_URL + image,
              width: 1200,
              height: 630,
              caption: `${p.name} highlighted on a 3D model of the skull and jaws`,
              license: 'https://creativecommons.org/licenses/by-sa/4.0/',
              acquireLicensePage: SITE_URL + '/#about',
              creditText: 'Odont (odont.app), 3D data Z-Anatomy / BodyParts3D',
              creator: { '@type': 'Organization', name: 'Odont' },
              copyrightNotice: 'CC BY-SA 4.0',
            },
          }
        : {}),
    },
  ];

  const crumbs = [
    { name: 'Odont', path: '/' },
    p.kind === 'tooth' ? { name: 'Teeth', path: '/teeth/' } : { name: 'Anatomy', path: '/anatomy/' },
    ...(p.kind === 'tooth' ? [] : [{ name: HUBS[p.system].title.split(' of ')[0].replace(/ for dentistry$/, ''), path: `/anatomy/${hub.slug}/` }]),
    { name: p.name, path: p.path },
  ];
  // Thin pages (almost no prose of their own) stay for visitors but are not offered to search engines.
  const words = [...lead, note ?? '', toothLead, toothTable].join(' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const indexable = words >= 40;
  return { indexable, html: layout({ path: p.path, title, description, image, imageAlt: `${p.name} on a 3D skull model`, crumbs, body, jsonld, noindex: !indexable, appLink: deep }) };
}

// ---------------------------------------------------------------- hubs

function hubPage(sys: SystemId | 'landmarks', pages: Page[]) {
  const h = HUBS[sys];
  const list = pages.filter((p) => p.system === sys);
  const path = `/anatomy/${h.slug}/`;
  const withNotes = list.filter((p) => noteFor(p));
  const body = `<header class="page-head"><h1>${esc(h.title)}</h1><p class="alt">${list.length} structures in interactive 3D</p></header>
<section class="lead"><p>${esc(h.intro)}</p></section>
<div class="cta"><a class="btn big" href="/">Open the 3D atlas</a><span>Switch systems on and off, isolate and X-ray</span></div>
${withNotes.length ? `<section><h2>Most relevant for dentistry</h2>${linkList(withNotes)}</section>` : ''}
<section><h2>All ${esc(h.title.toLowerCase().replace(/ for dentistry$/, ''))} A–Z</h2>${linkList(list)}</section>`;
  return {
    path,
    html: layout({
      path,
      title: `${h.title.length > 45 ? h.title.replace(/ of the head and neck| for dentistry| and triangles of the neck/i, '') : h.title} – 3D Atlas | Odont`,
      description: sentences(`${h.title} in free interactive 3D for dental students. ${h.intro}`, 158),
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'Anatomy', path: '/anatomy/' }, { name: h.title, path }],
      body,
      type: 'website',
      jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: h.title, url: SITE_URL + path, isPartOf: { '@type': 'WebSite', name: 'Odont', url: SITE_URL + '/' } }],
    }),
  };
}

function anatomyIndex(pages: Page[]) {
  const path = '/anatomy/';
  const systems = (Object.keys(HUBS) as (SystemId | 'landmarks')[]).filter((k) => k !== 'attachments');
  const letters = new Map<string, Page[]>();
  for (const p of pages) {
    const L = p.name[0].toUpperCase();
    letters.set(L, [...(letters.get(L) ?? []), p]);
  }
  const body = `<header class="page-head"><h1>Head and jaw anatomy for dental students</h1><p class="alt">${pages.length} structures, teeth and landmarks — each with a 3D view</p></header>
<section class="lead"><p>Every structure in the Odont 3D atlas has its own page: what it is, why it matters in dentistry, what it touches on the 3D model, and a link that opens it in interactive 3D.</p></section>
<section><h2>By system</h2><ul class="cards">${systems
    .map((k) => {
      const h = HUBS[k];
      const n = pages.filter((p) => p.system === k).length;
      return `<li><a href="${k === 'teeth' ? '/teeth/' : `/anatomy/${h.slug}/`}"><strong>${esc(h.title)}</strong><span>${n} in 3D</span></a></li>`;
    })
    .join('')}</ul></section>
<section><h2>A–Z</h2><p class="az">${[...letters.keys()].map((L) => `<a href="#${L}">${L}</a>`).join('')}</p>
${[...letters.entries()].map(([L, ps]) => `<h3 id="${L}">${L}</h3>${linkList(ps)}`).join('\n')}</section>`;
  return {
    path,
    html: layout({
      path,
      title: 'Head & Jaw Anatomy A–Z – Free 3D Atlas | Odont',
      description: `All ${pages.length} structures of the head and jaws in free 3D: teeth, nerves for dental anaesthesia, muscles of mastication, vessels, TMJ and landmarks.`,
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'Anatomy', path }],
      body,
      type: 'website',
    }),
  };
}

function teethHub(pages: Page[]) {
  const path = '/teeth/';
  const teeth = pages.filter((p) => p.kind === 'tooth');
  const byFdi = new Map<number, Page>();
  for (const p of teeth) for (const e of p.entries) if ((e as StructureEntry).fdi) byFdi.set((e as StructureEntry).fdi!, p);
  const cell = (f: number) => {
    const p = byFdi.get(f);
    const inner = `<strong>${f}</strong><span>#${universal(f)}</span><span>${palmer(f)}</span>`;
    return p ? `<td><a href="${p.path}" title="${esc(p.name)}">${inner}</a></td>` : `<td class="missing" title="Third molar — not in the 3D model">${inner}</td>`;
  };
  const row = (q: number, reverse: boolean) => {
    const ns = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => q * 10 + n);
    return (reverse ? ns.reverse() : ns).map(cell).join('');
  };
  const order = ['central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar', 'third molar'];
  const sortT = (a: Page, b: Page) => order.findIndex((o) => a.name.toLowerCase().includes(o)) - order.findIndex((o) => b.name.toLowerCase().includes(o));
  const eruptionRows = (jaw: 'Upper' | 'Lower') =>
    teeth
      .filter((p) => p.name.startsWith(jaw))
      .sort(sortT)
      .map((p) => {
        const f = TEETH_FACTS[p.base.toLowerCase().replace(' tooth', '')];
        const fd = p.entries.map((e) => (e as StructureEntry).fdi).sort();
        return `<tr><th scope="row"><a href="${p.path}">${esc(p.name)}</a></th><td>${fd.join(', ')}</td><td>${f ? esc(f.eruption) : '—'}</td><td>${f ? esc(f.roots) : '—'}</td></tr>`;
      })
      .join('\n');
  const body = `<header class="page-head"><h1>Tooth numbering chart and permanent teeth</h1><p class="alt">FDI (ISO 3950), Universal and Palmer notation — with every tooth in 3D</p></header>
<section class="lead"><p>The <strong>FDI system</strong> gives each tooth two digits: the first is the quadrant (1 upper right, 2 upper left, 3 lower left, 4 lower right — seen from the patient's point of view), the second the position from the midline (1 central incisor to 8 third molar). So <strong>36</strong> is the lower left first molar. The <strong>Universal</strong> system (used in the USA) numbers teeth 1–32 starting at the upper right third molar. <strong>Palmer</strong> notation draws the quadrant as a corner bracket around the tooth number.</p></section>
<section><h2>Permanent teeth chart: FDI · Universal · Palmer</h2>
<p class="small">Chart as if facing the patient: the patient's right is on your left. Tap a tooth to open its page. Third molars (8s) are approximate models — they are missing from the free scan data.</p>
<div class="chart-wrap">
<table class="chart"><caption>Patient’s right</caption><tbody>
<tr><th scope="row">Upper</th>${row(1, true)}</tr>
<tr><th scope="row">Lower</th>${row(4, true)}</tr>
</tbody></table>
<table class="chart"><caption>Patient’s left</caption><tbody>
<tr><th scope="row">Upper</th>${row(2, false)}</tr>
<tr><th scope="row">Lower</th>${row(3, false)}</tr>
</tbody></table>
</div>
<p class="small">Each tooth: <strong>FDI</strong> number, Universal number (#) and Palmer notation.</p></section>
<section><h2>Permanent tooth eruption ages and roots</h2>
<p class="small">Typical ages; eruption varies by several years between people. Under review — not clinical advice.</p>
<div class="table-wrap"><table class="facts wide"><thead><tr><th>Upper tooth</th><th>FDI</th><th>Erupts</th><th>Roots</th></tr></thead><tbody>
${eruptionRows('Upper')}
</tbody></table></div>
<div class="table-wrap"><table class="facts wide"><thead><tr><th>Lower tooth</th><th>FDI</th><th>Erupts</th><th>Roots</th></tr></thead><tbody>
${eruptionRows('Lower')}
</tbody></table></div></section>
<div class="cta"><a class="btn big" href="/">See the teeth in 3D</a><span>Search a tooth by its FDI number, e.g. “36”</span></div>`;
  return {
    path,
    html: layout({
      path,
      title: 'Tooth Numbering Chart: FDI, Universal & Palmer | Odont',
      description: 'Free tooth numbering chart: FDI, Universal and Palmer notation, eruption ages and roots of the permanent teeth (third molars approximate), in 3D.',
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'Teeth', path }],
      body,
      type: 'website',
    }),
  };
}

// ---------------------------------------------------------------- visual guides (picture books)

const guideShot = (g: Guide, n: number) => `/shots/guides/${g.id}-${n}.jpg`;

function guidePage(g: Guide, input: GenerateInput, byId: Map<string, Page>) {
  const path = `/guides/${g.id}/`;
  const steps = g.steps
    .map((st, i) => {
      const n = i + 1;
      const legend = st.groups
        .map((gr) => {
          // link a colour key entry to the structure's page when it is a single structure
          const pages = [...new Set(gr.ids.map((id) => byId.get(id)).filter((q): q is Page => !!q && q.kind !== 'tooth'))];
          const label = esc(gr.label);
          const inner = `<span class="key-dot" style="background:${gr.color}"></span>${label}`;
          return `<li>${pages.length === 1 ? `<a href="${pages[0].path}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
        })
        .join('');
      const img = input.guideShots.has(`${g.id}-${n}`)
        ? `<a href="/#g=${g.id}/${n}" aria-label="Open step ${n} in 3D"><img src="${guideShot(g, n)}" width="1200" height="630" alt="${esc(`${st.title}: ${st.groups.map((gr) => gr.label).join(', ')} highlighted in colour on a 3D skull`)}"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}></a>`
        : '';
      return `<li class="step" id="step-${n}">
<h2><span class="num">${n}</span>${esc(st.title)}</h2>
<figure class="shot">${img}</figure>
<p class="caption">${esc(st.caption)}</p>
<ul class="key">${legend}</ul>
<p class="small"><a href="/#g=${g.id}/${n}">Turn it in 3D →</a></p>
</li>`;
    })
    .join('\n');
  const body = `<header class="page-head"><div class="chips"><a class="chip" href="/guides/">Visual guide</a><span class="chip quiet">${g.steps.length} steps</span></div>
<h1>${esc(g.title)}</h1><p class="alt">${esc(g.blurb)}</p></header>
<div class="cta"><a class="btn big" href="/#g=${g.id}/1">Start in 3D</a><span>Swipe through the steps · colours link the names to the picture</span></div>
<ol class="steps">${steps}</ol>
<section class="note"><p class="small">Written for Odont from standard dental anatomy and local anaesthesia texts and under review by a dental student. Paths marked schematic are drawn, not scanned. Not clinical advice.</p></section>
<section><h2>More visual guides</h2>${`<ul class="links">${resolvedOthers(g)}</ul>`}</section>`;
  return {
    path,
    html: layout({
      path,
      title: `${g.title} – Visual Guide in 3D | Odont`.replace(/ – Visual Guide in 3D \| Odont$/, (m) => (g.title.length > 44 ? ' | Odont' : m)),
      description: sentences(`${g.blurb} ${g.steps.length} pictures, free, for dental students.`, 158),
      image: input.guideShots.has(`${g.id}-1`) ? guideShot(g, 1) : undefined,
      imageAlt: g.title,
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'Guides', path: '/guides/' }, { name: g.title, path }],
      body,
      appLink: `/#g=${g.id}/1`,
      jsonld: [
        {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: g.title,
          description: g.blurb,
          url: SITE_URL + path,
          learningResourceType: 'Visual guide',
          educationalLevel: 'Undergraduate dental students',
          isAccessibleForFree: true,
          inLanguage: 'en',
          license: 'https://creativecommons.org/licenses/by-sa/4.0/',
          hasPart: g.steps.map((st, i) => ({ '@type': 'CreativeWork', position: i + 1, name: st.title, text: st.caption, ...(input.guideShots.has(`${g.id}-${i + 1}`) ? { image: SITE_URL + guideShot(g, i + 1) } : {}) })),
        },
      ],
    }),
  };
}
let ALL_GUIDES: Guide[] = [];
const resolvedOthers = (g: Guide) =>
  ALL_GUIDES.filter((x) => x.id !== g.id)
    .map((x) => `<li><a href="/guides/${x.id}/">${esc(x.title)}</a></li>`)
    .join('');

function guidesHub(guides: Guide[], input: GenerateInput) {
  const path = '/guides/';
  const body = `<header class="page-head"><h1>Visual guides</h1><p class="alt">Dental anatomy as picture stories — one picture and one sentence per step</p></header>
<section class="lead"><p>Each guide lights up a few structures in matching colours: a nerve and the teeth it supplies share one colour, closing muscles are orange and opening muscles blue. Open any step in the 3D atlas to turn it around.</p></section>
<ul class="guide-cards">${guides
    .map(
      (g) => `<li><a href="/guides/${g.id}/">${input.guideShots.has(`${g.id}-1`) ? `<img src="${guideShot(g, 1)}" width="1200" height="630" alt="" loading="lazy">` : ''}<strong>${esc(g.title)}</strong><span>${g.steps.length} steps · ${esc(g.blurb)}</span></a></li>`,
    )
    .join('')}</ul>`;
  return {
    path,
    html: layout({
      path,
      title: 'Visual Guides to Dental Anatomy in 3D | Odont',
      description: 'Dental anatomy as picture stories: which nerve supplies which tooth, the IAN block, jaw muscles and salivary glands — colour-coded 3D, free.',
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'Guides', path }],
      body,
      type: 'website',
      jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Visual guides', url: SITE_URL + path, isPartOf: { '@type': 'WebSite', name: 'Odont', url: SITE_URL + '/' } }],
    }),
  };
}

// ---------------------------------------------------------------- how to use (same content as the in-app tour)

function howToPage() {
  const path = '/how-to-use/';
  const steps = TOUR.map((st, i) => {
    const img = TOUR_IMAGES[st.art];
    return `<li class="step"><h2><span class="num">${i + 1}</span>${esc(st.title)}</h2>
${img ? `<figure class="shot"><img src="${img}" width="1200" height="630" alt="" loading="${i === 0 ? 'eager' : 'lazy'}"></figure>` : ''}
<p class="caption"><strong>Phone:</strong> ${esc(st.touch)}</p>${st.mouse !== st.touch ? `<p class="caption"><strong>Computer:</strong> ${esc(st.mouse)}</p>` : ''}</li>`;
  }).join('\n');
  const body = `<header class="page-head"><h1>How to use Odont</h1><p class="alt">The 3D atlas in five pictures — about a minute</p></header>
<div class="cta"><a class="btn big" href="/">Open the 3D atlas</a><span>The same tour opens on your first visit</span></div>
<ol class="steps">${steps}</ol>
<section><h2>More</h2><ul class="links"><li><a href="/guides/">Visual guides</a></li><li><a href="/teeth/">Tooth numbering chart</a></li><li><a href="/anatomy/">All structures A–Z</a></li></ul></section>`;
  return {
    path,
    html: layout({
      path,
      title: 'How to Use Odont – 3D Dental Anatomy Atlas | Odont',
      description: 'A one-minute guide to Odont: turn and zoom the 3D head, search by name or tooth number, read the dental notes and learn with picture-story guides.',
      crumbs: [{ name: 'Odont', path: '/' }, { name: 'How to use', path }],
      body,
      type: 'website',
    }),
  };
}

function notFound() {
  return layout({
    path: '/404',
    title: 'Page not found | Odont',
    description: 'This page does not exist.',
    crumbs: [{ name: 'Odont', path: '/' }, { name: 'Not found', path: '/404' }],
    body: `<header class="page-head"><h1>Page not found</h1></header><section class="lead"><p>The page you were looking for doesn’t exist or has moved.</p></section><div class="cta"><a class="btn big" href="/">Open the 3D atlas</a><span>or <a href="/anatomy/">browse all structures</a></span></div>`,
    type: 'website',
    bare: true,
  });
}

// ---------------------------------------------------------------- entry

export function generateSite(input: GenerateInput): Record<string, string> {
  const pages = buildPages(input.manifest);
  const byId = new Map<string, Page>();
  for (const p of pages) for (const e of p.entries) byId.set(e.id, p);

  // Identical imported text on several pages (e.g. parts of one muscle): show it on the first page only.
  const dupText = new Map<string, Page>();
  const firstByText = new Map<string, Page>();
  for (const p of pages) {
    if (p.kind === 'tooth') continue;
    const key = parseDefinition(splitSource(p.rep.definition ?? '').text).summary.join(' ').slice(0, 200);
    if (key.length < 80) continue;
    const first = firstByText.get(key);
    if (first) dupText.set(p.path, first);
    else firstByText.set(key, p);
  }

  const guides = resolveGuides(input.manifest);
  ALL_GUIDES = guides;
  const files: Record<string, string> = {};
  const add = (path: string, html: string) => {
    const file = path.replace(/^\//, '') + 'index.html';
    if (files[file]) throw new Error(`SEO page path collision: ${path}`);
    files[file] = html;
  };

  const indexable = new Set<string>();
  for (const p of pages) {
    const r = renderPage(p, { pages, byId, input, dupText, guides });
    if (r.indexable) indexable.add(p.path);
    add(p.path, r.html);
  }
  const hubs = [anatomyIndex(pages), teethHub(pages)];
  for (const sys of Object.keys(HUBS) as (SystemId | 'landmarks')[]) if (sys !== 'attachments' && sys !== 'teeth') hubs.push(hubPage(sys, pages));
  hubs.push(guidesHub(guides, input));
  hubs.push(howToPage());
  for (const g of guides) hubs.push(guidePage(g, input, byId));
  for (const h of hubs) add(h.path, h.html);
  files['404.html'] = notFound();

  // sitemap with images
  const urls: { loc: string; img?: string; cap?: string; pri: string }[] = [
    { loc: '/', pri: '1.0', img: '/og-image.jpg', cap: 'Odont 3D dental anatomy atlas' },
    ...hubs.map((h) => ({ loc: h.path, pri: '0.8' })),
    ...pages.filter((p) => indexable.has(p.path)).map((p) => ({ loc: p.path, pri: '0.6', img: input.shots.has(p.rep.id) ? `/shots/${p.rep.id}.jpg` : undefined, cap: `${p.name} on a 3D skull model` })),
  ];
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls
  .map(
    (u) =>
      `<url><loc>${SITE_URL}${u.loc}</loc>${u.img ? `<image:image><image:loc>${SITE_URL}${u.img}</image:loc></image:image>` : ''}</url>`,
  )
  .join('\n')}
</urlset>
`;
  files['robots.txt'] = `# ${SITE.name} — ${SITE_URL}\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  return files;
}

/** For the home page (index.html): links that crawlers and no-JS visitors can follow. */
export function homeLinks(manifest: Manifest) {
  const pages = buildPages(manifest);
  const pick = ['Inferior alveolar nerve', 'Lingual nerve', 'Mandible', 'Maxilla', 'Masseter', 'Temporalis muscle', 'Medial pterygoid muscle', 'Mental foramen', 'Mandibular foramen', 'Parotid gland', 'Maxillary artery', 'Lower first molar'];
  const found = pick.map((n) => pages.find((p) => p.name.toLowerCase() === n.toLowerCase())).filter((p): p is Page => !!p);
  return { count: pages.length, popular: found.map((p) => ({ name: p.name, path: p.path })) };
}
