import { queryAll, queryOne } from './db.js';

export const COMPATIBLE_DONORS_FOR_RECIPIENT = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

export function daysBetween(isoDate) {
  if (!isoDate) return 999;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 999;
  return Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 86400000));
}

export async function computeRiskAnalysis() {
  const inventory = await queryAll('SELECT * FROM inventory ORDER BY id');
  const pendingRequests = await queryAll(
    "SELECT * FROM requests WHERE status IN ('Pending', 'Approved')"
  );
  const recentDonations = await queryAll(
    'SELECT blood_type, SUM(units) AS units FROM donations WHERE donated_at >= NOW() - INTERVAL 7 DAY GROUP BY blood_type'
  );

  const donationMap = Object.fromEntries(recentDonations.map((r) => [r.blood_type, Number(r.units) || 0]));
  const pendingByType = {};
  for (const req of pendingRequests) {
    pendingByType[req.blood_type] = (pendingByType[req.blood_type] || 0) + Number(req.units);
  }

  let totalUnits = 0;
  let totalCapacity = 0;
  let totalExpiring = 0;
  let criticalCount = 0;
  let warningCount = 0;

  const bloodAnalysis = inventory.map((item) => {
    totalUnits += item.units;
    totalCapacity += item.capacity;
    totalExpiring += item.expiring_soon;

    const fillPct = Math.round((item.units / Math.max(1, item.capacity)) * 100);
    const pendingUnits = pendingByType[item.blood_type] || 0;
    const netUnits = item.units - pendingUnits;
    const weeklyInflow = donationMap[item.blood_type] || 0;
    const estimatedDailyDemand = Math.max(1.5, pendingUnits * 0.4 + item.capacity * 0.025);
    const daysOfSupply = Number((item.units / estimatedDailyDemand).toFixed(1));

    let riskScore = 10;
    if (netUnits <= item.min_threshold * 0.6 || fillPct < 25) riskScore += 55;
    else if (netUnits <= item.min_threshold || fillPct < 40) riskScore += 32;

    if (pendingUnits >= item.units * 0.5 && pendingUnits > 0) riskScore += 20;
    if (item.expiring_soon >= Math.max(3, item.units * 0.15)) riskScore += 12;
    if (['O-', 'AB-', 'B-'].includes(item.blood_type) && fillPct < 40) riskScore += 10;
    riskScore = Math.min(99, riskScore);

    let riskLevel = 'Optimal';
    if (riskScore >= 65) {
      riskLevel = 'Critical';
      criticalCount += 1;
    } else if (riskScore >= 38) {
      riskLevel = 'Warning';
      warningCount += 1;
    }

    const substitutes = COMPATIBLE_DONORS_FOR_RECIPIENT[item.blood_type].filter(
      (t) => t !== item.blood_type
    );
    const availableSubstitutes = inventory
      .filter((inv) => substitutes.includes(inv.blood_type) && inv.units > inv.min_threshold)
      .map((inv) => `${inv.blood_type} (${inv.units}u)`);

    let recommendation = `Healthy buffer (${daysOfSupply}d projected supply).`;
    if (riskLevel === 'Critical') {
      recommendation = `Critical deficit risk: ${item.units}u in vault vs ${pendingUnits}u pending. Trigger immediate ${item.blood_type} donor alert${availableSubstitutes.length ? ` or cross-match from ${availableSubstitutes.slice(0, 2).join(', ')}` : ''}.`;
    } else if (riskLevel === 'Warning') {
      recommendation = `Watch stock closely (${fillPct}% capacity, ${item.expiring_soon}u expiring soon). Prioritize FIFO dispatch and schedule targeted drive.`;
    }

    return {
      ...item,
      fillPct,
      pendingUnits,
      netUnits,
      weeklyInflow,
      daysOfSupply,
      riskScore,
      riskLevel,
      substitutes: availableSubstitutes,
      recommendation,
    };
  });

  const readinessIndex = Math.max(
    15,
    Math.min(100, Math.round(100 - criticalCount * 16 - warningCount * 7))
  );

  const priorityActions = bloodAnalysis
    .filter((b) => b.riskLevel !== 'Optimal')
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 4)
    .map((b) => ({
      blood_type: b.blood_type,
      riskLevel: b.riskLevel,
      riskScore: b.riskScore,
      message: b.recommendation,
    }));

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      totalUnits,
      totalCapacity,
      utilizationPct: Math.round((totalUnits / Math.max(1, totalCapacity)) * 100),
      totalExpiring,
      criticalCount,
      warningCount,
      readinessIndex,
    },
    bloodAnalysis,
    priorityActions,
  };
}

export async function matchDonorsForRequest(requestId) {
  const req = await queryOne('SELECT * FROM requests WHERE id = ?', [requestId]);
  if (!req) return null;

  const donors = await queryAll('SELECT * FROM donors');
  const compatibleTypes = COMPATIBLE_DONORS_FOR_RECIPIENT[req.blood_type] || [req.blood_type];

  const hospitalLower = req.hospital.toLowerCase();

  const matches = donors
    .filter((d) => compatibleTypes.includes(d.blood_type))
    .map((donor) => {
      const hb = Number(donor.hemoglobin);
      const daysSince = daysBetween(donor.last_donated);
      const cooldownCleared = daysSince >= 56;
      const isMedicallyEligible = Boolean(donor.eligible) && cooldownCleared && hb >= 12.5;

      let score = 0;
      const reasons = [];

      if (donor.blood_type === req.blood_type) {
        score += 50;
        reasons.push(`Exact ABO/Rh match (${donor.blood_type})`);
      } else {
        score += donor.blood_type === 'O-' ? 38 : 30;
        reasons.push(`Compatible substitute (${donor.blood_type} → ${req.blood_type})`);
      }

      if (isMedicallyEligible) {
        score += 25;
        reasons.push(`Cleared cooldown (${daysSince}d since last donation)`);
      } else {
        score -= 40;
        reasons.push(
          !cooldownCleared
            ? `In 56-day cooldown (${56 - daysSince}d remaining)`
            : 'Medical deferral active'
        );
      }

      if (hospitalLower.includes(donor.city.toLowerCase())) {
        score += 12;
        reasons.push(`Same city (${donor.city})`);
      } else if (['pune', 'mumbai'].includes(donor.city.toLowerCase())) {
        score += 5;
        reasons.push(`Regional corridor (${donor.city})`);
      }

      if (hb >= 13.5) {
        score += 8;
        reasons.push(`Strong Hb (${hb} g/dL)`);
      } else if (hb >= 12.5) {
        score += 4;
      }

      score += Math.min(5, donor.total_donations);

      const finalScore = Math.max(5, Math.min(99, score));
      return {
        donorId: donor.id,
        name: donor.name,
        blood_type: donor.blood_type,
        city: donor.city,
        phone: donor.phone,
        email: donor.email,
        hemoglobin: hb,
        total_donations: donor.total_donations,
        daysSinceLastDonation: daysSince,
        eligibleNow: isMedicallyEligible,
        exactMatch: donor.blood_type === req.blood_type,
        matchScore: finalScore,
        reasons,
      };
    })
    .sort((a, b) => Number(b.eligibleNow) - Number(a.eligibleNow) || b.matchScore - a.matchScore);

  const topEligible = matches.filter((m) => m.eligibleNow).slice(0, 3);
  const outreachDraft = `URGENT HemoCore Alert: ${req.hospital} requires ${req.units} unit(s) of ${req.blood_type} (${req.urgency}). Your blood group is a prioritized match. Please reply YES or visit the nearest collection center today.`;

  return {
    request: req,
    compatibleTypes,
    eligibleMatchesCount: matches.filter((m) => m.eligibleNow).length,
    matches,
    topRecommendedNames: topEligible.map((m) => m.name),
    outreachDraft,
  };
}

export function evaluateDonorEligibility(input) {
  const age = Number(input.age || 25);
  const weightKg = Number(input.weightKg || 65);
  const hemoglobin = Number(input.hemoglobin || 13.8);
  const daysSince = Number(input.daysSinceLastDonation ?? 90);
  const recentIllness = Boolean(input.recentIllness);
  const tattooLast3Months = Boolean(input.tattooLast3Months);

  const checks = [];
  let eligible = true;
  let waitDays = 0;

  if (age < 18 || age > 65) {
    eligible = false;
    checks.push({ status: 'fail', label: 'Age Requirement (18–65 yrs)', detail: `Reported age ${age} is outside standard whole-blood donation range.` });
  } else {
    checks.push({ status: 'pass', label: 'Age Requirement (18–65 yrs)', detail: `${age} years — within standard donor criteria.` });
  }

  if (weightKg < 50) {
    eligible = false;
    checks.push({ status: 'fail', label: 'Minimum Weight (≥ 50 kg)', detail: `Reported ${weightKg} kg is below the 50 kg safety floor.` });
  } else {
    checks.push({ status: 'pass', label: 'Minimum Weight (≥ 50 kg)', detail: `${weightKg} kg meets safe blood-volume threshold.` });
  }

  if (hemoglobin < 12.5) {
    eligible = false;
    checks.push({ status: 'fail', label: 'Hemoglobin (≥ 12.5 g/dL)', detail: `${hemoglobin} g/dL is below minimum; iron-rich nutrition recommended before donating.` });
  } else {
    checks.push({ status: 'pass', label: 'Hemoglobin (≥ 12.5 g/dL)', detail: `${hemoglobin} g/dL indicates healthy oxygen-carrying capacity.` });
  }

  if (daysSince < 56) {
    eligible = false;
    waitDays = Math.max(waitDays, 56 - daysSince);
    checks.push({ status: 'fail', label: '56-Day Recovery Window', detail: `Only ${daysSince} days since last donation. Wait ${56 - daysSince} more days.` });
  } else {
    checks.push({ status: 'pass', label: '56-Day Recovery Window', detail: `${daysSince} days elapsed — recovery complete.` });
  }

  if (recentIllness) {
    eligible = false;
    waitDays = Math.max(waitDays, 14);
    checks.push({ status: 'fail', label: 'Symptom-Free Status', detail: 'Defer at least 14 days after fever, infection, or antibiotic completion.' });
  } else {
    checks.push({ status: 'pass', label: 'Symptom-Free Status', detail: 'No recent acute illness reported.' });
  }

  if (tattooLast3Months) {
    eligible = false;
    waitDays = Math.max(waitDays, 90);
    checks.push({ status: 'fail', label: 'Tattoo / Piercing Screening', detail: 'Standard 3-month deferral applies after recent tattoo or piercing.' });
  } else {
    checks.push({ status: 'pass', label: 'Tattoo / Piercing Screening', detail: 'Cleared.' });
  }

  const nextEligibleDate = new Date(Date.now() + waitDays * 86400000).toISOString().slice(0, 10);
  const summary = eligible
    ? 'AI Pre-Screen Result: Cleared for whole-blood or apheresis donation. Hydrate with 500ml water and have a balanced meal 2 hours prior.'
    : `AI Pre-Screen Result: Temporary deferral recommended (${waitDays > 0 ? `eligible around ${nextEligibleDate}` : 'clinical review advised'}).`;

  return { eligible, waitDays, nextEligibleDate, checks, summary };
}

async function tryExternalLLM(promptText, contextSnapshot) {
  const settingsRows = await queryAll('SELECT setting_key, setting_value FROM settings');
  const settings = Object.fromEntries(settingsRows.map((s) => [s.setting_key, s.setting_value]));

  const geminiKey = process.env.GEMINI_API_KEY || settings.gemini_api_key;
  const openaiKey = process.env.OPENAI_API_KEY || settings.openai_api_key;
  const provider = settings.ai_provider || 'auto';

  const systemPrompt = `You are HemoCore Clinical AI, an expert blood bank operations & hematology assistant. Answer concisely and accurately using ONLY the live MySQL snapshot provided. Use bullet points and bold labels.\n\nLIVE DATABASE SNAPSHOT:\n${JSON.stringify(contextSnapshot, null, 2)}`;

  if ((provider === 'auto' || provider === 'gemini') && geminiKey) {
    try {
      const model = settings.ai_model || 'gemini-2.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nUSER QUESTION: ${promptText}` }] }],
          }),
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { text, mode: 'gemini' };
      }
    } catch {
      // Fall back to local clinical AI
    }
  }

  if ((provider === 'auto' || provider === 'openai') && openaiKey) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: promptText },
          ],
          temperature: 0.3,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return { text, mode: 'openai' };
      }
    } catch {
      // Fall back to local clinical AI
    }
  }

  return null;
}

export async function askCopilot(user, message) {
  const analysis = await computeRiskAnalysis();
  const requests = await queryAll('SELECT * FROM requests ORDER BY id DESC');
  const donors = await queryAll(
    'SELECT id, name, blood_type, city, last_donated, total_donations, hemoglobin, eligible FROM donors'
  );
  const campaigns = await queryAll('SELECT * FROM campaigns ORDER BY event_date ASC');

  const snapshot = {
    role: user?.role || 'guest',
    summary: analysis.summary,
    criticalAndWarningTypes: analysis.bloodAnalysis.filter((b) => b.riskLevel !== 'Optimal'),
    pendingRequests: requests.filter((r) => r.status === 'Pending' || r.status === 'Approved'),
    eligibleDonorsCount: donors.filter((d) => d.eligible).length,
    upcomingCampaigns: campaigns.filter((c) => c.status !== 'Completed'),
  };

  const external = await tryExternalLLM(message, snapshot);
  if (external) {
    return {
      reply: external.text,
      mode: external.mode,
      insights: analysis.priorityActions,
      suggestedPrompts: [
        'Which blood groups are critically low right now?',
        'How can we fulfill the pending O- hospital request?',
        'Draft an urgent donor outreach message for Pune',
      ],
    };
  }

  const q = (message || '').toLowerCase();
  const bloodTypes = ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'];
  const mentionedType = bloodTypes.find((bt) => q.includes(bt.toLowerCase()));

  let reply = '';

  if (q.includes('draft') || q.includes('sms') || q.includes('message') || q.includes('outreach')) {
    const targetType = mentionedType || analysis.priorityActions[0]?.blood_type || 'O-';
    const eligibleTargets = donors.filter(
      (d) =>
        (COMPATIBLE_DONORS_FOR_RECIPIENT[targetType] || [targetType]).includes(d.blood_type) &&
        d.eligible &&
        daysBetween(d.last_donated) >= 56
    );
    const cityMatch = ['pune', 'mumbai', 'nashik', 'nagpur'].find((c) => q.includes(c));
    const filtered = cityMatch
      ? eligibleTargets.filter((d) => d.city.toLowerCase() === cityMatch)
      : eligibleTargets;

    reply = [
      `**AI Donor Outreach Brief (${targetType}${cityMatch ? ` · ${cityMatch.toUpperCase()}` : ''})**`,
      `• **Eligible Matches Found in MySQL:** ${filtered.length} cleared donors (${filtered.slice(0, 4).map((d) => `${d.name} [${d.blood_type}, ${d.city}]`).join(', ') || 'Expand search radius'})`,
      `• **Recommended SMS / WhatsApp Copy:**`,
      `> "HemoCore Urgent Appeal: Patients in our network need **${targetType}** blood today. You are an eligible match. Book a 20-min slot at HemoCore Center or our active drive. Reply YES to confirm."`,
    ].join('\n');
  } else if (mentionedType && (q.includes('compat') || q.includes('match') || q.includes('fulfill') || q.includes('substitut') || q.includes('give'))) {
    const compatList = COMPATIBLE_DONORS_FOR_RECIPIENT[mentionedType];
    const stockLines = compatList.map((bt) => {
      const row = analysis.bloodAnalysis.find((b) => b.blood_type === bt);
      return `• **${bt}**${bt === mentionedType ? ' (Exact)' : ' (Compatible)'}: ${row?.units ?? 0} units (${row?.riskLevel ?? 'Unknown'})`;
    });
    const pendingForType = requests.filter((r) => r.blood_type === mentionedType && r.status === 'Pending');
    reply = [
      `**Cross-Match & Fulfillment Plan for ${mentionedType}**`,
      `• Compatible donor units for ${mentionedType} recipient: **${compatList.join(', ')}**`,
      ...stockLines,
      pendingForType.length
        ? `• **Open Requests:** ${pendingForType.map((p) => `${p.hospital} needs ${p.units}u (${p.urgency})`).join('; ')}`
        : `• No pending requests specifically for ${mentionedType} right now.`,
    ].join('\n');
  } else if (q.includes('expir') || q.includes('waste') || q.includes('fifo')) {
    const expiringSorted = [...analysis.bloodAnalysis]
      .filter((b) => b.expiring_soon > 0)
      .sort((a, b) => b.expiring_soon - a.expiring_soon);
    reply = [
      `**AI Expiry & Cold-Chain Risk Audit**`,
      `• **Total Units Expiring Soon:** ${analysis.summary.totalExpiring} units across all vaults.`,
      ...expiringSorted.slice(0, 5).map(
        (b) => `• **${b.blood_type}** (${b.storage_location}): **${b.expiring_soon}u** expiring soon out of ${b.units}u — dispatch FIFO first.`
      ),
    ].join('\n');
  } else if (q.includes('request') || q.includes('hospital') || q.includes('triage') || q.includes('urgent') || q.includes('critical')) {
    const openReqs = requests.filter((r) => r.status === 'Pending' || r.status === 'Approved');
    const critTypes = analysis.bloodAnalysis.filter((b) => b.riskLevel === 'Critical');
    reply = [
      `**Clinical Triage & Shortage Report (Readiness: ${analysis.summary.readinessIndex}/100)**`,
      critTypes.length
        ? `• **Critical Stock Alerts:** ${critTypes.map((c) => `${c.blood_type} (${c.units}u / ${c.capacity}u, ${c.pendingUnits}u pending)`).join(' · ')}`
        : '• No critical stock shortages at this moment.',
      `• **Open Hospital Requests (${openReqs.length}):**`,
      ...openReqs.slice(0, 5).map(
        (r) => `  - **#${r.id} ${r.hospital}**: ${r.units}u **${r.blood_type}** [${r.urgency} · ${r.status}]`
      ),
      `• **AI Tip:** Open the **Hospital Requests** tab and click **AI Match Donors** on any pending request to rank eligible donors instantly.`,
    ].join('\n');
  } else if (user?.role === 'donor' || q.includes('eligib') || q.includes('can i donate') || q.includes('campaign')) {
    const donorRecord = donors.find((d) => d.email === user?.email) || donors[0];
    const days = daysBetween(donorRecord?.last_donated);
    const activeCamps = campaigns.filter((c) => c.status !== 'Completed');
    reply = [
      `**AI Donor Guidance${user?.name ? ` for ${user.name}` : ''}**`,
      donorRecord
        ? `• **Your Profile:** Blood group **${donorRecord.blood_type}**, ${days} days since last donation (${days >= 56 ? 'Cooldown cleared — Eligible to donate!' : `${56 - days} days remaining in 56-day recovery`}).`
        : '• Complete the **AI Eligibility Pre-Screen** in the Donor Portal for an instant clinical clearance check.',
      `• **Active & Upcoming Drives (${activeCamps.length}):**`,
      ...activeCamps.slice(0, 3).map((c) => `  - **${c.name}** — ${c.location} (${c.event_date})`),
    ].join('\n');
  } else {
    reply = [
      `**HemoCore AI Live Operations Briefing**`,
      `• **Readiness Score:** **${analysis.summary.readinessIndex}/100** (${analysis.summary.totalUnits} total units across ${analysis.summary.utilizationPct}% vault capacity).`,
      `• **Alerts:** ${analysis.summary.criticalCount} Critical, ${analysis.summary.warningCount} Warning blood groups; ${analysis.summary.totalExpiring} units nearing expiry.`,
      ...analysis.priorityActions.slice(0, 3).map((a) => `• **${a.blood_type} [${a.riskLevel}]:** ${a.message}`),
      `• Ask me about **cross-match compatibility**, **critical shortages**, **donor outreach drafts**, or **expiry FIFO risks**.`,
    ].join('\n');
  }

  return {
    reply,
    mode: 'local-clinical-ai',
    insights: analysis.priorityActions,
    suggestedPrompts: [
      'Which blood groups are critically low right now?',
      'Check compatibility & stock to fulfill O- requests',
      'Show units at expiry risk for FIFO dispatch',
      'Draft an urgent donor outreach message for Pune',
    ],
  };
}
