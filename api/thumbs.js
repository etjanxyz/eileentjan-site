// GET /api/thumbs  →  { items: [{ src, href, alt, source }] }
// Pulls recent Instagram posts and Figma frames, interleaves them, and caches at the edge.
// Runs as a Vercel serverless function (Node 18+). Tokens stay on the server.

const IG_VERSION = 'v26.0';

async function instagram() {
  const token = process.env.INSTAGRAM_TOKEN;
  if (!token) return [];
  const limit = process.env.INSTAGRAM_LIMIT || 12;
  const url = `https://graph.instagram.com/${IG_VERSION}/me/media` +
    `?fields=id,media_type,media_url,thumbnail_url,permalink,caption&limit=${limit}` +
    `&access_token=${encodeURIComponent(token)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Instagram ' + r.status + ' ' + (await r.text()));
  const { data = [] } = await r.json();
  return data
    .map(m => ({
      // videos/reels expose a still in thumbnail_url; images and carousels use media_url
      src: m.media_type === 'VIDEO' ? (m.thumbnail_url || m.media_url) : (m.media_url || m.thumbnail_url),
      href: m.permalink,
      alt: (m.caption || '').slice(0, 120),
      source: 'instagram'
    }))
    .filter(m => m.src);
}

async function figma() {
  const token = process.env.FIGMA_TOKEN;
  const file = process.env.FIGMA_FILE_KEY;
  if (!token || !file) return [];
  const headers = { 'X-Figma-Token': token };

  // Use explicit frame ids if given ("12:34,56:78"), otherwise every top-level frame on the chosen page.
  let ids = (process.env.FIGMA_NODE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  let names = {};
  if (!ids.length) {
    const r = await fetch(`https://api.figma.com/v1/files/${file}?depth=4`, { headers });
    if (!r.ok) throw new Error('Figma file ' + r.status);
    const doc = await r.json();
    const pageName = process.env.FIGMA_PAGE; // optional: page name, e.g. "Thumbnails"
    const page = doc.document.children.find(p => !pageName || p.name === pageName) || doc.document.children[0];
    // Figma Slides decks nest slides as SLIDE_GRID > SLIDE_ROW > SLIDE; design files use top-level frames.
    const slides = [];
    (function walk(n) { if (n.type === 'SLIDE') slides.push(n); (n.children || []).forEach(walk); })(page);
    const frames = slides.length ? slides : (page.children || []).filter(n => ['FRAME', 'COMPONENT', 'SECTION', 'GROUP'].includes(n.type));
    ids = frames.map(f => f.id);
    frames.forEach(f => (names[f.id] = f.name));
  }
  if (!ids.length) return [];

  const r = await fetch(
    `https://api.figma.com/v1/images/${file}?ids=${encodeURIComponent(ids.join(','))}&format=jpg&scale=${process.env.FIGMA_SCALE || 0.5}`,
    { headers }
  );
  if (!r.ok) throw new Error('Figma images ' + r.status);
  const { images = {} } = await r.json();
  const link = process.env.FIGMA_LINK; // optional: where a Figma tile should link (e.g. a case study)
  return ids
    .filter(id => images[id])
    .map(id => ({ src: images[id], href: link || images[id], alt: names[id] || '', source: 'figma' }));
}

function interleave(a, b) {
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

export default async function handler(req, res) {
  const [ig, fg] = await Promise.allSettled([instagram(), figma()]);
  const errors = [ig, fg].filter(p => p.status === 'rejected').map(p => String(p.reason?.message || p.reason));
  if (errors.length) console.error(errors);

  const items = interleave(
    fg.status === 'fulfilled' ? fg.value : [],
    ig.status === 'fulfilled' ? ig.value : []
  );

  // Edge cache 1h, serve stale up to a day while refreshing. Figma/IG image URLs expire, so keep this short-ish.
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json({ items });
}
