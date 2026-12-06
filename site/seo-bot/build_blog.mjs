#!/usr/bin/env node
/**
 * Zero-dependency static blog & sitemap builder for CADFlow Suite.
 * Converts site/content/posts/*.md -> site/blog/<slug>/index.html, site/blog/index.html, and site/sitemap.xml
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(SITE_ROOT, 'content', 'posts');
const BLOG_DIR = path.join(SITE_ROOT, 'blog');
const BASE_URL = (process.env.CADFLOW_SITE_URL || 'https://anhthuanvip805-afk.github.io/cadflow-suite').replace(/\/$/, '');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      try {
        meta[m[1]] = JSON.parse(val);
      } catch {
        meta[m[1]] = val;
      }
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      meta[m[1]] = val.slice(1, -1);
    } else if (val === 'true' || val === 'false') {
      meta[m[1]] = val === 'true';
    } else {
      meta[m[1]] = val;
    }
  }
  return { meta, body: match[2].trim() };
}

function renderInline(text) {
  let out = escapeHtml(text);
  // Images ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\.?\.?\/[^\s)]+)\)/g,
    '<figure class="my-6 overflow-hidden rounded-2xl border border-cad-border bg-cad-surface shadow-xl shadow-black/40"><img src="$2" alt="$1" loading="lazy" class="w-full h-auto block" /><figcaption class="border-t border-cad-border bg-cad-card/70 px-4 py-2.5 text-xs text-slate-400">$1</figcaption></figure>');
  // Links [text](url) — auto-attach Polar embedded checkout for buy.polar.sh links
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\.?\.?\/[^\s)]+)\)/g, (_, label, url) => {
    const isPolar = url.includes('buy.polar.sh/');
    const attrs = isPolar ? ' data-polar-checkout data-polar-checkout-theme="dark"' : '';
    return `<a href="${url}"${attrs} class="text-blue-400 underline decoration-blue-500/50 underline-offset-2 hover:text-blue-300">${label}</a>`;
  });
  // Inline code
  out = out.replace(/`([^`]+)`/g,
    '<code class="rounded bg-cad-card px-1.5 py-0.5 font-mono text-xs text-blue-300 border border-cad-border">$1</code>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-white">$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em class="italic text-slate-200">$1</em>');
  return out;
}

function markdownToHtml(md) {
  const lines = md.split(/\r?\n/);
  const html = [];
  let inCode = false;
  let codeBuf = [];
  let listType = null; // 'ul' | 'ol'

  const closeList = () => {
    if (listType) {
      html.push(listType === 'ul' ? '</ul>' : '</ol>');
      listType = null;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        html.push(
          `<pre class="my-5 overflow-x-auto rounded-xl border border-cad-border bg-[#111215] p-4 font-mono text-xs leading-relaxed text-slate-200"><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`
        );
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      closeList();
      html.push('<hr class="my-8 border-cad-border" />');
      continue;
    }

    const h3 = trimmed.match(/^###\s+(.*)$/);
    if (h3) {
      closeList();
      html.push(`<h3 class="mt-7 mb-3 text-lg font-bold text-white">${renderInline(h3[1])}</h3>`);
      continue;
    }
    const h2 = trimmed.match(/^##\s+(.*)$/);
    if (h2) {
      closeList();
      html.push(`<h2 class="mt-9 mb-3 text-2xl font-bold tracking-tight text-white">${renderInline(h2[1])}</h2>`);
      continue;
    }
    const h1 = trimmed.match(/^#\s+(.*)$/);
    if (h1) {
      closeList();
      html.push(`<h1 class="mt-6 mb-4 text-3xl font-extrabold text-white">${renderInline(h1[1])}</h1>`);
      continue;
    }

    const ul = trimmed.match(/^[-*]\s+(.*)$/);
    if (ul) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        html.push('<ul class="my-4 list-disc space-y-2 pl-6 text-slate-300">');
      }
      html.push(`<li class="leading-relaxed">${renderInline(ul[1])}</li>`);
      continue;
    }

    const ol = trimmed.match(/^\d+\.\s+(.*)$/);
    if (ol) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        html.push('<ol class="my-4 list-decimal space-y-2 pl-6 text-slate-300">');
      }
      html.push(`<li class="leading-relaxed">${renderInline(ol[1])}</li>`);
      continue;
    }

    const standaloneImg = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\.?\.?\/[^\s)]+)\)$/);
    if (standaloneImg) {
      closeList();
      html.push(`<figure class="my-6 overflow-hidden rounded-2xl border border-cad-border bg-cad-surface shadow-xl shadow-black/40"><img src="${escapeHtml(standaloneImg[2])}" alt="${escapeHtml(standaloneImg[1])}" loading="lazy" class="w-full h-auto block" /><figcaption class="border-t border-cad-border bg-cad-card/70 px-4 py-2.5 text-xs text-slate-400">${escapeHtml(standaloneImg[1])}</figcaption></figure>`);
      continue;
    }

    closeList();
    html.push(`<p class="my-4 leading-7 text-slate-300">${renderInline(trimmed)}</p>`);
  }

  closeList();
  return html.join('\n');
}

function pageShell({ title, description, canonicalPath, homeHref, blogHref, contentHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — CADFlow Suite</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${BASE_URL}${canonicalPath}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'], mono: ['JetBrains Mono', 'monospace'] },
          colors: { cad: { bg: '#141518', surface: '#1E1F22', card: '#26282D', border: '#34373F', accent: '#2563EB', accentHover: '#1D4ED8' } }
        }
      }
    };
  </script>
  <script defer data-auto-init src="https://cdn.jsdelivr.net/npm/@polar-sh/checkout@latest/dist/embed.global.js"></script>
</head>
<body class="bg-cad-bg text-slate-100 font-sans antialiased">
  <header class="sticky top-0 z-50 border-b border-cad-border/80 bg-cad-bg/90 backdrop-blur-md">
    <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
      <a href="${homeHref}" class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-cad-accent font-mono text-sm font-bold text-white">CF</div>
        <span class="text-base font-bold text-white">CADFlow Suite</span>
      </a>
      <div class="flex items-center gap-3 text-sm">
        <a href="${blogHref}" class="text-slate-300 transition hover:text-white">All Tutorials</a>
        <a href="https://buy.polar.sh/polar_cl_ZmYEsLtUdXD0iG3YfTDSZEliBLfMzi7gvAoh91e3Gvt" data-polar-checkout data-polar-checkout-theme="dark" class="hidden rounded-lg border border-cad-border bg-cad-surface px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-cad-card sm:inline-flex">Free Lite ($0)</a>
        <a href="https://buy.polar.sh/polar_cl_ZrtT6HfT7lacoJzq0ZcwlAwER8efMrDjo4kCJ3gnXCZ" data-polar-checkout data-polar-checkout-theme="dark" class="rounded-lg bg-cad-accent px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-cad-accentHover">Get Pro — $39</a>
      </div>
    </div>
  </header>
  <main class="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
    ${contentHtml}
  </main>
  <footer class="border-t border-cad-border/70 py-8 text-center text-xs text-slate-500">
    &copy; ${new Date().getFullYear()} CADFlow Suite • <a href="${homeHref}" class="hover:text-slate-300">Home</a> • <a href="${blogHref}" class="hover:text-slate-300">AutoCAD Tutorials</a>
  </footer>
  <script>
    document.addEventListener('click', function (e) {
      var link = e.target.closest('a[data-polar-checkout]');
      if (!link || !window.goatcounter || !window.goatcounter.count) return;
      var href = link.getAttribute('href') || '';
      var ev = 'click-checkout';
      if (href.indexOf('ZmYEsLtUdXD0iG3YfTDSZEliBLfMzi7gvAoh91e3Gvt') !== -1) ev = 'click-lite-0';
      else if (href.indexOf('ZrtT6HfT7lacoJzq0ZcwlAwER8efMrDjo4kCJ3gnXCZ') !== -1) ev = 'click-pro-39';
      else if (href.indexOf('JQWLoF5D9Bk1NJIxOUCNAeVLumMOkR6aWLra60vBNGG') !== -1) ev = 'click-team-129';
      window.goatcounter.count({ path: ev, title: 'Blog Checkout Click: ' + ev, event: true });
    });
  </script>
  <script data-goatcounter="https://cadflow-suite.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`;
}

function build() {
  if (!fs.existsSync(POSTS_DIR)) {
    console.log('No content/posts directory found.');
    return;
  }

  const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'));
  const posts = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { meta, body } = parseFrontmatter(raw);
    if (meta.draft === true) continue;

    const slug = meta.slug || file.replace(/\.md$/, '');
    const title = meta.title || slug.replace(/-/g, ' ');
    const date = meta.date || new Date().toISOString().slice(0, 10);
    const description = meta.description || title;
    const tags = Array.isArray(meta.tags) ? meta.tags : ['AutoCAD'];

    posts.push({ slug, title, date, description, tags, bodyHtml: markdownToHtml(body) });
  }

  posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  fs.mkdirSync(BLOG_DIR, { recursive: true });

  // Render each post page
  for (const post of posts) {
    const postDir = path.join(BLOG_DIR, post.slug);
    fs.mkdirSync(postDir, { recursive: true });

    const tagsHtml = post.tags
      .map((t) => `<span class="rounded-md border border-cad-border bg-cad-card px-2 py-0.5 font-mono text-[11px] text-blue-300">${escapeHtml(t)}</span>`)
      .join(' ');

    const articleHtml = `
      <a href="../" class="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300">← Back to AutoCAD Tutorials</a>
      <header class="mt-5 border-b border-cad-border pb-6">
        <div class="flex flex-wrap items-center gap-2">${tagsHtml}</div>
        <h1 class="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">${escapeHtml(post.title)}</h1>
        <p class="mt-3 text-sm text-slate-400">${escapeHtml(post.description)}</p>
        <div class="mt-3 font-mono text-xs text-slate-500">Published ${escapeHtml(post.date)} • AutoCAD 2021–2026</div>
      </header>
      <article class="mt-6">
        ${post.bodyHtml}
      </article>
      <section class="mt-12 rounded-2xl border border-blue-500/35 bg-gradient-to-br from-blue-600/20 via-cad-surface to-cad-surface p-6 sm:p-8">
        <div class="font-mono text-xs font-semibold uppercase tracking-wider text-blue-300">AutoCAD 2021–2026 Native .NET Plugin</div>
        <h2 class="mt-2 text-2xl font-bold text-white">Stop Doing This Manually Before Every Submittal</h2>
        <p class="mt-2 text-sm leading-relaxed text-slate-300">
          Install CADFlow Suite once via Autodesk's native <code class="rounded bg-cad-card px-1.5 py-0.5 font-mono text-xs text-blue-300">.bundle</code> installer (zero APPLOAD/NETLOAD). Start with the forever-free Lite Edition ($0) or unlock full batch folder automation with a one-time Pro license.
        </p>
        <div class="mt-6 flex flex-col gap-3 sm:flex-row">
          <a href="https://buy.polar.sh/polar_cl_ZmYEsLtUdXD0iG3YfTDSZEliBLfMzi7gvAoh91e3Gvt" data-polar-checkout data-polar-checkout-theme="dark" class="inline-flex items-center justify-center rounded-xl border border-cad-border bg-cad-card px-5 py-3 text-sm font-semibold text-white transition hover:border-slate-500 hover:bg-slate-700/60">
            Download Lite Free ($0)
          </a>
          <a href="https://buy.polar.sh/polar_cl_ZrtT6HfT7lacoJzq0ZcwlAwER8efMrDjo4kCJ3gnXCZ" data-polar-checkout data-polar-checkout-theme="dark" class="inline-flex items-center justify-center rounded-xl bg-cad-accent px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-cad-accentHover">
            Unlock Batch Pro — $39 Once
          </a>
        </div>
        <div class="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
          <span>✓ One-time payment (2 PCs)</span>
          <span>✓ Works 100% offline</span>
          <span>✓ 14-day full refund</span>
        </div>
      </section>
    `;

    const html = pageShell({
      title: post.title,
      description: post.description,
      canonicalPath: `/blog/${post.slug}/`,
      homeHref: '../../index.html',
      blogHref: '../',
      contentHtml: articleHtml,
    });

    fs.writeFileSync(path.join(postDir, 'index.html'), html, 'utf8');
  }

  // Render blog index
  const cardsHtml = posts
    .map(
      (p) => `
      <a href="./${escapeHtml(p.slug)}/" class="block rounded-2xl border border-cad-border bg-cad-surface p-6 transition hover:border-blue-500/60 hover:bg-cad-card/70">
        <div class="font-mono text-xs text-slate-500">${escapeHtml(p.date)}</div>
        <h2 class="mt-2 text-xl font-bold text-white">${escapeHtml(p.title)}</h2>
        <p class="mt-2 text-sm leading-relaxed text-slate-400">${escapeHtml(p.description)}</p>
        <span class="mt-4 inline-block text-xs font-semibold text-blue-400">Read tutorial →</span>
      </a>`
    )
    .join('\n');

  const indexHtml = pageShell({
    title: 'AutoCAD Automation Tutorials & Guides',
    description: 'Practical engineering tutorials on batch DWG cleanup, JSON layer standardization, Excel-AutoCAD table sync, and title-block automation.',
    canonicalPath: '/blog/',
    homeHref: '../index.html',
    blogHref: './',
    contentHtml: `
      <p class="font-mono text-xs font-semibold uppercase tracking-wider text-blue-400">Engineering Guides</p>
      <h1 class="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">AutoCAD Automation Tutorials</h1>
      <p class="mt-3 text-slate-400">Step-by-step workflows for eliminating repetitive drafting tasks in AutoCAD 2021–2026.</p>
      <div class="mt-10 space-y-5">${cardsHtml}</div>
    `,
  });

  fs.writeFileSync(path.join(BLOG_DIR, 'index.html'), indexHtml, 'utf8');

  // Generate sitemap.xml
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${BASE_URL}/`, lastmod: today },
    { loc: `${BASE_URL}/takeoff/`, lastmod: today },
    { loc: `${BASE_URL}/blog/`, lastmod: today },
    ...posts.map((p) => ({ loc: `${BASE_URL}/blog/${p.slug}/`, lastmod: p.date })),
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(SITE_ROOT, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log(`Built ${posts.length} tutorial page(s), blog/index.html, and sitemap.xml.`);
}

build();
