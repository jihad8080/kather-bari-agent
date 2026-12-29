# কাঠের বাড়ি AI Agent সার্ভার

Facebook Messenger + WhatsApp-এ অটো রিপ্লাই দেওয়ার webhook সার্ভার। Gemini API key থাকলে AI উত্তর দেবে, না থাকলে বাংলা rule-based উত্তর যাবে। দাম/মাপ না জানলে বানিয়ে বলবে না — মালিক নিশ্চিত করবেন বলে জানাবে।

## Render-এ ফ্রি deploy (ধাপে ধাপে)

1. এই ফোল্ডারটা GitHub-এ একটা repo করে push করো (নিচে দেখো)।
2. Render Dashboard → **New (+) → Web Service** → ওই GitHub repo connect করো।
3. Plan: **Free** সিলেক্ট করো। Build: `npm install`, Start: `npm start` (render.yaml থাকায় অটো আসতে পারে)।
4. **Environment**-এ এই variable গুলো বসাও (কোডে কোনো secret নেই, সব এখানে):
   - `VERIFY_TOKEN` — নিজের বানানো একটা গোপন শব্দ (Meta webhook verify-এর সময় একইটা দিতে হবে)
   - `PAGE_ACCESS_TOKEN` — Facebook Page-এর token (Meta for Developers থেকে)
   - `WHATSAPP_TOKEN` — WhatsApp Cloud API token
   - `PHONE_NUMBER_ID` — WhatsApp নম্বরের Phone Number ID
   - `GEMINI_API_KEY` — Google AI Studio থেকে (না দিলেও চলবে, rule reply যাবে)
5. Deploy হলে একটা `https://....onrender.com` URL পাবে। ব্রাউজারে খুললে "সার্ভার চলছে" দেখাবে।

## Meta-তে webhook বসানো

- **Facebook Messenger:** Meta App → Messenger → Webhooks → Callback URL: `https://<তোমার-url>/webhook/facebook`, Verify Token: উপরের `VERIFY_TOKEN`-এর একই মান। তারপর Page-টা subscribe করো, `messages` field চালু করো।
- **WhatsApp:** Meta App → WhatsApp → Configuration → Callback URL: `https://<তোমার-url>/webhook/whatsapp`, একই Verify Token। `messages` field subscribe করো।

## Image job queue

- `POST /image-job` — body: `{"imageUrl": "...", "note": "দাম/মাপ/ডিজাইন নোট"}` → job queue-তে জমা হবে।
- `GET /image-job` — সব job ও status। `GET /image-job/:id` — একটা job।
- ⚠️ Render free-তে ফাইল/মেমরি স্থায়ী না: ১৫ মিনিট idle থাকলে সার্ভার ঘুমায় (জাগতে ~১ মিনিট), restart হলে queue মুছে যায়। Demo/test-এর জন্য ঠিক আছে; permanent হলে paid server + database লাগবে।

## GitHub-এ push

```
git init
git add .
git commit -m "Kather Bari AI agent server"
git branch -M main
git remote add origin https://github.com/<তোমার-username>/kather-bari-agent.git
git push -u origin main
```

## লোকাল test

```
npm install
VERIFY_TOKEN=test123 npm start
curl localhost:3000/
curl "localhost:3000/webhook/facebook?hub.mode=subscribe&hub.verify_token=test123&hub.challenge=hello"
```
