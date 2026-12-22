import 'dotenv/config';
import mysql from 'mysql2/promise';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SECRET_PATH = path.join(__dirname, '.auth-secret');

const MYSQL_HOST = process.env.MYSQL_HOST || '127.0.0.1';
const MYSQL_PORT = Number(process.env.MYSQL_PORT || 3306);
const MYSQL_USER = process.env.MYSQL_USER || 'root';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD ?? 'root';
const MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'blood_bank_db';

function getAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (fs.existsSync(SECRET_PATH)) {
    return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf8');
  return secret;
}

const AUTH_SECRET = getAuthSecret();

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function createToken(user) {
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export let pool;

export async function queryAll(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export async function queryOne(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows[0] || null;
}

export async function execSql(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result;
}

async function safeAddColumn(table, column, definition) {
  const [cols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [MYSQL_DATABASE, table, column]
  );
  if (cols.length === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

function daysAheadIso(days) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export async function initDb() {
  const bootstrap = await mysql.createConnection({
    host: MYSQL_HOST,
    port: MYSQL_PORT,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
  });
  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${MYSQL_DATABASE}\``);
  await bootstrap.end();

  pool = mysql.createPool({
    host: MYSQL_HOST,
    port: MYSQL_PORT,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
    database: MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin', 'hospital', 'donor') NOT NULL,
      blood_type VARCHAR(10),
      city VARCHAR(100),
      phone VARCHAR(40),
      hospital_name VARCHAR(190),
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS inventory (
      id INT AUTO_INCREMENT PRIMARY KEY,
      blood_type VARCHAR(10) NOT NULL UNIQUE,
      units INT NOT NULL DEFAULT 0,
      capacity INT NOT NULL DEFAULT 100,
      expiring_soon INT NOT NULL DEFAULT 0,
      min_threshold INT NOT NULL DEFAULT 25,
      storage_location VARCHAR(120) NOT NULL DEFAULT 'Cold Vault A',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS donors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      name VARCHAR(150) NOT NULL,
      blood_type VARCHAR(10) NOT NULL,
      city VARCHAR(100) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      email VARCHAR(190),
      last_donated DATE NULL,
      total_donations INT NOT NULL DEFAULT 0,
      hemoglobin DECIMAL(4,1) NOT NULL DEFAULT 14.0,
      eligible TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_donors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      requester_user_id INT NULL,
      hospital VARCHAR(190) NOT NULL,
      blood_type VARCHAR(10) NOT NULL,
      units INT NOT NULL,
      urgency ENUM('Critical', 'Urgent', 'Routine') NOT NULL DEFAULT 'Urgent',
      patient_ref VARCHAR(80),
      notes TEXT,
      status ENUM('Pending', 'Approved', 'Fulfilled', 'Rejected') NOT NULL DEFAULT 'Pending',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      resolved_at DATETIME NULL,
      CONSTRAINT fk_requests_user FOREIGN KEY (requester_user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(190) NOT NULL,
      location VARCHAR(190) NOT NULL,
      event_date DATE NOT NULL,
      target_units INT NOT NULL DEFAULT 50,
      collected_units INT NOT NULL DEFAULT 0,
      organizer VARCHAR(190) NOT NULL DEFAULT 'HemoCore Clinical Network',
      status ENUM('Upcoming', 'Active', 'Completed') NOT NULL DEFAULT 'Upcoming',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS campaign_registrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      campaign_id INT NOT NULL,
      user_id INT NOT NULL,
      donor_name VARCHAR(150) NOT NULL,
      blood_type VARCHAR(10) NOT NULL,
      registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_camp_user (campaign_id, user_id),
      CONSTRAINT fk_reg_camp FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
      CONSTRAINT fk_reg_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS donations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      donor_id INT NULL,
      donor_name VARCHAR(150) NOT NULL,
      blood_type VARCHAR(10) NOT NULL,
      units INT NOT NULL DEFAULT 1,
      campaign_id INT NULL,
      donated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      notes TEXT,
      CONSTRAINT fk_donations_donor FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE SET NULL,
      CONSTRAINT fk_donations_camp FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      user_name VARCHAR(150) NOT NULL,
      user_role VARCHAR(30) NOT NULL,
      action VARCHAR(255) NOT NULL,
      entity_type VARCHAR(60) NOT NULL,
      entity_id INT NULL,
      details TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      setting_key VARCHAR(100) PRIMARY KEY,
      setting_value TEXT NOT NULL
    )
  `);

  // ── Migrations: add columns that may be missing from earlier schema versions ──
  await safeAddColumn('donors', 'user_id', 'INT NULL AFTER id');
  await safeAddColumn('requests', 'requester_user_id', 'INT NULL AFTER id');

  await seedIfEmpty();
  return MYSQL_DATABASE;
}

async function seedIfEmpty() {
  const row = await queryOne('SELECT COUNT(*) AS cnt FROM users');
  if (row && row.cnt > 0) return;

  const demoPass = hashPassword('Password123!');

  const adminRes = await execSql(
    `INSERT INTO users (name, email, password_hash, role, blood_type, city, phone, hospital_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ['Dr. Ananya Rao', 'admin@hemocore.org', demoPass, 'admin', 'O+', 'Pune', '+91 98220 11001', 'HemoCore Central Blood Bank']
  );
  const adminId = adminRes.insertId;

  const hospRes = await execSql(
    `INSERT INTO users (name, email, password_hash, role, blood_type, city, phone, hospital_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ['Dr. Vikram Mehta', 'hospital@hemocore.org', demoPass, 'hospital', 'A+', 'Pune', '+91 98220 22002', 'City General Hospital']
  );
  const hospitalId = hospRes.insertId;

  const donorUserRes = await execSql(
    `INSERT INTO users (name, email, password_hash, role, blood_type, city, phone, hospital_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ['Rahul Kulkarni', 'donor@hemocore.org', demoPass, 'donor', 'O-', 'Pune', '+91 98220 33003', null]
  );
  const donorUserId = donorUserRes.insertId;

  const invData = [
    ['A+', 142, 200, 8, 40, 'Vault A-1 (2–6°C)'],
    ['A-', 26, 80, 3, 25, 'Vault A-2 (2–6°C)'],
    ['B+', 98, 160, 5, 35, 'Vault B-1 (2–6°C)'],
    ['B-', 14, 60, 2, 20, 'Vault B-2 (2–6°C)'],
    ['AB+', 55, 100, 3, 20, 'Vault C-1 (2–6°C)'],
    ['AB-', 9, 40, 2, 15, 'Vault C-2 (2–6°C)'],
    ['O+', 178, 220, 12, 50, 'Vault D-1 (2–6°C)'],
    ['O-', 18, 120, 4, 30, 'Vault D-2 (2–6°C)'],
  ];
  for (const inv of invData) {
    await execSql(
      `INSERT INTO inventory (blood_type, units, capacity, expiring_soon, min_threshold, storage_location)
       VALUES (?, ?, ?, ?, ?, ?)`,
      inv
    );
  }

  const donorRows = [
    [donorUserId, 'Rahul Kulkarni', 'O-', 'Pune', '+91 98220 33003', 'donor@hemocore.org', daysAgoIso(92), 7, 14.8, 1],
    [null, 'Priya Deshmukh', 'O+', 'Mumbai', '+91 98201 55102', 'priya.d@example.org', daysAgoIso(74), 5, 13.4, 1],
    [null, 'Arjun Nair', 'A+', 'Pune', '+91 98230 77812', 'arjun.n@example.org', daysAgoIso(25), 4, 14.2, 0],
    [null, 'Sneha Joshi', 'AB-', 'Pune', '+91 97650 11890', 'sneha.j@example.org', daysAgoIso(110), 3, 13.1, 1],
    [null, 'Kabir Verma', 'B-', 'Mumbai', '+91 99201 44521', 'kabir.v@example.org', daysAgoIso(65), 6, 15.0, 1],
    [null, 'Meera Iyer', 'A-', 'Nashik', '+91 98500 32145', 'meera.i@example.org', daysAgoIso(130), 8, 13.6, 1],
    [null, 'Rohan Patil', 'O-', 'Pune', '+91 98810 66234', 'rohan.p@example.org', daysAgoIso(84), 9, 14.9, 1],
    [null, 'Fatima Sheikh', 'B+', 'Nagpur', '+91 94220 99311', 'fatima.s@example.org', daysAgoIso(40), 2, 12.1, 0],
    [null, 'Siddharth Menon', 'AB+', 'Mumbai', '+91 98192 88320', 'siddharth.m@example.org', daysAgoIso(98), 5, 14.5, 1],
    [null, 'Neha Kapoor', 'A-', 'Pune', '+91 98224 71209', 'neha.k@example.org', daysAgoIso(71), 4, 13.2, 1],
  ];
  const donorIds = [];
  for (const d of donorRows) {
    const res = await execSql(
      `INSERT INTO donors (user_id, name, blood_type, city, phone, email, last_donated, total_donations, hemoglobin, eligible)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      d
    );
    donorIds.push(res.insertId);
  }

  const reqRows = [
    [hospitalId, 'City General Hospital', 'O-', 8, 'Critical', 'ICU-409', 'Trauma emergency — cross-match priority', 'Pending', null],
    [hospitalId, 'Ruby Hall Clinic', 'AB-', 6, 'Critical', 'ONC-218', 'Post-operative oncology support', 'Pending', null],
    [hospitalId, 'Sahyadri Specialty Hospital', 'A+', 12, 'Urgent', 'CRD-112', 'Scheduled cardiac bypass surgery', 'Pending', null],
    [hospitalId, 'KEM Hospital Mumbai', 'B-', 5, 'Urgent', 'MAT-087', 'Maternal hemorrhage standby', 'Approved', null],
    [hospitalId, 'City General Hospital', 'O+', 10, 'Routine', 'ORT-301', 'Orthopedic ward replenishment', 'Fulfilled', daysAgoIso(1) + ' 11:00:00'],
  ];
  for (const r of reqRows) {
    await execSql(
      `INSERT INTO requests (requester_user_id, hospital, blood_type, units, urgency, patient_ref, notes, status, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r
    );
  }

  const camp1Res = await execSql(
    `INSERT INTO campaigns (name, location, event_date, target_units, collected_units, organizer, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Pune IT Park Mega Blood Drive', 'Hinjewadi Phase 2, Pune', daysAheadIso(2), 120, 48, 'HemoCore + TechCare Foundation', 'Active']
  );
  const camp1 = camp1Res.insertId;

  await execSql(
    `INSERT INTO campaigns (name, location, event_date, target_units, collected_units, organizer, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Mumbai University Youth Camp', 'Kalina Campus, Mumbai', daysAheadIso(10), 90, 0, 'Red Ribbon Youth Corps', 'Upcoming']
  );
  await execSql(
    `INSERT INTO campaigns (name, location, event_date, target_units, collected_units, organizer, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Civic Hospital Rare-Type Outreach', 'Shivajinagar, Pune', daysAheadIso(18), 60, 0, 'HemoCore Rare Blood Registry', 'Upcoming']
  );
  await execSql(
    `INSERT INTO campaigns (name, location, event_date, target_units, collected_units, organizer, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Nashik Community Life Drive', 'College Road, Nashik', daysAgoIso(12), 75, 82, 'Nashik Medical Guild', 'Completed']
  );

  await execSql(
    `INSERT INTO campaign_registrations (campaign_id, user_id, donor_name, blood_type)
     VALUES (?, ?, ?, ?)`,
    [camp1, donorUserId, 'Rahul Kulkarni', 'O-']
  );

  const historySamples = [
    [donorIds[0], 'Rahul Kulkarni', 'O-', 1, camp1, daysAgoIso(6) + ' 10:15:00', 'Whole blood 450ml'],
    [donorIds[1], 'Priya Deshmukh', 'O+', 2, camp1, daysAgoIso(5) + ' 11:30:00', 'Community drive unit'],
    [donorIds[3], 'Sneha Joshi', 'AB-', 1, null, daysAgoIso(4) + ' 14:20:00', 'Walk-in rare donor'],
    [donorIds[4], 'Kabir Verma', 'B-', 1, null, daysAgoIso(3) + ' 09:45:00', 'Direct replacement'],
    [donorIds[6], 'Rohan Patil', 'O-', 2, camp1, daysAgoIso(2) + ' 16:05:00', 'Double red cell apheresis'],
    [donorIds[8], 'Siddharth Menon', 'AB+', 1, null, daysAgoIso(1) + ' 12:10:00', 'Platelet / plasma unit'],
    [donorIds[9], 'Neha Kapoor', 'A-', 2, camp1, daysAgoIso(0) + ' 09:30:00', 'Morning camp collection'],
  ];
  for (const h of historySamples) {
    await execSql(
      `INSERT INTO donations (donor_id, donor_name, blood_type, units, campaign_id, donated_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      h
    );
  }

  await execSql(
    `INSERT INTO audit_log (user_id, user_name, user_role, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [adminId, 'Dr. Ananya Rao', 'admin', 'Initialized MySQL blood bank database', 'system', null, '8 blood groups, 10 donors, 5 hospital requests seeded', daysAgoIso(1) + ' 08:00:00']
  );
  await execSql(
    `INSERT INTO audit_log (user_id, user_name, user_role, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [hospitalId, 'Dr. Vikram Mehta', 'hospital', 'Submitted Critical Request (8u O-)', 'request', 1, 'City General Hospital — ICU-409', daysAgoIso(0) + ' 08:45:00']
  );
  await execSql(
    `INSERT INTO audit_log (user_id, user_name, user_role, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [donorUserId, 'Rahul Kulkarni', 'donor', 'Registered for Pune IT Park Mega Blood Drive', 'campaign', camp1, 'Blood group O-', daysAgoIso(0) + ' 09:15:00']
  );

  const defaultSettings = [
    ['bank_name', 'HemoCore Regional Blood Center'],
    ['cooldown_days', '56'],
    ['critical_threshold_pct', '25'],
    ['ai_provider', 'auto'],
    ['ai_model', 'gemini-2.5-flash'],
  ];
  for (const [k, v] of defaultSettings) {
    await execSql(
      'INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)',
      [k, v]
    );
  }
}

export async function logAudit({ userId = null, userName, userRole, action, entityType, entityId = null, details = '' }) {
  await execSql(
    `INSERT INTO audit_log (user_id, user_name, user_role, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, userName, userRole, action, entityType, entityId, details]
  );
}
