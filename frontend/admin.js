(() => {
  'use strict';

  const localApi = ['5500', '5501'].includes(location.port)
    ? `${location.protocol}//${location.hostname}:3000/api`
    : '/api';
  const API = localApi;
  const $ = (selector, root = document) => root.querySelector(selector);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const money = (value) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(Number(value) || 0)} ₸`;
  const date = (value) => value ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
  const roles = { admin: 'Администратор', customer: 'Покупатель' };
  const statuses = { pending: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', delivered: 'Доставлен', cancelled: 'Отменён' };
  const transitions = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };

  const gate = $('#admin-gate');
  const workspace = $('#admin-workspace');
  const gateMessage = $('#admin-gate-message');
  const gateLink = $('#admin-gate-link');
  const statusBadge = $('#admin-api-status');
  const dialog = $('#admin-dialog');
  const form = $('#admin-form');
  const toast = $('#admin-toast');
  let user = {};
  const state = {
    activeSection: 'overview',
    categories: [],
    products: { q: '', category_id: '', is_active: '', offset: 0, limit: 50 },
    orders: { q: '', status: '', offset: 0, limit: 25 },
    users: { q: '', role: '', offset: 0, limit: 25 }
  };
  let productItems = [];
  let toastTimer;
  const timers = {};
  const sequence = {};
  document.addEventListener('error', ({target}) => {
    if (!target.matches?.('[data-product-image]')) return;
    target.removeAttribute('data-product-image');
    target.src = 'assets/icon-bone.png';
  }, true);

  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        ...options, credentials:"include", signal:AbortSignal.timeout(30000),
        headers: {
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {})
        }
      });
    } catch {
      throw new ApiError('Нет соединения с магазином. Повторите попытку.', 0);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(data.error?.message || 'Не удалось выполнить запрос.', response.status);
    return data;
  }

  function setApiStatus(label, kind = '') {
    statusBadge.className = `admin-api-status${kind ? ` is-${kind}` : ''}`;
    statusBadge.innerHTML = `<i aria-hidden="true"></i>${escapeHtml(label)}`;
  }

  function notify(message, kind = '') {
    toast.textContent = message;
    toast.className = `admin-toast is-visible${kind ? ` is-${kind}` : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = 'admin-toast'; }, 4200);
  }

  function showGate(message) {
    gateMessage.textContent = message;
    if (dialog.open) dialog.close();
    gate.hidden = false;
    $('#admin-signout').hidden = true;
    workspace.hidden = true;
    gateLink.textContent = 'Войти в магазин';
  }

  function handleError(error) {
    setApiStatus(error.status === 0 ? 'Нет соединения' : 'Ошибка запроса', 'error');
    if (error.status === 401 || error.status === 403) {
      showGate(error.message || 'Сервер не подтвердил права администратора. Войди снова под аккаунтом администратора.');
      return;
    }
    notify(error.message || 'Не удалось загрузить данные.', 'error');
  }

  function queryString(values) {
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== '' && value != null) params.set(key, value);
    });
    return params.toString();
  }

  function rowMessage(text, colspan, detail = '') {
    return `<tr><td colspan="${colspan}"><div class="admin-empty"><b>${escapeHtml(text)}</b>${detail ? `<span>${escapeHtml(detail)}</span>` : ''}</div></td></tr>`;
  }

  function renderPager(target, key, pagination) {
    const { offset, limit, count } = pagination;
    const first = count ? offset + 1 : 0;
    const last = Math.min(offset + limit, count);
    $(target).innerHTML = `<span>Показано ${first}–${last} из ${count}</span><div><button class="button button-quiet" type="button" data-page="${key}" data-step="-1" ${offset <= 0 ? 'disabled' : ''}>← Назад</button><button class="button button-quiet" type="button" data-page="${key}" data-step="1" ${offset + limit >= count ? 'disabled' : ''}>Дальше →</button></div>`;
  }

  async function loadCategories() {
    const result = await api('/admin/categories');
    state.categories = result.items || [];
    const categorySelect = $('#products-category');
    const selected = state.products.category_id;
    categorySelect.innerHTML = '<option value="">Все категории</option>' + state.categories.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}${item.is_active ? '' : ' · скрыта'}</option>`).join('');
    categorySelect.value = selected;
    return state.categories;
  }

  async function loadOverview() {
    const [products, categories, orders, users] = await Promise.all([
      api('/products?limit=1'),
      api('/categories'),
      api('/admin/orders?status=pending&limit=1'),
      api('/admin/users?role=customer&limit=1')
    ]);
    $('#stat-products').textContent = products.pagination?.count ?? products.items?.length ?? 0;
    $('#stat-categories').textContent = Array.isArray(categories.items) ? categories.items.length : 0;
    $('#stat-orders').textContent = orders.pagination?.count ?? orders.items?.length ?? 0;
    $('#stat-users').textContent = users.pagination?.count ?? users.items?.length ?? 0;
    setApiStatus('Данные обновлены', 'ok');
  }

  async function loadProducts() {
    const id = sequence.products = (sequence.products || 0) + 1;
    $('#products-rows').innerHTML = rowMessage('Загружаем товары…', 6);
    if (!state.categories.length) await loadCategories();
    const query = queryString(state.products);
    const result = await api(`/admin/products?${query}`);
    if (id !== sequence.products) return;
    const items = result.items || [];
    productItems = items;
    $('#products-rows').innerHTML = items.length ? items.map((item) => `
      <tr>
        <td data-label="Товар"><div class="admin-product-cell">${item.image_url ? `<img data-product-image src="${escapeHtml(item.image_url)}" alt="" loading="lazy">` : '<span class="admin-product-placeholder">🐾</span>'}<span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.sku)}</small></span></div></td>
        <td data-label="Категория">${escapeHtml(item.category_name || '—')}</td>
        <td data-label="Цена">${money(item.price)}</td>
        <td data-label="Остаток">${Number(item.stock_quantity) || 0}</td>
        <td data-label="Статус"><span class="admin-state ${item.is_active ? 'is-active' : 'is-inactive'}">${item.is_active ? 'Активен' : 'Скрыт'}</span></td>
        <td data-label="Действия"><div class="admin-actions"><button class="button button-quiet" type="button" data-product-edit="${escapeHtml(item.id)}">Изменить</button><button class="button button-quiet" type="button" data-product-toggle="${escapeHtml(item.id)}" data-revision="${escapeHtml(item.revision)}" data-active="${item.is_active}">${item.is_active ? 'Скрыть' : 'Показать'}</button></div></td>
      </tr>`).join('') : rowMessage('Товары не найдены', 6, 'Измени фильтры или добавь товар.');
    renderPager('#products-pagination', 'products', result.pagination || { offset: 0, limit: 50, count: items.length });
  }

  async function loadCategoriesTable() {
    const categories = await loadCategories();
    $('#categories-rows').innerHTML = categories.length ? categories.map((item) => `
      <tr>
        <td data-label="Категория"><b>${escapeHtml(item.name)}</b></td><td data-label="Адрес"><code>${escapeHtml(item.slug)}</code></td><td data-label="Товаров">${Number(item.product_count) || 0}</td>
        <td data-label="Статус"><span class="admin-state ${item.is_active ? 'is-active' : 'is-inactive'}">${item.is_active ? 'Активна' : 'Скрыта'}</span></td>
        <td data-label="Действия"><div class="admin-actions"><button class="button button-quiet" type="button" data-category-edit="${escapeHtml(item.id)}">Изменить</button><button class="button button-quiet" type="button" data-category-toggle="${escapeHtml(item.id)}" data-active="${item.is_active}">${item.is_active ? 'Скрыть' : 'Показать'}</button></div></td>
      </tr>`).join('') : rowMessage('Категорий пока нет', 5, 'Создай первую категорию каталога.');
  }

  async function loadOrders() {
    const id = sequence.orders = (sequence.orders || 0) + 1;
    $('#orders-rows').innerHTML = rowMessage('Загружаем заказы…', 6);
    const result = await api(`/admin/orders?${queryString(state.orders)}`);
    if (id !== sequence.orders) return;
    const items = result.items || [];
    $('#orders-rows').innerHTML = items.length ? items.map((item) => {
      const next = transitions[item.status] || [];
      const options = [item.status, ...next].map((value) => `<option value="${escapeHtml(value)}" ${value === item.status ? 'selected' : ''}>${escapeHtml(statuses[value] || value)}</option>`).join('');
      const orderItems = Array.isArray(item.items) ? item.items : [];
      return `<tr>
        <td data-label="Заказ"><b>#${escapeHtml(item.id)}</b><details class="admin-order-more"><summary>Состав и доставка</summary><div><b>${escapeHtml(item.recipient_name || item.customer_full_name || item.email)}</b><span>${escapeHtml(item.recipient_phone || item.customer_phone || 'Телефон не указан')}</span><span>${escapeHtml(item.shipping_address || 'Адрес не указан')}</span>${item.customer_note ? `<span>Комментарий: ${escapeHtml(item.customer_note)}</span>` : ''}<ul>${orderItems.map((line) => `<li>${escapeHtml(line.product_name)} · ${Number(line.quantity) || 0} × ${money(line.unit_price)}</li>`).join('')}</ul></div></details></td>
        <td data-label="Покупатель"><b>${escapeHtml(item.customer_full_name || item.recipient_name || 'Покупатель')}</b><small>${escapeHtml(item.email || '')}</small></td>
        <td data-label="Дата">${date(item.created_at)}</td><td data-label="Сумма">${money(item.total_amount)}</td>
        <td data-label="Статус"><span class="admin-state is-neutral">${escapeHtml(statuses[item.status] || item.status)}</span></td>
        <td data-label="Изменить статус"><label class="sr-only" for="order-status-${escapeHtml(item.id)}">Статус заказа ${escapeHtml(item.id)}</label><select id="order-status-${escapeHtml(item.id)}" data-order-status="${escapeHtml(item.id)}" ${next.length ? '' : 'disabled'}>${options}</select></td>
      </tr>`;
    }).join('') : rowMessage('Заказов не найдено', 6);
    renderPager('#orders-pagination', 'orders', result.pagination || { offset: 0, limit: 25, count: items.length });
  }

  async function loadUsers() {
    const id = sequence.users = (sequence.users || 0) + 1;
    $('#users-rows').innerHTML = rowMessage('Загружаем пользователей…', 5);
    const result = await api(`/admin/users?${queryString(state.users)}`);
    if (id !== sequence.users) return;
    const items = result.items || [];
    $('#users-rows').innerHTML = items.length ? items.map((item) => `
      <tr>
        <td data-label="Имя"><b>${escapeHtml(item.full_name || '—')}</b></td><td data-label="Email">${escapeHtml(item.email)}</td><td data-label="Телефон">${escapeHtml(item.phone || '—')}</td>
        <td data-label="Роль"><span class="admin-state ${item.role === 'admin' ? 'is-admin' : 'is-neutral'}">${escapeHtml(roles[item.role] || item.role)}</span></td>
        <td data-label="Создан">${date(item.created_at)}</td>
        <td data-label="Изменить роль"><label class="sr-only" for="user-role-${escapeHtml(item.id)}">Роль пользователя ${escapeHtml(item.email)}</label><select id="user-role-${escapeHtml(item.id)}" data-user-role="${escapeHtml(item.id)}" ${String(item.id) === String(user.id) ? 'disabled title="Нельзя изменить собственную роль"' : ''}><option value="customer" ${item.role === 'customer' ? 'selected' : ''}>Покупатель</option><option value="admin" ${item.role === 'admin' ? 'selected' : ''}>Администратор</option></select></td>
      </tr>`).join('') : rowMessage('Пользователи не найдены', 6);
    renderPager('#users-pagination', 'users', result.pagination || { offset: 0, limit: 25, count: items.length });
  }

  async function loadSection(section = state.activeSection) {
    setApiStatus('Загружаем…');
    try {
      if (section === 'overview') await loadOverview();
      if (section === 'products') await loadProducts();
      if (section === 'categories') await loadCategoriesTable();
      if (section === 'orders') await loadOrders();
      if (section === 'users') await loadUsers();
      setApiStatus('Данные обновлены', 'ok');
    } catch (error) { handleError(error); }
  }

  function setSection(section, button) {
    state.activeSection = section;
    document.querySelectorAll('[data-admin-section]').forEach((item) => item.classList.toggle('is-active', item === button));
    document.querySelectorAll('[data-admin-view]').forEach((view) => {
      const active = view.dataset.adminView === section;
      view.classList.toggle('is-active', active);
      view.hidden = !active;
    });
    loadSection(section);
  }

  function openDialog(title, contents) {
    form.innerHTML = `<div class="admin-dialog-heading"><div><span class="eyebrow">ANIMAL CARE</span><h2 id="admin-dialog-title">${escapeHtml(title)}</h2></div><button class="admin-dialog-close" type="button" data-dialog-close aria-label="Закрыть">×</button></div>${contents}<p class="form-message" id="save-error" role="alert"></p><div class="admin-dialog-actions"><button class="button button-quiet" type="button" data-dialog-close>Отмена</button><button class="button button-primary" type="submit">Сохранить</button></div>`;
    dialog.showModal();
  }

  function productForm(item = null) {
    const categories = state.categories.filter((category) => category.is_active || String(category.id) === String(item?.category_id));
    if (!categories.length) { notify('Сначала создай активную категорию.', 'error'); return; }
    const values = item || {};
    openDialog(item ? 'Изменить товар' : 'Новый товар', `
      ${item ? `<input type="hidden" name="revision" value="${escapeHtml(item.revision)}">` : ''}
      <input type="hidden" name="entity" value="product"><input type="hidden" name="id" value="${escapeHtml(values.id || '')}">
      <div class="admin-form-grid">
        <label class="field-label admin-field-wide">Название<input name="name" maxlength="200" required value="${escapeHtml(values.name || '')}"></label>
        <label class="field-label">Категория<select name="category_id" required>${categories.map((category) => `<option value="${escapeHtml(category.id)}" ${String(category.id) === String(values.category_id || categories[0].id) ? 'selected' : ''}>${escapeHtml(category.name)}</option>`).join('')}</select></label>
        <label class="field-label">Артикул<input name="sku" maxlength="120" value="${escapeHtml(values.sku || '')}" placeholder="Создадим автоматически"></label>
        <label class="field-label">Цена, ₸<input name="price" type="number" max="99999999.99" min="0.01" step="0.01" required value="${escapeHtml(values.price ?? '')}"></label>
        <label class="field-label">Остаток<input name="stock_quantity" type="number" min="0" step="1" required value="${escapeHtml(values.stock_quantity ?? 0)}"></label>
        <label class="field-label">Для питомца<select name="target_species"><option value="all" ${values.target_species === 'all' || !values.target_species ? 'selected' : ''}>Все питомцы</option><option value="dog" ${values.target_species === 'dog' ? 'selected' : ''}>Собаки</option><option value="cat" ${values.target_species === 'cat' ? 'selected' : ''}>Кошки</option></select></label>
        <label class="field-label">Минимальный возраст, мес.<input name="min_age_months" type="number" min="0" step="1" value="${escapeHtml(values.min_age_months ?? '')}"></label>
        <label class="field-label">Максимальный возраст, мес.<input name="max_age_months" type="number" min="0" step="1" value="${escapeHtml(values.max_age_months ?? '')}"></label>
        <label class="field-label admin-field-wide">Фото — URL или локальный путь<input name="image_url" maxlength="1000" value="${escapeHtml(values.image_url || '')}" placeholder="assets/products/photo.jpg"></label>
        <label class="field-label admin-field-wide">Краткое описание для каталога<textarea name="short_description" rows="2" maxlength="300">${escapeHtml(values.short_description || '')}</textarea></label>
        <label class="field-label admin-field-wide">Подробное описание<textarea name="description" rows="3" maxlength="5000">${escapeHtml(values.description || '')}</textarea></label>
        <label class="admin-check admin-field-wide"><input name="is_active" type="checkbox" ${values.is_active === false ? '' : 'checked'}> Показывать товар в каталоге</label>
      </div>`);
  }

  function categoryForm(item = null) {
    const values = item || {};
    openDialog(item ? 'Изменить категорию' : 'Новая категория', `
      <input type="hidden" name="entity" value="category"><input type="hidden" name="id" value="${escapeHtml(values.id || '')}">
      <div class="admin-form-grid"><label class="field-label admin-field-wide">Название<input name="name" maxlength="120" required value="${escapeHtml(values.name || '')}"></label>
      <label class="field-label admin-field-wide">Описание<textarea name="description" rows="3" maxlength="2000">${escapeHtml(values.description || '')}</textarea></label>
      <label class="field-label admin-field-wide">Адрес категории латиницей<input name="slug" maxlength="80" value="${escapeHtml(values.slug || '')}" placeholder="Создадим автоматически"></label>
      <label class="admin-check admin-field-wide"><input name="is_active" type="checkbox" ${values.is_active === false ? '' : 'checked'}> Показывать категорию и товары в каталоге</label></div>`);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const entity = values.get('entity');
    const id = values.get('id');
    const payload = Object.fromEntries(values.entries());
    delete payload.entity;
    delete payload.id;
    payload.is_active = values.get('is_active') === 'on';
    if (entity === 'product') {
      payload.price = Number(payload.price);
      payload.stock_quantity = Number(payload.stock_quantity);
      payload.target_species = payload.target_species || 'all';
      ['min_age_months', 'max_age_months'].forEach((key) => { payload[key] = payload[key] === '' ? null : Number(payload[key]); });
      if (!payload.sku) delete payload.sku;
    } else if (!payload.slug) delete payload.slug;
    const route = entity === 'product' ? '/admin/products' : '/admin/categories';
    const url = id ? `${route}/${encodeURIComponent(id)}` : route;
    const button = $('button[type="submit"]', form);
    if (button.disabled) return;
    const errorBox = $('#save-error');
    errorBox.textContent = '';
    button.disabled = true;
    try {
      await api(url, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      if (form.contains(button)) dialog.close();
      notify(entity === 'product' ? 'Товар сохранён.' : 'Категория сохранена.', 'success');
      if (entity === 'category') await loadCategories();
      await Promise.all([loadSection(state.activeSection), loadOverview()]);
    } catch (error) {
      if (!dialog.open || [401,403].includes(error.status)) handleError(error);
      else {
        errorBox.textContent = error.message;
        errorBox.scrollIntoView({block:'nearest'});
        if (error.status === 409) await loadSection();
      }
    } finally { button.disabled = false; }
  });

  form.addEventListener('click', (event) => {
    if (event.target.closest('[data-dialog-close]')) dialog.close();
  });

  document.addEventListener('click', async (event) => {
    const sectionButton = event.target.closest('[data-admin-section]');
    if (sectionButton) { setSection(sectionButton.dataset.adminSection, sectionButton); return; }
    const pager = event.target.closest('[data-page]');
    if (pager && !pager.disabled) {
      const key = pager.dataset.page;
      state[key].offset = Math.max(0, state[key].offset + Number(pager.dataset.step) * state[key].limit);
      loadSection(key);
      return;
    }
    if (event.target.closest('#product-create')) { try { await loadCategories(); productForm(); } catch (error) { handleError(error); } return; }
    if (event.target.closest('#category-create')) { categoryForm(); return; }
    const editProduct = event.target.closest('[data-product-edit]');
    if (editProduct) {
      const product = productItems.find((item) => String(item.id) === editProduct.dataset.productEdit);
      if (product) productForm(product);
      return;
    }
    const editCategory = event.target.closest('[data-category-edit]');
    if (editCategory) { categoryForm(state.categories.find((item) => String(item.id) === editCategory.dataset.categoryEdit)); return; }
    const toggleProduct = event.target.closest('[data-product-toggle]');
    if (toggleProduct) {
      toggleProduct.disabled = true;
      try { await api(`/admin/products/${encodeURIComponent(toggleProduct.dataset.productToggle)}`, { method: 'PATCH', body: JSON.stringify({ revision:toggleProduct.dataset.revision, is_active: toggleProduct.dataset.active !== 'true' }) }); notify('Видимость товара обновлена.', 'success'); await Promise.all([loadProducts(), loadOverview()]); }
      catch (error) { handleError(error); await loadProducts().catch(handleError); }
      return;
    }
    const toggleCategory = event.target.closest('[data-category-toggle]');
    if (toggleCategory) {
      try { await api(`/admin/categories/${encodeURIComponent(toggleCategory.dataset.categoryToggle)}`, { method: 'PATCH', body: JSON.stringify({ is_active: toggleCategory.dataset.active !== 'true' }) }); notify('Видимость категории обновлена.', 'success'); await Promise.all([loadCategoriesTable(), loadOverview()]); }
      catch (error) { handleError(error); }
    }
  });

  document.addEventListener('change', async (event) => {
    const input = event.target;
    if (input.id === 'products-category') { state.products.category_id = input.value; state.products.offset = 0; loadProducts().catch(handleError); }
    if (input.id === 'products-active') { state.products.is_active = input.value; state.products.offset = 0; loadProducts().catch(handleError); }
    if (input.id === 'orders-status') { state.orders.status = input.value; state.orders.offset = 0; loadOrders().catch(handleError); }
    if (input.id === 'users-role') { state.users.role = input.value; state.users.offset = 0; loadUsers().catch(handleError); }
    if (input.matches('[data-order-status]')) {
      input.disabled = true;
      try { await api(`/admin/orders/${encodeURIComponent(input.dataset.orderStatus)}/status`, { method: 'PATCH', body: JSON.stringify({ status: input.value }) }); notify('Статус заказа обновлён.', 'success'); await Promise.all([loadOrders(), loadOverview()]); }
      catch (error) { handleError(error); await loadOrders().catch(() => {}); }
    }
    if (input.matches('[data-user-role]')) {
      input.disabled = true;
      try { await api(`/admin/users/${encodeURIComponent(input.dataset.userRole)}/role`, { method: 'PATCH', body: JSON.stringify({ role: input.value }) }); notify('Роль пользователя обновлена.', 'success'); await Promise.all([loadUsers(), loadOverview()]); }
      catch (error) { handleError(error); await loadUsers().catch(() => {}); }
    }
  });

  ['products-search', 'orders-search', 'users-search'].forEach((id) => {
    $('#' + id).addEventListener('input', (event) => {
      const key = id.startsWith('products') ? 'products' : id.startsWith('orders') ? 'orders' : 'users';
      state[key].q = event.target.value.trim();
      state[key].offset = 0;
      clearTimeout(timers[key]);
      timers[key] = setTimeout(() => loadSection(key), 280);
    });
  });

  $('#admin-signout').addEventListener('click', async () => {
    try {
      await api('/auth/logout', {method:'POST'});
      location.href = 'index.html#account';
    } catch (error) { handleError(error); }
  });
  api('/auth/session').then(result => {
    user = result.user;
    if (user?.role !== 'admin') return showGate('Войдите с правами администратора.');
    gate.hidden = true;
    workspace.hidden = false;
    $('#admin-user').textContent = user.full_name;
    $('#admin-signout').hidden = false;
    return loadOverview();
  }).catch(error => showGate(error.message));
})();
