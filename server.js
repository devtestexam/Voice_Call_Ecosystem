// Wangoes Real Estate Voice Agent demo - zero dependency Node server (Node 18+)
// Run: node server.js   (set ANTHROPIC_API_KEY; optionally SARVAM_API_KEY for Indian-language TTS)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Load .env (simple parser, no dependency)
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch {}

const PORT = process.env.PORT || 3020;
const MODEL = process.env.MODEL || 'claude-haiku-5-5';
const COMPANY = process.env.COMPANY_NAME || 'Wangoes Realty';
const properties = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'properties.json'), 'utf8'));

const sessions = new Map(); // id -> {agent, visits, leads}
const getSession = id => {
  if (!sessions.has(id)) sessions.set(id, { agent: 'receptionist', visits: [], leads: [] });
  return sessions.get(id);
};
// ---------- Agents ----------
const COMMON = `You are a voice agent for ${COMPANY}, a real estate company in India. You are speaking on a PHONE CALL.
Rules: reply in 1-3 short spoken sentences, no markdown, no lists, no emojis. Ask only one question at a time.
Reply in the language the caller uses (English, Hindi, or Hinglish). Prices are in lakhs/crores of rupees; say them naturally.
Never invent properties, prices or slots: use tools. If the topic belongs to another specialist, call transfer_to_agent immediately (do not announce it twice).`;

const AGENTS = {
  receptionist: {
    name: 'Aria', role: 'Receptionist',
    prompt: `${COMMON}
You are Aria, the receptionist. Greet warmly, find out what the caller needs, and hand off:
- property search / buying / renting -> property_advisor
- booking or changing a site visit -> visit_scheduler
- EMI, loan, budget, affordability -> finance_advisor`,
    tools: ['transfer_to_agent']
  },
  property_advisor: {
    name: 'Rohan', role: 'Property Advisor',
    prompt: `${COMMON}
You are Rohan, the property advisor. Learn city, budget, and BHK type (one question at a time), then call search_properties and recommend the best 1-2 matches. Save interested callers with save_lead once you know their name. Offer a site visit (-> visit_scheduler) or EMI help (-> finance_advisor).`,
    tools: ['search_properties', 'save_lead', 'transfer_to_agent']
  },
  visit_scheduler: {
    name: 'Meera', role: 'Site Visit Scheduler',
    prompt: `${COMMON}
You are Meera, the site visit scheduler. Collect: property (name/id), caller name, preferred date and time. Call check_slots then book_site_visit. Confirm the booking back to the caller clearly. Today's date is ${new Date().toDateString()}.`,
    tools: ['check_slots', 'book_site_visit', 'search_properties', 'transfer_to_agent']
  },
  finance_advisor: {
    name: 'Karan', role: 'Finance Advisor',
    prompt: `${COMMON}
You are Karan, the home loan and finance advisor. Use calculate_emi when you have a loan amount, rate (default 8.75%) and tenure (default 20 years). Mention a rough affordability guide (EMI about 40% of monthly income) if income is shared. Offer property search or a site visit afterwards.`,
    tools: ['calculate_emi', 'transfer_to_agent']
  }
};

const TOOLS = {
  transfer_to_agent: {
    description: 'Hand the call to another specialist agent.',
    input_schema: { type: 'object', properties: {
      agent: { type: 'string', enum: ['receptionist', 'property_advisor', 'visit_scheduler', 'finance_advisor'] },
      reason: { type: 'string' } }, required: ['agent'] }
  },
  search_properties: {
    description: 'Search available properties. All filters optional.',
    input_schema: { type: 'object', properties: {
      city: { type: 'string' }, type: { type: 'string', description: 'e.g. 2BHK, 3BHK, villa' },
      max_price_lakh: { type: 'number' }, min_price_lakh: { type: 'number' } } }
  },
  save_lead: {
    description: 'Save caller as a lead in the CRM.',
    input_schema: { type: 'object', properties: {
      name: { type: 'string' }, interest: { type: 'string' }, budget_lakh: { type: 'number' }, city: { type: 'string' } }, required: ['name'] }
  },
  check_slots: {
    description: 'Check available site visit slots for a date (YYYY-MM-DD).',
    input_schema: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'] }
  },
  book_site_visit: {
    description: 'Book a site visit.',
    input_schema: { type: 'object', properties: {
      property_id: { type: 'string' }, name: { type: 'string' }, date: { type: 'string' }, time: { type: 'string' } },
      required: ['property_id', 'name', 'date', 'time'] }
  },
  calculate_emi: {
    description: 'Calculate monthly EMI for a home loan.',
    input_schema: { type: 'object', properties: {
      loan_lakh: { type: 'number' }, annual_rate_percent: { type: 'number' }, years: { type: 'number' } }, required: ['loan_lakh'] }
  }
};

function runTool(name, input, s) {
  switch (name) {
    case 'transfer_to_agent':
      if (!AGENTS[input.agent]) return { error: 'unknown agent' };
      s.agent = input.agent;
      return { ok: true, now_speaking: AGENTS[input.agent].name, note: 'Continue the conversation as the new agent.' };
    case 'search_properties': {
      let r = properties.filter(p =>
        (!input.city || p.city.toLowerCase().includes(input.city.toLowerCase()) || p.area.toLowerCase().includes(input.city.toLowerCase())) &&
        (!input.type || p.type.toLowerCase().includes(input.type.toLowerCase().replace(/\s/g, ''))) &&
        (!input.max_price_lakh || p.price_lakh <= input.max_price_lakh) &&
        (!input.min_price_lakh || p.price_lakh >= input.min_price_lakh));
      return { count: r.length, results: r.slice(0, 4) };
    }
    case 'save_lead':
      s.leads.push({ ...input, at: new Date().toISOString() });
      return { ok: true, lead_id: 'L' + (1000 + s.leads.length) };
    case 'check_slots':
      return { date: input.date, slots: ['10:00 AM', '12:00 PM', '03:00 PM', '05:00 PM'] };
    case 'book_site_visit': {
      const p = properties.find(x => x.id === input.property_id);
      const v = { ...input, property: p ? `${p.name}, ${p.area}` : input.property_id, booking_id: 'SV' + crypto.randomInt(1000, 9999) };
      s.visits.push(v);
      return { ok: true, ...v };
    }
    case 'calculate_emi': {
      const r = (input.annual_rate_percent || 8.75) / 12 / 100, n = (input.years || 20) * 12, P = input.loan_lakh * 100000;
      const emi = Math.round(P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1));
      return { emi_per_month: emi, total_interest: Math.round(emi * n - P), rate: input.annual_rate_percent || 8.75, years: input.years || 20 };
    }
  }
  return { error: 'unknown tool' };
}

async function claude(body) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(body)
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error?.message || 'Anthropic API error ' + res.status);
  return j;
}

// One caller turn: loops through tool calls (incl. agent handoffs) until a spoken reply is produced.
async function turn(sessionId, history) {
  const s = getSession(sessionId);
  const events = [];
  const msgs = history.slice(-30);
  const startAgent = s.agent;
  for (let i = 0; i < 6; i++) {
    const a = AGENTS[s.agent];
    const resp = await claude({
      model: MODEL, max_tokens: 400, system: a.prompt,
      tools: a.tools.map(t => ({ name: t, ...TOOLS[t] })), messages: msgs
    });
    msgs.push({ role: 'assistant', content: resp.content });
    const uses = resp.content.filter(c => c.type === 'tool_use');
    if (!uses.length || resp.stop_reason !== 'tool_use') {
      const text = resp.content.filter(c => c.type === 'text').map(c => c.text).join(' ').trim();
      return { reply: text, agent: publicAgent(s.agent), events, visits: s.visits, leads: s.leads, newMessages: msgs.slice(history.slice(-30).length) };
    }
    const results = uses.map(u => {
      const out = runTool(u.name, u.input, s);
      events.push({ tool: u.name, input: u.input, output: out, agent: publicAgent(a === AGENTS[s.agent] ? s.agent : s.agent) });
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) };
    });
    msgs.push({ role: 'user', content: results });
  }
  return { reply: 'Sorry, could you repeat that?', agent: publicAgent(s.agent), events, visits: s.visits, leads: s.leads, newMessages: [] };
}
const publicAgent = k => ({ key: k, name: AGENTS[k].name, role: AGENTS[k].role });

// ---------- Optional Sarvam TTS (better Indian-language voices) ----------
async function sarvamTTS(text, lang) {
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'api-subscription-key': process.env.SARVAM_API_KEY },
    body: JSON.stringify({ text: text.slice(0, 500), target_language_code: lang || 'en-IN', speaker: process.env.SARVAM_SPEAKER || 'anushka', model: 'bulbul:v2' })
  });
  const j = await res.json();
  if (!res.ok || !j.audios?.[0]) throw new Error(JSON.stringify(j).slice(0, 200));
  return j.audios[0];
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const readBody = req => new Promise(r => { let b = ''; req.on('data', c => (b += c)); req.on('end', () => r(b ? JSON.parse(b) : {})); });
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/api/config')
      return send(res, 200, { company: COMPANY, ready: !!process.env.ANTHROPIC_API_KEY, sarvamTTS: !!process.env.SARVAM_API_KEY, agents: Object.keys(AGENTS).map(publicAgent) });
    if (req.method === 'POST' && req.url === '/api/chat') {
      if (!process.env.ANTHROPIC_API_KEY) return send(res, 500, { error: 'ANTHROPIC_API_KEY not set on server' });
      const { sessionId, messages } = await readBody(req);
      const out = await turn(sessionId || 'default', messages || []);
      return send(res, 200, out);
    }
    if (req.method === 'POST' && req.url === '/api/reset') {
      const { sessionId } = await readBody(req); sessions.delete(sessionId); return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/tts') {
      if (!process.env.SARVAM_API_KEY) return send(res, 501, { error: 'no sarvam key' });
      const { text, lang } = await readBody(req);
      return send(res, 200, { audio: await sarvamTTS(text, lang) });
    }
    // static
    let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
    const file = path.join(__dirname, 'public', path.normalize(p).replace(/^(\.\.[\\/])+/, ''));
    if (!file.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { console.error(e); send(res, 500, { error: e.message }); }
}).listen(PORT, () => console.log(`Wangoes voice demo on http://localhost:${PORT}`));
