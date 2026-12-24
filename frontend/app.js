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

  let signedIn = false;
  let sessionVersion = 0;
  let catalogError = false;
  let productsRequestId = 0;
  let detailRequestId = 0;
  let accountRequestId = 0;
  let cartRequestId = 0;
  let cartBusy = false;
  let pendingCategory = '';
  let pendingPet = false;
  let pendingAction = null;
  let savedUnavailable = false;
  let appliedPet = '';
  let user = {};
  let favorites = new Set();
  let activePetId = '';
  try { activePetId = localStorage.getItem(KEYS.pet) || ''; } catch { /* Private browsing */ }
  let products = [];
  let categories = null;
  let productsLoaded = false;
  let pets = [];
  let cart = { items: [], total_amount: 0 };
  let toastTimer;
  let searchTimer;

  function remember(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch { /* The server retains the profile when storage is unavailable. */ }
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        ...options, credentials: 'include', signal: AbortSignal.timeout(30000),
        headers: options.body ? { 'Content-Type': 'application/json' } : {}
      });
    } catch {
      throw new Error('Не удалось связаться с магазином. Проверь интернет и повтори попытку.');
    }
    if (response.status === 204) return {};
    const data = await response.json().catch(() => null);
    if (response.status === 401 && signedIn && !path.startsWith('/auth/')) signOut(false);
    if (!response.ok || !data) {
      const error = new Error(data?.error?.message || 'Сервис временно недоступен. Повтори попытку.');
      error.status = response.status;
      throw error;
    }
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
    const [name, id] = String(route || 'home').replace(/^#/, '').split('/');
    const page = name === 'profile' ? 'account' : name;
    const target = document.getElementById(page);
    if (!target?.classList.contains('view') || (page === 'product' && !/^[1-9]\d*$/.test(id || ''))) {
      history.replaceState(null, '', '#home');
      return navigate('home', false);
    }
    if (page !== 'account') {
      pendingPet = false;
      clearPendingAction();
    }
    detailRequestId++;
    $('#mobile-menu').setAttribute('aria-expanded', 'false');
    $('#mobile-menu').setAttribute('aria-label', 'Открыть меню');
    $$('.view').forEach((view) => view.classList.toggle('is-active', view === target));
    $$('[data-nav]').forEach((link) => link.classList.toggle('is-active', link.dataset.nav === page));
    $('.main-nav').classList.remove('is-open');
    if (updateHash && location.hash.slice(1) !== route) history.pushState(null, '', `#${route}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 'catalog') renderCatalog();
    if (page === 'cart') refreshCart();
    if (page === 'account') {
      showPane(id || 'info');
      loadAccount();
    }
    if (page === 'product') loadProduct(id);
  }

  function imageFor(product) {
    const src = product.image_url || '';
    return /^(?:\/?assets\/|https:\/\/)/i.test(src) ? escapeHtml(src) : 'assets/icon-bone.png';
  }

  function categoryLabel(product) {
    return product.category_name || 'Товары для питомцев';
  }

  function orderStatusLabel(status) {
    return ({ pending: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', delivered: 'Доставлен', cancelled: 'Отменён' })[status] || 'Неизвестный статус';
  }

  function productCard(product) {
    const available = number(product.stock_quantity) > 0;
    const image = imageFor(product);
    return `<article class="product-card">
      <button class="product-visual" type="button" data-open-product="${escapeHtml(product.id)}" aria-label="Подробнее: ${escapeHtml(product.name)}"><span class="product-badge">${available ? 'В наличии' : 'Нет в наличии'}</span><img src="${image}" alt="${escapeHtml(product.name)}" data-fallback-image="assets/icon-bone.png" loading="lazy"></button>
      <div class="product-info"><div class="product-meta">${escapeHtml(categoryLabel(product))} · ${product.target_species === 'cat' ? 'Для кошек' : product.target_species === 'dog' ? 'Для собак' : 'Для всех'}</div><h3 class="product-name"><button type="button" data-open-product="${escapeHtml(product.id)}">${escapeHtml(product.name)}</button></h3><p class="product-desc">${escapeHtml(product.short_description || product.description || '')}</p>
      <div class="product-foot"><b class="product-price">${money(product.price)}</b><button class="quick-add" type="button" data-add-product="${escapeHtml(product.id)}" ${available ? '' : 'disabled'}>${available ? 'В корзину' : 'Нет в наличии'}</button></div><p class="stock-note">${available ? `Остаток: ${number(product.stock_quantity)} шт.` : 'Сейчас нет в наличии'}</p>
      <button class="fav" type="button" data-fav="${escapeHtml(product.id)}">${favLabel(String(product.id))}</button></div>
    </article>`;
  }

  async function loadProducts() {
    const requestId = ++productsRequestId;
    catalogError = false;
    productsLoaded = false;
    $('#catalog-error').classList.add('hide');
    $('#home-products').innerHTML = '<p class="loading-state">Загружаем товары…</p>';
    renderCatalog();
    try {
      const productsRequest = (async () => {
        const allProducts = [];
        let offset = 0;
        while (true) {
          const data = await api(`/products?limit=100&offset=${offset}`);
          if (!Array.isArray(data.items)) throw new Error('Не удалось прочитать каталог.');
          const page = data.items;
          allProducts.push(...page);
          if (page.length < 100) break;
          offset += page.length;
        }
        return allProducts;
      })();
      const [productsResult, categoriesResult] = await Promise.allSettled([productsRequest, api('/categories')]);
      if (requestId !== productsRequestId) return;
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
      renderFavorites();
    } catch (error) {
      if (requestId !== productsRequestId) return;
      products = [];
      catalogError = true;
      $('[data-pane="favorites"]').innerHTML = '<p>Каталог временно недоступен.</p>';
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
    const slug = pendingCategory || selected;
    select.value = options.some(category => category.slug === slug) ? slug : '';
    pendingCategory = '';
  }

  function filteredProducts() {
    const query = $('#catalog-query').value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
    const species = $('#catalog-species').value;
    const category = $('#catalog-category').value;
    const minimum = $('#price-min').value ? number($('#price-min').value) : 0;
    const maximum = $('#price-max').value ? number($('#price-max').value) : Infinity;
    const age = $('#catalog-age').valueAsNumber;
    const onlyInStock = $('#catalog-stock').checked;
    const result = products.filter((product) => {
      if (onlyInStock && !number(product.stock_quantity)) return false;
      if (Number.isFinite(age) && (age < product.min_age_months ||
          (product.max_age_months != null && age > product.max_age_months))) return false;
      const text = [product.name, product.short_description, product.description, product.category_name]
        .join(' ').toLocaleLowerCase('ru').replaceAll('ё', 'е');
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
      : '<div class="empty-state"><h2>Сейчас нет товаров в наличии</h2><p>Загляни за новинками позже.</p></div>';
  }

  function renderCatalog() {
    if (catalogError) return;
    if (!productsLoaded) {
      $('#catalog-count').textContent = 'Загружаем каталог…';
      $('#catalog-products').innerHTML = '<p class="loading-state">Загружаем товары…</p>';
      $('#catalog-empty').classList.add('hide');
      return;
    }
    const invalid = $$('.filter-panel input[type="number"]').find(field => !field.validity.valid);
    const reversed = $('#price-min').valueAsNumber > $('#price-max').valueAsNumber;
    const warning = invalid ? 'Проверь возраст и цены. Значения должны быть неотрицательными.'
      : reversed ? 'Цена «от» не должна превышать цену «до».' : '';
    $('#filter-message').textContent = warning;
    if (warning) {
      $('#catalog-count').textContent = warning;
      $('#catalog-products').replaceChildren();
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
      : 'Загляни за новинками позже.';
    $('#catalog-error').classList.add('hide');
  }

  async function loadProduct(id) {
    const requestId = ++detailRequestId;
    const root = $('#product-detail');
    root.innerHTML = '<p class="loading-state">Загружаем товар…</p>';
    try {
      const data = await api(`/products/${encodeURIComponent(id)}`);
      if (requestId !== detailRequestId) return;
      const product = data.item;
      if (!product) throw new Error('Товар не найден.');
      const inStock = number(product.stock_quantity) > 0;
      const age = product.max_age_months != null ? `${product.min_age_months}–${product.max_age_months} мес.`
        : product.min_age_months ? `от ${product.min_age_months} мес.` : 'любой возраст';
      const species = { cat: 'Для кошек', dog: 'Для собак', all: 'Для кошек и собак' };
      root.innerHTML = `<div class="detail-visual"><img src="${imageFor(product)}" alt="${escapeHtml(product.name)}" data-fallback-image="assets/icon-bone.png"></div>
        <div class="detail-info"><span class="eyebrow">${escapeHtml(categoryLabel(product))}</span>
        <h1 id="product-title">${escapeHtml(product.name)}</h1>
        <b>${species[product.target_species]} · ${escapeHtml(age)}</b>
        <p>${escapeHtml(product.description || product.short_description || '')}</p>
        <p class="detail-stock">${inStock ? `В наличии · ${number(product.stock_quantity)} шт.` : 'Товара сейчас нет в наличии'}</p>
        <div class="detail-buy"><b class="product-price">${money(product.price)}</b>
          <button class="button button-primary" type="button" data-add-product="${escapeHtml(id)}" ${inStock ? '' : 'disabled'}>${inStock ? 'Добавить в корзину' : 'Нет в наличии'}</button>
        </div><button type="button" class="fav" data-fav="${escapeHtml(id)}">${favLabel(id)}</button></div>`;
    } catch (error) {
      if (requestId !== detailRequestId) return;
      root.innerHTML = `<div class="error-state"><h2>Не удалось открыть товар</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
  }

  function clearPendingAction() {
    pendingAction = null;
    $('#pending-action').hidden = true;
    $('#pending-action p').textContent = '';
  }

  function requestSignIn(action, id, button) {
    const name = products.find(p => String(p.id) === id)?.name ||
      button.closest('.detail-info')?.querySelector('h1')?.textContent;
    const destination = action === 'cart' ? 'в корзину' : 'в избранное';
    pendingAction = {action, id};
    pendingPet = false;
    $('#pending-action p').textContent = 'После входа добавим ' +
      (name ? '«' + name + '»' : 'товар') + ' ' + destination + '.';
    $('#pending-action').hidden = false;
    navigate('account');
  }

  async function resumeSelection() {
    if (!signedIn || !pendingAction) return;
    const {action, id} = pendingAction;
    const version = sessionVersion;
    clearPendingAction();
    try {
      if (action === 'cart') {
        await updateCart('/cart/items', 'POST', {product_id:id, quantity:1});
        if (version !== sessionVersion) return;
        navigate('cart');
        toast('Товар добавлен в корзину.', 'success');
      } else {
        await api('/favorites/' + encodeURIComponent(id), {method:'PUT'});
        if (version !== sessionVersion) return;
        favorites.add(id);
        renderFavorites();
        navigate('account/favorites');
        toast('Товар в избранном.', 'success');
      }
    } catch (error) {
      if (version !== sessionVersion) return;
      navigate('product/' + id);
      toast(error.message, 'error');
    }
  }

  async function addToCart(id, button) {
    if (!signedIn) {
      requestSignIn('cart', id, button);
      return;
    }
    if (cartBusy) return;
    button.disabled = true;
    try {
      await updateCart('/cart/items', 'POST', {product_id: id, quantity: 1});
      toast('Товар добавлен в корзину.', 'success');
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  }

  function updateCartBadge() {
    $('#cart-badge').textContent = String((cart.items || []).reduce((sum, item) => sum + number(item.quantity), 0));
  }

  function canOrder() {
    return signedIn && cart.items.length > 0 && cart.items.every(item =>
      item.available && item.quantity <= item.stock_quantity);
  }

  function displayCart(value) {
    cart = value;
    updateCartBadge();
    renderCart();
    if (cart.items.length) {
      $('#checkout-message').textContent = '';
      $('#checkout-message').className = 'form-message';
    }
  }

  async function updateCart(path, method, data) {
    cartBusy = true;
    const requestId = ++cartRequestId;
    $('#checkout-submit').disabled = true;
    try {
      const result = await api(path, { method, body: JSON.stringify(data) });
      if (requestId === cartRequestId) displayCart(result.cart);
    } catch (error) {
      if (error.status === 409 || error.status === 404) loadProducts();
      cartBusy = false;
      await refreshCart();
      throw error;
    } finally {
      cartBusy = false;
      $('#checkout-submit').disabled = !canOrder();
    }
  }

  function showCheckout(visible) {
    $('.checkout-panel').hidden = !visible;
    $('.cart-layout').classList.toggle('cart-empty', !visible);
  }

  async function refreshCart() {
    if (cartBusy && signedIn) return;
    const requestId = ++cartRequestId;
    $('#checkout-submit').disabled = true;
    if (!signedIn) {
      cart = { items: [], total_amount: 0 };
      updateCartBadge();
      showCheckout(false);
      $('#cart-content').innerHTML = '<div class="empty-state"><h2>Корзина связана с аккаунтом</h2><p>Войди или создай аккаунт, чтобы добавить товары и оформить заказ.</p><button class="button button-primary" type="button" data-route="account">Перейти ко входу</button></div>';
      $('#cart-total').textContent = money(0);
      return;
    }
    try {
      const data = await api('/cart');
      if (requestId === cartRequestId) displayCart(data.cart);
    } catch (error) {
      if (requestId !== cartRequestId) return;
      cart = { items: [], total_amount: 0 };
      updateCartBadge();
      $('#cart-total').textContent = money(0);
      showCheckout(false);
      $('#cart-content').innerHTML = `<div class="error-state"><h2>Не удалось загрузить корзину</h2><p>${escapeHtml(error.message)}</p><button type="button" class="button button-quiet" data-route="cart">Повторить</button></div>`;
    }
  }

  function renderCart() {
    const items = cart.items || [];
    showCheckout(items.length > 0);
    $('#cart-content').innerHTML = items.length ? items.map(item => {
      const unavailable = !item.available || !item.stock_quantity;
      const warning = unavailable ? 'Недоступно. Удали позицию для оформления заказа.'
        : item.quantity > item.stock_quantity ? `Осталось ${item.stock_quantity} шт. Уменьши количество.` : '';
      return `<article class="cart-line">
        <img src="${imageFor(item)}" alt="" data-fallback-image="assets/icon-bone.png">
        <div><h3>${escapeHtml(item.name)}</h3><small>${money(item.price)} за штуку</small>
        ${warning ? '<p class="stock-warning">' + escapeHtml(warning) + '</p>' : ''}
        <div class="quantity-control">
          <button type="button" data-cart-delta="-1" data-cart-item="${escapeHtml(item.id)}" aria-label="Уменьшить количество" ${unavailable ? 'disabled' : ''}>−</button>
          <b>${number(item.quantity)}</b>
          <button type="button" data-cart-delta="1" data-cart-item="${escapeHtml(item.id)}" aria-label="Увеличить количество" ${unavailable || item.quantity >= item.stock_quantity ? 'disabled' : ''}>+</button>
          <button class="remove-item" type="button" data-remove-cart="${escapeHtml(item.id)}">Удалить</button>
        </div></div><b>${money(item.line_total)}</b></article>`;
    }).join('')
      : '<div class="empty-state"><span class="empty-icon">▱</span><h2>Корзина пока пуста</h2><p>Выбери товар в каталоге — он появится здесь.</p><button class="button button-primary" type="button" data-route="catalog">Открыть каталог</button></div>';
    $('#cart-total').textContent = money(cart.total_amount);
    $('#checkout-submit').disabled = !canOrder();
  }

  async function changeCartItem(id, delta, remove = false) {
    const item = (cart.items || []).find((line) => String(line.id) === String(id));
    if (!item || cartBusy) return;
    const quantity = Math.min(item.stock_quantity, number(item.quantity) + delta);
    const path = '/cart/items/' + encodeURIComponent(id);
    try {
      if (remove || quantity < 1) await updateCart(path, 'DELETE');
      else await updateCart(path, 'PATCH', { quantity });
    } catch (error) { toast(error.message, 'error'); }
  }

  async function submitCheckout(event) {
    event.preventDefault();
    if (!signedIn) { navigate('account'); toast('Войди, чтобы оформить заказ.'); return; }
    if (!canOrder() || cartBusy || $('#checkout-submit').disabled) return;
    cartBusy = true;
    const version = sessionVersion;
    ++cartRequestId;
    const form = event.currentTarget;
    const button = $('#checkout-submit');
    const message = $('#checkout-message');
    button.disabled = true;
    message.textContent = '';
    try {
      const details = { ...Object.fromEntries(new FormData(form)), revision: cart.revision };
      const data = await api('/orders', {method:'POST', body:JSON.stringify(details)});
      if (version !== sessionVersion) return;
      form.reset();
      displayCart({items:[],total_amount:0});
      message.className = 'form-message success';
      message.textContent = `Заказ №${data.order.id} оформлен. Он появится в истории заказов.`;
      loadProducts();
      toast('Заказ оформлен.', 'success');
    } catch (error) {
      if (version !== sessionVersion) return;
      cartBusy = false;
      await refreshCart();
      loadProducts();
      message.className = 'form-message';
      message.textContent = error.message;
      toast(error.message, 'error');
    } finally {
      cartBusy = false;
      button.disabled = !canOrder();
    }
  }

  function showPane(name) {
    const active = $$('[data-tab]').find(item => item.dataset.tab === name) || $('[data-tab="info"]');
    $$('[data-pane]').forEach(el => { el.hidden = el.dataset.pane !== active.dataset.tab; });
    $$('[data-tab]').forEach(el => el.setAttribute('aria-pressed', String(el === active)));
  }

  async function loadAccount(profileData) {
    const requestId = ++accountRequestId;
    if (!signedIn) {
      $('#auth-panel').classList.remove('hide');
      $('#account-panel').classList.add('hide');
      $('#active-pet-control').hidden = true;
      $('#admin-entry').classList.add('hide');
      return;
    }
    try {
      const sections = await Promise.allSettled([
        api('/orders/my'), api('/pets'), profileData || api('/profile'), api('/favorites')
      ]);
      if (requestId !== accountRequestId) return;
      const [ordersData, petsData, profile, saved] = sections.map(s => s.value);
      const failed = sections.some(s => s.status === 'rejected');
      $('#account-retry').hidden = !failed;
      if (profile?.user) user = profile.user;
      savedUnavailable = !saved;
      if (saved) favorites = new Set(saved.ids);
      for (const field of $('#profile-form').elements) field.disabled = !profile;
      for (const field of $('#profile-form').elements) {
        if (field.name) field.value = user[field.name] || '';
      }
      renderFavorites();
      if (petsData) pets = petsData.items;
      $('#auth-panel').classList.add('hide');
      $('#account-panel').classList.remove('hide');
      $('#admin-entry').classList.toggle('hide', user.role !== 'admin');
      $('#account-user').innerHTML = `${user.avatar_url ? '<img class="avatar" alt="Аватар" src="' + escapeHtml(user.avatar_url) + '" data-fallback-image="assets/icon-hamster.png">' : ''}<h2>${escapeHtml(user.full_name || user.email || 'Покупатель')}</h2><p>${escapeHtml(user.email || '')}</p>`;
      if (petsData) renderPets();
      else $('#pets-list').textContent = 'Не удалось загрузить питомцев.';
      const fields = $('#checkout-form').elements;
      fields.recipient_name.value ||= user.full_name || '';
      fields.recipient_phone.value ||= user.phone || '';
      const orders = ordersData?.items || [];
      $('#orders-list').innerHTML = orders.length ? orders.map(order => `
        <details class="order-row"><summary>Заказ №${escapeHtml(order.id)} · ${orderStatusLabel(order.status)}
          <b>${money(order.total_amount)}</b><small>${new Date(order.created_at).toLocaleDateString('ru-RU')}</small></summary>
          <ul>${order.items.map(item => `<li>${escapeHtml(item.product_name)} · ${item.quantity} × ${money(item.unit_price)} = ${money(item.line_total)}</li>`).join('')}</ul>
          <p>Доставка · ${escapeHtml(order.shipping_address)}</p>
        </details>`).join('') : '<p class="muted-copy">Заказов пока нет.</p>';
      if (!ordersData) $('#orders-list').textContent = 'Не удалось загрузить историю заказов.';
      if (pendingPet) { pendingPet = false; showPane('pets'); openPetDialog(); }
    } catch (error) {
      if (requestId !== accountRequestId) return;
      toast(error.message, 'error');
      $('#auth-message').textContent = error.message;
    }
  }

  function renderPets() {
    if (!pets.some((pet) => String(pet.id) === String(activePetId))) activePetId = pets[0] ? String(pets[0].id) : '';
    const active = pets.find((pet) => String(pet.id) === String(activePetId));
    $('#active-pet-control').hidden = !active;
    $('#active-pet-name').textContent = active ? active.name : 'Мои питомцы';
    remember(KEYS.pet, activePetId);
    $('#pets-list').innerHTML = pets.length ? pets.map((pet) => `<article class="pet-row ${String(pet.id) === activePetId ? 'is-active' : ''}"><b>${escapeHtml(pet.name)}</b><small>${pet.species === 'dog' ? 'Собака' : 'Кошка'}${pet.breed ? ` · ${escapeHtml(pet.breed)}` : ''}${pet.weight_kg ? ` · ${escapeHtml(pet.weight_kg)} кг` : ''}</small><button type="button" data-active-pet="${escapeHtml(pet.id)}">${String(pet.id) === activePetId ? 'Выбран для каталога' : 'Выбрать для каталога'}</button></article>`).join('') : '<p class="muted-copy">Питомцев пока нет. Добавь профиль, чтобы он сохранился в аккаунте.</p>';
    if (active && activePetId !== appliedPet) {
      appliedPet = activePetId;
      $('#catalog-species').value = active.species;
      let age = '';
      if (active.birth_date) {
        const now = new Date();
        const [y,m,d] = active.birth_date.split('-').map(Number);
        age = Math.max(0, (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m - (now.getDate() < d ? 1 : 0));
      }
      $('#catalog-age').value = age;
    }
    renderCatalog();
  }

  function openPetDialog() {
    if (!signedIn) { toast('Войди в аккаунт, чтобы сохранять питомцев.'); navigate('account'); return; }
    $('#pet-form').reset();
    $('#pet-form [name="birth_date"]').max = new Date().toISOString().slice(0,10);
    $('#pet-message').textContent = '';
    $('#pet-dialog').showModal();
  }

  async function submitPet(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (body.weight_kg) body.weight_kg = Number(body.weight_kg); else delete body.weight_kg;
    Object.keys(body).forEach((key) => { if (body[key] === '') delete body[key]; });
    const button = $('button[type="submit"]', event.currentTarget);
    if (button.disabled) return;
    button.disabled = true;
    try {
      const data = await api('/pets', { method: 'POST', body: JSON.stringify(body) });
      activePetId = String(data.item.id);
      $('#pet-dialog').close();
      await loadAccount();
      toast('Профиль питомца сохранён.', 'success');
    } catch (error) { $('#pet-message').textContent = error.message; }
    finally { button.disabled = false; }
  }

  async function signOut(showMessage = true) {
    if (showMessage) {
      try { await api('/auth/logout', {method:'POST'}); }
      catch (error) { toast(error.message, 'error'); return; }
    }
    savedUnavailable = false;
    favorites.clear();
    renderFavorites();
    signedIn = false;
    sessionVersion++;
    accountRequestId++;
    cartRequestId++;
    appliedPet = '';
    pendingPet = false;
    clearPendingAction();
    if ($('#pet-dialog').open) $('#pet-dialog').close();
    for (const form of ['#auth-form','#profile-form','#pet-form','#checkout-form']) $(form).reset();
    for (const panel of ['#account-user','#orders-list','#pets-list','#checkout-message','#auth-message']) $(panel).replaceChildren();
    $('#reset-filters').click();
    user = {};
    pets = [];
    activePetId = '';
    cart = { items: [], total_amount: 0 };
    Object.values(KEYS).forEach(key => remember(key, ''));
    refreshCart();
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
      const query = $('#header-query').value.trim();
      $('#reset-filters').click();
      $('#catalog-query').value = query;
      $('#header-query').value = query;
      navigate('catalog');
      renderCatalog();
    });
    $('#catalog-query').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(renderCatalog, 140);
    });
    ['catalog-species', 'catalog-age', 'catalog-stock', 'catalog-category', 'price-min', 'price-max', 'catalog-sort']
      .forEach(id => $('#' + id).addEventListener('input', renderCatalog));
    $('#reset-filters').addEventListener('click', () => {
      pendingCategory = '';
      $('#header-query').value = '';
      $('#catalog-age').value = '';
      $('#catalog-stock').checked = false;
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
    $('#cancel-action').addEventListener('click', clearPendingAction);
    $('#mobile-menu').addEventListener('click', event => {
      const open = $('.main-nav').classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
      event.currentTarget.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });
    $('#auth-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('button[type="submit"]', event.currentTarget);
      if (button.disabled) return;
      button.disabled = true;
      const form = Object.fromEntries(new FormData(event.currentTarget));
      const mode = event.currentTarget.dataset.mode || 'login';
      if (mode === 'login') { delete form.full_name; delete form.phone; }
      $('#auth-message').textContent = '';
      try {
        const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) });
        signedIn = true;
        sessionVersion++;
        user = data.user;
        $('#auth-form').reset();
        await Promise.all([loadAccount(), refreshCart()]);
        if (pendingAction) await resumeSelection();
        else if (signedIn) toast(mode === 'login' ? 'Вход выполнен.' : 'Аккаунт создан.', 'success');
      } catch (error) { $('#auth-message').textContent = error.message; }
      finally { button.disabled = false; }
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
    $('#account-retry').addEventListener('click', () => loadAccount());
    $('#sign-out').addEventListener('click', () => signOut());
    $('#checkout-form').addEventListener('submit', submitCheckout);
    document.addEventListener('click', (event) => {
      if (event.target.closest('[data-new-pet]')) {
        event.preventDefault();
        pendingPet = true;
        navigate('account/pets');
        return;
      }
      const top = event.target.closest('[data-top]');
      if (top) { event.preventDefault(); window.scrollTo({top:0, behavior:'smooth'}); return; }
      const routeButton = event.target.closest('[data-route]');
      if (routeButton) { navigate(routeButton.dataset.route); return; }
      const speciesButton = event.target.closest('[data-species]');
      if (speciesButton) {
        $('#reset-filters').click();
        $('#catalog-species').value = speciesButton.dataset.species;
        navigate('catalog');
        return;
      }
      const categoryButton = event.target.closest('[data-category]');
      if (categoryButton) {
        $('#reset-filters').click();
        pendingCategory = categoryButton.dataset.category;
        if (productsLoaded) renderCategoryOptions();
        navigate('catalog');
        return;
      }
      const openProduct = event.target.closest('[data-open-product]');
      if (openProduct) { navigate(`product/${encodeURIComponent(openProduct.dataset.openProduct)}`); return; }
      const addProduct = event.target.closest('[data-add-product]');
      if (addProduct) { addToCart(addProduct.dataset.addProduct, addProduct); return; }
      const retryProducts = event.target.closest('[data-retry-products]');
      if (retryProducts) { loadProducts(); return; }
      const delta = event.target.closest('[data-cart-delta]');
      if (delta) { changeCartItem(delta.dataset.cartItem, Number(delta.dataset.cartDelta)); return; }
      const remove = event.target.closest('[data-remove-cart]');
      if (remove) { changeCartItem(remove.dataset.removeCart, 0, true); return; }
      const petChoice = event.target.closest('[data-active-pet]');
      if (petChoice) {
        activePetId = String(petChoice.dataset.activePet);
        appliedPet = '';
        renderPets();
        toast('Каталог учитывает вид и возраст питомца.', 'success');
      }
    });
    window.addEventListener('hashchange', () => navigate(location.hash.slice(1), false));
  }

  function favLabel(id) {
    return favorites.has(id) ? '♥ Убрать из избранного' : '♡ В избранное';
  }
  function renderFavorites() {
    if (catalogError) return;
    if (savedUnavailable) {
      $('[data-pane="favorites"]').textContent = 'Не удалось загрузить избранное.';
      return;
    }
    const list = products.filter(item => favorites.has(String(item.id)));
    $('[data-pane="favorites"]').innerHTML = list.map(productCard).join('') || '<p>В избранном пока нет доступных товаров.</p>';
    $$('[data-fav]').forEach(button => { button.textContent = favLabel(button.dataset.fav); });
  }
  document.addEventListener('click', async event => {
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      showPane(tab.dataset.tab);
      history.replaceState(null, '', '#account/' + tab.dataset.tab);
    }
    const button = event.target.closest('[data-fav]');
    if (!button) return;
    if (!signedIn) { requestSignIn('favorite', button.dataset.fav, button); return; }
    if (savedUnavailable) { toast('Обнови избранное в профиле.'); return; }
    const version = sessionVersion;
    const id = button.dataset.fav;
    const remove = favorites.has(id);
    button.disabled = true;
    try {
      await api('/favorites/' + id, {method: remove ? 'DELETE' : 'PUT'});
      if (version !== sessionVersion) return;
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
    finally { button.disabled = $('#profile-form [name=city]').disabled; }
  });
  showPane('info');
  bindEvents();
  navigate(location.hash.slice(1) || 'home', false);
  loadProducts();
  remember(KEYS.token, '');
  remember(KEYS.user, '');
  const initialSession = sessionVersion;
  api('/auth/session').then(data => {
    if (!data.user || initialSession !== sessionVersion) return;
    signedIn = true;
    user = data.user;
    return Promise.all([loadAccount(data), refreshCart()]).then(resumeSelection);
  }).catch(error => toast(error.message, 'error'));
})();
