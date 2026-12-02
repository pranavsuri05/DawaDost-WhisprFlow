# Dawa Dost · दवा दोस्त

**Your prescription, explained by voice, in your own language.**

Built for **Build for Bharat** (Scaler × Wispr Flow), Round 2. Theme: **Healthcare access**.

A patient in India often leaves the clinic with a prescription they can't read: because of the handwriting, because it's in English, or because they can't read at all. Dawa Dost turns the doctor's approved prescription into a spoken explanation in the patient's language, reminds them at every dose by voice, lets them answer by just saying "haan, le li", and answers their questions safely, only from what the doctor approved.

> Starts **without any API keys**. Add an optional Sarvam key for much better Indian-language speech recognition. All medicine logic is fixed, tested rules, not AI.

---

## Voice output

Everything the app says is written as short, friendly sentences ("पहली दवाई है छोटी सफ़ेद गोली। यह आपके बीपी के लिए है।…") and spoken **one sentence at a time**, with large live subtitles on the patient's phone.

| Voice | When | Sound |
|---|---|---|
| **Sarvam Bulbul v3** | When `SARVAM_API_KEY` is set (same key as speech recognition) | Natural Indian voice for Hindi and English. The next sentence is fetched while the current one plays. |
| Device voice | No key | The most natural voice installed: Edge's "Natural/Online" voices first, then Google voices. Windows' built-in Microsoft Hindi voices sound robotic, so use the key for demos. |

Optional `SARVAM_TTS_SPEAKER` picks a different Bulbul speaker.

## Speech recognition

| Engine | When it's used | Quality |
|---|---|---|
| **Sarvam Saaras v4** (recommended) | When `SARVAM_API_KEY` is set on the server | Built for Indian languages and Hinglish. `codemix` mode keeps Hindi in Devanagari and English words (medicine names, "mg") in English. Medicine names are passed as **key terms** to bias recognition. |
| Browser Web Speech API | No key, or the cloud call fails twice | Works with no setup, but weaker on accents, noise and code-mixing. |

The key never reaches the browser. The app records the microphone (with noise suppression and echo cancellation), stops on silence, and sends the clip to **our own** `/api/transcribe` endpoint (`server/transcribe.ts`), which calls Sarvam. That endpoint runs as a Vercel Edge Function in production and as Vite middleware in `npm run dev`.

**Enable it (2 minutes):**
1. Create a key at [dashboard.sarvam.ai](https://dashboard.sarvam.ai). New accounts get free credits.
2. Local: copy `.env.example` to `.env.local` and set `SARVAM_API_KEY=...`, then restart `npm run dev`.
3. Vercel: Project → Settings → Environment Variables → add `SARVAM_API_KEY`, then redeploy.

The Doctor screen shows which engine is active (*Sarvam Saaras v4* or *Browser speech*). Doctor dictation keeps listening through pauses until you press **Done** (up to about 30 seconds per dictation with Sarvam).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 93 unit tests
npm run build      # production build in dist/
```

Requires Node 18+. **Use Chrome** (desktop or Android) for voice. Other browsers still work through the tap buttons and the "type instead" box.

Deploy: import the repo into Vercel (framework preset: Vite). No environment variables are needed.

## Design

A calm, premium look meant to feel like a trusted family doctor, not a tech product.

- **Colour:** deep forest → sage → mist (health, calm, trust) with honey → butter accents (warmth), on cream paper. No purple gradients. Tailwind's default palettes are re-tuned in `src/index.css`, so every screen shares the same tokens.
- **Type:** *Instrument Serif* for headings, *Instrument Sans* for UI, *Tiro Devanagari Hindi* and *Mukta* for Hindi. All self-hosted through Fontsource, so no external font requests.
- **Icons:** one family, Lucide, at one stroke weight.
- **Texture:** soft grain-gradient backgrounds (colour fields plus a fine SVG noise layer) on the hero, the safety section and the chat wallpaper.
- **Landing page** at `/` with a "Hear it in Hindi" button that speaks a real prescription. The app lives at `#doctor`, `#patient` and `#caregiver`.

## The core flow (try this in the demo)

1. **Doctor** tab → *Use sample dictation* (or press **Dictate** and speak) → review the form → the **safety check** runs → **Approve and send to patient**.
2. **Patient** tab → **पर्चा सुनिए**. The app reads the prescription aloud in Hindi and asks *"समझ गए?"*. Say **"हाँ"** (or "phir se" to hear it again).
3. Press **अगली खुराक का समय (डेमो)** to simulate the next dose time. The app speaks the reminder. Say **"हाँ, ले ली"** → the dose is recorded. Say **"नहीं"** → it snoozes; a second "no" marks the dose missed and alerts the family.
4. Press the **mic** and ask a question:
   - "Sugar wali goli khaali pet le loon?" → *"नहीं, शुगर वाली बड़ी सफ़ेद गोली खाने के बाद लेनी है।"*
   - "मेटफॉर्मिन कब लेनी है?" → answered from the prescription
   - "Doodh ke saath le sakti hoon?" → not in the prescription, so it goes to the doctor
   - "Seene mein dard ho raha hai" → **urgent**: flagged to doctor and family, and the patient is told to call 108
5. **Caregiver** tab → 7-day adherence chart, alerts, the patient's questions, and the prescription in plain words.
6. **Doctor** tab → reply to the patient's question; it arrives on the patient's phone as a voice message.

Tip: open `#doctor`, `#patient` and `#caregiver` in three browser tabs (or devices). They stay in sync.

## How it handles real-world speech

| Situation | What Dawa Dost does |
|---|---|
| **Noise or silence** (nothing heard in 6 s, or confidence < 0.6) | Says *"माफ़ कीजिए, ठीक से सुनाई नहीं दिया। एक बार फिर बोलिए।"* and listens again. On the second failure it shows **big tap buttons** (हाँ, ले ली / नहीं / फिर से सुनाओ). |
| **Accents and variants** | No exact phrases needed. "haan", "haa", "hanji", "le li", "kha liya", "ho gaya", "ok", "yes", "हाँ जी"… all count as yes. Fuzzy matching tolerates spelling differences in transcripts. |
| **Mixed languages** | Hindi, English and Hinglish in one sentence are normal. Chrome's Hindi recogniser returns **Devanagari**, so every keyword list has both scripts. |
| **Misheard medicine names** | Matched only against *this patient's* medicines (a closed list), using a script-independent consonant skeleton ("एम्लोडिपिन" ≈ "amlodipine"). If unsure, it asks back: *"क्या आप शुगर वाली बड़ी सफ़ेद गोली की बात कर रहे हैं?"* |
| **Risky questions** (stop/change a dose, chest pain, dizziness, breathing…) | Never answered by the app. Flagged **urgent** to the doctor and family. |
| **"Abhi nahi" vs "haan"** | Deny is checked before confirm, so "haan, abhi nahi" is a no. |
| **No microphone / unsupported browser** | Tap buttons and a "type instead" box do everything voice does. |

## Safety design

- **Doctor approval first.** Nothing reaches the patient until the doctor approves.
- **Deterministic safety check** (`src/lib/rules.ts`): max daily dose, missing timing/duration/strength, unusual strength, duplicate drug class (e.g. two statins), and risky combinations (ARB + ACE inhibitor, NSAID + BP medicines, NSAID + blood thinner, potassium-sparing + ARB/ACEi). Errors block approval; warnings must be acknowledged.
- **Answers only from the prescription** (`src/lib/qa.ts`): when, how long, how many, before/after food, what it's for. Everything else (milk, alcohol, missed doses…) goes to the doctor.
- **Templates, not generation**: everything spoken is built from fixed templates (`src/lib/speak-text.ts`), so it can't invent instructions.

## Project structure

```
src/
  data/medicines.ts      15 common medicines, dose limits, interaction rules (demo data)
  data/seed.ts           Demo patient Ramvati (62, Hindi), 6 days of history
  lib/rules.ts           Safety check
  lib/parseDictation.ts  Doctor's spoken prescription → structured form (rule-based)
  lib/intent.ts          Yes / no / repeat intents + risky-question detection
  lib/medMatch.ts        Which medicine the patient means (name, colour, size, purpose)
  lib/qa.ts              Answers from the prescription only
  lib/speak-text.ts      Everything the app says, in Hindi and English
  lib/speech.ts          Listening (Sarvam or browser) and speaking, with timeouts and fallbacks
  lib/cloudStt.ts        Mic recording with silence detection, upload to /api/transcribe
  lib/store.ts           localStorage state, synced across tabs
  screens/               Doctor, Patient (WhatsApp-style), Caregiver
server/transcribe.ts     Speech-to-text proxy (Sarvam Saaras v4); key stays on the server
api/transcribe.ts        Vercel Edge Function entry for the proxy
server/tts.ts            Text-to-speech proxy (Sarvam Bulbul v3)
tests/                   93 Vitest tests: intents in both scripts, rules, parser, Q&A, speech proxies
```

## Limits and next steps

- WhatsApp delivery and real phone-call reminders are simulated in the UI. Next: WhatsApp Business API and an IVR call for patients without smartphones.
- Hindi and English today. Next: Tamil, Bengali, Marathi (add strings and keyword lists).
- Without a Sarvam key, recognition depends on the browser's engine. Wispr Flow's API (access by approval) could be added as a second provider in `server/transcribe.ts`.
- **Not a medical device.** Medicine data is simplified for the prototype and is not a clinical reference.

## License

MIT
