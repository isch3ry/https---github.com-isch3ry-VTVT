import { publicHttpsUrl } from './product-media.mjs';

function plainText(value = '') {
  return value.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g, (entity) => ({
    '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ',
  })[entity]).replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
    const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
    return point <= 0x10ffff ? String.fromCodePoint(point) : '';
  }).trim();
}

export async function findCommonsPhotos(query) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: query,
    gsrnamespace: '6', gsrlimit: '10', prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata', iiurlwidth: '640',
  }).toString();
  const response = await fetch(url, {
    headers: { 'User-Agent': 'GadgetCompare/1.0 (educational product catalog; Wikimedia Commons image search)' },
    signal: AbortSignal.timeout(12000), cache: 'no-store',
  });
  if (!response.ok) throw new Error('Сервис фотографий временно недоступен.');
  const data = await response.json();
  if (data.error) throw new Error('Сервис фотографий не смог выполнить поиск.');
  return Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) return [];
    const meta = info.extmetadata || {};
    const author = plainText(meta.Artist?.value || meta.Credit?.value || '');
    const license = plainText(meta.LicenseShortName?.value || '');
    const image = publicHttpsUrl(info.thumburl || info.url);
    const source = publicHttpsUrl(info.descriptionurl);
    const licenseUrl = publicHttpsUrl(meta.LicenseUrl?.value);
    if (!image || !source || !author || author.length > 4000 ||
        !/^(CC BY(?:-SA)? [\d.]+|CC0(?: [\d.]+)?|Public domain)$/i.test(license)) return [];
    if (!licenseUrl && !/^Public domain$/i.test(license)) return [];
    return [{ title: plainText(page.title.replace(/^File:/, '')), image,
      imageAuthor: author, imageLicense: license, imageSource: source, imageLicenseUrl: licenseUrl }];
  });
}
