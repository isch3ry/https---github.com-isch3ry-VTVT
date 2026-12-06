const letters = {
  а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'e', ж:'zh', з:'z', и:'i', й:'y',
  к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f',
  х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'shch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya',
  ә:'a', ғ:'g', қ:'q', ң:'ng', ө:'o', ұ:'u', ү:'u', һ:'h', і:'i',
};
export function slugify(value) {
  return [...value.toLowerCase()].map((char) => letters[char] ?? char).join('')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0,100).replace(/-$/,'');
}
export function categoryPath(category) {
  const name = category.trim().toLowerCase();
  if (name.startsWith('робот') && name.includes('пылесос')) return 'robot-vacuums';
  for (const [prefix, path] of [['смартфон','smartphones'],['планшет','tablets'],['ноутбук','laptops'],['наушник','headphones']]) {
    if (name.startsWith(prefix)) return path;
  }
  return slugify(category) || 'devices';
}
export function productPath(product) {
  return '/gadgets/' + (product.urlCategory || categoryPath(product.category)) + '/' + (product.slug || slugify(product.name) || 'device');
}

export function matchesProductId(product, id) {
 return product.id === id || product.legacyIds?.includes(id) ||
  JSON.stringify([product.category,product.brand,product.name]) === id;
}
