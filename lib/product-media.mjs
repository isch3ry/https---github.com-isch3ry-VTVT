export function youtubeVideoUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    let id;
    if (host === 'youtu.be') id = url.pathname.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else id = url.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})\/?$/)?.[1];
    }
    return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v=' + id : null;
  } catch { return null; }
}

export function reviewLink(product) {
  return youtubeVideoUrl(product.videoUrl) || 'https://www.youtube.com/results?search_query=' +
    encodeURIComponent(product.brand + ' ' + product.name + ' обзор');
}

export function publicHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function isCatalogImagePath(value) {
  return typeof value === 'string' && /^\/images\/catalog\/[a-z0-9][a-z0-9-]*\.(?:png|jpe?g|webp)$/i.test(value);
}
