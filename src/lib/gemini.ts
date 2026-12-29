import { FoodEstimateResult } from '../types';

const SYSTEM_INSTRUCTION = `You are a practical Indian nutrition estimator helping a sedentary caregiver sitting at a hospital all day (target ~1650 kcal, ~55g protein/day).
Analyze the provided food description (which may be in English or Hinglish) or food photo.
Return ONLY valid minified JSON with these exact keys:
{
  "mealName": "short clear meal name",
  "portion": "concise portion summary",
  "calories": integer,
  "protein": number,
  "carbs": number,
  "fats": number,
  "advice": "one short, warm, practical portion/balance line (<= 110 chars) tailored for a sedentary hospital day; use simple Hinglish if input is Hinglish, else simple English",
  "confidence": "high" | "medium" | "low"
}
Rules:
- Be realistic with Indian home/canteen portions (1 chapati ~90-100 kcal, 1 katori dal ~110 kcal, 1 katori rice ~150-170 kcal, 1 cup chai ~70-90 kcal).
- Do not include markdown fences or extra commentary.`;

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not contain structured JSON.');
  }
  return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
}

function clampNum(v: unknown, min = 0, max = 5000, roundInt = false): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? 0));
  if (!Number.isFinite(n)) return min;
  const clamped = Math.min(max, Math.max(min, n));
  return roundInt ? Math.round(clamped) : Math.round(clamped * 10) / 10;
}

export async function estimateFoodWithGemini(params: {
  apiKey: string;
  model: string;
  text: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<FoodEstimateResult> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }
  if (!navigator.onLine) {
    throw new Error('OFFLINE');
  }

  const model = (params.model || 'gemini-2.5-flash').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [];
  if (params.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: params.imageMimeType || 'image/jpeg',
        data: params.imageBase64,
      },
    });
  }
  const promptText = params.text.trim()
    ? `Meal note: "${params.text.trim()}"`
    : 'Estimate the food items visible in this photo.';
  parts.push({ text: promptText });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 22_000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          response_mime_type: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      if (res.status === 400 || res.status === 403) {
        throw new Error(`Invalid Gemini API key or model (${res.status}).`);
      }
      if (res.status === 429) {
        throw new Error('Gemini rate limit reached. Try again in a moment.');
      }
      throw new Error(`Gemini request failed (${res.status}): ${errBody.slice(0, 120)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const json = extractJsonObject(rawText);

    return {
      mealName: String(json.mealName || 'Logged Meal').slice(0, 60),
      portion: String(json.portion || params.text.trim() || '1 serving').slice(0, 80),
      calories: clampNum(json.calories, 0, 3500, true),
      protein: clampNum(json.protein, 0, 250),
      carbs: clampNum(json.carbs, 0, 400),
      fats: clampNum(json.fats, 0, 250),
      advice: String(
        json.advice || 'Steady, light meal. Pair with water and a protein snack later.'
      ).slice(0, 140),
      source: params.imageBase64 ? 'ai-photo' : 'ai-text',
      confidence:
        json.confidence === 'high' || json.confidence === 'medium' || json.confidence === 'low'
          ? json.confidence
          : 'medium',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

interface LookupItem {
  keys: string[];
  label: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
}

// Offline Indian + hospital canteen estimator for patchy Wi-Fi fallback
const OFFLINE_ITEMS: LookupItem[] = [
  { keys: ['chapati', 'roti', 'phulka'], label: 'Chapati', kcal: 95, p: 3, c: 18, f: 1.5 },
  { keys: ['paratha', 'parantha'], label: 'Paratha', kcal: 210, p: 4.5, c: 28, f: 9 },
  { keys: ['dal', 'daal', 'sambar'], label: 'Dal (1 katori)', kcal: 120, p: 6.5, c: 17, f: 3 },
  { keys: ['rice', 'chawal', 'bhat'], label: 'Rice (1 katori)', kcal: 165, p: 3.2, c: 36, f: 0.6 },
  { keys: ['khichdi'], label: 'Khichdi (1 bowl)', kcal: 220, p: 7, c: 38, f: 4.5 },
  { keys: ['idli'], label: 'Idli', kcal: 60, p: 2, c: 12, f: 0.4 },
  { keys: ['dosa'], label: 'Dosa', kcal: 160, p: 3.8, c: 28, f: 3.8 },
  { keys: ['poha'], label: 'Poha (1 plate)', kcal: 230, p: 4.5, c: 40, f: 5.5 },
  { keys: ['upma'], label: 'Upma (1 bowl)', kcal: 210, p: 5, c: 33, f: 6 },
  { keys: ['paneer'], label: 'Paneer (1 katori)', kcal: 240, p: 13, c: 7, f: 17 },
  { keys: ['egg', 'anda', 'boiled egg'], label: 'Egg', kcal: 78, p: 6.3, c: 0.6, f: 5.3 },
  { keys: ['curd', 'dahi', 'yogurt'], label: 'Dahi (1 katori)', kcal: 75, p: 4, c: 5, f: 4 },
  { keys: ['banana', 'kela'], label: 'Banana', kcal: 105, p: 1.3, c: 27, f: 0.4 },
  { keys: ['apple', 'seb'], label: 'Apple', kcal: 95, p: 0.5, c: 25, f: 0.3 },
  { keys: ['chai', 'tea'], label: 'Chai (1 cup)', kcal: 80, p: 1.8, c: 11, f: 3 },
  { keys: ['coffee'], label: 'Coffee (1 cup)', kcal: 95, p: 2.5, c: 12, f: 3.5 },
  { keys: ['milk', 'doodh'], label: 'Milk (1 cup)', kcal: 140, p: 7, c: 11, f: 7.5 },
  { keys: ['biscuit', 'cookie'], label: 'Biscuit', kcal: 45, p: 0.6, c: 6.5, f: 1.8 },
  { keys: ['sandwich'], label: 'Sandwich', kcal: 260, p: 8, c: 32, f: 11 },
  { keys: ['samosa'], label: 'Samosa', kcal: 250, p: 4, c: 28, f: 14 },
  { keys: ['sabzi', 'sabji', 'bhaji'], label: 'Sabzi (1 katori)', kcal: 110, p: 2.5, c: 11, f: 6 },
  { keys: ['chana', 'roasted chana'], label: 'Roasted Chana', kcal: 110, p: 6, c: 17, f: 1.8 },
  { keys: ['oats'], label: 'Oats (1 bowl)', kcal: 190, p: 7, c: 30, f: 4.5 },
  { keys: ['chicken'], label: 'Chicken (100g)', kcal: 195, p: 25, c: 2, f: 9 },
  { keys: ['sprouts'], label: 'Sprouts (1 bowl)', kcal: 125, p: 8.5, c: 20, f: 1 },
  { keys: ['buttermilk', 'chaas'], label: 'Chaas (1 glass)', kcal: 45, p: 2.5, c: 4, f: 2 },
];

export function estimateFoodOffline(inputText: string): FoodEstimateResult {
  const clean = inputText.toLowerCase().trim();
  const isHinglish = /\b(katori|thoda|chawal|dahi|roti|chai|kela|seb|doodh|anda|chaas|sabzi|dal)\b/.test(
    clean
  );
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fats = 0;
  const matchedLabels: string[] = [];

  for (const item of OFFLINE_ITEMS) {
    let foundQty = 0;
    for (const key of item.keys) {
      const re = new RegExp(`(?:(\\d+(?:\\.\\d+)?|half|aadha|thoda|ek)\\s+)?\\b${key}s?\\b`, 'i');
      const m = clean.match(re);
      if (m) {
        const qToken = m[1]?.toLowerCase();
        if (!qToken || qToken === 'ek') foundQty = 1;
        else if (qToken === 'half' || qToken === 'aadha' || qToken === 'thoda') foundQty = 0.5;
        else foundQty = Math.min(8, Math.max(0.25, parseFloat(qToken) || 1));
        break;
      }
    }
    if (foundQty > 0) {
      calories += item.kcal * foundQty;
      protein += item.p * foundQty;
      carbs += item.c * foundQty;
      fats += item.f * foundQty;
      matchedLabels.push(foundQty === 1 ? item.label : `${foundQty}× ${item.label}`);
    }
  }

  if (matchedLabels.length === 0) {
    return {
      mealName: inputText.trim().slice(0, 42) || 'Manual Meal',
      portion: '1 serving (estimate)',
      calories: 250,
      protein: 8,
      carbs: 34,
      fats: 8,
      advice: isHinglish
        ? 'Offline estimate hai; values adjust kar lo aur paani saath rakhna.'
        : 'Offline estimate loaded. Adjust values manually to match your plate.',
      source: 'manual',
      confidence: 'low',
    };
  }

  const proteinRounded = Math.round(protein * 10) / 10;
  const advice =
    proteinRounded < 10
      ? isHinglish
        ? 'Light aur simple meal; shaam ko 1 katori dahi ya roasted chana add kar sakte ho.'
        : 'Light meal. Consider adding curd, roasted chana, or a boiled egg later.'
      : isHinglish
      ? 'Balanced aur steady lag raha hai; sitting day ke liye portion sahi hai.'
      : 'Good protein balance for a sedentary hospital day. Stay hydrated.';

  const shortLabels = matchedLabels.map((l) => l.replace(/\s*\([^)]*\)/g, '').trim());
  const mealName =
    shortLabels.length > 2
      ? `${shortLabels.slice(0, 2).join(', ')} (+${shortLabels.length - 2})`
      : shortLabels.join(' & ');

  return {
    mealName,
    portion: inputText.trim().slice(0, 80) || matchedLabels.join(', '),
    calories: Math.round(calories),
    protein: proteinRounded,
    carbs: Math.round(carbs * 10) / 10,
    fats: Math.round(fats * 10) / 10,
    advice,
    source: 'manual',
    confidence: 'medium',
  };
}
