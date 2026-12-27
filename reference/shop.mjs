export const SESSION = 'wildisle:bag:v1';
export const CATEGORIES = ['全部', '过夜', '营地家具', '照明餐厨'];
export const money = cents => `¥${(cents / 100).toFixed(2)}`;
export const normalizeCode = code => typeof code === 'string' ? code.trim().toUpperCase().slice(0, 32) : '';

export function selectProducts(products, {category = '全部', query = '', sort = 'featured'} = {}) {
  const term = query.trim().toLowerCase();
  const matches = products.filter(p => (category === '全部' || p.category === category) &&
    [p.name, p.category, p.description].some(value => value.toLowerCase().includes(term)));
  if (sort === 'asc') matches.sort((a, b) => a.price - b.price);
  if (sort === 'desc') matches.sort((a, b) => b.price - a.price);
  return matches;
}

export function indexSkus(products) {
  return new Map(products.flatMap(product => product.variants.map(sku => [sku.id, {...sku, product}])));
}

export function restore(raw, skus) {
  const state = {items: {}, code: '', delivery: 'trail'};
  let saved;
  try { saved = JSON.parse(raw); } catch { return state; }
  if (!saved || typeof saved !== 'object') return state;
  state.code = normalizeCode(saved.code);
  state.delivery = saved.delivery === 'express' ? 'express' : 'trail';
  for (const [id, sku] of skus) {
    const amount = saved.items?.[id];
    if (Number.isSafeInteger(amount) && amount > 0 && sku.stock > 0) {
      state.items[id] = Math.min(amount, sku.stock);
    }
  }
  return state;
}

export function changeQuantity(state, skus, id, delta) {
  const sku = skus.get(id);
  if (!sku) return;
  const amount = Math.max(0, Math.min(sku.stock, (state.items[id] ?? 0) + delta));
  if (amount) state.items[id] = amount;
  else delete state.items[id];
}

export function quote(subtotal, code, delivery) {
  const promo = !code ? 'none' : code !== 'WILD60' ? 'invalid' : subtotal < 39900 ? 'threshold' : 'applied';
  const discount = promo === 'applied' ? 6000 : 0;
  const net = subtotal - discount;
  const shipping = !subtotal ? 0 : delivery === 'express' ? 3800 : net >= 50000 ? 0 : 1800;
  return {subtotal, discount, net, shipping, total: net + shipping, promo};
}

export function summarize(state, skus) {
  const lines = Object.entries(state.items).map(([id, qty]) => ({...skus.get(id), qty}));
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.qty * line.product.price, 0);
  return {lines, count, ...quote(subtotal, state.code, state.delivery)};
}

export function checkout(state, skus) {
  const {count, total} = summarize(state, skus);
  if (!count) return null;
  state.items = {};
  state.code = '';
  return {count, total};
}
