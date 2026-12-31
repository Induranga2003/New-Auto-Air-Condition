import logoUrl from '../assets/logo.png';

const bundledImages = import.meta.glob('../assets/images/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
});

const ASSET_LOOKUP = {
  'logo.png': logoUrl,
  '/assets/logo.png': logoUrl,
  './assets/logo.png': logoUrl,
  '../assets/logo.png': logoUrl,
};

for (const [key, resolvedUrl] of Object.entries(bundledImages)) {
  const filename = key.split('/').pop();
  ASSET_LOOKUP[filename] = resolvedUrl;
  ASSET_LOOKUP[`/assets/images/${filename}`] = resolvedUrl;
  ASSET_LOOKUP[`./assets/images/${filename}`] = resolvedUrl;
  ASSET_LOOKUP[`../assets/images/${filename}`] = resolvedUrl;
}

/**
 * Resolves either an external/Supabase Storage URL or a legacy /assets/... seed path
 * to the Vite-bundled URL so seeded images work in both dev and production builds.
 */
export function resolveMediaUrl(url, fallback = '') {
  if (!url) return fallback;
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (ASSET_LOOKUP[trimmed]) {
    return ASSET_LOOKUP[trimmed];
  }
  const filename = trimmed.split('/').pop();
  if (filename && ASSET_LOOKUP[filename]) {
    return ASSET_LOOKUP[filename];
  }
  return trimmed;
}
