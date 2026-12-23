import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_BASE64_LENGTH = 12 * 1024 * 1024; // ~9 MB raw image

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function validateImagePayload(
  imageBase64: unknown,
  mimeType: unknown
): { base64: string; mimeType: string } | { error: string } {
  if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
    return { error: 'A valid base64-encoded image is required.' };
  }
  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return { error: 'Image payload is too large. Please use an image under 8 MB.' };
  }
  const normalizedMime =
    typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())
      ? mimeType.toLowerCase()
      : 'image/jpeg';

  // Strip optional data URL prefix if client sent one
  const stripped = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(stripped)) {
    return { error: 'Image payload contains invalid base64 characters.' };
  }
  return { base64: stripped, mimeType: normalizedMime };
}

function safeJsonParse<T>(raw: string | undefined, fallbackLabel: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(`${fallbackLabel} returned an empty response.`);
  }
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(trimmed) as T;
}

function isSafeExternalUrl(rawUrl: string): { safe: true; url: URL } | { safe: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { safe: false, reason: 'Please enter a valid http or https URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { safe: false, reason: 'Only http:// and https:// URLs are supported.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname === '169.254.169.254' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    /^127\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  ) {
    return { safe: false, reason: 'Internal or private network addresses are not permitted.' };
  }
  return { safe: true, url: parsed };
}

function handleApiError(res: Response, error: unknown, stageName: string): void {
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  console.error(`[${stageName}]`, message);
  const status = message.includes('GEMINI_API_KEY')
    ? 500
    : /RESOURCE_EXHAUSTED|429/i.test(message)
      ? 429
      : /PERMISSION_DENIED|API_KEY_INVALID|403/i.test(message)
        ? 403
        : 502;
  res.status(status).json({
    error: `${stageName} failed: ${message}`,
  });
}

function extractCitations(
  steps: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }> = []
): Array<{ url: string; title: string; domain: string }> {
  const byUrl = new Map<string, { url: string; title: string; domain: string }>();
  for (const step of steps) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const check = isSafeExternalUrl(ann.url);
              if (check.safe && !byUrl.has(check.url.toString())) {
                byUrl.set(check.url.toString(), {
                  url: check.url.toString(),
                  title: ann.title?.trim() || check.url.hostname.replace(/^www\./, ''),
                  domain: check.url.hostname.replace(/^www\./, ''),
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values());
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Stage 02: Computer Vision & Visual Content Forensics
app.post('/api/pipeline/stage-vision', async (req: Request, res: Response) => {
  const start = Date.now();
  try {
    const { imageBase64, mimeType, caption } = req.body ?? {};
    const img = validateImagePayload(imageBase64, mimeType);
    if ('error' in img) {
      res.status(400).json({ error: img.error });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are a senior digital forensics and computer vision analyst at an investigative fact-checking desk. Inspect ONLY what is objectively visible in the image without blindly trusting the user caption. Look closely for landmarks, architecture, transit livery, signage/OCR, shadows, reflections, weather, season, physical plausibility, composite seams, warped textures, duplicate patterns, or AI/synthetic generation indicators. Be calibrated and concise.',
      input: [
        {
          type: 'image',
          mime_type: img.mimeType,
          data: img.base64,
        },
        {
          type: 'text',
          text: `Perform a thorough visual content and forensic authenticity inspection of this image. For context only (do not assume it is true), the associated caption is: "${typeof caption === 'string' ? caption.slice(0, 1000) : ''}". Return structured JSON matching the schema.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sceneSummary: { type: 'string' },
            estimatedSetting: { type: 'string' },
            estimatedLocationCues: { type: 'array', items: { type: 'string' } },
            estimatedTimeCues: { type: 'string' },
            weatherAndLighting: { type: 'string' },
            detectedObjects: { type: 'array', items: { type: 'string' } },
            ocrText: { type: 'array', items: { type: 'string' } },
            peopleOrEntities: { type: 'array', items: { type: 'string' } },
            authenticityAssessment: {
              type: 'string',
              enum: [
                'LIKELY_AUTHENTIC',
                'SUSPICIOUS_EDITING',
                'LIKELY_COMPOSITE_OR_SYNTHETIC',
                'UNCLEAR',
              ],
            },
            manipulationSignals: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  signal: { type: 'string' },
                  severity: { type: 'string', enum: ['low', 'medium', 'high'] },
                  observation: { type: 'string' },
                },
                required: ['signal', 'severity', 'observation'],
              },
            },
          },
          required: [
            'sceneSummary',
            'estimatedSetting',
            'estimatedLocationCues',
            'estimatedTimeCues',
            'weatherAndLighting',
            'detectedObjects',
            'ocrText',
            'peopleOrEntities',
            'authenticityAssessment',
            'manipulationSignals',
          ],
        },
      },
    });

    const parsed = safeJsonParse<Record<string, unknown>>(
      interaction.output_text,
      'Vision analysis'
    );
    res.json({
      ...parsed,
      durationMs: Date.now() - start,
    });
  } catch (error) {
    handleApiError(res, error, 'Stage 02 (Vision Analysis)');
  }
});

// Stage 03: NLP Claim Extraction & Decomposition
app.post('/api/pipeline/stage-claims', async (req: Request, res: Response) => {
  const start = Date.now();
  try {
    const { caption, claimedDate, claimedLocation, visionSummary } = req.body ?? {};
    const safeCaption = typeof caption === 'string' ? caption.trim().slice(0, 2000) : '';
    if (!safeCaption) {
      res.status(400).json({ error: 'Caption text is required for claim extraction.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are an NLP claim-decomposition specialist for fact-checking. Break the caption into concise, atomic, independently verifiable claims classified by dimension: TEMPORAL (when), GEOGRAPHICAL (where), CONTEXTUAL (who/why/event/scientific plausibility), or VISUAL (what the photo purportedly shows). Formulate targeted web search queries that help verify or debunk each claim using both the caption and the visual analysis summary.',
      input: [
        {
          type: 'text',
          text: JSON.stringify({
            caption: safeCaption,
            userClaimedDate: typeof claimedDate === 'string' ? claimedDate.slice(0, 120) : '',
            userClaimedLocation:
              typeof claimedLocation === 'string' ? claimedLocation.slice(0, 120) : '',
            visualObservations: visionSummary ?? null,
          }),
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            captionSummary: { type: 'string' },
            extractedClaims: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  text: { type: 'string' },
                  dimension: {
                    type: 'string',
                    enum: ['TEMPORAL', 'GEOGRAPHICAL', 'CONTEXTUAL', 'VISUAL'],
                  },
                  checkability: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] },
                  searchQuery: { type: 'string' },
                  entities: { type: 'array', items: { type: 'string' } },
                },
                required: ['id', 'text', 'dimension', 'checkability', 'searchQuery', 'entities'],
              },
            },
            rhetoricalFlags: { type: 'array', items: { type: 'string' } },
            claimedDate: { type: ['string', 'null'] },
            claimedLocation: { type: ['string', 'null'] },
            missingContextWarnings: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'captionSummary',
            'extractedClaims',
            'rhetoricalFlags',
            'claimedDate',
            'claimedLocation',
            'missingContextWarnings',
          ],
        },
      },
    });

    const parsed = safeJsonParse<Record<string, unknown>>(
      interaction.output_text,
      'Claim extraction'
    );
    res.json({
      ...parsed,
      durationMs: Date.now() - start,
    });
  } catch (error) {
    handleApiError(res, error, 'Stage 03 (Claim Extraction)');
  }
});

// Stage 04: Web-Based Evidence Retrieval via Live Google Search Grounding
app.post('/api/pipeline/stage-evidence', async (req: Request, res: Response) => {
  const start = Date.now();
  try {
    const { caption, claims, visionSummary } = req.body ?? {};
    const safeCaption = typeof caption === 'string' ? caption.trim().slice(0, 1500) : '';
    const claimList = Array.isArray(claims) ? claims.slice(0, 8) : [];

    const searchQueries = claimList
      .map((c: { searchQuery?: string; text?: string }) =>
        typeof c?.searchQuery === 'string' && c.searchQuery.trim()
          ? c.searchQuery.trim()
          : typeof c?.text === 'string'
            ? c.text.trim()
            : ''
      )
      .filter(Boolean)
      .slice(0, 6);

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      tools: [{ type: 'google_search' }],
      system_instruction:
        'You are a fact-checking research investigator using live Google Search to verify image-caption claims. Report ONLY real facts supported by search results. Distinguish carefully between what is confirmed, what is contradicted (e.g., wrong landmark/city, scientifically impossible event, older event recycled), and what has insufficient public evidence. Format your answer using these exact Markdown section headings so our system can present it cleanly:\n## Synthesis\n## Corroborating Points\n- ...\n## Contradicting Points\n- ...',
      input: [
        {
          type: 'text',
          text: [
            `Caption to fact-check: "${safeCaption}"`,
            visionSummary ? `Visual observations from image: ${JSON.stringify(visionSummary).slice(0, 1800)}` : '',
            claimList.length > 0
              ? `Atomic claims to cross-reference:\n${claimList.map((c: { id?: string; text?: string; dimension?: string }, i: number) => `${i + 1}. [${c.dimension ?? 'CLAIM'}] ${c.text ?? ''}`).join('\n')}`
              : '',
            searchQueries.length > 0
              ? `Suggested search angles:\n${searchQueries.map((q) => `- ${q}`).join('\n')}`
              : '',
            'Search the web to verify the dates, locations, landmarks, scientific/physical plausibility, and event history.',
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ],
    });

    const text = interaction.output_text?.trim() ?? '';
    const sources = extractCitations(
      (interaction.steps as Array<{
        type?: string;
        content?: Array<{
          type?: string;
          annotations?: Array<{ type?: string; url?: string; title?: string }>;
        }>;
      }>) ?? []
    );

    const parseBullets = (sectionTitle: string): string[] => {
      const regex = new RegExp(`##\\s*${sectionTitle}\\s*\\n([\\s\\S]*?)(?=\\n##\\s|$)`, 'i');
      const match = text.match(regex);
      if (!match) return [];
      return match[1]
        .split('\n')
        .map((line) => line.replace(/^\s*[-*•]\s*/, '').replace(/^\s*\d+\.\s*/, '').trim())
        .filter((line) => line.length > 0 && !/^none\b/i.test(line));
    };

    const synthesisMatch = text.match(/##\s*Synthesis\s*\n([\s\S]*?)(?=\n##\s|$)/i);
    const synthesis = synthesisMatch
      ? synthesisMatch[1].trim()
      : text.replace(/##\s*(Corroborating|Contradicting)[\s\S]*$/i, '').trim() ||
        'No external corroborating or contradicting web records were returned.';

    res.json({
      synthesis,
      searchQueriesUsed: searchQueries.length > 0 ? searchQueries : [safeCaption.slice(0, 100)],
      sources,
      corroboratingPoints: parseBullets('Corroborating Points'),
      contradictingPoints: parseBullets('Contradicting Points'),
      durationMs: Date.now() - start,
    });
  } catch (error) {
    handleApiError(res, error, 'Stage 04 (Web Evidence Retrieval)');
  }
});

// Stage 05: Multi-Signal Discrepancy Synthesis & Explainable Verdict
app.post('/api/pipeline/stage-verdict', async (req: Request, res: Response) => {
  const start = Date.now();
  try {
    const { caption, exifSummary, vision, claims, evidence } = req.body ?? {};
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are the Chief Fact-Check Editor synthesizing four independent evidence streams: (1) EXIF & ELA image metadata forensics, (2) computer vision scene & manipulation analysis, (3) NLP atomic claim decomposition, and (4) live web search evidence. Choose the single most defensible verdict:\n- TRUE: Core factual claims align cleanly with visual evidence, forensics, and credible external sources.\n- MISLEADING: Real or partially accurate imagery/facts paired with distorted framing, wrong date/location, or omitted crucial context.\n- FALSE: Clearly contradicted by visual evidence (e.g., wrong landmark/city, obvious composite/manipulation) or authoritative web evidence.\n- INSUFFICIENT_EVIDENCE: Image and public sources cannot confirm or refute the specific factual claim (e.g., generic room photo alleging a secret vote).\nCalibrate confidence honestly (0 to 100). Provide transparent reasoning across Temporal, Geographical, Contextual, and Visual Integrity dimensions.',
      input: [
        {
          type: 'text',
          text: JSON.stringify({
            caption: typeof caption === 'string' ? caption.slice(0, 2000) : '',
            exifAndEla: exifSummary ?? null,
            visionReport: vision ?? null,
            claimsReport: claims ?? null,
            evidenceReport: evidence ?? null,
          }),
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: {
              type: 'string',
              enum: ['TRUE', 'MISLEADING', 'FALSE', 'INSUFFICIENT_EVIDENCE'],
            },
            confidence: { type: 'integer', minimum: 0, maximum: 100 },
            headline: { type: 'string' },
            executiveSummary: { type: 'string' },
            discrepancies: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  dimension: {
                    type: 'string',
                    enum: ['Temporal', 'Geographical', 'Contextual', 'Visual Integrity'],
                  },
                  status: {
                    type: 'string',
                    enum: ['CONSISTENT', 'PARTIAL', 'CONTRADICTED', 'UNVERIFIED'],
                  },
                  finding: { type: 'string' },
                },
                required: ['dimension', 'status', 'finding'],
              },
            },
            claimVerdicts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  claimId: { type: 'string' },
                  claimText: { type: 'string' },
                  dimension: {
                    type: 'string',
                    enum: ['TEMPORAL', 'GEOGRAPHICAL', 'CONTEXTUAL', 'VISUAL'],
                  },
                  status: {
                    type: 'string',
                    enum: ['SUPPORTED', 'CONTRADICTED', 'PARTIAL', 'UNVERIFIED'],
                  },
                  rationale: { type: 'string' },
                },
                required: ['claimId', 'claimText', 'dimension', 'status', 'rationale'],
              },
            },
            keyEvidenceBullets: { type: 'array', items: { type: 'string' } },
            limitations: { type: 'array', items: { type: 'string' } },
            recommendedAction: { type: 'string' },
          },
          required: [
            'verdict',
            'confidence',
            'headline',
            'executiveSummary',
            'discrepancies',
            'claimVerdicts',
            'keyEvidenceBullets',
            'limitations',
            'recommendedAction',
          ],
        },
      },
    });

    const parsed = safeJsonParse<Record<string, unknown>>(
      interaction.output_text,
      'Verdict synthesis'
    );
    res.json({
      ...parsed,
      durationMs: Date.now() - start,
    });
  } catch (error) {
    handleApiError(res, error, 'Stage 05 (Verdict Synthesis)');
  }
});

// Optional deep URL check via Gemini URL Context tool
app.post('/api/pipeline/inspect-url', async (req: Request, res: Response) => {
  const start = Date.now();
  try {
    const { url, caption } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      res.status(400).json({ error: 'Please provide a URL to inspect.' });
      return;
    }
    const urlCheck = isSafeExternalUrl(url);
    if (!urlCheck.safe) {
      res.status(400).json({ error: urlCheck.reason });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      tools: [{ type: 'url_context' }],
      system_instruction:
        'You are a fact-checking researcher inspecting a specific reference URL. Summarize in 3–5 concise sentences whether this page supports, contradicts, or provides no relevant information regarding the claim caption. Do not invent facts absent from the page.',
      input: [
        {
          type: 'text',
          text: `Reference URL: ${urlCheck.url.toString()}\nClaim caption: "${typeof caption === 'string' ? caption.slice(0, 1000) : ''}"\nEvaluate how this source bears on the claim.`,
        },
      ],
    });

    res.json({
      url: urlCheck.url.toString(),
      domain: urlCheck.url.hostname.replace(/^www\./, ''),
      analysis:
        interaction.output_text?.trim() || 'Could not extract readable text from the specified URL.',
      durationMs: Date.now() - start,
    });
  } catch (error) {
    handleApiError(res, error, 'Source URL Inspection');
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Proofline server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Proofline server:', err);
  process.exit(1);
});
