import express from 'express';
import cors from 'cors';
import {
  initDb,
  queryAll,
  queryOne,
  execSql,
  hashPassword,
  verifyPassword,
  createToken,
  verifyToken,
  logAudit,
} from './db.js';
import {
  computeRiskAnalysis,
  matchDonorsForRequest,
  evaluateDonorEligibility,
  askCopilot,
  daysBetween,
} from './ai.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json());

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash: _ignored, ...safe } = user;
  return safe;
}

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
  const user = await queryOne('SELECT * FROM users WHERE id = ?', [payload.id]);
  if (!user) {
    return res.status(401).json({ error: 'User account not found' });
  }
  req.user = sanitizeUser(user);
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}`,
      });
    }
    next();
  };
}

app.get('/api/health', async (_req, res) => {
  const row = await queryOne('SELECT COUNT(*) AS users FROM users');
  res.json({ ok: true, database: 'mysql', schema: process.env.MYSQL_DATABASE || 'blood_bank_db', users: row.users });
});

// ─── AUTH ────────────────────────────────────────────────────────────────────

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = await queryOne(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
    [String(email).trim()]
  );
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = createToken(user);
  await logAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'Signed in',
    entityType: 'auth',
    entityId: user.id,
    details: `${user.email}`,
  });
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/demo-login', async (req, res) => {
  const { role } = req.body || {};
  if (!['admin', 'hospital', 'donor'].includes(role)) {
    return res.status(400).json({ error: 'Invalid demo role' });
  }
  const user = await queryOne(
    'SELECT * FROM users WHERE role = ? ORDER BY id ASC LIMIT 1',
    [role]
  );
  if (!user) {
    return res.status(404).json({ error: 'Demo user not found' });
  }
  const token = createToken(user);
  await logAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: `Demo sign-in (${role})`,
    entityType: 'auth',
    entityId: user.id,
    details: user.email,
  });
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/register', async (req, res) => {
  const {
    name,
    email,
    password,
    role = 'donor',
    blood_type = 'O+',
    city = 'Pune',
    phone = '',
    hospital_name = '',
  } = req.body || {};

  if (!name || !email || !password || String(password).length < 8) {
    return res.status(400).json({
      error: 'Name, valid email, and password (8+ chars) are required',
    });
  }

  const safeRole = role === 'hospital' ? 'hospital' : 'donor';
  const cleanEmail = String(email).trim().toLowerCase();
  const existing = await queryOne('SELECT id FROM users WHERE LOWER(email) = ?', [cleanEmail]);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const passHash = hashPassword(String(password));
  const result = await execSql(
    `INSERT INTO users (name, email, password_hash, role, blood_type, city, phone, hospital_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(name).trim(),
      cleanEmail,
      passHash,
      safeRole,
      blood_type,
      String(city).trim(),
      String(phone).trim(),
      safeRole === 'hospital' ? String(hospital_name || name).trim() : null,
    ]
  );

  const userId = result.insertId;

  if (safeRole === 'donor') {
    await execSql(
      `INSERT INTO donors (user_id, name, blood_type, city, phone, email, last_donated, total_donations, hemoglobin, eligible)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 13.8, 1)`,
      [userId, String(name).trim(), blood_type, String(city).trim(), String(phone || 'Not provided').trim(), cleanEmail]
    );
  }

  const user = await queryOne('SELECT * FROM users WHERE id = ?', [userId]);
  const token = createToken(user);

  await logAudit({
    userId,
    userName: user.name,
    userRole: user.role,
    action: `Registered new ${safeRole} account`,
    entityType: 'user',
    entityId: userId,
    details: `${cleanEmail} (${blood_type})`,
  });

  res.status(201).json({ token, user: sanitizeUser(user) });
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  let donorProfile = null;
  if (req.user.role === 'donor') {
    donorProfile = await queryOne(
      'SELECT * FROM donors WHERE user_id = ? OR LOWER(email) = LOWER(?) LIMIT 1',
      [req.user.id, req.user.email]
    );
    if (donorProfile) {
      donorProfile = {
        ...donorProfile,
        hemoglobin: Number(donorProfile.hemoglobin),
        daysSinceLastDonation: daysBetween(donorProfile.last_donated),
      };
    }
  }
  const myDonations = donorProfile
    ? await queryAll(
        'SELECT * FROM donations WHERE donor_id = ? ORDER BY donated_at DESC LIMIT 10',
        [donorProfile.id]
      )
    : [];
  res.json({ user: req.user, donorProfile, myDonations });
});

// ─── DASHBOARD ───────────────────────────────────────────────────────────────

app.get('/api/dashboard', authMiddleware, async (req, res) => {
  const analysis = await computeRiskAnalysis();
  const donorStats = await queryOne(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN eligible = 1 THEN 1 ELSE 0 END) AS eligible FROM donors'
  );
  const requestStats = await queryOne(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN urgency = 'Critical' AND status IN ('Pending','Approved') THEN 1 ELSE 0 END) AS criticalOpen
    FROM requests
  `);
  const activeCampaigns = await queryAll(
    "SELECT * FROM campaigns WHERE status != 'Completed' ORDER BY event_date ASC LIMIT 4"
  );
  const recentRequests = await queryAll('SELECT * FROM requests ORDER BY id DESC LIMIT 5');
  const trend = await queryAll(`
    SELECT DATE_FORMAT(donated_at, '%Y-%m-%d') AS day, SUM(units) AS units, COUNT(*) AS donations
    FROM donations
    GROUP BY DATE_FORMAT(donated_at, '%Y-%m-%d')
    ORDER BY day ASC
    LIMIT 10
  `);
  const recentAudit =
    req.user.role === 'admin'
      ? await queryAll('SELECT * FROM audit_log ORDER BY id DESC LIMIT 6')
      : [];

  res.json({
    analysis,
    donorStats,
    requestStats,
    activeCampaigns,
    recentRequests,
    trend,
    recentAudit,
  });
});

// ─── INVENTORY ───────────────────────────────────────────────────────────────

app.get('/api/inventory', authMiddleware, async (_req, res) => {
  const analysis = await computeRiskAnalysis();
  res.json({ items: analysis.bloodAnalysis, summary: analysis.summary });
});

app.patch('/api/inventory/:bloodType', authMiddleware, requireRole('admin'), async (req, res) => {
  const bloodType = decodeURIComponent(req.params.bloodType);
  const existing = await queryOne('SELECT * FROM inventory WHERE blood_type = ?', [bloodType]);
  if (!existing) {
    return res.status(404).json({ error: 'Blood type not found' });
  }

  const units = req.body.units !== undefined ? Math.max(0, Number(req.body.units)) : existing.units;
  const expiring_soon =
    req.body.expiring_soon !== undefined
      ? Math.max(0, Math.min(units, Number(req.body.expiring_soon)))
      : Math.min(units, existing.expiring_soon);
  const min_threshold =
    req.body.min_threshold !== undefined
      ? Math.max(1, Number(req.body.min_threshold))
      : existing.min_threshold;
  const storage_location = req.body.storage_location
    ? String(req.body.storage_location).trim()
    : existing.storage_location;

  await execSql(
    `UPDATE inventory
     SET units = ?, expiring_soon = ?, min_threshold = ?, storage_location = ?, updated_at = NOW()
     WHERE blood_type = ?`,
    [units, expiring_soon, min_threshold, storage_location, bloodType]
  );

  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Updated ${bloodType} inventory`,
    entityType: 'inventory',
    entityId: existing.id,
    details: `${existing.units}u → ${units}u (expiring: ${expiring_soon}u)`,
  });

  const updated = await queryOne('SELECT * FROM inventory WHERE blood_type = ?', [bloodType]);
  res.json({ item: updated });
});

app.post('/api/inventory/donate', authMiddleware, requireRole('admin', 'donor'), async (req, res) => {
  const { donor_id, blood_type, units = 1, campaign_id = null, notes = '' } = req.body || {};
  const cleanUnits = Math.max(1, Math.min(4, Number(units) || 1));

  let donor = null;
  if (donor_id) {
    donor = await queryOne('SELECT * FROM donors WHERE id = ?', [Number(donor_id)]);
  } else if (req.user.role === 'donor') {
    donor = await queryOne(
      'SELECT * FROM donors WHERE user_id = ? OR LOWER(email) = LOWER(?) LIMIT 1',
      [req.user.id, req.user.email]
    );
  }

  const targetType = donor?.blood_type || blood_type || req.user.blood_type;
  if (!targetType) {
    return res.status(400).json({ error: 'Blood type is required' });
  }

  if (donor && daysBetween(donor.last_donated) < 56) {
    return res.status(400).json({
      error: `Donor is within the 56-day recovery cooldown (${56 - daysBetween(donor.last_donated)} days left)`,
    });
  }

  const inv = await queryOne('SELECT * FROM inventory WHERE blood_type = ?', [targetType]);
  if (!inv) {
    return res.status(404).json({ error: 'Invalid blood type' });
  }

  await execSql(
    'UPDATE inventory SET units = LEAST(capacity, units + ?), updated_at = NOW() WHERE blood_type = ?',
    [cleanUnits, targetType]
  );

  if (donor) {
    await execSql(
      'UPDATE donors SET last_donated = CURDATE(), total_donations = total_donations + 1, eligible = 0 WHERE id = ?',
      [donor.id]
    );
  }

  if (campaign_id) {
    await execSql('UPDATE campaigns SET collected_units = collected_units + ? WHERE id = ?', [
      cleanUnits,
      Number(campaign_id),
    ]);
  }

  const donorName = donor?.name || req.user.name;
  const donationRes = await execSql(
    `INSERT INTO donations (donor_id, donor_name, blood_type, units, campaign_id, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [donor?.id || null, donorName, targetType, cleanUnits, campaign_id ? Number(campaign_id) : null, String(notes || 'Standard whole blood collection')]
  );

  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Recorded ${cleanUnits}u ${targetType} donation`,
    entityType: 'donation',
    entityId: donationRes.insertId,
    details: `Donor: ${donorName}`,
  });

  res.status(201).json({ ok: true, donationId: donationRes.insertId });
});

// ─── DONORS ──────────────────────────────────────────────────────────────────

app.get('/api/donors', authMiddleware, requireRole('admin', 'hospital'), async (_req, res) => {
  const rows = await queryAll('SELECT * FROM donors ORDER BY id DESC');
  const donors = rows.map((d) => {
    const daysSince = daysBetween(d.last_donated);
    return {
      ...d,
      hemoglobin: Number(d.hemoglobin),
      daysSinceLastDonation: daysSince,
      cooldownCleared: daysSince >= 56,
    };
  });
  res.json({ donors });
});

app.post('/api/donors', authMiddleware, requireRole('admin'), async (req, res) => {
  const {
    name,
    blood_type,
    city,
    phone,
    email = '',
    hemoglobin = 14.0,
    last_donated = null,
    eligible = 1,
  } = req.body || {};

  if (!name || !blood_type || !city || !phone) {
    return res.status(400).json({ error: 'Name, blood type, city, and phone are required' });
  }

  const result = await execSql(
    `INSERT INTO donors (name, blood_type, city, phone, email, last_donated, total_donations, hemoglobin, eligible)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      String(name).trim(),
      blood_type,
      String(city).trim(),
      String(phone).trim(),
      String(email).trim(),
      last_donated || null,
      Number(hemoglobin) || 14.0,
      eligible ? 1 : 0,
    ]
  );

  const donor = await queryOne('SELECT * FROM donors WHERE id = ?', [result.insertId]);
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Added donor ${donor.name}`,
    entityType: 'donor',
    entityId: donor.id,
    details: `${donor.blood_type} · ${donor.city}`,
  });
  res.status(201).json({ donor });
});

app.patch('/api/donors/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM donors WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Donor not found' });

  const eligible = req.body.eligible !== undefined ? (req.body.eligible ? 1 : 0) : existing.eligible;
  const hemoglobin = req.body.hemoglobin !== undefined ? Number(req.body.hemoglobin) : Number(existing.hemoglobin);
  const city = req.body.city ? String(req.body.city).trim() : existing.city;

  await execSql('UPDATE donors SET eligible = ?, hemoglobin = ?, city = ? WHERE id = ?', [
    eligible,
    hemoglobin,
    city,
    id,
  ]);

  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Updated donor ${existing.name}`,
    entityType: 'donor',
    entityId: id,
    details: `Eligible: ${eligible ? 'Yes' : 'No'}, Hb: ${hemoglobin} g/dL`,
  });

  const updated = await queryOne('SELECT * FROM donors WHERE id = ?', [id]);
  res.json({ donor: updated });
});

app.delete('/api/donors/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM donors WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Donor not found' });

  await execSql('DELETE FROM donors WHERE id = ?', [id]);
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Removed donor ${existing.name}`,
    entityType: 'donor',
    entityId: id,
    details: `${existing.blood_type} · ${existing.city}`,
  });
  res.json({ ok: true });
});

// ─── REQUESTS ────────────────────────────────────────────────────────────────

app.get('/api/requests', authMiddleware, async (req, res) => {
  const rows =
    req.user.role === 'donor'
      ? await queryAll(
          "SELECT id, hospital, blood_type, units, urgency, status, created_at FROM requests WHERE status IN ('Pending', 'Approved') ORDER BY id DESC"
        )
      : await queryAll('SELECT * FROM requests ORDER BY id DESC');
  res.json({ requests: rows });
});

app.post('/api/requests', authMiddleware, requireRole('admin', 'hospital'), async (req, res) => {
  const {
    hospital,
    blood_type,
    units,
    urgency = 'Urgent',
    patient_ref = '',
    notes = '',
  } = req.body || {};

  const finalHospital = String(hospital || req.user.hospital_name || '').trim();
  const cleanUnits = Math.max(1, Number(units) || 0);
  if (!finalHospital || !blood_type || cleanUnits < 1) {
    return res.status(400).json({ error: 'Hospital, blood type, and valid unit count are required' });
  }

  const safeUrgency = ['Critical', 'Urgent', 'Routine'].includes(urgency) ? urgency : 'Urgent';
  const result = await execSql(
    `INSERT INTO requests (requester_user_id, hospital, blood_type, units, urgency, patient_ref, notes, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
    [req.user.id, finalHospital, blood_type, cleanUnits, safeUrgency, String(patient_ref).trim(), String(notes).trim()]
  );

  const created = await queryOne('SELECT * FROM requests WHERE id = ?', [result.insertId]);
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Submitted ${safeUrgency} request (${cleanUnits}u ${blood_type})`,
    entityType: 'request',
    entityId: created.id,
    details: finalHospital,
  });

  res.status(201).json({ request: created });
});

app.patch('/api/requests/:id/status', authMiddleware, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const { status, dispatchBloodType } = req.body || {};
  if (!['Pending', 'Approved', 'Fulfilled', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const existing = await queryOne('SELECT * FROM requests WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Request not found' });

  if (status === 'Fulfilled' && existing.status !== 'Fulfilled') {
    const sourceType = dispatchBloodType || existing.blood_type;
    const inv = await queryOne('SELECT * FROM inventory WHERE blood_type = ?', [sourceType]);
    if (!inv || inv.units < existing.units) {
      return res.status(400).json({
        error: `Insufficient ${sourceType} stock (${inv?.units ?? 0}u available vs ${existing.units}u requested). Try fulfilling with a compatible blood group or replenish vault first.`,
      });
    }
    await execSql(
      `UPDATE inventory
       SET units = units - ?,
           expiring_soon = GREATEST(0, CAST(expiring_soon AS SIGNED) - ?),
           updated_at = NOW()
       WHERE blood_type = ?`,
      [existing.units, existing.units, sourceType]
    );

    await execSql('UPDATE requests SET status = ?, resolved_at = NOW() WHERE id = ?', [status, id]);
    await logAudit({
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: `Fulfilled request #${id} (${existing.units}u ${sourceType})`,
      entityType: 'request',
      entityId: id,
      details: `${existing.hospital} · Deducted from ${sourceType} vault`,
    });
  } else {
    await execSql('UPDATE requests SET status = ? WHERE id = ?', [status, id]);
    await logAudit({
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: `Marked request #${id} as ${status}`,
      entityType: 'request',
      entityId: id,
      details: `${existing.hospital} (${existing.units}u ${existing.blood_type})`,
    });
  }

  const updated = await queryOne('SELECT * FROM requests WHERE id = ?', [id]);
  res.json({ request: updated });
});

// ─── CAMPAIGNS ───────────────────────────────────────────────────────────────

app.get('/api/campaigns', authMiddleware, async (req, res) => {
  const rows = await queryAll(
    `SELECT c.*,
      (SELECT COUNT(*) FROM campaign_registrations cr WHERE cr.campaign_id = c.id) AS registrations_count,
      EXISTS(SELECT 1 FROM campaign_registrations cr WHERE cr.campaign_id = c.id AND cr.user_id = ?) AS is_registered
     FROM campaigns c
     ORDER BY CASE c.status WHEN 'Active' THEN 1 WHEN 'Upcoming' THEN 2 ELSE 3 END, c.event_date ASC`,
    [req.user.id]
  );
  res.json({ campaigns: rows });
});

app.post('/api/campaigns', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, location, event_date, target_units = 60, organizer = 'HemoCore Clinical Network', status = 'Upcoming' } = req.body || {};
  if (!name || !location || !event_date) {
    return res.status(400).json({ error: 'Name, location, and date are required' });
  }
  const safeStatus = ['Upcoming', 'Active', 'Completed'].includes(status) ? status : 'Upcoming';
  const result = await execSql(
    `INSERT INTO campaigns (name, location, event_date, target_units, collected_units, organizer, status)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [String(name).trim(), String(location).trim(), String(event_date).trim(), Math.max(10, Number(target_units) || 60), String(organizer).trim(), safeStatus]
  );

  const created = await queryOne('SELECT * FROM campaigns WHERE id = ?', [result.insertId]);
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Created campaign: ${created.name}`,
    entityType: 'campaign',
    entityId: created.id,
    details: `${created.location} on ${created.event_date}`,
  });
  res.status(201).json({ campaign: created });
});

app.post('/api/campaigns/:id/register', authMiddleware, async (req, res) => {
  const campaignId = Number(req.params.id);
  const camp = await queryOne('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  if (!camp) return res.status(404).json({ error: 'Campaign not found' });

  await execSql(
    `INSERT IGNORE INTO campaign_registrations (campaign_id, user_id, donor_name, blood_type)
     VALUES (?, ?, ?, ?)`,
    [campaignId, req.user.id, req.user.name, req.user.blood_type || 'O+']
  );

  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Registered for ${camp.name}`,
    entityType: 'campaign',
    entityId: campaignId,
    details: `Blood group: ${req.user.blood_type || 'O+'}`,
  });

  res.json({ ok: true });
});

app.delete('/api/campaigns/:id/register', authMiddleware, async (req, res) => {
  const campaignId = Number(req.params.id);
  await execSql('DELETE FROM campaign_registrations WHERE campaign_id = ? AND user_id = ?', [
    campaignId,
    req.user.id,
  ]);
  res.json({ ok: true });
});

// ─── REPORTS, AUDIT, USERS, SETTINGS ─────────────────────────────────────────

app.get('/api/reports', authMiddleware, requireRole('admin', 'hospital'), async (_req, res) => {
  const analysis = await computeRiskAnalysis();
  const requestsByStatus = await queryAll(
    'SELECT status, COUNT(*) AS count, SUM(units) AS units FROM requests GROUP BY status'
  );
  const donorsByCity = await queryAll(
    'SELECT city, COUNT(*) AS count, SUM(CASE WHEN eligible = 1 THEN 1 ELSE 0 END) AS eligible FROM donors GROUP BY city ORDER BY count DESC'
  );
  const donationsTrend = await queryAll(`
    SELECT DATE_FORMAT(donated_at, '%Y-%m-%d') AS day, SUM(units) AS units
    FROM donations
    GROUP BY DATE_FORMAT(donated_at, '%Y-%m-%d')
    ORDER BY day ASC
  `);
  const topDonors = await queryAll(
    'SELECT name, blood_type, city, total_donations FROM donors ORDER BY total_donations DESC LIMIT 5'
  );

  res.json({
    analysis,
    requestsByStatus,
    donorsByCity,
    donationsTrend,
    topDonors,
  });
});

app.get('/api/audit', authMiddleware, requireRole('admin'), async (req, res) => {
  const roleFilter = req.query.role;
  const rows =
    roleFilter && roleFilter !== 'all'
      ? await queryAll('SELECT * FROM audit_log WHERE user_role = ? ORDER BY id DESC LIMIT 100', [roleFilter])
      : await queryAll('SELECT * FROM audit_log ORDER BY id DESC LIMIT 100');
  res.json({ logs: rows });
});

app.get('/api/users', authMiddleware, requireRole('admin'), async (_req, res) => {
  const users = await queryAll(
    'SELECT id, name, email, role, blood_type, city, phone, hospital_name, created_at FROM users ORDER BY id ASC'
  );
  res.json({ users });
});

app.patch('/api/users/:id/role', authMiddleware, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const { role } = req.body || {};
  if (!['admin', 'hospital', 'donor'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (id === req.user.id) {
    return res.status(400).json({ error: 'You cannot demote your own active admin session' });
  }
  const existing = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  await execSql('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: `Changed ${existing.name} role to ${role}`,
    entityType: 'user',
    entityId: id,
    details: `${existing.role} → ${role}`,
  });
  res.json({ ok: true });
});

app.get('/api/settings', authMiddleware, requireRole('admin'), async (_req, res) => {
  const rows = await queryAll('SELECT setting_key, setting_value FROM settings');
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  if (map.gemini_api_key) map.gemini_api_key = '••••' + map.gemini_api_key.slice(-4);
  if (map.openai_api_key) map.openai_api_key = '••••' + map.openai_api_key.slice(-4);
  res.json({ settings: map });
});

app.put('/api/settings', authMiddleware, requireRole('admin'), async (req, res) => {
  const allowedKeys = [
    'bank_name',
    'cooldown_days',
    'critical_threshold_pct',
    'ai_provider',
    'ai_model',
    'gemini_api_key',
    'openai_api_key',
  ];
  for (const key of allowedKeys) {
    if (req.body[key] !== undefined) {
      const val = String(req.body[key]).trim();
      if ((key === 'gemini_api_key' || key === 'openai_api_key') && val.startsWith('••••')) {
        continue;
      }
      if (val === '' && (key === 'gemini_api_key' || key === 'openai_api_key')) {
        await execSql('DELETE FROM settings WHERE setting_key = ?', [key]);
      } else {
        await execSql(
          'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
          [key, val]
        );
      }
    }
  }
  await logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    action: 'Updated system & AI settings',
    entityType: 'settings',
    details: `Provider: ${req.body.ai_provider || 'unchanged'}`,
  });
  res.json({ ok: true });
});

// ─── AI ENDPOINTS ────────────────────────────────────────────────────────────

app.get('/api/ai/risk', authMiddleware, async (_req, res) => {
  res.json(await computeRiskAnalysis());
});

app.get('/api/ai/match-donors/:requestId', authMiddleware, requireRole('admin', 'hospital'), async (req, res) => {
  const result = await matchDonorsForRequest(Number(req.params.requestId));
  if (!result) return res.status(404).json({ error: 'Request not found' });
  res.json(result);
});

app.post('/api/ai/eligibility', authMiddleware, (req, res) => {
  const report = evaluateDonorEligibility(req.body || {});
  res.json(report);
});

app.post('/api/ai/copilot', authMiddleware, async (req, res) => {
  const { message } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'Message is required' });
  }
  const result = await askCopilot(req.user, String(message).trim());
  res.json(result);
});

initDb()
  .then((dbName) => {
    app.listen(PORT, () => {
      console.log(`HemoCore MySQL (${dbName}) + AI API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect/initialize MySQL:', err);
    process.exit(1);
  });
