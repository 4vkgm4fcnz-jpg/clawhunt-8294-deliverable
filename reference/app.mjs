import {SESSION, CATEGORIES, money, normalizeCode, selectProducts, indexSkus, restore, changeQuantity, summarize, checkout} from './shop.mjs';

const $ = id => document.getElementById(id);
const detail = $('detail');
const bag = $('bag');
const receipt = $('receipt');
const artPath = file => new URL(`../assets/${file}`, import.meta.url).href;
const text = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);
const filter = {category: '全部', query: '', sort: 'featured'};
let products, skus, state;

function persist() {
  try { sessionStorage.setItem(SESSION, JSON.stringify(state)); }
  catch { /* Keep this page usable even if storage is blocked. */ }
}

function renderCatalog() {
  const visible = selectProducts(products, filter);
  for (const button of $('categories').children) button.setAttribute('aria-pressed', String(button.textContent === filter.category));
  $('product-count').textContent = `${visible.length} 款装备`;
  $('grid').innerHTML = visible.length ? visible.map(product => `
    <article class="product">
      <div class="product-art" style="background:${text(product.tone)}"><img src="${text(artPath(product.image))}" width="400" height="254" alt="${text(product.name)}插图"></div>
      <div class="product-copy"><p class="eyebrow tag">${text(product.category)}</p><h3>${text(product.name)}</h3><p class="description">${text(product.description)}</p>
        <div class="product-foot"><strong>${money(product.price)}</strong><button type="button" data-product="${text(product.id)}" class="pill outline" aria-label="查看规格：${text(product.name)}">查看规格 <span aria-hidden="true">↗</span></button></div>
      </div>
    </article>`).join('') : '<div class="empty catalog-empty"><span class="eyebrow">NO MATCH</span><h3>没有找到装备</h3><p>试试其他分类或少输入几个字。</p><button id="reset" class="pill outline" type="button">清除筛选</button></div>';
}

function openDetail(product) {
  $('detail-content').innerHTML = `
    <header class="modal-head"><div><p class="eyebrow">THE KIT / ${text(product.category)}</p><h2 id="detail-title">${text(product.name)}</h2></div><button type="button" data-close class="icon-button" aria-label="关闭详情">×</button></header>
    <div class="detail-art" style="background:${text(product.tone)}"><img src="${text(artPath(product.image))}" alt="${text(product.name)}插图" width="400" height="254"></div>
    <p class="description">${text(product.description)}</p><p class="detail-price">${money(product.price)}</p>
    <fieldset id="variants"><legend>选择颜色</legend>${product.variants.map((sku, i) => `<label class="variant"><input type="radio" name="variant" value="${text(sku.id)}" ${i === 0 ? 'checked' : ''}><span>${text(sku.label)}${sku.stock === 0 ? ' · 缺货' : ''}</span></label>`).join('')}</fieldset>
    <p class="stock" id="stock" role="status"></p><p class="feedback" id="added" role="status"></p><button id="add" class="pill accent wide" type="button">加入购物袋 <span aria-hidden="true">＋</span></button>`;
  const selected = () => skus.get(detail.querySelector('input:checked').value);
  const update = () => {
    const sku = selected();
    const left = sku.stock - (state.items[sku.id] ?? 0);
    $('stock').textContent = `库存 ${sku.stock} 件 · ${!sku.stock ? '缺货' : left ? `可加入 ${left} 件` : '已达购物袋上限'}`;
    $('add').disabled = !left;
  };
  $('variants').addEventListener('change', () => { $('added').textContent = ''; update(); });
  $('add').addEventListener('click', () => {
    const sku = selected();
    changeQuantity(state, skus, sku.id, 1);
    persist();
    renderBag();
    $('added').textContent = `已加入：${sku.label} · 袋内 ${state.items[sku.id]} 件`;
    update();
    if ($('add').disabled) detail.querySelector('input:checked').focus();
  });
  update();
  detail.showModal();
}

function renderBag() {
  const {lines, count, subtotal, discount, shipping, total, promo} = summarize(state, skus);
  $('bag-count').textContent = count;
  $('bag-lines').innerHTML = lines.length ? lines.map(({id, label, product, qty, stock}) => `
    <article class="bag-line" data-id="${text(id)}"><img style="background:${text(product.tone)}" src="${text(artPath(product.image))}" alt="" width="76" height="58"><div class="line-copy"><h3>${text(product.name)}</h3><p>${text(label)} · ${money(product.price)} / 件</p>
      <div class="line-actions"><div class="stepper"><button type="button" data-action="minus" aria-label="减少 ${text(product.name)} ${text(label)}">−</button><span aria-label="数量">${qty}</span><button type="button" data-action="plus" aria-label="增加 ${text(product.name)} ${text(label)}" ${qty >= stock ? 'disabled' : ''}>+</button></div><button class="plain" type="button" data-action="remove" aria-label="移除 ${text(product.name)} ${text(label)}">移除</button></div>
    </div><strong>${money(product.price * qty)}</strong></article>`).join('') : '<div class="empty"><span class="eyebrow">PACK LIGHT</span><h3>购物袋还是空的</h3><p>从目录挑一件周末想带走的装备。</p><button type="button" class="pill outline" data-close>继续选购</button></div>';
  $('bag-controls').hidden = !count;
  for (const radio of bag.querySelectorAll('[name="delivery"]')) radio.checked = radio.value === state.delivery;
  $('promo-message').textContent = {none: '', invalid: '无效优惠码', threshold: '未达门槛：商品满 ¥399 可用', applied: 'WILD60 已应用 · 减 ¥60.00'}[promo];
  $('subtotal').textContent = money(subtotal);
  $('discount').textContent = `${discount ? '−' : ''}${money(discount)}`;
  $('shipping').textContent = money(shipping);
  $('total').textContent = money(total);
  $('checkout').disabled = !count;
}

$('grid').addEventListener('click', event => {
  const card = event.target.closest('[data-product]');
  if (card) openDetail(products.find(product => product.id === card.dataset.product));
  if (event.target.closest('#reset')) {
    Object.assign(filter, {category: '全部', query: '', sort: 'featured'});
    $('search').value = '';
    $('sort').value = 'featured';
    renderCatalog();
    $('search').focus();
  }
});
$('categories').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  filter.category = button.textContent;
  renderCatalog();
});
$('search').addEventListener('input', event => { filter.query = event.target.value; renderCatalog(); });
$('sort').addEventListener('change', event => { filter.sort = event.target.value; renderCatalog(); });
$('open-bag').addEventListener('click', () => {
  $('promo-code').value = state.code;
  renderBag();
  bag.showModal();
});
for (const dialog of [detail, bag, receipt]) {
  dialog.addEventListener('click', event => { if (event.target.closest('[data-close]')) dialog.close(); });
}
$('bag-lines').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const {id} = button.closest('[data-id]').dataset;
  const {action} = button.dataset;
  changeQuantity(state, skus, id, {plus: 1, minus: -1, remove: -state.items[id]}[action]);
  persist();
  renderBag();
  const line = Array.from($('bag-lines').children).find(el => el.dataset.id === id);
  (line?.querySelector(`[data-action="${action}"]:not(:disabled)`) ?? line?.querySelector('button') ?? $('bag-lines').querySelector('button')).focus();
});
bag.querySelector('.delivery').addEventListener('change', event => {
  state.delivery = event.target.value;
  persist();
  renderBag();
});
$('promo-form').addEventListener('submit', event => {
  event.preventDefault();
  state.code = normalizeCode($('promo-code').value);
  $('promo-code').value = state.code;
  persist();
  renderBag();
});
$('checkout').addEventListener('click', () => {
  const order = checkout(state, skus);
  if (!order) return;
  persist();
  renderBag();
  $('receipt-value').textContent = `${order.count} 件装备 · 应付 ${money(order.total)}`;
  bag.close();
  receipt.showModal();
});

try {
  const response = await fetch(new URL('../assets/catalog.json', import.meta.url));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  products = await response.json();
  skus = indexSkus(products);
  let raw;
  try { raw = sessionStorage.getItem(SESSION); } catch { raw = null; }
  state = restore(raw, skus);
  for (const label of CATEGORIES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    $('categories').append(button);
  }
  renderCatalog();
  renderBag();
  for (const id of ['open-bag', 'sort', 'search']) $(id).disabled = false;
} catch (error) {
  $('product-count').textContent = '未能加载装备图册。请从题包根目录启动本地静态服务器，再刷新页面。';
  console.error(error);
}
