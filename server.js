// কাঠের বাড়ি ফার্নিচার বিডি — AI Agent webhook server
// Facebook Messenger + WhatsApp Cloud API + Gemini (fallback: Bengali rule reply)
// Secrets শুধু environment variable-এ: VERIFY_TOKEN, PAGE_ACCESS_TOKEN,
// WHATSAPP_TOKEN, PHONE_NUMBER_ID, GEMINI_API_KEY — কোডে কোনো secret নেই।
const express = require('express');

const app = express();
app.use(express.json({ limit: '5mb' }));

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || '';
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN || '';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

// ---------- Image job queue (in-memory; Render free-তে restart/spin-down হলে মুছে যাবে) ----------
const imageJobs = [];
let jobSeq = 0;

// ---------- Health ----------
app.get('/', (req, res) => {
  res.json({
    ok: true,
    message: 'কাঠের বাড়ি ফার্নিচার বিডি AI Agent সার্ভার চলছে ✅',
    facebook: Boolean(PAGE_ACCESS_TOKEN),
    whatsapp: Boolean(WHATSAPP_TOKEN && PHONE_NUMBER_ID),
    gemini: Boolean(GEMINI_API_KEY),
    imageJobs: imageJobs.length,
  });
});

// ---------- Reply brain: Gemini, না থাকলে/ব্যর্থ হলে Bengali rule reply ----------
function ruleReply(text) {
  const t = String(text || '').toLowerCase();
  if (/(দাম|price|কত টাকা|মূল্য)/.test(t)) {
    return 'আসসালামু আলাইকুম! কোন প্রোডাক্টটার দাম জানতে চান, নামটা বা ছবিটা পাঠান। সঠিক দাম মালিক নিশ্চিত করে জানিয়ে দেবেন। ধন্যবাদ — কাঠের বাড়ি ফার্নিচার বিডি';
  }
  if (/(মাপ|সাইজ|size|measurement|ইঞ্চি|ফুট)/.test(t)) {
    return 'আসসালামু আলাইকুম! কোন প্রোডাক্টটার মাপ জানতে চান জানান। সঠিক মাপ মালিক নিশ্চিত করে জানিয়ে দেবেন। ধন্যবাদ — কাঠের বাড়ি ফার্নিচার বিডি';
  }
  if (/(অর্ডার|order|কিনতে|নিতে চাই)/.test(t)) {
    return 'আসসালামু আলাইকুম! অর্ডার করতে আপনার নাম, ঠিকানা আর মোবাইল নম্বর পাঠান। ক্যাশ অন ডেলিভারি আছে। মালিক নিশ্চিত করে জানাবেন। — কাঠের বাড়ি ফার্নিচার বিডি';
  }
  if (/(ডেলিভারি|delivery|পৌঁছ)/.test(t)) {
    return 'আসসালামু আলাইকুম! আপনার এলাকার নামটা জানান, ডেলিভারির বিষয়টা মালিক নিশ্চিত করে জানিয়ে দেবেন। — কাঠের বাড়ি ফার্নিচার বিডি';
  }
  return 'আসসালামু আলাইকুম! কাঠের বাড়ি ফার্নিচার বিডিতে স্বাগতম। কোন প্রোডাক্ট সম্পর্কে জানতে চান? নাম বা ছবি পাঠান, আমরা সাহায্য করছি।';
}

async function geminiReply(text) {
  if (!GEMINI_API_KEY) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
    const prompt = `তুমি "কাঠের বাড়ি ফার্নিচার বিডি" কাঠের ফার্নিচার দোকানের কাস্টমার সার্ভিস এজেন্ট। বাংলায় ভদ্রভাবে ছোট উত্তর দাও। দাম বা মাপ নিশ্চিত না জানলে কখনো বানিয়ে বলবে না — বলবে মালিক নিশ্চিত করে জানাবেন। ক্যাশ অন ডেলিভারি আছে।\n\nকাস্টমারের মেসেজ: ${text}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    if (!r.ok) return null;
    const data = await r.json();
    const out = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
    return out || null;
  } catch {
    return null;
  }
}

async function makeReply(text) {
  return (await geminiReply(text)) || ruleReply(text);
}

// ---------- Webhook verification (Facebook + WhatsApp একই নিয়ম) ----------
function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && VERIFY_TOKEN && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
}
app.get('/webhook/facebook', verifyWebhook);
app.get('/webhook/whatsapp', verifyWebhook);

// ---------- Facebook Messenger receive + reply ----------
async function sendFacebook(psid, text) {
  if (!PAGE_ACCESS_TOKEN) return;
  await fetch(`https://graph.facebook.com/v21.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: psid }, message: { text } }),
  }).catch(() => {});
}

app.post('/webhook/facebook', async (req, res) => {
  res.sendStatus(200); // Meta-কে আগে 200, তারপর reply
  try {
    for (const entry of req.body?.entry || []) {
      for (const event of entry.messaging || []) {
        const psid = event.sender?.id;
        const text = event.message?.text;
        if (psid && text && !event.message?.is_echo) {
          await sendFacebook(psid, await makeReply(text));
        }
      }
    }
  } catch (e) {
    console.error('facebook webhook error', e.message);
  }
});

// ---------- WhatsApp Cloud receive + reply ----------
async function sendWhatsApp(to, text) {
  if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID) return;
  await fetch(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
  }).catch(() => {});
}

app.post('/webhook/whatsapp', async (req, res) => {
  res.sendStatus(200);
  try {
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        for (const msg of change.value?.messages || []) {
          if (msg.type === 'text' && msg.from) {
            await sendWhatsApp(msg.from, await makeReply(msg.text?.body || ''));
          }
        }
      }
    }
  } catch (e) {
    console.error('whatsapp webhook error', e.message);
  }
});

// ---------- Image job queue ----------
app.post('/image-job', (req, res) => {
  const { imageUrl, note } = req.body || {};
  if (!imageUrl) return res.status(400).json({ ok: false, error: 'imageUrl লাগবে' });
  const job = { id: ++jobSeq, imageUrl, note: note || '', status: 'queued', createdAt: new Date().toISOString() };
  imageJobs.push(job);
  res.status(201).json({ ok: true, job });
});

app.get('/image-job', (req, res) => {
  res.json({ ok: true, count: imageJobs.length, jobs: imageJobs });
});

app.get('/image-job/:id', (req, res) => {
  const job = imageJobs.find((j) => j.id === Number(req.params.id));
  if (!job) return res.status(404).json({ ok: false, error: 'job পাওয়া যায়নি' });
  res.json({ ok: true, job });
});

app.listen(PORT, () => console.log(`কাঠের বাড়ি AI Agent server listening on ${PORT}`));
