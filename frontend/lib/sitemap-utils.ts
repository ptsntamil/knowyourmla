export interface SitemapUrlEntry {
  url: string;
  lastModified: Date | string;
  changeFrequency: string;
  priority: number | string;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateXml(urls: SitemapUrlEntry[]) {
  const urlEntries = urls.map(u => {
    const lastMod = u.lastModified instanceof Date
      ? u.lastModified.toISOString()
      : u.lastModified;

    return `  <url>
    <loc>${escapeXml(u.url)}</loc>
    <lastmod>${escapeXml(lastMod)}</lastmod>
    <changefreq>${escapeXml(u.changeFrequency)}</changefreq>
    <priority>${u.priority}</priority>
  </url>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>`;
}

export const slugify = (text: string) => {
  return (text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
};
