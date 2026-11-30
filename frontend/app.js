(() => {
  'use strict';

  const API = localStorage.getItem('animalCareApi') || 'http://localhost:3000/api';
  const STORAGE = {
    token: 'animalCareToken', pet: 'animalCarePetProfile', cart: 'animalCareDemoCart', box: 'animalCareMysteryBox', reminders: 'animalCareReminders'
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const number = (value) => Number(value) || 0;
  const money = (value) => `${new Intl.NumberFormat('ru-RU').format(Math.round(number(value)))} ₸`;
  const readJson = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const demoProducts = window.ZOO_DEMO_PRODUCTS || [];
  let token = localStorage.getItem(STORAGE.token) || '';
  let products = [];
  let usingDemoCatalog = false;
  let serverCart = [];
  let activeProduct = null;
  let selectedVariantPrice = null;
  let availablePets = [];
  let chosenBox = readJson(STORAGE.box, []);
  let boxCategory = 'all';
  let boxMode = 'manual';
  let toastTimer;
  let searchTimer;
  let pet = readJson(STORAGE.pet, { id: 'demo-barsik', name: 'Барсик', species: 'cat', breed: 'Мейн-кун', age: 3, weight: 7.2, allergens: 'курица, кукуруза', bonusPaws: 450, isDemo: true });

  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || 'Не удалось выполнить запрос.');
    return data;
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3200);
  }

  function navigate(route, updateHash = true) {
    const target = $(`#${CSS.escape(route)}`);
    if (!target || !target.classList.contains('view')) route = 'home';
    $$('.view').forEach((view) => view.classList.toggle('is-active', view.id === route));
    $$('[data-route]').forEach((button) => button.classList.toggle('is-active', button.dataset.route === route));
    if (updateHash && location.hash !== `#${route}`) history.pushState(null, '', `#${route}`);
    if (route === 'cart') refreshCart();
    if (route === 'passport') loadPetProfile();
    if (route === 'account') renderAccount();
    if (route === 'catalog') renderCatalog();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function normalizeSpecies(item) { return item.target_species || item.pet_species || item.pet_type || 'all'; }
  function isDemo(item) { return String(item.id).startsWith('demo-'); }
  function allergenWords() {
    return String(pet.allergens || '').toLocaleLowerCase('ru').split(/[,;\n]+/).map((word) => word.trim()).filter(Boolean);
  }
  function matchesAllergen(item) {
    const tags = (item.allergens || []).join(' ').toLocaleLowerCase('ru');
    const searchable = `${item.name || ''} ${item.description || ''} ${tags}`.toLocaleLowerCase('ru');
    const aliases = { chicken: ['куриц', 'chicken'], corn: ['кукуруз', 'corn'], wheat: ['пшен', 'глютен', 'wheat', 'gluten'], soy: ['соя', 'soy'] };
    return allergenWords().some((word) => {
      const key = Object.keys(aliases).find((known) => aliases[known].some((alias) => word.includes(alias))) || word;
      return (aliases[key] || [key]).some((alias) => tags.includes(alias) || searchable.includes(alias));
    });
  }

  async function loadProducts() {
    try {
      const data = await api('/products?limit=100');
      products = Array.isArray(data.items) && data.items.length ? data.items : demoProducts;
      usingDemoCatalog = !data.items?.length;
    } catch {
      products = demoProducts;
      usingDemoCatalog = true;
    }
    renderCatalog();
    renderHomeProducts();
    renderBoxProducts();
    renderCategoryOptions();
    if (usingDemoCatalog) {
      $('#catalog-demo-note').classList.remove('hide');
      $('#catalog-demo-note').textContent = 'Показаны демонстрационные товары: API пока недоступен. Корзина и дополнительные функции работают в режиме макета.';
      $('#cart-demo-note').classList.remove('hide');
      $('#cart-demo-note').textContent = 'Демо-режим: пример каталога загружен локально, а не из базы данных.';
    }
  }

  function renderCategoryOptions() {
    const select = $('#catalog-category');
    const current = select.value;
    const categories = new Map(products.map((item) => [item.category_slug || item.category || 'other', item.category_name || item.category || 'Другое']));
    select.innerHTML = '<option value="">Все категории</option>' + [...categories].map(([slug, name]) => `<option value="${escapeHtml(slug)}">${escapeHtml(name)}</option>`).join('');
    if (categories.has(current)) select.value = current;
  }

  function productCard(item) {
    const category = item.category_name || item.category || 'Товары для питомцев';
    const stock = number(item.stock_quantity ?? item.stock);
    const image = item.image_url || 'assets/product-food.svg';
    return `<article class="product-card" data-product-card="${escapeHtml(item.id)}">
      <button class="product-visual" type="button" data-open-product="${escapeHtml(item.id)}" aria-label="Подробнее: ${escapeHtml(item.name)}"><span class="product-badge">${isDemo(item) ? 'ДЕМО · ХИТ' : 'В НАЛИЧИИ'}</span><span class="video-badge">▶ Видео 5 сек · демо</span><img src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" loading="lazy"><span class="fallback-art" aria-hidden="true">🐾</span></button>
      <div class="product-info"><div class="product-meta"><span>${escapeHtml(category)}</span><span class="rating">${isDemo(item) ? `★ 4.9 · состав ${escapeHtml(item.ai_score || '—')}/10` : '♡ Подбор по профилю'}</span></div><h3 class="product-name">${escapeHtml(item.name)}</h3><p class="product-desc">${escapeHtml(item.description || 'Товар для заботы о питомце.')}</p>${isDemo(item) ? '<p class="product-extra">Одобрено хвостиками · пример</p>' : ''}<div class="product-foot"><b class="product-price">${money(item.price)}</b><button class="quick-add" type="button" data-add-product="${escapeHtml(item.id)}" ${stock < 1 ? 'disabled' : ''}>${stock < 1 ? 'Нет в наличии' : '+ В корзину'}</button></div><p class="stock-note">${stock > 0 ? `Остаток: ${stock} шт.` : 'Сейчас нет в наличии'}</p></div>
    </article>`;
  }

  function bindImageFallbacks(root) {
    $$('img', root).forEach((image) => image.addEventListener('error', () => image.classList.add('image-failed'), { once: true }));
  }

  function renderHomeProducts() {
    let recommended = products.filter((item) => number(item.stock_quantity ?? item.stock) > 0 && [pet.species, 'all'].includes(normalizeSpecies(item)) && !(isDemo(item) && allergenWords().length && $('#home-allergen-toggle').checked && matchesAllergen(item)));
    if (!recommended.length) recommended = products.filter((item) => number(item.stock_quantity ?? item.stock) > 0 && [pet.species, 'all'].includes(normalizeSpecies(item)));
    const items = recommended.slice(0, 4);
    $('#home-products').innerHTML = items.map(productCard).join('') || '<p class="muted-copy">Товары появятся после подключения API.</p>';
    bindImageFallbacks($('#home-products'));
  }

  function renderCatalog() {
    if (!$('#catalog-products')) return;
    const query = $('#catalog-query').value.trim().toLocaleLowerCase('ru');
    const species = $('#catalog-species').value;
    const category = $('#catalog-category').value;
    const maxPrice = number($('#catalog-price').value) || 15000;
    const age = $('input[name="age-filter"]:checked')?.value || '';
    const mood = $('input[name="mood-filter"]:checked')?.value || '';
    const allergenFilter = $('#catalog-allergen-toggle').checked;
    let visible = products.filter((item) => {
      const itemSpecies = normalizeSpecies(item);
      const searchable = `${item.name || ''} ${item.description || ''} ${item.brand || ''}`.toLocaleLowerCase('ru');
      if (query && !searchable.includes(query)) return false;
      if (species && ![species, 'all'].includes(itemSpecies)) return false;
      if (category && (item.category_slug || item.category) !== category) return false;
      if (number(item.price) > maxPrice || number(item.stock_quantity ?? item.stock) < 1) return false;
      if (age && isDemo(item) && item.age_group !== age && item.age_group !== 'all') return false;
      if (mood && isDemo(item) && item.temperament !== mood) return false;
      if ($('#diet-grain').checked && isDemo(item) && !item.grain_free) return false;
      if ($('#diet-hypo').checked && isDemo(item) && !item.hypoallergenic) return false;
      if ($('#diet-sterilized').checked && isDemo(item) && !item.sterilized) return false;
      if (allergenFilter && allergenWords().length && isDemo(item) && matchesAllergen(item)) return false;
      return true;
    });
    const sort = $('#catalog-sort').value;
    if (sort === 'price_asc') visible.sort((a, b) => number(a.price) - number(b.price));
    if (sort === 'price_desc') visible.sort((a, b) => number(b.price) - number(a.price));
    if (sort === 'name') visible.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'));
    $('#price-output').textContent = money(maxPrice);
    $('#catalog-count').textContent = `Найдено ${visible.length} ${visible.length === 1 ? 'товар' : 'товаров'}${usingDemoCatalog ? ' · демо' : ''}`;
    $('#catalog-products').innerHTML = visible.map(productCard).join('');
    $('#catalog-empty').classList.toggle('hide', visible.length > 0);
    bindImageFallbacks($('#catalog-products'));
    syncPetLabels();
  }

  function openProduct(id) {
    activeProduct = products.find((item) => String(item.id) === String(id));
    if (!activeProduct) return;
    selectedVariantPrice = number(activeProduct.price);
    renderProductDetail(activeProduct);
    navigate('product');
  }

  function renderProductDetail(item) {
    const details = isDemo(item);
    const variants = details ? (item.weight_options || [{ label: '1 шт.', price: item.price }]) : [{ label: 'Обычная упаковка', price: item.price }];
    const speciesLabel = ({ cat: 'кошек', dog: 'собак', all: 'питомцев' })[normalizeSpecies(item)] || 'питомцев';
    const meatShare = details ? number(item.meat_percentage) : 0;
    const vegetableShare = details ? number(item.vegetable_percentage) : 0;
    $('#product-detail').innerHTML = `<div class="detail-visual"><img src="${escapeHtml(item.image_url || 'assets/product-food.svg')}" alt="${escapeHtml(item.name)}"><span class="fallback-art" aria-hidden="true">🐾</span><span class="product-badge">${details ? 'ДЕМО-ПРИМЕР' : 'ТОВАР КАТАЛОГА'}</span></div>
      <div class="detail-info"><span class="safe-badge">${details ? '✓ Пример подбора · проверь состав' : `✓ Для ${speciesLabel}`}</span><div class="eyebrow">${escapeHtml(item.brand || item.category_name || 'ANIMAL CARE')}</div><h1 id="product-title">${escapeHtml(item.name)}</h1><div class="detail-rating">★★★★★ <b>4.9</b> <span>· отзывы в макете демонстрационные</span></div><p class="detail-copy">${escapeHtml(item.description || 'Информация о товаре из каталога Animal Care.')}</p><span class="detail-label">ВЫБЕРИ ВАРИАНТ</span><div class="weight-options">${variants.map((variant, index) => `<button type="button" class="weight-option ${index === 0 ? 'is-selected' : ''}" data-weight-index="${index}" data-weight-price="${number(variant.price)}">${escapeHtml(variant.label)}</button>`).join('')}</div><div class="detail-buy"><b id="detail-price" class="product-price">${money(variants[0]?.price ?? item.price)}</b><button class="button button-primary" type="button" data-add-product="${escapeHtml(item.id)}">Добавить в корзину <span>＋</span></button></div><button class="text-link" type="button" data-action="ar-preview">▣ Примерить размер · демо</button><p class="disclaimer">${details ? 'Фасовки и цены — пример макета. Реальные варианты должны прийти из API.' : 'Показана цена стандартной упаковки из API.'}</p></div>
      <article class="feature-card nutrition-card"><div class="nutrition-head"><div><span class="eyebrow">${details ? 'ДЕМО-ИНФОГРАФИКА' : 'СОСТАВ ТОВАРА'}</span><h2>Разбор состава</h2><small class="muted-copy">${details ? 'Пример для макета. Не заменяет данные на упаковке.' : 'В API пока нет сведений о доле ингредиентов.'}</small></div><span class="nutrition-score">${details ? escapeHtml(item.ai_score || '9.4') : '—'}</span></div><div class="nutrition-bar"><span style="width:${meatShare}%"></span><span style="width:${vegetableShare}%"></span><span style="flex:1"></span></div><div class="nutrition-legend"><div><b>${details ? `${meatShare}%` : 'Нет данных'} · основной компонент</b><small>${details ? 'Демо-данные макета' : 'Не получено из API'}</small></div><div><b>${details ? `${vegetableShare}%` : 'Нет данных'} · добавки</b><small>${details ? 'Пример визуализации' : 'Не получено из API'}</small></div><div><b>Проверь этикетку</b><small>Состав может меняться</small></div></div></article>
      <div class="review-area"><span class="eyebrow">ОТЗЫВЫ ХВОСТАТЫХ ТЕСТИРОВЩИКОВ</span><h2>Мнения друзей</h2><div class="review-grid"><article class="review-card"><b>Рекс · корги · ★★★★★</b><p>«С радостью встретил упаковку. Это пример отзыва для макета.»</p><small>Демо-отзыв, не отзыв покупателя</small></article><article class="review-card"><b>Барсик · мейн-кун · ★★★★★</b><p>«Хозяину понравилось, что описание легко найти.»</p><small>Демо-отзыв, не отзыв покупателя</small></article><article class="review-card"><b>Луна · британская · ★★★★★</b><p>«Люблю уютные вещи и тихие вечера.»</p><small>Демо-отзыв, не отзыв покупателя</small></article></div></div>`;
    bindImageFallbacks($('#product-detail'));
  }

  function getLocalCart() { return readJson(STORAGE.cart, []); }
  function saveLocalCart(items) { localStorage.setItem(STORAGE.cart, JSON.stringify(items)); }
  async function addProduct(id) {
    const item = products.find((product) => String(product.id) === String(id));
    if (!item) return;
    if (token && !isDemo(item)) {
      try {
        const data = await api('/cart/items', { method: 'POST', body: JSON.stringify({ product_id: Number(item.id), quantity: 1 }) });
        serverCart = data.cart?.items || serverCart;
        updateBadge();
        showToast('Товар добавлен в вашу корзину.');
        return;
      } catch (error) { showToast(error.message); return; }
    }
    const cart = getLocalCart();
    const amount = isDemo(item) && activeProduct && String(activeProduct.id) === String(item.id) ? selectedVariantPrice : number(item.price);
    const existing = cart.find((line) => String(line.id) === String(item.id) && number(line.price) === amount);
    if (existing) existing.quantity += 1;
    else cart.push({ id: item.id, name: item.name, price: amount, image_url: item.image_url, quantity: 1, localOnly: true });
    saveLocalCart(cart);
    updateBadge();
    showToast('Добавлено в демонстрационную корзину.');
  }

  async function refreshCart() {
    if (token) {
      try {
        const data = await api('/cart');
        serverCart = data.cart?.items || [];
      } catch (error) {
        serverCart = [];
        if (/токен|сессия|войдите/i.test(error.message)) { token = ''; localStorage.removeItem(STORAGE.token); }
      }
    } else serverCart = [];
    renderCart();
  }

  function combinedCart() {
    return [
      ...serverCart.map((line) => ({ ...line, source: 'server', price: number(line.price), quantity: number(line.quantity) })),
      ...getLocalCart().map((line) => ({ ...line, source: 'local', price: number(line.price), quantity: number(line.quantity) }))
    ];
  }

  function updateBadge() {
    const count = combinedCart().reduce((sum, item) => sum + number(item.quantity), 0);
    $('#cart-badge').textContent = String(count);
    $('#mobile-cart-badge').textContent = String(count);
  }

  function renderCart() {
    const lines = combinedCart();
    updateBadge();
    const root = $('#cart-items');
    if (!lines.length) {
      root.innerHTML = '<div class="empty-cart"><span>🧺</span><h2>Корзина пока пустая</h2><p>Добавь товар из каталога или собери небольшой набор.</p><button type="button" class="button button-primary" data-route="catalog">Перейти в каталог →</button></div>';
    } else {
      root.innerHTML = lines.map((item) => `<article class="cart-item"><div class="cart-thumb"><img src="${escapeHtml(item.image_url || 'assets/product-food.svg')}" alt="" loading="lazy"><span class="cart-fallback" aria-hidden="true">🐾</span></div><div><h3>${escapeHtml(item.name)}</h3><small>${item.source === 'local' ? 'Демо-позиция' : 'Товар магазина'} · ${money(item.price)} / шт.</small><div class="quantity-control"><button type="button" data-quantity="-1" data-id="${escapeHtml(item.id)}" data-source="${item.source}" aria-label="Уменьшить количество">−</button><span>${item.quantity}</span><button type="button" data-quantity="1" data-id="${escapeHtml(item.id)}" data-source="${item.source}" aria-label="Увеличить количество">＋</button></div></div><div class="cart-item-price">${money(item.price * item.quantity)}<button class="remove-item" type="button" data-remove="${escapeHtml(item.id)}" data-source="${item.source}">Удалить</button></div></article>`).join('');
    }
    bindImageFallbacks(root);
    const hasLocal = lines.some((item) => item.source === 'local');
    const realCount = lines.filter((item) => item.source === 'server').length;
    const note = $('#cart-demo-note');
    if (hasLocal) {
      note.classList.remove('hide');
      note.textContent = 'В корзине есть демо-позиции. Их нельзя отправить как реальный заказ через текущий API.';
    } else if (usingDemoCatalog) {
      note.classList.remove('hide');
      note.textContent = 'Показаны демонстрационные функции. Для реального заказа нужен доступный API и вход в аккаунт.';
    } else if (!usingDemoCatalog) note.classList.add('hide');
    $('#cart-mode-badge').textContent = hasLocal ? 'Демо-корзина' : realCount ? 'Подключено к API' : 'Корзина покупок';
    $('#checkout-form').querySelector('button[type="submit"]').disabled = hasLocal || !token || !realCount;
    $('#checkout-form').querySelector('button[type="submit"]').textContent = hasLocal ? 'Для демо-позиций заказ недоступен' : !token ? 'Войди для оформления заказа' : !realCount ? 'Добавь товар в корзину' : 'Оформить заказ →';
    updateCartSummary(lines);
  }

  function updateCartSummary(lines = combinedCart()) {
    const subtotal = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const delivery = $('input[name="delivery"]:checked')?.value === 'sos' ? 299 : 0;
    const charity = $('#charity-toggle').checked ? 250 : 0;
    const maxPoints = Math.min(number(pet.bonusPaws), Math.floor(subtotal / 10));
    const pointsRange = $('#points-range');
    pointsRange.max = String(maxPoints);
    pointsRange.value = String(Math.min(number(pointsRange.value), maxPoints));
    const points = number(pointsRange.value);
    $('#points-value').textContent = `−${money(points)}`;
    $('#summary-items').textContent = money(subtotal);
    $('#summary-delivery').textContent = delivery ? money(delivery) : 'Бесплатно';
    $('#summary-charity').textContent = money(charity);
    $('#summary-points').textContent = `−${money(points)}`;
    $('#summary-total').textContent = money(Math.max(0, subtotal + delivery + charity - points));
    $$('.delivery-option').forEach((option) => option.classList.toggle('is-selected', $('input', option).checked));
  }

  async function changeCartItem(id, source, delta, remove = false) {
    if (source === 'server') {
      const line = serverCart.find((item) => String(item.id) === String(id));
      if (!line) return;
      try {
        if (remove || number(line.quantity) + delta < 1) await api(`/cart/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
        else await api(`/cart/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ quantity: number(line.quantity) + delta }) });
        await refreshCart();
      } catch (error) { showToast(error.message); }
      return;
    }
    const cart = getLocalCart();
    const index = cart.findIndex((item) => String(item.id) === String(id));
    if (index < 0) return;
    if (remove || cart[index].quantity + delta < 1) cart.splice(index, 1);
    else cart[index].quantity += delta;
    saveLocalCart(cart);
    renderCart();
  }

  function syncPetLabels() {
    const speciesName = pet.species === 'dog' ? 'собака' : 'кошка';
    const allergens = allergenWords();
    $('#header-pet-name').textContent = pet.name || 'Питомец';
    $('#home-products-title').textContent = `Подобрано для ${pet.name || 'питомца'}`;
    $('#home-pet-line').textContent = `Активный профиль: ${pet.name || 'Питомец'}${pet.breed ? ` · ${pet.breed}` : ''}`;
    $('#catalog-pet-line').textContent = `Подбираем для ${pet.name || 'питомца'} · ${speciesName}`;
    $('#scanner-pet-name').textContent = `${pet.name || 'Питомец'} · особенности задаются в профиле`;
    $('#allergen-summary').textContent = allergens.length ? `Исключаемые ингредиенты: ${allergens.join(', ')} · демо-настройка` : 'Особенности питания не указаны.';
    $('#catalog-allergen-line').textContent = allergens.length ? `Демо-фильтр: ${allergens.join(', ')}` : 'Ингредиенты для исключения не указаны.';
    $('#home-allergen-toggle').checked = $('#catalog-allergen-toggle').checked;
  }

  async function openPetDialog() {
    const form = $('#pet-form');
    for (const [key, value] of Object.entries({ name: pet.name || '', species: pet.species || 'cat', breed: pet.breed || '', age: pet.age || '', weight: pet.weight || '', allergens: pet.allergens || '' })) {
      if (form.elements[key]) form.elements[key].value = value;
    }
    const choiceField = $('#pet-choice-field');
    choiceField.classList.toggle('hide', !token);
    if (token) {
      try {
        const data = await api('/pets');
        availablePets = data.items || [];
        const choice = $('#pet-choice');
        choice.innerHTML = '<option value="new">＋ Создать профиль</option>' + availablePets.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}${item.breed ? ` · ${escapeHtml(item.breed)}` : ''}</option>`).join('');
        choice.value = availablePets.some((item) => String(item.id) === String(pet.id)) ? String(pet.id) : 'new';
      } catch { availablePets = []; }
    }
    $('#pet-dialog').showModal();
  }

  function fillPetForm(item) {
    const form = $('#pet-form');
    if (!item) {
      for (const [key, value] of Object.entries({ name: '', species: 'cat', breed: '', age: '', weight: '', allergens: '' })) form.elements[key].value = value;
      return;
    }
    const age = item.birth_date ? ageFromDate(item.birth_date) : item.age || '';
    for (const [key, value] of Object.entries({ name: item.name || '', species: item.species || 'cat', breed: item.breed || '', age, weight: item.weight_kg || item.weight || '', allergens: item.allergens || '' })) form.elements[key].value = value;
  }

  async function loadPetProfile() {
    const root = $('#passport-card');
    if (token) {
      try {
        const data = await api('/pets');
        const pets = data.items || [];
        const selected = pets.find((item) => String(item.id) === String(pet.id)) || pets[0];
        if (selected) {
          pet = { ...pet, ...selected, name: selected.name, age: selected.birth_date ? ageFromDate(selected.birth_date) : pet.age, isDemo: false };
          localStorage.setItem(STORAGE.pet, JSON.stringify(pet));
        }
      } catch { /* Profile editing stays available in local demo mode. */ }
    }
    const emoji = pet.species === 'dog' ? '🐕' : '🐈';
    const allergens = allergenWords();
    root.innerHTML = `<div class="pet-avatar">${emoji}</div><span class="eyebrow">${pet.isDemo ? 'ДЕМО-ПАСПОРТ' : 'ПРОФИЛЬ ИЗ АККАУНТА'}</span><h2>${escapeHtml(pet.name || 'Питомец')}</h2><p>${escapeHtml(pet.breed || (pet.species === 'dog' ? 'Собака' : 'Кошка'))}</p><div class="pet-fact"><span>Возраст</span><b>${escapeHtml(pet.age || '—')} ${pet.age ? 'лет' : ''}</b></div><div class="pet-fact"><span>Вес</span><b>${escapeHtml(pet.weight_kg || pet.weight || '—')} ${pet.weight_kg || pet.weight ? 'кг' : ''}</b></div><div class="pet-fact"><span>Вид</span><b>${pet.species === 'dog' ? 'Собака' : 'Кошка'}</b></div><div class="eyebrow" style="margin-top:13px">НЕЖЕЛАТЕЛЬНЫЕ ИНГРЕДИЕНТЫ · ДЕМО</div><div class="allergen-tags">${allergens.map((word) => `<span class="allergen-tag">Без ${escapeHtml(word)}</span>`).join('') || '<span class="allergen-tag">Не указаны</span>'}</div><button type="button" class="button button-outline button-block" style="margin-top:16px" data-action="open-pet">Изменить данные</button>`;
    syncPetLabels();
  }

  async function renderAccount() {
    const authPanel = $('#auth-panel');
    const accountPanel = $('#account-panel');
    if (!token) {
      authPanel.classList.remove('hide');
      accountPanel.classList.add('hide');
      return;
    }
    try {
      const [ordersData, petsData] = await Promise.all([api('/orders/my'), api('/pets')]);
      authPanel.classList.add('hide');
      accountPanel.classList.remove('hide');
      const user = readJson('animalCareUser', {});
      $('#account-user').innerHTML = `<span class="eyebrow">АККАУНТ ПОДКЛЮЧЁН</span><h2>${escapeHtml(user.full_name || user.email || 'Покупатель')}</h2><p class="muted-copy">${escapeHtml(user.email || '')}</p><p class="muted-copy">Питомцев в аккаунте: ${(petsData.items || []).length}</p>`;
      const orders = ordersData.items || [];
      $('#account-orders-list').innerHTML = orders.length ? orders.map((order) => `<article class="account-order"><b>Заказ №${escapeHtml(order.id)}</b><span>${money(order.total_amount)}</span><small>${escapeHtml(order.status || 'создан')}</small></article>`).join('') : '<p class="muted-copy">Заказов пока нет.</p>';
    } catch (error) {
      $('#auth-message').textContent = `Не удалось загрузить аккаунт: ${error.message}`;
      authPanel.classList.remove('hide');
      accountPanel.classList.add('hide');
      token = '';
      localStorage.removeItem(STORAGE.token);
    }
  }

  async function migrateGuestCart() {
    const guest = getLocalCart();
    const remaining = [];
    for (const line of guest) {
      const live = products.find((item) => String(item.id) === String(line.id) && !isDemo(item));
      if (!live) { remaining.push(line); continue; }
      try {
        await api('/cart/items', { method: 'POST', body: JSON.stringify({ product_id: Number(live.id), quantity: number(line.quantity) }) });
      } catch { remaining.push(line); }
    }
    saveLocalCart(remaining);
  }

  function ageFromDate(date) {
    const birth = new Date(date);
    if (Number.isNaN(birth.getTime())) return pet.age;
    return Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
  }

  function renderBoxProducts() {
    const productsForBox = products.filter((item) => boxCategory === 'all' || (item.category_slug || item.category) === boxCategory).slice(0, 6);
    $('#box-products').innerHTML = productsForBox.map((item) => `<article class="product-card"><button class="product-visual" type="button" data-box-add="${escapeHtml(item.id)}" aria-label="Добавить ${escapeHtml(item.name)} в набор"><span class="product-badge">${escapeHtml(item.category_name || item.category || 'В БОКС')}</span><img src="${escapeHtml(item.image_url || 'assets/product-food.svg')}" alt="${escapeHtml(item.name)}" loading="lazy"><span class="fallback-art">🐾</span></button><div class="product-info"><div class="product-meta">${escapeHtml(item.category_name || 'ДЛЯ ПИТОМЦА')}</div><h3 class="product-name">${escapeHtml(item.name)}</h3><div class="product-foot"><b class="product-price">${money(item.price)}</b><button class="quick-add" type="button" data-box-add="${escapeHtml(item.id)}">＋ В бокс</button></div></div></article>`).join('');
    bindImageFallbacks($('#box-products'));
  }

  function saveBox() { localStorage.setItem(STORAGE.box, JSON.stringify(chosenBox)); }
  function addBoxItem(id) {
    const item = products.find((product) => String(product.id) === String(id));
    if (!item) return;
    if (chosenBox.length >= 6) { showToast('В наборе уже 6 товаров. Удали один, чтобы заменить.'); return; }
    chosenBox.push({ id: item.id, name: item.name, price: number(item.price), image_url: item.image_url });
    saveBox();
    renderBoxSummary();
  }

  function renderBoxSummary() {
    const count = chosenBox.length;
    const subtotal = chosenBox.reduce((sum, item) => sum + number(item.price), 0);
    const total = Math.round(subtotal * .8);
    $('#box-progress-label').textContent = `Заполнено ${count} из 6 слотов`;
    $('#box-progress-percent').textContent = `${Math.round(count / 6 * 100)}%`;
    $('#box-progress-bar').style.width = `${count / 6 * 100}%`;
    $('#box-slots').innerHTML = chosenBox.map((item, index) => `<div class="box-slot"><span>${escapeHtml(item.name)} · ${money(item.price)}</span><button type="button" data-remove-box="${index}" aria-label="Убрать из бокса">×</button></div>`).join('') || '<small class="muted-copy">Выбери до 6 товаров.</small>';
    $('#box-subtotal').textContent = money(subtotal);
    $('#box-total').textContent = money(total);
  }

  function saveBoxToCart() {
    if (!chosenBox.length) { showToast('Сначала выбери хотя бы один товар.'); return; }
    const subtotal = chosenBox.reduce((sum, item) => sum + number(item.price), 0);
    const line = { id: `box-${Date.now()}`, name: `Mystery Box для ${pet.name || 'питомца'} · ${chosenBox.length} товара`, price: Math.round(subtotal * .8), quantity: 1, image_url: 'assets/product-toy.svg', localOnly: true, note: $('#box-message').value.trim() };
    const cart = getLocalCart();
    cart.push(line);
    saveLocalCart(cart);
    updateBadge();
    showToast('Набор сохранён в демо-корзине. Текущий API не принимает составные боксы.');
  }

  function analyzeLabel() {
    const text = `${$('#scanner-brand').value} ${$('#scanner-text').value}`.trim().toLocaleLowerCase('ru');
    if (!text) { showToast('Добавь название продукта или вставь состав.'); return; }
    const checks = [
      { label: 'Сахар / sugar', terms: ['сахар', 'sugar', 'глюкоз'] },
      { label: 'Пшеница / глютен', terms: ['пшениц', 'глютен', 'wheat', 'gluten'] },
      { label: 'Кукуруза', terms: ['кукуруз', 'corn'] },
      { label: 'Соя', terms: ['соя', 'soy'] },
      { label: 'Курица', terms: ['куриц', 'chicken', 'птиц'] }
    ];
    const found = checks.filter((check) => check.terms.some((word) => text.includes(word)));
    const personal = found.filter((check) => allergenWords().some((allergen) => (check.terms.some((word) => allergen.includes(word) || word.includes(allergen)) || allergen.includes(check.label.toLocaleLowerCase('ru')))));
    const result = $('#scanner-result');
    result.classList.remove('hide');
    result.innerHTML = `<span class="eyebrow">ПРИМЕР РАЗБОРА ПО СЛОВАРЮ</span><h2>${found.length ? 'В тексте найдены слова для проверки' : 'Совпадения в демо-словаре не найдены'}</h2><p class="muted-copy">Это не анализ состава: программа только ищет несколько слов в введённом тексте. Фото автоматически не распознаётся.</p><div class="scan-flags">${found.map((check) => `<span class="scan-flag ${personal.includes(check) ? '' : 'is-clear'}">${personal.includes(check) ? 'Проверь с профилем: ' : 'Найдено: '}${escapeHtml(check.label)}</span>`).join('') || '<span class="scan-flag is-clear">Совпадений нет в коротком демо-словаре</span>'}</div><p class="disclaimer">Составы и индивидуальная переносимость различаются. Проверь всю этикетку и обсуди ограничения питания с ветеринаром.</p><button type="button" class="button button-outline" data-route="catalog">Открыть каталог</button>`;
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function submitCheckout(event) {
    event.preventDefault();
    const lines = combinedCart();
    if (!token) { showToast('Для настоящего заказа сначала войди в аккаунт.'); return; }
    if (!lines.length) { showToast('Добавь товары в корзину.'); return; }
    if (lines.some((item) => item.source !== 'server')) { showToast('Удали демо-позиции: серверный заказ принимает товары из каталога API.'); return; }
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      const data = await api('/orders', { method: 'POST', body: JSON.stringify(body) });
      showToast(`Заказ №${data.order.id} оформлен через API.`);
      event.currentTarget.reset();
      await refreshCart();
    } catch (error) { showToast(error.message); }
  }

  document.addEventListener('click', async (event) => {
    const route = event.target.closest('[data-route]');
    if (route) { event.preventDefault(); navigate(route.dataset.route); return; }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'open-pet') { openPetDialog(); return; }
    if (action === 'close-pet') { $('#pet-dialog').close(); return; }
    if (action === 'logout') { token = ''; localStorage.removeItem(STORAGE.token); localStorage.removeItem('animalCareUser'); serverCart = []; renderAccount(); updateBadge(); showToast('Ты вышла из аккаунта.'); return; }
    if (action === 'sos') { navigate('cart'); $('input[name="delivery"][value="sos"]').checked = true; updateCartSummary(); showToast('SOS — демо-режим. Реальная доставка не подключена.'); return; }
    if (action === 'reset-filters') { $('#catalog-query').value = ''; $('#catalog-species').value = ''; $('#catalog-category').value = ''; $('#catalog-price').value = '15000'; $('#diet-grain').checked = false; $('#diet-hypo').checked = false; $('#diet-sterilized').checked = false; $('input[name="age-filter"][value=""]').checked = true; $('input[name="mood-filter"][value=""]').checked = true; renderCatalog(); return; }
    if (action === 'analyze-label') { analyzeLabel(); return; }
    if (action === 'save-box') { saveBoxToCart(); return; }
    if (action === 'ar-preview') { showToast('AR-примерка пока только нарисована в макете.'); return; }
    if (action === 'repeat-food') { showToast('Повтор заказа и скидка 5% пока демонстрационные.'); return; }
    if (action === 'care-reminder') { const reminders = readJson(STORAGE.reminders, []); reminders.push({ date: new Date().toISOString(), name: pet.name }); localStorage.setItem(STORAGE.reminders, JSON.stringify(reminders)); showToast('Напоминание сохранено в этом браузере.'); return; }
    const open = event.target.closest('[data-open-product]');
    if (open) { openProduct(open.dataset.openProduct); return; }
    const add = event.target.closest('[data-add-product]');
    if (add) { await addProduct(add.dataset.addProduct); return; }
    const addBox = event.target.closest('[data-box-add]');
    if (addBox) { addBoxItem(addBox.dataset.boxAdd); return; }
    const removeBox = event.target.closest('[data-remove-box]');
    if (removeBox) { chosenBox.splice(number(removeBox.dataset.removeBox), 1); saveBox(); renderBoxSummary(); return; }
    const qty = event.target.closest('[data-quantity]');
    if (qty) { await changeCartItem(qty.dataset.id, qty.dataset.source, number(qty.dataset.quantity)); return; }
    const remove = event.target.closest('[data-remove]');
    if (remove) { await changeCartItem(remove.dataset.remove, remove.dataset.source, 0, true); return; }
    const weight = event.target.closest('[data-weight-index]');
    if (weight) { $$('.weight-option').forEach((button) => button.classList.toggle('is-selected', button === weight)); selectedVariantPrice = number(weight.dataset.weightPrice); $('#detail-price').textContent = money(selectedVariantPrice); return; }
    const mode = event.target.closest('[data-box-mode]');
    if (mode) { boxMode = mode.dataset.boxMode; $$('[data-box-mode]').forEach((button) => button.classList.toggle('is-selected', button === mode)); if (boxMode === 'surprise') { chosenBox = products.filter((item) => number(item.stock_quantity ?? item.stock) > 0).slice(0, 4).map((item) => ({ id: item.id, name: item.name, price: number(item.price), image_url: item.image_url })); saveBox(); renderBoxSummary(); } return; }
    const chip = event.target.closest('[data-box-category]');
    if (chip) { boxCategory = chip.dataset.boxCategory; $$('[data-box-category]').forEach((button) => button.classList.toggle('is-selected', button === chip)); renderBoxProducts(); }
  });

  $('#header-search').addEventListener('submit', (event) => { event.preventDefault(); $('#catalog-query').value = $('#header-query').value.trim(); navigate('catalog'); renderCatalog(); });
  $('#catalog-query').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderCatalog, 180); });
  ['catalog-species', 'catalog-category', 'catalog-price', 'catalog-sort', 'catalog-allergen-toggle'].forEach((id) => $(`#${id}`).addEventListener('input', renderCatalog));
  ['diet-grain', 'diet-hypo', 'diet-sterilized'].forEach((id) => $(`#${id}`).addEventListener('change', renderCatalog));
  $('#catalog-allergen-toggle').addEventListener('change', renderHomeProducts);
  $$('input[name="age-filter"],input[name="mood-filter"]').forEach((input) => input.addEventListener('change', renderCatalog));
  $('#home-allergen-toggle').addEventListener('change', (event) => { $('#catalog-allergen-toggle').checked = event.target.checked; renderCatalog(); renderHomeProducts(); });
  $$('input[name="delivery"]').forEach((input) => input.addEventListener('change', () => updateCartSummary()));
  $('#charity-toggle').addEventListener('change', () => updateCartSummary());
  $('#points-range').addEventListener('input', () => updateCartSummary());
  $('#checkout-form').addEventListener('submit', submitCheckout);
  $('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const mode = form.dataset.mode || 'login';
    const body = Object.fromEntries(new FormData(form));
    if (mode === 'login') { delete body.full_name; delete body.phone; }
    try {
      const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(body) });
      token = data.token;
      localStorage.setItem(STORAGE.token, token);
      localStorage.setItem('animalCareUser', JSON.stringify(data.user || {}));
      await migrateGuestCart();
      await refreshCart();
      await renderAccount();
      showToast(mode === 'login' ? 'Ты вошла в аккаунт.' : 'Аккаунт создан.');
    } catch (error) {
      $('#auth-message').textContent = error.message;
    }
  });
  $$('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => {
    const registering = button.dataset.authMode === 'register';
    $('#auth-form').dataset.mode = registering ? 'register' : 'login';
    $$('.auth-name,.auth-phone').forEach((field) => field.classList.toggle('hide', !registering));
    $('#auth-form [name="full_name"]').required = registering;
    $('#auth-form [name="password"]').autocomplete = registering ? 'new-password' : 'current-password';
    $('#auth-form button[type="submit"]').textContent = registering ? 'Создать аккаунт' : 'Войти';
    $$('[data-auth-mode]').forEach((item) => item.classList.toggle('is-selected', item === button));
    $('#auth-message').textContent = registering ? 'Для регистрации нужны имя, email и пароль.' : 'Войди, чтобы подключить корзину и историю заказов.';
  }));
  $('#portion-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const weight = Number($('#portion-weight').value);
    if (!Number.isFinite(weight) || weight <= 0) { showToast('Введи вес больше нуля.'); return; }
    const dog = $('#portion-species').value === 'dog';
    const age = $('#portion-age').value;
    const factor = age === 'young' ? 1.25 : age === 'senior' ? .85 : 1;
    const low = Math.round(weight * (dog ? 24 : 18) * factor);
    const high = Math.round(weight * (dog ? 32 : 25) * factor);
    $('#portion-result').textContent = `Примерный диапазон: ${low}–${high} г в день для ${weight} кг.`;
  });
  $('#pet-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const selectedPet = availablePets.find((item) => String(item.id) === $('#pet-choice').value);
    const creating = token && $('#pet-choice').value === 'new';
    const updated = { ...pet, ...(selectedPet || {}), name: form.name.trim(), species: form.species, breed: form.breed.trim(), age: Number(form.age) || 0, weight: Number(form.weight) || 0, allergens: form.allergens.trim(), isDemo: !selectedPet };
    if (creating) {
      try {
        const data = await api('/pets', { method: 'POST', body: JSON.stringify({ name: updated.name, species: updated.species, breed: updated.breed, weight_kg: updated.weight || undefined, notes: updated.allergens ? `Нежелательные ингредиенты (демо-настройка): ${updated.allergens}` : undefined }) });
        Object.assign(updated, data.item || {}, { id: data.item?.id, isDemo: false });
        showToast('Питомец сохранён в аккаунте. Аллергены хранятся только в этом браузере.');
      } catch (error) { showToast(`В API не сохранено. Профиль останется локальным: ${error.message}`); }
    } else if (token && selectedPet) showToast('Питомец выбран. Дополнительные настройки сохранены только в этом браузере.');
    else if (token) showToast('Профиль питомца сохранён только в этом браузере.');
    else showToast('Демо-профиль сохранён в этом браузере.');
    pet = updated;
    localStorage.setItem(STORAGE.pet, JSON.stringify(pet));
    $('#pet-dialog').close();
    syncPetLabels();
    renderCatalog();
    renderHomeProducts();
    if ($('#passport').classList.contains('is-active')) loadPetProfile();
  });
  $('#pet-choice').addEventListener('change', (event) => {
    const selected = availablePets.find((item) => String(item.id) === event.target.value);
    fillPetForm(selected || null);
  });
  $('#scanner-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    $('#scanner-file-name').textContent = `${file.name} · фото не распознаётся автоматически`;
    if (file.size > 5 * 1024 * 1024) { showToast('Выбери файл меньше 5 МБ.'); event.target.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => { $('#scanner-preview').classList.remove('hide'); $('#scanner-preview').innerHTML = `<img src="${reader.result}" alt="Предпросмотр выбранной этикетки">`; };
    reader.readAsDataURL(file);
  });

  window.addEventListener('hashchange', () => navigate(location.hash.slice(1) || 'home', false));
  window.addEventListener('popstate', () => navigate(location.hash.slice(1) || 'home', false));
  syncPetLabels();
  renderBoxSummary();
  updateBadge();
  loadProducts();
  if (location.hash) navigate(location.hash.slice(1), false);
})();
