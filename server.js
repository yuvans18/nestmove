/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║         NestMove — Backend API Server (Node.js)             ║
 * ║         Run: node server.js  →  http://localhost:3000       ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Install dependencies first:
 *   npm install express cors body-parser bcryptjs jsonwebtoken sqlite3 uuid nodemailer express-rate-limit helmet
 */

const express    = require('express');
const cors       = require('cors');
const bodyParser = require('body-parser');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const sqlite3    = require('sqlite3').verbose();
const { v4: uuidv4 } = require('uuid');
const rateLimit  = require('express-rate-limit');
const helmet     = require('helmet');
const path       = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'nestmove_secret_key_change_in_production';

// ─────────────────────────────────────────────
//  MIDDLEWARE
// ─────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*', methods: ['GET','POST','PUT','DELETE','PATCH'], allowedHeaders: ['Content-Type','Authorization'] }));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'))); // serve frontend from /public

// Rate limiting
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);

// ─────────────────────────────────────────────
//  DATABASE SETUP (SQLite)
// ─────────────────────────────────────────────
const db = new sqlite3.Database('./nestmove.db', (err) => {
  if (err) console.error('DB Error:', err.message);
  else console.log('✅ Connected to SQLite database');
});

db.serialize(() => {
  // Users table (admin dashboard)
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id        TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    email     TEXT UNIQUE NOT NULL,
    password  TEXT NOT NULL,
    role      TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Quote requests
  db.run(`CREATE TABLE IF NOT EXISTS quotes (
    id          TEXT PRIMARY KEY,
    first_name  TEXT NOT NULL,
    last_name   TEXT NOT NULL,
    phone       TEXT NOT NULL,
    email       TEXT NOT NULL,
    from_city   TEXT NOT NULL,
    to_city     TEXT NOT NULL,
    service     TEXT NOT NULL,
    message     TEXT,
    status      TEXT DEFAULT 'new',
    assigned_to TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Bookings
  db.run(`CREATE TABLE IF NOT EXISTS bookings (
    id          TEXT PRIMARY KEY,
    quote_id    TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    service     TEXT NOT NULL,
    from_address TEXT NOT NULL,
    to_address  TEXT NOT NULL,
    move_date   DATE NOT NULL,
    crew_size   INTEGER DEFAULT 2,
    price       REAL,
    status      TEXT DEFAULT 'confirmed',
    notes       TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(quote_id) REFERENCES quotes(id)
  )`);

  // Contact messages
  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id        TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    email     TEXT NOT NULL,
    phone     TEXT,
    subject   TEXT,
    body      TEXT NOT NULL,
    read      INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Testimonials
  db.run(`CREATE TABLE IF NOT EXISTS testimonials (
    id        TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    role      TEXT,
    rating    INTEGER DEFAULT 5,
    text      TEXT NOT NULL,
    approved  INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Newsletter subscribers
  db.run(`CREATE TABLE IF NOT EXISTS subscribers (
    id        TEXT PRIMARY KEY,
    email     TEXT UNIQUE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Seed default admin
  const adminId = uuidv4();
  const adminHash = bcrypt.hashSync('admin123', 10);
  db.run(`INSERT OR IGNORE INTO users (id, name, email, password, role) VALUES (?,?,?,?,?)`,
    [adminId, 'Admin', 'admin@nestmove.in', adminHash, 'admin']);

  // Seed sample testimonials
  const testis = [
    [uuidv4(), 'Priya Sharma',   'Moved Chennai → Bangalore', 5, 'NestMove made our entire relocation stress-free. Incredible service!', 1],
    [uuidv4(), 'Rahul Mehta',    'New Home in Hyderabad',      5, 'The home installation team was phenomenal. Worth every rupee!',       1],
    [uuidv4(), 'Aisha Krishnan', 'Office Relocation, Pune',    5, 'Zero business downtime. Professional, fast, and careful.',             1],
  ];
  testis.forEach(t => db.run(`INSERT OR IGNORE INTO testimonials (id,name,role,rating,text,approved) VALUES (?,?,?,?,?,?)`, t));
});

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
const dbRun  = (sql, params=[]) => new Promise((res,rej) => db.run(sql, params, function(err){ err ? rej(err) : res(this); }));
const dbGet  = (sql, params=[]) => new Promise((res,rej) => db.get(sql, params, (err,row) => err ? rej(err) : res(row)));
const dbAll  = (sql, params=[]) => new Promise((res,rej) => db.all(sql, params, (err,rows) => err ? rej(err) : res(rows)));

const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

const success = (res, data, status=200) => res.status(status).json({ success: true, ...data });
const fail    = (res, msg, status=400) => res.status(status).json({ success: false, error: msg });

// ─────────────────────────────────────────────
//  AUTH ROUTES
// ─────────────────────────────────────────────

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return fail(res, 'Email and password required');
    const user = await dbGet('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !bcrypt.compareSync(password, user.password)) return fail(res, 'Invalid credentials', 401);
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    success(res, { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch(e) { fail(res, e.message, 500); }
});

// POST /api/auth/register (admin only in production)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return fail(res, 'All fields required');
    const exists = await dbGet('SELECT id FROM users WHERE email = ?', [email]);
    if (exists) return fail(res, 'Email already registered');
    const hashed = bcrypt.hashSync(password, 10);
    const id = uuidv4();
    await dbRun('INSERT INTO users (id,name,email,password) VALUES (?,?,?,?)', [id,name,email,hashed]);
    success(res, { message: 'Account created successfully' }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  QUOTE ROUTES
// ─────────────────────────────────────────────

// POST /api/quotes  — submit a quote request (public)
app.post('/api/quotes', async (req, res) => {
  try {
    const { first_name, last_name, phone, email, from_city, to_city, service, message } = req.body;
    if (!first_name || !phone || !email || !from_city || !to_city || !service)
      return fail(res, 'Please fill all required fields');
    const id = uuidv4();
    await dbRun(
      `INSERT INTO quotes (id,first_name,last_name,phone,email,from_city,to_city,service,message) VALUES (?,?,?,?,?,?,?,?,?)`,
      [id, first_name, last_name||'', phone, email, from_city, to_city, service, message||'']
    );
    success(res, { message: 'Quote request submitted! Our team will contact you within 2 hours.', id }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// GET /api/quotes — list all quotes (admin)
app.get('/api/quotes', authMiddleware, async (req, res) => {
  try {
    const { status, page=1, limit=20 } = req.query;
    const offset = (page-1)*limit;
    let sql = 'SELECT * FROM quotes';
    const params = [];
    if (status) { sql += ' WHERE status = ?'; params.push(status); }
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(Number(limit), Number(offset));
    const [quotes, count] = await Promise.all([
      dbAll(sql, params),
      dbGet(`SELECT COUNT(*) as total FROM quotes${status?' WHERE status=?':''}`, status?[status]:[])
    ]);
    success(res, { quotes, total: count.total, page: Number(page), pages: Math.ceil(count.total/limit) });
  } catch(e) { fail(res, e.message, 500); }
});

// PATCH /api/quotes/:id — update quote status (admin)
app.patch('/api/quotes/:id', authMiddleware, async (req, res) => {
  try {
    const { status, assigned_to } = req.body;
    await dbRun(
      'UPDATE quotes SET status=?, assigned_to=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [status, assigned_to||null, req.params.id]
    );
    success(res, { message: 'Quote updated' });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  BOOKING ROUTES
// ─────────────────────────────────────────────

// POST /api/bookings  (admin)
app.post('/api/bookings', authMiddleware, async (req, res) => {
  try {
    const { quote_id, customer_name, customer_email, customer_phone, service, from_address, to_address, move_date, crew_size, price, notes } = req.body;
    if (!customer_name || !service || !from_address || !to_address || !move_date)
      return fail(res, 'Required fields missing');
    const id = uuidv4();
    await dbRun(
      `INSERT INTO bookings (id,quote_id,customer_name,customer_email,customer_phone,service,from_address,to_address,move_date,crew_size,price,notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, quote_id||null, customer_name, customer_email||'', customer_phone||'', service, from_address, to_address, move_date, crew_size||2, price||null, notes||'']
    );
    success(res, { message: 'Booking created', id }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// GET /api/bookings (admin)
app.get('/api/bookings', authMiddleware, async (req, res) => {
  try {
    const { status, date } = req.query;
    let sql = 'SELECT * FROM bookings';
    const params = [];
    const filters = [];
    if (status) { filters.push('status = ?'); params.push(status); }
    if (date)   { filters.push('move_date = ?'); params.push(date); }
    if (filters.length) sql += ' WHERE ' + filters.join(' AND ');
    sql += ' ORDER BY move_date ASC';
    const bookings = await dbAll(sql, params);
    success(res, { bookings });
  } catch(e) { fail(res, e.message, 500); }
});

// PATCH /api/bookings/:id  (admin)
app.patch('/api/bookings/:id', authMiddleware, async (req, res) => {
  try {
    const { status, notes, price } = req.body;
    await dbRun('UPDATE bookings SET status=?, notes=?, price=? WHERE id=?', [status, notes||null, price||null, req.params.id]);
    success(res, { message: 'Booking updated' });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  CONTACT ROUTES
// ─────────────────────────────────────────────

// POST /api/contact (public)
app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, phone, subject, body } = req.body;
    if (!name || !email || !body) return fail(res, 'Name, email and message are required');
    const id = uuidv4();
    await dbRun('INSERT INTO messages (id,name,email,phone,subject,body) VALUES (?,?,?,?,?,?)',
      [id, name, email, phone||'', subject||'General Inquiry', body]);
    success(res, { message: 'Message sent successfully!' }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// GET /api/contact (admin)
app.get('/api/contact', authMiddleware, async (req, res) => {
  try {
    const messages = await dbAll('SELECT * FROM messages ORDER BY created_at DESC');
    success(res, { messages });
  } catch(e) { fail(res, e.message, 500); }
});

// PATCH /api/contact/:id/read (admin)
app.patch('/api/contact/:id/read', authMiddleware, async (req, res) => {
  try {
    await dbRun('UPDATE messages SET read=1 WHERE id=?', [req.params.id]);
    success(res, { message: 'Marked as read' });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  TESTIMONIAL ROUTES
// ─────────────────────────────────────────────

// GET /api/testimonials (public — approved only)
app.get('/api/testimonials', async (req, res) => {
  try {
    const testis = await dbAll('SELECT id,name,role,rating,text,created_at FROM testimonials WHERE approved=1 ORDER BY created_at DESC');
    success(res, { testimonials: testis });
  } catch(e) { fail(res, e.message, 500); }
});

// POST /api/testimonials (public — submit review)
app.post('/api/testimonials', async (req, res) => {
  try {
    const { name, role, rating, text } = req.body;
    if (!name || !text) return fail(res, 'Name and review text required');
    const id = uuidv4();
    await dbRun('INSERT INTO testimonials (id,name,role,rating,text) VALUES (?,?,?,?,?)',
      [id, name, role||'', Number(rating)||5, text]);
    success(res, { message: 'Review submitted! It will appear after approval.' }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// PATCH /api/testimonials/:id/approve (admin)
app.patch('/api/testimonials/:id/approve', authMiddleware, async (req, res) => {
  try {
    await dbRun('UPDATE testimonials SET approved=1 WHERE id=?', [req.params.id]);
    success(res, { message: 'Testimonial approved' });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  NEWSLETTER
// ─────────────────────────────────────────────

// POST /api/subscribe (public)
app.post('/api/subscribe', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return fail(res, 'Email required');
    const id = uuidv4();
    await dbRun('INSERT OR IGNORE INTO subscribers (id,email) VALUES (?,?)', [id, email]);
    success(res, { message: 'Subscribed successfully!' }, 201);
  } catch(e) { fail(res, e.message, 500); }
});

// GET /api/subscribers (admin)
app.get('/api/subscribers', authMiddleware, async (req, res) => {
  try {
    const subs = await dbAll('SELECT * FROM subscribers ORDER BY created_at DESC');
    success(res, { subscribers: subs, total: subs.length });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  DASHBOARD STATS (admin)
// ─────────────────────────────────────────────

// GET /api/stats
app.get('/api/stats', authMiddleware, async (req, res) => {
  try {
    const [quotes, bookings, messages, subscribers, newQuotes, pendingBookings] = await Promise.all([
      dbGet('SELECT COUNT(*) as total FROM quotes'),
      dbGet('SELECT COUNT(*) as total FROM bookings'),
      dbGet('SELECT COUNT(*) as total FROM messages WHERE read=0'),
      dbGet('SELECT COUNT(*) as total FROM subscribers'),
      dbGet("SELECT COUNT(*) as total FROM quotes WHERE status='new'"),
      dbGet("SELECT COUNT(*) as total FROM bookings WHERE status='confirmed'"),
    ]);
    success(res, {
      stats: {
        total_quotes: quotes.total,
        total_bookings: bookings.total,
        unread_messages: messages.total,
        subscribers: subscribers.total,
        new_quotes: newQuotes.total,
        pending_bookings: pendingBookings.total,
      }
    });
  } catch(e) { fail(res, e.message, 500); }
});

// ─────────────────────────────────────────────
//  SERVE FRONTEND
// ─────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ─────────────────────────────────────────────
//  START SERVER
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║   🏠 NestMove Server running on :${PORT}     ║
║   Frontend : http://localhost:${PORT}         ║
║   Admin    : http://localhost:${PORT}/admin   ║
║   API Docs : http://localhost:${PORT}/api     ║
╚════════════════════════════════════════════╝
  `);
});

module.exports = app;
