(() => {
  'use strict';

  const localApi = ['5500', '5501'].includes(location.port)
    ? `${location.protocol}//${location.hostname}:3000/api`
    : '/api';
  const API = localApi;
  const KEYS = { token: 'animalCareToken', user: 'animalCareUser', pet: 'animalCareActivePet' };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const number = (value) => Number(value) || 0;
  const money = (value) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(number(value))} ₸`;

  let token = false;
  let user = {};
  let favorites = new Set();
  let activePetId = localStorage.getItem(KEYS.pet) || '';
  let products = [];
  let categories = null;
  let productsLoaded = false;
  let pets = [];
  let cart = { items: [], total_amount: 0 };
  let toastTimer;
  let searchTimer;

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        ...options, credentials: 'include', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
      });
    } catch {
      throw new Error('Не удаётся подключиться к API. Проверь, что сервер Animal Care запущен.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || 'Не удалось выполнить запрос.');
    return data;
  }

  function toast(message, kind = '') {
    const element = $('#toast');
    element.textContent = message;
    element.className = `toast is-visible${kind ? ` ${kind}` : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { element.className = 'toast'; }, 3400);
  }

  function navigate(route, updateHash = true) {
    const [page, id] = String(route || 'home').replace(/^#/, '').split('/');
    const target = $(`#${CSS.escape(page)}`);
    if (!target || !target.classList.contains('view')) return;
    $$('.view').forEach((view) => view.classList.toggle('is-active', view === target));
    $$('[data-nav]').forEach((link) => link.classList.toggle('is-active', link.dataset.nav === page));
    $('.main-nav').classList.remove('is-open');
    if (updateHash && location.hash.slice(1) !== route) history.pushState(null, '', `#${route}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 'catalog') renderCatalog();
    if (page === 'cart') refreshCart();
    if (page === 'account') loadAccount();
    if (page === 'product' && id) loadProduct(decodeURIComponent(id));
  }

  function imageFor(product) {
    const text = `${product.name || ''} ${product.category_name || ''} ${product.category_slug || ''}`.toLocaleLowerCase('ru');
    // Prefer the product's own local seed image, but replace the old generic
    // placeholders for the two products assigned to Ulzhan.
    if (/шампун/.test(text) && (!product.image_url || /icon-(?:hamster|bone|store)\.png$/i.test(product.image_url))) {
      return 'assets/products/hypoallergenic-shampoo.jpg';
    }
    if (/мис|миска|bowl/.test(text) && (!product.image_url || /icon-(?:hamster|bone|store)\.png$/i.test(product.image_url))) {
      return 'assets/products/double-bowls-stand.jpg';
    }
    if (product.image_url) return escapeHtml(product.image_url);
    if (/игруш|мяч|игра|toy/.test(text)) return 'assets/icon-ball.png';
    if (/уход|гиги|аптек|care/.test(text)) return 'assets/icon-hamster.png';
    if (/мис|аксессуар/.test(text)) return 'assets/icon-store.png';
    return 'assets/icon-bone.png';
  }

  function categoryLabel(product) {
    const labels = { food: 'Корм и лакомства', toys: 'Игрушки', care: 'Уход', accessorie: 'Аксессуары', accessories: 'Аксессуары' };
    return labels[String(product.category_slug || '').toLocaleLowerCase('ru')] || product.category_name || 'Товары для питомцев';
  }

  function orderStatusLabel(status) {
    return ({ pending: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', delivered: 'Доставлен', cancelled: 'Отменён' })[status] || 'Неизвестный статус';
  }

  function productCard(product) {
    const available = number(product.stock_quantity) > 0;
    const image = imageFor(product);
    return `<article class="product-card">
      <button class="product-visual" type="button" data-open-product="${escapeHtml(product.id)}" aria-label="Подробнее: ${escapeHtml(product.name)}"><span class="product-badge">${available ? 'В наличии' : 'Нет в наличии'}</span><img src="${image}" alt="${escapeHtml(product.name)}" data-fallback-image="assets/icon-bone.png" loading="lazy"></button>
      <div class="product-info"><div class="product-meta">${escapeHtml(categoryLabel(product))} · ${product.target_species === 'cat' ? 'Для кошек' : product.target_species === 'dog' ? 'Для собак' : 'Для всех'}</div><h3 class="product-name">${escapeHtml(product.name)}</h3><p class="product-desc">${escapeHtml(product.short_description || product.description || '')}</p>
      <div class="product-foot"><b class="product-price">${money(product.price)}</b><button class="quick-add" type="button" data-add-product="${escapeHtml(product.id)}" ${available ? '' : 'disabled'}>${available ? 'В корзину' : 'Нет в наличии'}</button></div><p class="stock-note">${available ? `Остаток: ${number(product.stock_quantity)} шт.` : 'Сейчас нет в наличии'}</p>
      <button class="fav" type="button" data-fav="${escapeHtml(product.id)}">${favLabel(String(product.id))}</button></div>
    </article>`;
  }

  async function loadProducts() {
    $('#home-products').innerHTML = '<p class="loading-state">Загружаем товары из каталога…</p>';
    try {
      const productsRequest = (async () => {
        const allProducts = [];
        let offset = 0;
        while (true) {
          const data = await api(`/products?limit=100&offset=${offset}`);
          const page = Array.isArray(data.items) ? data.items : [];
          allProducts.push(...page);
          if (page.length < 100) break;
          offset += page.length;
        }
        return allProducts;
      })();
      const [productsResult, categoriesResult] = await Promise.allSettled([productsRequest, api('/categories')]);
      if (productsResult.status === 'rejected') throw productsResult.reason;
      products = productsResult.value;
      categories = categoriesResult.status === 'fulfilled' && Array.isArray(categoriesResult.value.items)
        ? categoriesResult.value.items
        : null;
      const categoryWarning = $('#category-api-warning');
      categoryWarning.hidden = categories !== null;
      categoryWarning.textContent = categories === null
        ? 'Список категорий временно недоступен. Фильтр собран по загруженным товарам.'
        : '';
      productsLoaded = true;
      renderCategoryOptions();
      renderHomeProducts();
      renderCatalog();
    } catch (error) {
      products = [];
      productsLoaded = true;
      $('#home-products').innerHTML = `<div class="error-state" role="alert"><h2>Каталог временно недоступен</h2><p>${escapeHtml(error.message)}</p><button class="button button-primary retry-products" type="button" data-retry-products>Повторить загрузку</button></div>`;
      $('#catalog-products').innerHTML = '';
      $('#catalog-count').textContent = 'Не удалось загрузить каталог';
      $('#catalog-empty').classList.add('hide');
      $('#catalog-error').innerHTML = `<h2>Не удалось загрузить каталог</h2><p>${escapeHtml(error.message)}</p><button class="button button-primary retry-products" type="button" data-retry-products>Повторить загрузку</button>`;
      $('#catalog-error').classList.remove('hide');
    }
  }

  function renderCategoryOptions() {
    const select = $('#catalog-category');
    const selected = select.value;
    const options = categories !== null
      ? categories.map((category) => ({ slug: category.slug, name: category.name, count: Number(category.product_count) }))
      : [...new Map(products.filter((product) => product.category_slug && product.category_name)
        .map((product) => [product.category_slug, { slug: product.category_slug, name: product.category_name }])).values()];
    options.sort((left, right) => String(left.name).localeCompare(String(right.name), 'ru'));
    select.innerHTML = '<option value="">Все категории</option>' + options
      .map((category) => {
        const label = categoryLabel({ category_slug: category.slug, category_name: category.name });
        const count = Number.isFinite(category.count) ? ` (${category.count})` : '';
        return `<option value="${escapeHtml(category.slug)}">${escapeHtml(label + count)}</option>`;
      }).join('');
    select.value = options.some((category) => category.slug === selected) ? selected : '';
  }

  function filteredProducts() {
    const query = $('#catalog-query').value.trim().toLocaleLowerCase('ru');
    const species = $('#catalog-species').value;
    const category = $('#catalog-category').value;
    const minimum = $('#price-min').value ? number($('#price-min').value) : 0;
    const maximum = $('#price-max').value ? number($('#price-max').value) : Infinity;
    const result = products.filter((product) => {
      const text = `${product.name || ''} ${product.description || ''} ${product.category_name || ''}`.toLocaleLowerCase('ru');
      const target = product.target_species || 'all';
      return (!query || text.includes(query)) && (!species || target === species || target === 'all') &&
        (!category || product.category_slug === category) && number(product.price) >= minimum && number(product.price) <= maximum;
    });
    const sort = $('#catalog-sort').value;
    if (sort === 'price_asc') result.sort((a, b) => number(a.price) - number(b.price));
    else if (sort === 'price_desc') result.sort((a, b) => number(b.price) - number(a.price));
    else result.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ru'));
    return result;
  }

  function renderHomeProducts() {
    const available = products.filter((product) => number(product.stock_quantity) > 0).slice(0, 4);
    $('#home-products').innerHTML = available.length
      ? available.map(productCard).join('')
      : '<div class="empty-state"><span class="empty-icon">♡</span><h2>Каталог пока пополняется</h2><p>Здесь появятся товары, как только команда добавит их в базу проекта.</p></div>';
  }

  function renderCatalog() {
    if (!productsLoaded) {
      $('#catalog-count').textContent = 'Загружаем каталог…';
      $('#catalog-products').innerHTML = '<p class="loading-state">Загружаем товары…</p>';
      $('#catalog-empty').classList.add('hide');
      return;
    }
    const results = filteredProducts();
    $('#catalog-count').textContent = `Найдено товаров: ${results.length}`;
    $('#catalog-products').innerHTML = results.map(productCard).join('');
    $('#catalog-empty').classList.toggle('hide', results.length !== 0);
    $('#catalog-empty h2').textContent = products.length ? 'Ничего не найдено' : 'Каталог пока пополняется';
    $('#catalog-empty p').textContent = products.length
      ? 'Попробуй изменить условия поиска или сбросить фильтры.'
      : 'Товары появятся здесь после добавления в базу проекта.';
    $('#catalog-error').classList.add('hide');
  }

  async function loadProduct(id) {
    const root = $('#product-detail');
    root.innerHTML = '<p class="loading-state">Загружаем товар…</p>';
    try {
      const data = await api(`/products/${encodeURIComponent(id)}`);
      const product = data.item;
      if (!product) throw new Error('Товар не найден.');
      const inStock = number(product.stock_quantity) > 0;
      root.innerHTML = `<div class="detail-visual"><img src="${imageFor(product)}" alt="${escapeHtml(product.name)}" data-fallback-image="assets/icon-bone.png"></div><div class="detail-info"><span class="eyebrow">${escapeHtml(categoryLabel(product))}</span><h1 id="product-title">${escapeHtml(product.name)}</h1><p>${escapeHtml(product.description || 'Описание товара не указано.')}</p><p class="detail-stock">${inStock ? `В наличии · ${number(product.stock_quantity)} шт.` : 'Товара сейчас нет в наличии'}</p><div class="detail-buy"><b class="product-price">${money(product.price)}</b><button class="button button-primary" type="button" data-add-product="${escapeHtml(product.id)}" ${inStock ? '' : 'disabled'}>${inStock ? 'Добавить в корзину' : 'Нет в наличии'}</button></div></div>`;
    } catch (error) {
      root.innerHTML = `<div class="error-state"><h2>Не удалось открыть товар</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
  }

  async function addToCart(id) {
    if (!token) {
      toast('Войди или зарегистрируйся, чтобы сохранить корзину.');
      navigate('account');
      return;
    }
    try {
      await api('/cart/items', { method: 'POST', body: JSON.stringify({ product_id: Number(id), quantity: 1 }) });
      toast('Товар добавлен в корзину.', 'success');
      await refreshCart();
    } catch (error) { toast(error.message, 'error'); }
  }

  function updateCartBadge() {
    $('#cart-badge').textContent = String((cart.items || []).reduce((sum, item) => sum + number(item.quantity), 0));
  }

  async function refreshCart() {
    if (!token) {
      cart = { items: [], total_amount: 0 };
      updateCartBadge();
      $('#cart-content').innerHTML = '<div class="empty-state"><h2>Корзина связана с аккаунтом</h2><p>Войди или создай аккаунт, чтобы добавить товары и оформить заказ.</p><button class="button button-primary" type="button" data-route="account">Перейти ко входу</button></div>';
      $('#cart-total').textContent = money(0);
      return;
    }
    try {
      const data = await api('/cart');
      cart = data.cart || { items: [], total_amount: 0 };
      updateCartBadge();
      renderCart();
      if (cart.items.length) {
        const message = $('#checkout-message');
        if (!message.classList.contains('success')) {
          message.textContent = '';
          message.className = 'form-message';
        }
      }
    } catch (error) {
      cart = { items: [], total_amount: 0 };
      updateCartBadge();
      $('#cart-content').innerHTML = `<div class="error-state"><h2>Не удалось загрузить корзину</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
  }

  function renderCart() {
    const items = cart.items || [];
    $('#cart-content').innerHTML = items.length ? items.map((item) => `<article class="cart-line"><img src="${item.image_url ? escapeHtml(item.image_url) : imageFor(item)}" alt="" data-fallback-image="assets/icon-bone.png"><div><h3>${escapeHtml(item.name || item.product_name)}</h3><small>${money(item.price)} за штуку</small><div class="quantity-control"><button type="button" data-cart-delta="-1" data-cart-item="${escapeHtml(item.id)}" aria-label="Уменьшить количество">−</button><b>${number(item.quantity)}</b><button type="button" data-cart-delta="1" data-cart-item="${escapeHtml(item.id)}" aria-label="Увеличить количество">＋</button><button class="remove-item" type="button" data-remove-cart="${escapeHtml(item.id)}">Удалить</button></div></div><b>${money(item.line_total || number(item.price) * number(item.quantity))}</b></article>`).join('')
      : '<div class="empty-state"><span class="empty-icon">▱</span><h2>Корзина пока пуста</h2><p>Выбери товар в каталоге — он появится здесь.</p><button class="button button-primary" type="button" data-route="catalog">Открыть каталог</button></div>';
    $('#cart-total').textContent = money(cart.total_amount);
    $('#checkout-submit').disabled = items.length === 0;
  }

  async function changeCartItem(id, delta, remove = false) {
    const item = (cart.items || []).find((line) => String(line.id) === String(id));
    if (!item) return;
    try {
      if (remove || number(item.quantity) + delta < 1) await api(`/cart/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
      else await api(`/cart/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ quantity: number(item.quantity) + delta }) });
      await refreshCart();
    } catch (error) { toast(error.message, 'error'); }
  }

  async function submitCheckout(event) {
    event.preventDefault();
    if (!token) { navigate('account'); toast('Войди, чтобы оформить заказ.'); return; }
    if (!(cart.items || []).length) { toast('Сначала добавь товар в корзину.'); return; }
    const form = event.currentTarget;
    const button = $('#checkout-submit');
    const message = $('#checkout-message');
    button.disabled = true;
    message.textContent = '';
    try {
      const data = await api('/orders', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      message.className = 'form-message success';
      message.textContent = `Заказ №${data.order?.id || ''} оформлен и сохранён.`;
      form.reset();
      await refreshCart();
      loadAccount();
    } catch (error) { message.textContent = error.message; toast(error.message, 'error'); }
    finally { button.disabled = (cart.items || []).length === 0; }
  }

  async function loadAccount() {
    if (!token) {
      $('#auth-panel').classList.remove('hide');
      $('#account-panel').classList.add('hide');
      $('#active-pet-control').hidden = true;
      $('#admin-entry').classList.add('hide');
      return;
    }
    try {
      const [ordersData, petsData, profile, saved] = await Promise.all([
        api('/orders/my'), api('/pets'), api('/profile'), api('/favorites')
      ]);
      user = profile.user;
      favorites = new Set(saved.ids);
      for (const field of $('#profile-form').elements) {
        if (field.name) field.value = user[field.name] || '';
      }
      renderFavorites();
      pets = Array.isArray(petsData.items) ? petsData.items : [];
      $('#auth-panel').classList.add('hide');
      $('#account-panel').classList.remove('hide');
      $('#admin-entry').classList.toggle('hide', user.role !== 'admin');
      $('#account-user').innerHTML = `${user.avatar_url ? '<img class="avatar" alt="Аватар" src="' + escapeHtml(user.avatar_url) + '" data-fallback-image="assets/icon-hamster.png">' : ''}<h2>${escapeHtml(user.full_name || user.email || 'Покупатель')}</h2><p>${escapeHtml(user.email || '')}</p>`;
      renderPets();
      const orders = Array.isArray(ordersData.items) ? ordersData.items : [];
      $('#orders-list').innerHTML = orders.length ? orders.map((order) => `<article class="order-row"><b>Заказ №${escapeHtml(order.id)}</b><span>${money(order.total_amount)}</span><small>Статус: ${escapeHtml(orderStatusLabel(order.status))} · ${escapeHtml(new Date(order.created_at).toLocaleDateString('ru-RU'))}</small></article>`).join('') : '<p class="muted-copy">Заказов пока нет.</p>';
    } catch (error) {
      toast(error.message, 'error');
      if (/токен|token|авторизац|войдите/i.test(error.message)) signOut(false);
    }
  }

  function renderPets() {
    if (!pets.some((pet) => String(pet.id) === String(activePetId))) activePetId = pets[0] ? String(pets[0].id) : '';
    const active = pets.find((pet) => String(pet.id) === String(activePetId));
    $('#active-pet-control').hidden = !active;
    $('#active-pet-name').textContent = active ? active.name : 'Мои питомцы';
    if (activePetId) localStorage.setItem(KEYS.pet, activePetId); else localStorage.removeItem(KEYS.pet);
    $('#pets-list').innerHTML = pets.length ? pets.map((pet) => `<article class="pet-row ${String(pet.id) === activePetId ? 'is-active' : ''}"><b>${escapeHtml(pet.name)}</b><small>${pet.species === 'dog' ? 'Собака' : 'Кошка'}${pet.breed ? ` · ${escapeHtml(pet.breed)}` : ''}${pet.weight_kg ? ` · ${escapeHtml(pet.weight_kg)} кг` : ''}</small><button type="button" data-active-pet="${escapeHtml(pet.id)}">${String(pet.id) === activePetId ? 'Выбран для каталога' : 'Выбрать для каталога'}</button></article>`).join('') : '<p class="muted-copy">Питомцев пока нет. Добавь профиль, чтобы он сохранился в аккаунте.</p>';
    if (active) $('#catalog-species').value = active.species;
    renderCatalog();
  }

  function openPetDialog() {
    if (!token) { toast('Войди в аккаунт, чтобы сохранять питомцев.'); navigate('account'); return; }
    $('#pet-form').reset();
    $('#pet-message').textContent = '';
    $('#pet-dialog').showModal();
  }

  async function submitPet(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (body.weight_kg) body.weight_kg = Number(body.weight_kg); else delete body.weight_kg;
    Object.keys(body).forEach((key) => { if (body[key] === '') delete body[key]; });
    try {
      await api('/pets', { method: 'POST', body: JSON.stringify(body) });
      $('#pet-dialog').close();
      await loadAccount();
      toast('Профиль питомца сохранён.', 'success');
    } catch (error) { $('#pet-message').textContent = error.message; }
  }

  async function signOut(showMessage = true) {
    if (showMessage) {
      try { await api('/auth/logout', {method:'POST'}); }
      catch (error) { toast(error.message, 'error'); return; }
    }
    favorites.clear();
    renderFavorites();
    token = '';
    user = {};
    pets = [];
    activePetId = '';
    cart = { items: [], total_amount: 0 };
    [KEYS.token, KEYS.user, KEYS.pet].forEach((key) => localStorage.removeItem(key));
    updateCartBadge();
    if (showMessage) toast('Вы вышли из аккаунта.');
    navigate('account');
  }

  function bindEvents() {
    document.addEventListener('error', (event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement) || !image.dataset.fallbackImage || image.dataset.fallbackApplied) return;
      image.dataset.fallbackApplied = 'true';
      image.src = image.dataset.fallbackImage;
    }, true);
    $$('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); navigate(link.dataset.nav); }));
    $('#header-search').addEventListener('submit', (event) => {
      event.preventDefault();
      $('#catalog-query').value = $('#header-query').value.trim();
      navigate('catalog');
      renderCatalog();
    });
    $('#catalog-query').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(renderCatalog, 140);
    });
    ['catalog-species', 'catalog-category', 'price-min', 'price-max', 'catalog-sort'].forEach((id) => $(`#${id}`).addEventListener('input', renderCatalog));
    $('#reset-filters').addEventListener('click', () => {
      $('#catalog-query').value = '';
      $('#catalog-species').value = '';
      $('#catalog-category').value = '';
      $('#price-min').value = '';
      $('#price-max').value = '';
      $('#catalog-sort').value = 'name';
      renderCatalog();
    });
    $('#mobile-filter').addEventListener('click', (event) => {
      const panel = $('#catalog .filter-panel');
      const isOpen = panel.classList.toggle('is-open');
      event.currentTarget.textContent = isOpen ? '× Скрыть фильтры' : '☷ Показать фильтры';
      event.currentTarget.setAttribute('aria-expanded', String(isOpen));
    });
    $('#mobile-menu').addEventListener('click', () => $('.main-nav').classList.toggle('is-open'));
    $('#auth-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = Object.fromEntries(new FormData(event.currentTarget));
      const mode = event.currentTarget.dataset.mode || 'login';
      if (mode === 'login') { delete form.full_name; delete form.phone; }
      $('#auth-message').textContent = '';
      try {
        const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) });
        token = true;
        user = data.user || {};


        await loadAccount();
        await refreshCart();
        toast(mode === 'login' ? 'Вход выполнен.' : 'Аккаунт создан.', 'success');
      } catch (error) { $('#auth-message').textContent = error.message; }
    });
    $$('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => {
      const register = button.dataset.authMode === 'register';
      $('#auth-form').dataset.mode = register ? 'register' : 'login';
      $$('.register-only').forEach((field) => field.classList.toggle('hide', !register));
      $('#auth-form [name="full_name"]').required = register;
      $('#auth-form [name="password"]').autocomplete = register ? 'new-password' : 'current-password';
      $('#auth-form [type="submit"]').textContent = register ? 'Создать аккаунт' : 'Войти';
      $$('[data-auth-mode]').forEach((item) => item.classList.toggle('is-active', item === button));
      $('#auth-message').textContent = '';
    }));
    $('#add-pet').addEventListener('click', openPetDialog);
    $('#close-pet').addEventListener('click', () => $('#pet-dialog').close());
    $('#pet-form').addEventListener('submit', submitPet);
    $('#sign-out').addEventListener('click', () => signOut());
    $('#checkout-form').addEventListener('submit', submitCheckout);
    document.addEventListener('click', (event) => {
      const routeButton = event.target.closest('[data-route]');
      if (routeButton) { navigate(routeButton.dataset.route); return; }
      const speciesButton = event.target.closest('[data-species]');
      if (speciesButton) { $('#catalog-species').value = speciesButton.dataset.species; navigate('catalog'); renderCatalog(); return; }
      const categoryButton = event.target.closest('[data-category]');
      if (categoryButton) {
        const shortcut = categoryButton.dataset.category;
        const matcher = shortcut === 'toys' ? /игруш|игр|toy/i : /уход|гиги|питан|корм|грум|care/i;
        const category = categories?.find((item) => item.slug === shortcut)?.slug ||
          products.find((product) => product.category_slug === shortcut || matcher.test(product.category_name || ''))?.category_slug || '';
        $('#catalog-category').value = category;
        navigate('catalog');
        renderCatalog();
        if (!category) toast('Показываю весь каталог: подходящая категория появится после загрузки товаров.');
        return;
      }
      const openProduct = event.target.closest('[data-open-product]');
      if (openProduct) { navigate(`product/${encodeURIComponent(openProduct.dataset.openProduct)}`); return; }
      const addProduct = event.target.closest('[data-add-product]');
      if (addProduct) { addToCart(addProduct.dataset.addProduct); return; }
      const retryProducts = event.target.closest('[data-retry-products]');
      if (retryProducts) { loadProducts(); return; }
      const delta = event.target.closest('[data-cart-delta]');
      if (delta) { changeCartItem(delta.dataset.cartItem, Number(delta.dataset.cartDelta)); return; }
      const remove = event.target.closest('[data-remove-cart]');
      if (remove) { changeCartItem(remove.dataset.removeCart, 0, true); return; }
      const petChoice = event.target.closest('[data-active-pet]');
      if (petChoice) {
        activePetId = String(petChoice.dataset.activePet);
        localStorage.setItem(KEYS.pet, activePetId);
        renderPets();
        toast('Питомец выбран. Каталог отфильтрован по его виду.', 'success');
      }
    });
    window.addEventListener('hashchange', () => navigate(location.hash.slice(1), false));
    window.addEventListener('popstate', () => navigate(location.hash.slice(1), false));
  }

  function favLabel(id) {
    return favorites.has(id) ? '♥ Убрать из избранного' : '♡ В избранное';
  }
  function renderFavorites() {
    const list = products.filter(item => favorites.has(String(item.id)));
    $('[data-pane="favorites"]').innerHTML = list.map(productCard).join('') || '<p>В избранном пока нет доступных товаров.</p>';
    $$('[data-fav]').forEach(button => { button.textContent = favLabel(button.dataset.fav); });
  }
  document.addEventListener('click', async event => {
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      $$('[data-pane]').forEach(el => { el.hidden = el.dataset.pane !== tab.dataset.tab; });
      $$('[data-tab]').forEach(el => el.setAttribute('aria-pressed', String(el === tab)));
    }
    const button = event.target.closest('[data-fav]');
    if (!button) return;
    if (!token) { navigate('account'); return; }
    const id = button.dataset.fav;
    const remove = favorites.has(id);
    button.disabled = true;
    try {
      await api('/favorites/' + id, {method: remove ? 'DELETE' : 'PUT'});
      if (remove) favorites.delete(id); else favorites.add(id);
      renderFavorites();
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  });
  $('#profile-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('button', form);
    button.disabled = true;
    try {
      await api('/profile', {method:'PUT', body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      await loadAccount();
      toast('Данные сохранены.', 'success');
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  });
  $('[data-tab="info"]').click();
  bindEvents();
  navigate(location.hash.slice(1) || 'home', false);
  loadProducts().then(renderFavorites);
  localStorage.removeItem(KEYS.token);
  localStorage.removeItem(KEYS.user);
  api('/profile').then(data => {
    token = true;
    user = data.user;
    loadAccount();
    refreshCart();
  }).catch(error => { if (!/Войдите|Сессия/i.test(error.message)) toast(error.message, 'error'); });
})();
