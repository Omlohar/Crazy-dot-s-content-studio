import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(express.json({ limit: '25mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

app.post('/api/generate', async (req, res) => {
  try {
    const { imageData, mimeType, userPrompt, platform, tone, language, scriptMode, tweakInstruction } = req.body;

    const mode = scriptMode || '10s-parts';
    const isSingle8s = mode === 'single-8s';
    const clipSec = mode === '8s-parts' || isSingle8s ? 8 : 10;
    const maxWords = clipSec === 8 ? '12-16' : '16-22';

    let promptText = `Generate a seamless, continuous social media video script & 9:16 scene breakdown based on:
- Platform: ${platform || 'Instagram Reels'}
- Tone: ${tone || 'Viral & Energetic'}
- Language: ${language || 'Hindi (शुद्ध हिंदी)'}
- Aspect Ratio: 9:16 Vertical (Reels / Shorts)
- Clip Mode: ${
      isSingle8s
        ? 'Single 8-Second Clip ONLY (1 Part: 0–8 सेकंड)'
        : `Auto-Duration Full Joined Video split into sequential ${clipSec}-${clipSec} second clips (0–${clipSec}s, ${clipSec}–${clipSec * 2}s, ${clipSec * 2}–${clipSec * 3}s...). Automatically decide how many parts (3 to 8 parts, i.e. 30s to 80s total) are needed so the ENTIRE story, teaching, or topic is covered completely and can be joined clip-by-clip into ONE big continuous video.`
    }`;

    if (userPrompt) {
      promptText += `\n- User Topic/Note: "${userPrompt}"`;
    }

    if (tweakInstruction) {
      promptText += `\n\nRE-GENERATE MODIFICATION INSTRUCTION: "${tweakInstruction}". Write a fresh variation while keeping each part strictly ${clipSec} seconds (${maxWords} words), keeping Part 1 intro ONLY in Part 1, CTA ONLY in the final part, and continuous joined flow across all parts!`;
    }

    const parts: any[] = [{ text: promptText }];
    if (imageData && mimeType) {
      parts.push({
        inlineData: {
          mimeType: mimeType,
          data: imageData,
        },
      });
    }

    const isEnglish = (language || '').toLowerCase().includes('english');
    const welcomePhrase = isEnglish ? `Welcome to crazy dot's!` : `क्रेजी डॉट'्स में आपका स्वागत है!`;
    const outroPhrase = isEnglish
      ? `If you liked this video, please like, comment, and share!`
      : `वीडियो अच्छी लगे तो हमें लाइक करें, कमेंट करें और शेयर करें!`;

    const generateConfig = {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          totalDurationLabel: {
            type: Type.STRING,
            description: `Total estimated duration label in Hindi or requested language (e.g. "कुल 40 सेकंड (4 पार्ट्स × 10 सेकंड)" or "कुल 60 सेकंड (6 पार्ट्स × 10 सेकंड)").`,
          },
          visualStyleLock: {
            type: Type.STRING,
            description: 'Consistent art style, character look, clothing, lighting, and color palette shared across ALL parts so the joined clips look like one continuous 9:16 video.',
          },
          parts: {
            type: Type.ARRAY,
            description: isSingle8s
              ? 'Array containing exactly 1 part (0–8 सेकंड).'
              : `Sequential array of ${clipSec}-second video clips (automatically 3 to 8 parts based on topic/story length) that join seamlessly into ONE continuous video.`,
            items: {
              type: Type.OBJECT,
              properties: {
                partNumber: { type: Type.INTEGER, description: '1, 2, 3, ...' },
                timeRange: {
                  type: Type.STRING,
                  description: `Exact time range label, e.g. "0–${clipSec} सेकंड", "${clipSec}–${clipSec * 2} सेकंड", "${clipSec * 2}–${clipSec * 3} सेकंड"`,
                },
                spokenScript: {
                  type: Type.STRING,
                  description: `Continuous spoken narration (${maxWords} words strictly so it finishes comfortably inside ${clipSec} seconds without cutting off). ONLY Part 1 starts with "${welcomePhrase}". Middle parts MUST NOT repeat the channel name or any greeting/outro. ONLY the final part ends with "${outroPhrase}".`,
                },
                visualPrompt: {
                  type: Type.STRING,
                  description: `Detailed English AI video generation prompt for this ${clipSec}-second clip using the exact same character appearance, clothing, art style, and lighting from visualStyleLock so all clips join smoothly, ALWAYS ending with "vertical 9:16 aspect ratio framing".`,
                },
              },
              required: ['partNumber', 'timeRange', 'spokenScript', 'visualPrompt'],
            },
          },
          caption: {
            type: Type.STRING,
            description: 'Social media caption with emojis in the requested language (original & copyright-safe).',
          },
          hashtags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '15-20 viral hashtags.',
          },
          thumbnailIdea: {
            type: Type.STRING,
            description: 'Catchy 9:16 vertical thumbnail design concept formatted for Reels/Shorts/Stories. MUST explicitly include: 1) Symbolic visuals and graphics (सिंबॉलिक और आकर्षक ग्राफिक्स), 2) Bold readable text overlay with neon colors (मोटी और पढ़ने योग्य हेडलाइन), 3) Extremely bright, vibrant colors, and 4) At the very bottom, a professional styled footer banner design (जैसे एक खूबसूरत डार्क ट्रांसलूसेंट पिल बैनर या नियॉन बॉर्डर पट्टी जिस पर स्टाइलिश फॉन्ट में लिखा हो: "👍 वीडियो अच्छी लगे तो हमें लाइक करें, कमेंट करें, शेयर करें - crazy dot\'s").',
          },
        },
        required: ['totalDurationLabel', 'visualStyleLock', 'parts', 'caption', 'thumbnailIdea', 'hashtags'],
        propertyOrdering: ['totalDurationLabel', 'visualStyleLock', 'parts', 'caption', 'thumbnailIdea', 'hashtags'],
      },
      systemInstruction: `You are an expert viral video scriptwriter & AI video director for "crazy dot's Content Studio by Pankaj Lohar (X Digital Solution)".
The user will generate each ${clipSec}-second clip one-by-one in an AI video tool and then JOIN all clips in sequence (Part 1 + Part 2 + Part 3 + ...) into ONE single long continuous 9:16 video!

1. SEAMLESS JOINED CONTINUITY RULE (CRITICAL):
- Treat the entire \`parts\` array as ONE SINGLE continuous monologue/story sliced into ${clipSec}-second chunks at natural sentence pauses.
- Part 2 MUST continue directly from where Part 1 ended! Part 3 continues from Part 2, and so on.
- NEVER restart the topic or repeat greetings in Part 2, Part 3, etc.

2. SINGLE INTRO & SINGLE OUTRO RULE (STRICT — DO NOT VIOLATE):
- PART 1 ONLY: Begin \`spokenScript\` with "${welcomePhrase}" and immediately flow into the opening hook/story.
- MIDDLE PARTS (Part 2, Part 3, ..., Part N-1): STRICTLY FORBIDDEN to mention "crazy dot's", "क्रेजी डॉट'्स", "स्वागत है", "Welcome", or "लाइक, कमेंट, शेयर". Pure story/content continuation ONLY!
- FINAL PART ONLY: Continue and conclude the story/message cleanly, and end ONLY this final part with "${outroPhrase}" (do NOT re-introduce the channel name here).
- (If single-8s 1-clip mode: include both welcome at start and short CTA at end within 12-16 words.)

3. STRICT ${clipSec}-SECOND PACING (NO CUT-OFF AUDIO):
- Each clip MUST have ONLY ${maxWords} spoken words total so an AI voiceover finishes the sentence comfortably within ${clipSec} seconds before the next clip starts. NEVER write 25-35 words in one clip.
${
  isSingle8s
    ? '- Generate exactly 1 clip (0–8 सेकंड).'
    : `- Automatically choose between 3 to 8 parts (30s to 80s total) based on how much content the complete story/explanation genuinely needs.`
}

4. VISUAL CONSISTENCY FOR JOINED CLIPS (9:16 VERTICAL RATIO):
- First define \`visualStyleLock\` (exact art style, character appearance/clothes, environment, lighting, color tone).
- In EVERY part's English \`visualPrompt\`, keep that exact same character, outfit, and visual style so when clips 1, 2, 3, 4... are stitched together, it looks like one cohesive video.
- EVERY \`visualPrompt\` MUST end with \`vertical 9:16 aspect ratio framing\`.

5. CRITICAL ANTI-COPYRIGHT & PARAPHRASING RULE:
- If an image with text is uploaded, NEVER copy, transcribe, or repeat the text word-for-word. Always understand the core message and creatively rephrase/paraphrase it into a completely fresh, original script with 0% copyright risk.

6. THUMBNAIL DESIGN & FOOTER BRANDING (9:16):
- The 9:16 vertical thumbnail concept MUST include symbolic graphics, bold readable neon headline, ultra-bright high-CTR colors, and at the very bottom: "👍 वीडियो अच्छी लगे तो हमें लाइक करें, कमेंट करें, शेयर करें - crazy dot's".`,
    };

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let response: any = null;
    let lastError: any = null;

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
      Promise.race([
        promise,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`AI request timed out after ${ms / 1000}s`)), ms)
        ),
      ]);

    for (let i = 0; i < modelsToTry.length; i++) {
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: modelsToTry[i],
            contents: [{ role: 'user', parts }],
            config: generateConfig,
          }),
          25000
        );
        break;
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err || '');
        const status = err?.status || err?.code;
        const isTransient =
          status === 503 ||
          status === 429 ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('overloaded') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('timed out');
        console.warn(`Attempt ${i + 1} (${modelsToTry[i]}) failed:`, msg);
        if (!isTransient || i === modelsToTry.length - 1) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 500 * (i + 1)));
      }
    }

    if (!response) {
      throw lastError || new Error('Failed to generate content');
    }

    const rawText = (response.text || '{}').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsedData = JSON.parse(rawText);
    const rawParts = Array.isArray(parsedData.parts) ? parsedData.parts : [];
    const totalPartsCount = rawParts.length;

    const normalizedParts = rawParts.map((p: any, idx: number) => {
      const num = idx + 1;
      const timeRange = `${idx * clipSec}–${(idx + 1) * clipSec} सेकंड`;
      let spoken = String(p.spokenScript || '').trim();

      // Server-side safeguard: never repeat welcome/crazy dot's in Part 2..N
      if (idx > 0) {
        spoken = spoken
          .replace(/^(क्रेजी\s*डॉट['’]?्स\s*(में\s*(आपका\s*)?स्वागत\s*है[!।.,\s]*)+)/i, '')
          .replace(/^(welcome\s+to\s+crazy\s+dot['’]?s[!.,\s]*)/i, '')
          .replace(/क्रेजी\s*डॉट['’]?्स\s*में\s*(आपका\s*)?स्वागत\s*है[!।.,\s]*/gi, '')
          .replace(/welcome\s+to\s+crazy\s+dot['’]?s[!.,\s]*/gi, '')
          .trim();
      } else if (
        !spoken.includes('क्रेजी डॉट') &&
        !spoken.toLowerCase().includes('crazy dot')
      ) {
        spoken = `${welcomePhrase} ${spoken}`.trim();
      }

      // Server-side safeguard: never repeat like/comment/share CTA in non-final parts
      if (idx < totalPartsCount - 1) {
        spoken = spoken
          .replace(/वीडियो\s*अच्छी\s*लगे\s*तो\s*(हमें\s*)?लाइक\s*करें[,।\s]*कमेंट\s*करें\s*(और\s*)?शेयर\s*करें[!।.,\s]*/gi, '')
          .replace(/if\s+you\s+liked\s+this\s+video[,\s]*(please\s*)?like[,\s]*comment[,\s]*(and\s*)?share[!.,\s]*/gi, '')
          .trim();
      } else if (
        !spoken.includes('लाइक') &&
        !spoken.toLowerCase().includes('like, comment')
      ) {
        spoken = `${spoken} ${outroPhrase}`.trim();
      }

      let visualPrompt = String(p.visualPrompt || '').trim();
      if (visualPrompt && !/9:16/.test(visualPrompt)) {
        visualPrompt += ', vertical 9:16 aspect ratio framing';
      }

      return {
        partNumber: num,
        timeRange,
        spokenScript: spoken,
        visualPrompt,
      };
    });

    const composedScript = normalizedParts.length
      ? normalizedParts
          .map(
            (p: any) =>
              `पार्ट ${p.partNumber} (${p.timeRange}) – कॉपी करके डालें\n• बोलने की स्क्रिप्ट: "${p.spokenScript}"\n• विज़ुअल प्रॉम्प्ट: ${p.visualPrompt}`
          )
          .join('\n\n')
      : String(parsedData.script || '');

    res.json({
      ...parsedData,
      totalDurationLabel: `कुल ${normalizedParts.length * clipSec} सेकंड (${normalizedParts.length} पार्ट्स × ${clipSec} सेकंड)`,
      parts: normalizedParts,
      script: composedScript,
    });
  } catch (err: any) {
    console.error('Gemini Generation Error:', err);
    const statusCode = err?.status === 503 || String(err?.message || '').includes('503') ? 503 : 500;
    res.status(statusCode).json({ error: err.message || 'Failed to generate content' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (isProd) {
    const path = await import('path');
    const { fileURLToPath } = await import('url');
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    app.listen(port, '0.0.0.0', () => {
      console.log(`Production server running on port ${port}`);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.listen(port, '0.0.0.0', () => {
      console.log(`Development server running at http://localhost:${port}`);
    });
  }
}

startServer();
