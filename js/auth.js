/* =====================================================================
   auth.js — User Registration & Login (Functional Req: User Registration,
   User Login)
   Passwords are hashed with SHA-256 via the browser's SubtleCrypto API
   before ever touching storage — never stored or compared in plaintext.
   ===================================================================== */

const Auth = (() => {
  const SESSION_KEY = `${DB_NAMESPACE}:currentSession`;
  const DEMO_PASSWORD = 'Demo1234!';

  async function hash(text) {
    const enc = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function ensureDemoUserHashed() {
    const demo = DB.find('users', u => u.email === 'demo@stis.travel');
    if (demo && !demo.passwordHash) {
      DB.update('users', demo.id, { passwordHash: await hash(DEMO_PASSWORD) });
    }
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function validatePassword(pw) {
    return typeof pw === 'string' && pw.length >= 8;
  }

  async function register({ name, email, password, preferences }) {
    if (!name || !name.trim()) throw new Error('Please enter your name.');
    if (!validateEmail(email)) throw new Error('Please enter a valid email address.');
    if (!validatePassword(password)) throw new Error('Password must be at least 8 characters.');
    if (DB.find('users', u => u.email.toLowerCase() === email.toLowerCase())) {
      throw new Error('An account with this email already exists.');
    }
    const passwordHash = await hash(password);
    const user = DB.insert('users', {
      name: name.trim(),
      email: email.toLowerCase(),
      passwordHash,
      preferences: preferences && preferences.length ? preferences : ['culture'],
      role: 'tourist'
    });
    Notifications.push(user.id, 'system', `Welcome to Smart Tourism, ${user.name.split(' ')[0]}! Your account is ready.`);
    return login({ email, password });
  }

  async function login({ email, password }) {
    await ensureDemoUserHashed();
    if (!validateEmail(email)) throw new Error('Please enter a valid email address.');
    const user = DB.find('users', u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) throw new Error('No account found with that email.');
    const attemptHash = await hash(password);
    if (attemptHash !== user.passwordHash) throw new Error('Incorrect password.');
    const session = { userId: user.id, token: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`, loginAt: new Date().toISOString() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return currentUser();
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function currentUser() {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      const session = JSON.parse(raw);
      return DB.getById('users', session.userId);
    } catch { return null; }
  }

  function requireAuth() {
    const user = currentUser();
    if (!user) throw new Error('Please sign in to continue.');
    return user;
  }

  function updatePreferences(userId, preferences) {
    return DB.update('users', userId, { preferences });
  }

  return { register, login, logout, currentUser, requireAuth, updatePreferences, DEMO_PASSWORD };
})();
