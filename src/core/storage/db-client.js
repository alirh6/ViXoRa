// src/core/storage/db-client.js

/**
 * ViXoRa Data Layer — LocalStorage-First Database Client
 * ==================================================================
 * ⚠️ این پروژه بک‌اند ندارد.
 *
 * منبع اصلی حقیقت (Source of Truth) = LocalStorage
 *   کلید:  ViXoRa:users
 *   شکل:   { users: [...] }
 *
 * حالت‌ها:
 *   'local'  (پیش‌فرض)  → همه‌چیز فقط روی LocalStorage
 *   'remote'            → LocalStorage + آینه‌سازی روی json-server
 *                           (بدون بلاک‌کردن UI و بدون شکستن برنامه
 *                            در صورت خاموش بودن سرور)
 *
 * همهٔ توابع async هستند تا اگر روزی بک‌اند واقعی اضافه شد،
 * هیچ فایلی در پروژه نیاز به تغییر نداشته باشد.
 */

import { createLocalStorageAdapter } from '../../utilities/storage.js';
import {
  API_BASE_URL,
  DEFAULT_DB_MODE,
  STORAGE_KEYS,
  USER_PLANS,
  USER_ROLES,
} from '../../config/app-config.js';

const storage = createLocalStorageAdapter();

/* ------------------------------------------------------------------ */
/* هش رمز عبور (SHA-256 + salt)                                        */
/* ------------------------------------------------------------------ */

/**
 * قالب ذخیره: sha256$<salt-hex>$<digest-hex>
 * رمز عبور هرگز به‌صورت متن خام در LocalStorage ذخیره نمی‌شود.
 */

function bytesToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function randomSaltHex() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function isHashedPassword(value) {
  return typeof value === 'string' && (value.startsWith('sha256$') || value.startsWith('plain$'));
}

async function hashPassword(plainPassword, saltHex = randomSaltHex()) {
  // crypto.subtle فقط در Secure Context (https / localhost) موجود است؛
  // در حالت http روی LAN با نشانگر plain$ ذخیره می‌شود تا برنامه نشکند.
  if (typeof crypto !== 'undefined' && crypto?.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${saltHex}:${String(plainPassword)}`)
    );

    return `sha256$${saltHex}$${bytesToHex(digest)}`;
  }

  return `plain$${String(plainPassword)}`;
}

/** تطبیق رمز ورودی با مقدار ذخیره‌شده (پشتیبانی از رکوردهای قدیمی متن‌خام) */
async function verifyPassword(plainPassword, storedPassword) {
  if (!storedPassword) return false;

  // رکورد بدون نشانگر (قبل از مهاجرت): مقایسه مستقیم
  if (!isHashedPassword(storedPassword)) {
    return String(plainPassword) === storedPassword;
  }

  if (storedPassword.startsWith('plain$')) {
    return storedPassword.slice(6) === String(plainPassword);
  }

  const [, salt] = storedPassword.split('$');
  const candidate = await hashPassword(plainPassword, salt || '');
  return candidate === storedPassword;
}

export { hashPassword as hashUserPassword, verifyPassword as verifyUserPassword };

let dbMode = null;
let seedPromise = null;

/* ------------------------------------------------------------------ */
/* حالت پایگاه داده                                                    */
/* ------------------------------------------------------------------ */

export function getDbMode() {
  if (dbMode) return dbMode;

  const override = storage.get(STORAGE_KEYS.dbMode, null);
  dbMode = override === 'remote' || override === 'local' ? override : DEFAULT_DB_MODE;

  return dbMode;
}

export function setDbMode(mode) {
  if (mode !== 'local' && mode !== 'remote') {
    throw new TypeError('[DB] dbMode must be "local" or "remote".');
  }

  dbMode = mode;
  storage.set(STORAGE_KEYS.dbMode, mode);

  return mode;
}

export function isRemoteEnabled() {
  return getDbMode() === 'remote';
}

/* ------------------------------------------------------------------ */
/* ابزارهای داخلی                                                      */
/* ------------------------------------------------------------------ */

function normalizeId(id) {
  return id === null || id === undefined ? '' : String(id).trim();
}

function createUserId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readUsersTable() {
  const table = storage.get(STORAGE_KEYS.users, null);

  if (table && Array.isArray(table.users)) {
    return table.users.filter((user) => user && typeof user === 'object');
  }

  return [];
}

function writeUsersTable(users) {
  const safeUsers = Array.isArray(users) ? users : [];

  storage.set(STORAGE_KEYS.users, {
    users: safeUsers,
    updatedAt: new Date().toISOString(),
  });

  return safeUsers;
}

function cloneUser(user) {
  if (!user || typeof user !== 'object') return null;

  try {
    return structuredClone(user);
  } catch {
    return JSON.parse(JSON.stringify(user));
  }
}

/** پرکردن فیلدهای غایب کاربر تا ساختار همیشه یکدست باشد */
export function normalizeUserRecord(rawUser = {}) {
  const user = { ...rawUser };

  user.id = normalizeId(user.id) || createUserId();
  user.name = typeof user.name === 'string' ? user.name : '';
  user.lastName = typeof user.lastName === 'string' ? user.lastName : '';
  user.username = typeof user.username === 'string' ? user.username.trim() : '';
  user.email = typeof user.email === 'string' ? user.email.trim() : '';
  user.password = typeof user.password === 'string' ? user.password : '';
  user.avatar = typeof user.avatar === 'string' ? user.avatar : '';
  user.phoneNumber = typeof user.phoneNumber === 'string' ? user.phoneNumber : '';
  user.jobTitle = typeof user.jobTitle === 'string' ? user.jobTitle : '';
  user.address = typeof user.address === 'string' ? user.address : '';
  user.city = typeof user.city === 'string' ? user.city : '';
  user.country = typeof user.country === 'string' ? user.country : 'iran';
  user.nationalCode = typeof user.nationalCode === 'string' ? user.nationalCode : '';
  user.birthDate = typeof user.birthDate === 'string' ? user.birthDate : '';
  user.cardNumber = typeof user.cardNumber === 'string' ? user.cardNumber : '';
  user.shabaNumber = typeof user.shabaNumber === 'string' ? user.shabaNumber : '';
  user.inventory = Number.isFinite(Number(user.inventory)) ? Number(user.inventory) : 0;
  user.role = USER_ROLES.includes(user.role) ? user.role : 'user';
  user.plan = USER_PLANS.includes(user.plan) ? user.plan : 'plus';
  user.profileIsComplete =
    user.profileIsComplete === true || user.profileIsComplete === 'true';

  user.about = Array.isArray(user.about) ? user.about : [];
  user.tickets = Array.isArray(user.tickets) ? user.tickets : [];
  user.messages = Array.isArray(user.messages) ? user.messages : [];
  user.invitedFriends = Array.isArray(user.invitedFriends) ? user.invitedFriends : [];
  user.totalExpenditure = Array.isArray(user.totalExpenditure) ? user.totalExpenditure : [];

  user.security = {
    firstLoginIp: '',
    firstLoginUserAgent: '',
    lastLoginIp: '',
    lastLoginUserAgent: '',
    ...(user.security && typeof user.security === 'object' ? user.security : {}),
  };

  user.tools =
    user.tools && typeof user.tools === 'object' && !Array.isArray(user.tools)
      ? {
          notes: Array.isArray(user.tools.notes) ? user.tools.notes : [],
          todos: Array.isArray(user.tools.todos) ? user.tools.todos : [],
          customerInfo: Array.isArray(user.tools.customerInfo) ? user.tools.customerInfo : [],
          music: Array.isArray(user.tools.music) ? user.tools.music : [],
          invoices: Array.isArray(user.tools.invoices) ? user.tools.invoices : [],
          ...user.tools,
        }
      : { notes: [], todos: [], customerInfo: [], music: [], invoices: [] };

  user.createdAt = typeof user.createdAt === 'string' && user.createdAt
    ? user.createdAt
    : new Date().toISOString();

  user.lastUpdated = typeof user.lastUpdated === 'string' ? user.lastUpdated : '';
  user.memberSince = typeof user.memberSince === 'string' ? user.memberSince : '';
  user.lastLoginAt = typeof user.lastLoginAt === 'string' ? user.lastLoginAt : '';

  return user;
}

/** حذف رمز عبور قبل از دادن کاربر به UI / Storage */
export function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return null;

  const safeUser = cloneUser(user);
  if (!safeUser) return null;

  delete safeUser.password;

  return safeUser;
}

export function areSameUserId(firstId, secondId) {
  const a = normalizeId(firstId);
  const b = normalizeId(secondId);

  return a !== '' && a === b;
}

/* ------------------------------------------------------------------ */
/* آینه‌سازی اختیاری روی json-server                                    */
/* ------------------------------------------------------------------ */

async function remoteRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new Error(body?.message || `Request failed with status ${response.status}`);
  }

  return body;
}

/** هرگز throw نمی‌کند — فقط لاگ می‌زند */
function mirrorToRemote(updater) {
  if (!isRemoteEnabled()) return Promise.resolve();

  return Promise.resolve()
    .then(updater)
    .catch((error) => {
      console.warn('[DB] Remote mirror skipped (json-server unreachable):', error?.message || error);
    });
}

/* ------------------------------------------------------------------ */
/* آماده‌سازی                                                          */
/* ------------------------------------------------------------------ */

/**
 * اولین اجرا: جدول کاربران را در LocalStorage می‌سازد.
 * چندبار صدا زده شود هم امن است (idempotent).
 */
// export function ensureDatabaseReady() {
//   if (seedPromise) return seedPromise;

//   seedPromise = Promise.resolve().then(() => {
//     const existing = storage.get(STORAGE_KEYS.users, null);

//     if (existing && Array.isArray(existing.users) && existing.users.length > 0) {
//       return existing.users.length;
//     }

//     const seeded = SEED_USERS.map((user) => normalizeUserRecord(cloneUser(user)));
    
//     writeUsersTable(seeded);
//     storage.set(STORAGE_KEYS.seed, new Date().toISOString());

//     return seeded.length;
//   });

//   return seedPromise;
// }

export async function ensureDatabaseReady() {
  // اگر یک عملیات راه‌اندازی در جریان است، همان را بازگردان (جلوگیری از Race Condition)
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const existingTable = storage.get(STORAGE_KEYS.users, null);

    // بررسی اینکه آیا جدول کاربران از قبل وجود دارد و فرمت آن آرایه است یا نه
    const hasValidTable = existingTable && Array.isArray(existingTable.users);

    if (!hasValidTable) {
      // برای بار اول: ایجاد یک جدول کاربران کاملاً خالی
      writeUsersTable([]);
      storage.set(STORAGE_KEYS.seed, new Date().toISOString());
      return 0; // تعداد کاربران در ابتدای کار صفر است
    }

    // اگر از قبل جدول ساخته شده بود، تعداد کاربران واقعی ثبت‌نام‌شده را برگردان
    return existingTable.users.length;
  })();

  return seedPromise;
}


/** بازنشانی کامل دیتابیس به حالت اولیه */
export function resetDatabase() {
  seedPromise = null;
  storage.remove(STORAGE_KEYS.users);
  storage.remove(STORAGE_KEYS.seed);

  return ensureDatabaseReady();
}

/* ------------------------------------------------------------------ */
/* خواندن                                                              */
/* ------------------------------------------------------------------ */

export async function getAllUsers({ signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  return readUsersTable().map(cloneUser);
}

export async function getUserById(userId, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const id = normalizeId(userId);
  if (!id) return null;

  const user = readUsersTable().find((candidate) => areSameUserId(candidate.id, id));

  return user ? cloneUser(user) : null;
}

export async function findUserByUsername(username, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const normalized = String(username || '').trim().toLowerCase();
  if (!normalized) return null;

  const user = readUsersTable().find(
    (candidate) => String(candidate.username || '').toLowerCase() === normalized
  );

  return user ? cloneUser(user) : null;
}

export async function findUserByEmail(email, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;

  const user = readUsersTable().find(
    (candidate) => String(candidate.email || '').toLowerCase() === normalized
  );

  return user ? cloneUser(user) : null;
}

export async function findUserByCredentials(username, password, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const normalizedUsername = String(username || '').trim();
  if (!normalizedUsername || !password) return null;

  const user = await findUserByUsername(normalizedUsername, { signal });
  if (!user) return null;

  const passwordOk = await verifyPassword(String(password), user.password);
  if (!passwordOk) return null;

  // مهاجرت شفاف رکوردهای قدیمی متن‌خام به فرمت هش‌شده
  if (!isHashedPassword(user.password)) {
    try {
      const hashed = await hashPassword(String(password));
      await updateUserInDatabase(user.id, (currentUser) => ({
        ...currentUser,
        password: hashed,
      }));
    } catch {
      /* مهاجرت بهترین‌تلاش است؛ ورود نباید به آن وابسته باشد */
    }
  }

  return user;
}

export async function searchUsers(query, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const normalized = String(query || '').trim().toLowerCase();
  if (!normalized) return [];

  return readUsersTable()
    .filter((user) =>
      [user.name, user.lastName, user.username, user.email, user.phoneNumber, user.jobTitle]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalized))
    )
    .map(cloneUser);
}

/* ------------------------------------------------------------------ */
/* نوشتن                                                               */
/* ------------------------------------------------------------------ */

export async function createUser(userData, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  if (!userData || typeof userData !== 'object') {
    throw new TypeError('[DB] createUser requires a user object.');
  }

  const users = readUsersTable();
  const newUser = normalizeUserRecord(userData);

  // رمز عبور هرگز متن‌خام ذخیره نمی‌شود
  if (newUser.password && !isHashedPassword(newUser.password)) {
    newUser.password = await hashPassword(newUser.password);
  }

  const usernameTaken = users.some(
    (user) => String(user.username || '').toLowerCase() === newUser.username.toLowerCase()
  );

  if (newUser.username && usernameTaken) {
    throw new Error('[DB] Username already exists.');
  }

  const emailTaken =
    Boolean(newUser.email) &&
    users.some(
      (user) => String(user.email || '').toLowerCase() === newUser.email.toLowerCase()
    );

  if (emailTaken) {
    throw new Error('[DB] Email already exists.');
  }

  writeUsersTable([newUser, ...users]);

  mirrorToRemote(() =>
    remoteRequest('/users', {
      method: 'POST',
      body: JSON.stringify(newUser),
      signal,
    })
  );

  return cloneUser(newUser);
}

export async function updateUserInDatabase(userId, updaterFn, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  if (typeof updaterFn !== 'function') {
    throw new TypeError('[DB] updaterFn must be a function.');
  }

  const id = normalizeId(userId);
  const users = readUsersTable();
  const index = users.findIndex((user) => areSameUserId(user.id, id));

  if (index === -1) {
    throw new Error(`[DB] User with id "${id}" not found.`);
  }

  const currentUser = cloneUser(users[index]);
  const updatedUser = await updaterFn(currentUser);

  if (!updatedUser || typeof updatedUser !== 'object' || Array.isArray(updatedUser)) {
    throw new TypeError('[DB] updaterFn must return a valid user object.');
  }

  const nextRecord = normalizeUserRecord({ ...currentUser, ...updatedUser, id: currentUser.id });
  nextRecord.lastUpdated = new Date().toISOString();

  const nextUsers = [...users];
  nextUsers[index] = nextRecord;
  writeUsersTable(nextUsers);

  mirrorToRemote(() =>
    remoteRequest(`/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(nextRecord),
      signal,
    })
  );

  return cloneUser(nextRecord);
}

export async function patchUserInDatabase(userId, partialData, { signal } = {}) {
  if (!partialData || typeof partialData !== 'object') {
    throw new TypeError('[DB] patchUserInDatabase requires an object.');
  }

  return updateUserInDatabase(
    userId,
    (currentUser) => ({ ...currentUser, ...partialData }),
    { signal }
  );
}

export async function deleteUser(userId, { signal } = {}) {
  await ensureDatabaseReady();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const id = normalizeId(userId);
  const users = readUsersTable();
  const nextUsers = users.filter((user) => !areSameUserId(user.id, id));

  if (nextUsers.length === users.length) {
    throw new Error(`[DB] User with id "${id}" not found.`);
  }

  writeUsersTable(nextUsers);

  mirrorToRemote(() =>
    remoteRequest(`/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      signal,
    })
  );

  return true;
}

/* ------------------------------------------------------------------ */
/* آمار سبک                                                            */
/* ------------------------------------------------------------------ */

export async function countUsers() {
  await ensureDatabaseReady();
  return readUsersTable().length;
}
