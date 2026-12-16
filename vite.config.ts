import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type ResolvedConfig} from 'vite';
import {OG_IMAGE_PATH, PAGE_SEO} from './src/seo/metadata.ts';

function resolveConfiguredSiteUrl(mode: string, rootDir: string): string {
  const env = loadEnv(mode, rootDir, '');
  let candidate = (env.VITE_SITE_URL || '').trim();

  if (!candidate) {
    const configPath = path.resolve(rootDir, 'src/config/siteConfig.ts');
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf8');
      const match = content.match(/const PUBLIC_SITE_URL\s*=\s*['"]([^'"]*)['"]/);
      if (match?.[1]) {
        candidate = match[1].trim();
      }
    }
  }

  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'example.com' || host.endsWith('.example') || host === 'yourdomain.com') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function applyPageSeoToHtml(
  baseHtml: string,
  pageKey: 'home' | 'privacy',
  siteUrl: string
): string {
  const meta = PAGE_SEO[pageKey];
  const canonicalUrl = siteUrl ? `${siteUrl}${meta.path}` : '';
  const ogImageUrl = siteUrl ? `${siteUrl}${OG_IMAGE_PATH}` : OG_IMAGE_PATH;

  const canonicalBlock = canonicalUrl
    ? `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />\n    <meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
    : '';

  let html = baseHtml
    .replace('<!-- SEO_CANONICAL_AND_OG_URL -->', canonicalBlock)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(meta.title)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      `<meta\n      name="description"\n      content="${escapeHtmlAttr(meta.description)}"\n    />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/,
      `<meta\n      property="og:title"\n      content="${escapeHtmlAttr(meta.ogTitle)}"\n    />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/,
      `<meta\n      property="og:description"\n      content="${escapeHtmlAttr(meta.ogDescription)}"\n    />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/,
      `<meta\n      name="twitter:title"\n      content="${escapeHtmlAttr(meta.twitterTitle)}"\n    />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/,
      `<meta\n      name="twitter:description"\n      content="${escapeHtmlAttr(meta.twitterDescription)}"\n    />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
    );

  if (pageKey === 'privacy') {
    const privacyJsonLd = JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: meta.title,
        description: meta.description,
        inLanguage: 'en',
        ...(canonicalUrl ? {url: canonicalUrl} : {}),
      },
      null,
      6
    );
    html = html.replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script type="application/ld+json">\n${privacyJsonLd}\n    </script>`
    );
  } else if (siteUrl) {
    html = html.replace(
      /("@type":\s*"WebSite",\s*\n\s*"name":\s*"UNHEARD – A Voice That Listens",)/,
      `$1\n            "url": "${escapeHtmlAttr(`${siteUrl}/`)}",`
    );
  }

  return html;
}

export default defineConfig(({mode}) => {
  const rootDir = import.meta.dirname;
  const configuredSiteUrl = resolveConfiguredSiteUrl(mode, rootDir);
  let resolvedConfig: ResolvedConfig | null = null;

  return {
    build: {
      outDir: 'dist',
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into outDir and generates static route HTML + SEO artifacts
      // (robots.txt and sitemap.xml when a production domain is configured).
      {
        name: 'copy-assets-and-build-seo',
        apply: 'build',
        configResolved(config: ResolvedConfig): void {
          resolvedConfig = config;
        },
        writeBundle(outputOptions): void {
          if (!resolvedConfig) {
            throw new Error(
              'copy-assets-and-build-seo: Vite resolvedConfig was unavailable during writeBundle.'
            );
          }
          const outDir = outputOptions.dir
            ? path.resolve(outputOptions.dir)
            : path.resolve(resolvedConfig.root, resolvedConfig.build.outDir);

          fs.mkdirSync(outDir, {recursive: true});

          const srcAssets = path.resolve(resolvedConfig.root, 'src/assets');
          const distAssets = path.resolve(outDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.mkdirSync(path.dirname(distAssets), {recursive: true});
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const unusedGeneratedAssets = path.resolve(outDir, 'assets/aistudio');
          if (fs.existsSync(unusedGeneratedAssets)) {
            fs.rmSync(unusedGeneratedAssets, {recursive: true, force: true});
          }

          const distIndexPath = path.resolve(outDir, 'index.html');
          if (fs.existsSync(distIndexPath)) {
            const builtHtml = fs.readFileSync(distIndexPath, 'utf8');
            const homeHtml = applyPageSeoToHtml(builtHtml, 'home', configuredSiteUrl);
            fs.writeFileSync(distIndexPath, homeHtml, 'utf8');

            const privacyDir = path.resolve(outDir, 'privacy-safety');
            fs.mkdirSync(privacyDir, {recursive: true});
            const privacyHtml = applyPageSeoToHtml(builtHtml, 'privacy', configuredSiteUrl);
            fs.writeFileSync(path.resolve(privacyDir, 'index.html'), privacyHtml, 'utf8');
          }

          const robotsLines = ['User-agent: *', 'Allow: /'];
          const distSitemapPath = path.resolve(outDir, 'sitemap.xml');
          if (configuredSiteUrl) {
            robotsLines.push('', `Sitemap: ${configuredSiteUrl}/sitemap.xml`);
            const sitemapXml = [
              '<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
              '  <url>',
              `    <loc>${configuredSiteUrl}/</loc>`,
              '    <changefreq>monthly</changefreq>',
              '    <priority>1.0</priority>',
              '  </url>',
              '  <url>',
              `    <loc>${configuredSiteUrl}/privacy-safety</loc>`,
              '    <changefreq>monthly</changefreq>',
              '    <priority>0.7</priority>',
              '  </url>',
              '</urlset>',
              '',
            ].join('\n');
            fs.writeFileSync(distSitemapPath, sitemapXml, 'utf8');
          } else if (fs.existsSync(distSitemapPath)) {
            fs.unlinkSync(distSitemapPath);
          }

          fs.writeFileSync(
            path.resolve(outDir, 'robots.txt'),
            `${robotsLines.join('\n')}\n`,
            'utf8'
          );

          const envForBuild = loadEnv(mode, resolvedConfig.root, '');
          const rawApiBase = (envForBuild.VITE_API_BASE_URL || '').trim();
          const distHeadersPath = path.resolve(outDir, '_headers');
          if (rawApiBase && fs.existsSync(distHeadersPath)) {
            try {
              const apiOrigin = new URL(rawApiBase).origin;
              const currentHeaders = fs.readFileSync(distHeadersPath, 'utf8');
              fs.writeFileSync(
                distHeadersPath,
                currentHeaders.replace("connect-src 'self';", `connect-src 'self' ${apiOrigin};`),
                'utf8'
              );
            } catch {
              // Ignore invalid VITE_API_BASE_URL
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio when DISABLE_HMR=true; otherwise server.ts attaches HMR to httpServer.
      ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
