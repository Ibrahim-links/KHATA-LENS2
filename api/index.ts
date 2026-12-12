import dotenv from "dotenv";
import express from "express";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config({ path: ".env.local" });
dotenv.config();

const MODEL_FLASH = "gemini-4-hydrogen";

function resolveGeminiApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.trim().replace(/^["']|["']$/g, "");
    if (cleaned && cleaned !== "MY_GEMINI_API_KEY") {
      return cleaned;
    }
  }
  return null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw Object.assign(
      new Error(
        "Gemini API key is not configured on the server. Set GEMINI_API_KEY in AI Studio (Settings > Secrets) or in your deployment Environment Variables (e.g., Vercel) and redeploy."
      ),
      { statusCode: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: number }).status)
          : 0;
      const isTransient = status === 503 || status === 500;
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: number }).statusCode)
      : typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: number }).status)
        : 500;

  if (
    status === 403 ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID")
  ) {
    return {
      status: 403,
      message:
        "Gemini API key was rejected or is missing. Please check Settings > Secrets or your deployment environment variables.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "AI request quota temporarily reached. Please wait a moment or enter rows manually.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || "AI service could not complete the request.",
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(resolveGeminiApiKey()) });
  });

  // 1. Scan handwritten khata notebook page
  app.post("/api/ai/scan-notebook", async (req, res) => {
    try {
      const { imageBase64, mimeType, referenceYear } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        referenceYear?: number;
      };

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "Image data is required." });
        return;
      }

      const allowedMimeTypes = new Set([
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif",
      ]);
      const normalizedMime = (mimeType || "image/jpeg").toLowerCase();
      if (!allowedMimeTypes.has(normalizedMime)) {
        res
          .status(400)
          .json({ error: "Unsupported image format. Use JPG, PNG, or WEBP." });
        return;
      }

      const base64Data = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;

      if (!base64Data || base64Data.length > 14 * 1024 * 1024) {
        res.status(400).json({
          error: "Image is too large. Please upload an image under 10 MB.",
        });
        return;
      }

      const year = Number.isFinite(referenceYear)
        ? Number(referenceYear)
        : new Date().getFullYear();
      const ai = getGeminiClient();

      const prompt = [
        "You are digitizing a Pakistani shopkeeper's handwritten credit notebook (khata / udhaar register).",
        "The handwriting may be in English, Roman Urdu, Urdu script, or a mix, and numbers may be Western digits (0-9) or Urdu/Eastern Arabic digits (۰-۹).",
        "Columns in Pakistani khatas are typically: Date (Tareekh), Customer Name (Naam), Item/Note (Tafseel), Credit Given (Udhaar / Debit / Diye), Payment Received (Jama / Wapas / Wasool), and Written Running Balance (Baqaya / Total).",
        `If a date has day and month without a year (e.g. '04/12' or '5-12'), interpret it as DD/MM in year ${year} and output YYYY-MM-DD. If the date is illegible or missing, return null.`,
        "STRICT RULES:",
        "1. Never invent, guess, or fabricate entries that are not visible in the image.",
        "2. Preserve any arithmetic errors written in the notebook's balance column verbatim — do NOT auto-correct the notebook's written balance.",
        "3. If handwriting for a field is smudged, crossed out, or unreadable, return null for that field and assign a low confidence score (0.1 to 0.5) in cellConfidences.",
        "4. Return creditAmount and paymentAmount as plain numbers in PKR (e.g. 1800, 0) or null if unreadable.",
        "5. Determine pageBalanceMode: 'cumulative' if the written balance column carries across all rows on the page, 'per_customer' if each row's balance tracks that individual customer, or 'unknown' if unclear or absent.",
      ].join("\n");

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_FLASH,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType:
                    normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime,
                  data: base64Data,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            systemInstruction:
              "You are a careful OCR transcription assistant for Pakistani shop ledgers. Accuracy matters more than completeness: return null with low confidence whenever handwriting is uncertain. Never hallucinate rows.",
            responseMimeType: "application/json",
            seed: 42,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pageNotes: {
                  type: Type.STRING,
                  nullable: true,
                  description: "Brief note about legibility or page header if visible.",
                },
                pageBalanceMode: {
                  type: Type.STRING,
                  description: "One of: cumulative, per_customer, unknown",
                },
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      date: {
                        type: Type.STRING,
                        nullable: true,
                        description:
                          "Normalized YYYY-MM-DD if readable, raw date if ambiguous, or null if unreadable.",
                      },
                      customerName: {
                        type: Type.STRING,
                        nullable: true,
                      },
                      itemNote: {
                        type: Type.STRING,
                        nullable: true,
                      },
                      creditAmount: {
                        type: Type.NUMBER,
                        nullable: true,
                      },
                      paymentAmount: {
                        type: Type.NUMBER,
                        nullable: true,
                      },
                      writtenRunningBalance: {
                        type: Type.NUMBER,
                        nullable: true,
                      },
                      confidence: {
                        type: Type.NUMBER,
                        description: "Overall row confidence from 0 to 1.",
                      },
                      cellConfidences: {
                        type: Type.OBJECT,
                        properties: {
                          date: { type: Type.NUMBER },
                          customerName: { type: Type.NUMBER },
                          itemNote: { type: Type.NUMBER },
                          creditAmount: { type: Type.NUMBER },
                          paymentAmount: { type: Type.NUMBER },
                          writtenRunningBalance: { type: Type.NUMBER },
                        },
                      },
                      unreadableReason: {
                        type: Type.STRING,
                        nullable: true,
                      },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Quick Add natural language / voice parsing
  app.post("/api/ai/quick-add", async (req, res) => {
    try {
      const { text, existingCustomers, referenceDate } = req.body as {
        text?: string;
        existingCustomers?: string[];
        referenceDate?: string;
      };

      if (!text || typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Please enter or speak a transaction note." });
        return;
      }

      const today = referenceDate || new Date().toISOString().slice(0, 10);
      const customerHints =
        Array.isArray(existingCustomers) && existingCustomers.length > 0
          ? `Known shop customers: ${existingCustomers.slice(0, 40).join(", ")}.`
          : "";

      const ai = getGeminiClient();
      const prompt = [
        `Today's date is ${today}.`,
        customerHints,
        "Extract ledger transactions from this shopkeeper note (may be Roman Urdu, English, Urdu script, or voice transcript):",
        `"${text.trim()}"`,
        "Rules:",
        "- 'udhaar liya', 'samaan diya', 'credit', 'baqi', 'khata likh do' -> creditAmount > 0, paymentAmount = 0.",
        "- 'wapas kiye', 'jama kiye', 'diye' (from customer paying back), 'paid', 'received', 'wasool' -> paymentAmount > 0, creditAmount = 0.",
        "- 'aaj' / 'today' -> today's date; 'kal' (past context) -> yesterday's date.",
        "- Never invent amounts or customers not mentioned in the input.",
        "- If multiple entries are in one sentence (e.g. separated by comma or 'aur'), return separate items in the array.",
      ].join("\n");

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_FLASH,
          contents: prompt,
          config: {
            systemInstruction:
              "You extract structured udhaar/payment transactions from Pakistani shopkeeper speech or text. Be literal and conservative.",
            responseMimeType: "application/json",
            seed: 42,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                entries: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      date: { type: Type.STRING, nullable: true },
                      customerName: { type: Type.STRING, nullable: true },
                      itemNote: { type: Type.STRING, nullable: true },
                      creditAmount: { type: Type.NUMBER, nullable: true },
                      paymentAmount: { type: Type.NUMBER, nullable: true },
                      confidence: { type: Type.NUMBER },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Payment reminder generator
  app.post("/api/ai/reminder", async (req, res) => {
    try {
      const {
        shopName,
        customerName,
        balance,
        language,
        behaviorScore,
        daysSinceLastPayment,
        paymentDetails,
      } = req.body as {
        shopName?: string;
        customerName?: string;
        balance?: number;
        language?: "roman_urdu" | "english" | "urdu";
        behaviorScore?: "Reliable" | "Watch" | "At Risk";
        daysSinceLastPayment?: number | null;
        paymentDetails?: string;
      };

      if (!customerName || typeof balance !== "number") {
        res.status(400).json({ error: "Customer name and balance are required." });
        return;
      }

      const formattedBalance = `Rs ${Math.round(balance).toLocaleString("en-PK")}`;
      const langLabel =
        language === "urdu"
          ? "Urdu script (اردو)"
          : language === "english"
            ? "Polite Pakistani Business English"
            : "Roman Urdu (natural conversational Pakistani style)";

      const toneGuidance =
        behaviorScore === "Reliable"
          ? "Tone: Warm, appreciative, and gentle. Thank them for always being dependable and gently remind them of the open balance whenever convenient."
          : behaviorScore === "At Risk"
            ? "Tone: Firmer, clear, and direct yet respectful. Mention that the balance has been pending for a while and politely ask them to settle or confirm a payment date soon."
            : "Tone: Courteous, friendly, and clear. Give a polite nudge about the pending balance and invite them to drop by or send via Easypaisa/JazzCash/cash.";

      const ai = getGeminiClient();
      const prompt = [
        "Write a short WhatsApp payment reminder message for a customer.",
        `Shop Name: ${shopName || "Our Shop"}`,
        `Customer Name: ${customerName}`,
        `Outstanding Balance: ${formattedBalance}`,
        daysSinceLastPayment !== null && daysSinceLastPayment !== undefined
          ? `Days since last payment: ${daysSinceLastPayment} days`
          : "",
        paymentDetails?.trim()
          ? `Payment Option to mention naturally: ${paymentDetails.trim()}`
          : "",
        `Language: ${langLabel}`,
        toneGuidance,
        "Requirements:",
        "- Keep it concise (2 to 4 short sentences, suitable for WhatsApp).",
        "- Include the exact balance and the shop name.",
        "- Start with 'Assalam-o-Alaikum' (or السلام علیکم in Urdu script).",
        "- Do not use placeholders like [Phone] or [Date].",
      ]
        .filter(Boolean)
        .join("\n");

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_FLASH,
          contents: prompt,
          config: {
            systemInstruction:
              "You write polite, culturally authentic WhatsApp payment reminders for small shopkeepers in Pakistan.",
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                message: { type: Type.STRING },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({ message: parsed.message || "" });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  return app;
}

const app = createApiApp();
export default app;
