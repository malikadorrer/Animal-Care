class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function fail(status, code, message) { throw new ApiError(status, code, message); }
function invalid(message) { fail(400, 'VALIDATION_ERROR', message); }

function text(value, field, max = 500) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || value.includes('\0')) {
    invalid('Проверьте поле «' + field + '».');
  }
  return value.trim();
}

function optionalText(value, field, max = 500) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  return text(value, field, max);
}

function idValue(value) {
  if (!((typeof value === 'number' && Number.isSafeInteger(value)) || typeof value === 'string')
      || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) {
    fail(400, 'INVALID_ID', 'Некорректный идентификатор.');
  }
  return String(value);
}

function decimal(value, field, { min = 0, max = 99999999.99 } = {}) {
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,10}(?:\.\d{1,2})?$/.test(value)
      || Number(value) < min || Number(value) > max) {
    invalid('Проверьте поле «' + field + '». Допустимо не более двух цифр после запятой.');
  }
  return Number(value);
}

function nullableInteger(value, field) {
  if (value == null || value === '') return null;
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,10}$/.test(value)
      || Number(value) > 2147483647) {
    invalid('Поле «' + field + '» должно быть целым неотрицательным числом.');
  }
  return Number(value);
}

function positiveInteger(value, field) {
  const num = nullableInteger(value, field);
  if (!num) invalid('Поле «' + field + '» должно быть целым положительным числом.');
  return num;
}

function pageArgs({limit = 24, offset = 0}) {
  const take = positiveInteger(limit, 'Размер страницы');
  const skip = nullableInteger(offset, 'Смещение');
  if (take > 100 || skip === null) invalid('Размер страницы от 1 до 100, смещение от нуля.');
  return { limit: take, offset: skip };
}

function booleanQuery(value) {
  if (value == null || value === '') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  invalid('Неизвестный статус активности.');
}

function fieldsOnly(body, fields) {
  const keys = Object.keys(body);
  if (!keys.length || keys.some(k => !fields.includes(k))) invalid('Укажите только доступные для изменения поля.');
}

function phoneValue(value, required = false) {
  const phone = required ? text(value, 'Телефон', 40) : optionalText(value, 'Телефон', 40);
  if (phone && (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) {
    invalid('Укажите телефон с кодом города или страны, от 7 до 15 цифр.');
  }
  return phone;
}

function imageValue(value, localOnly = false) {
  const url = optionalText(value, 'Адрес фотографии', 2048);
  if (!url || /^\/?assets\/(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(url)) return url;
  if (!localOnly && /^https:\/\/[^\s\\]+$/i.test(url) && URL.canParse(url)) {
    const parsed = new URL(url);
    if (parsed.hostname && !parsed.username && !parsed.password) return parsed.href;
  }
  invalid(localOnly ? 'Укажите локальное изображение из папки assets.' : 'Для фотографии укажите ссылку HTTPS или путь из папки assets.');
}

module.exports = { ApiError, fail, invalid, text, optionalText, idValue, decimal, nullableInteger,
  positiveInteger, pageArgs, booleanQuery, fieldsOnly, phoneValue, imageValue };
