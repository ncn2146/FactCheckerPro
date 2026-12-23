import type { SampleCase, StageKey } from '../types/verification';

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'sample-eclipse-composite',
    label: 'Skyline Eclipse Composite',
    category: 'Visual & Geographic',
    expectedFocus: 'Composite detection & landmark mismatch',
    imagePath: '/src/assets/images/sample_eclipse_skyline_1797994634879.jpg',
    imageName: 'skyline_triple_eclipse.jpg',
    caption:
      'Rare triple solar eclipse photographed completely unedited over downtown Chicago lakefront last night.',
    claimedDate: '2026-12-21',
    claimedLocation: 'Chicago, Illinois, USA',
    note: 'Tests manipulation detection, astronomical impossibility, and skyline landmark identification (CN Tower vs. Chicago).',
  },
  {
    id: 'sample-coastal-storm',
    label: 'Coastal Storm Seawall',
    category: 'Temporal & Geographic',
    expectedFocus: 'Out-of-context weather imagery',
    imagePath: '/src/assets/images/sample_coastal_storm_1797994635623.jpg',
    imageName: 'atlantic_storm_seawall.jpg',
    caption:
      'Category 5 hurricane strikes Lisbon waterfront today, tearing down the main commercial pier and forcing full evacuation.',
    claimedDate: '2026-12-22',
    claimedLocation: 'Lisbon, Portugal',
    note: 'Tests geographical/contextual verification against real storm reporting and visual inspection of structural damage.',
  },
  {
    id: 'sample-urban-transit',
    label: 'Historic Bridge Electric Tram',
    category: 'Contextual Alignment',
    expectedFocus: 'Corroborating infrastructure check',
    imagePath: '/src/assets/images/sample_urban_transit_1797994634601.jpg',
    imageName: 'european_stone_bridge_tram.jpg',
    caption:
      'Modern electric tram crosses an arched historic stone bridge on a sunlit morning alongside cyclists and pedestrians.',
    claimedDate: '',
    claimedLocation: 'Europe',
    note: 'Tests accurate caption-to-image alignment and grounded European tramway evidence retrieval.',
  },
  {
    id: 'sample-press-briefing',
    label: 'Empty Briefing Room',
    category: 'Insufficient Evidence',
    expectedFocus: 'Unverifiable secret-vote allegation',
    imagePath: '/src/assets/images/sample_press_briefing_1797994634489.jpg',
    imageName: 'municipal_press_room.jpg',
    caption:
      'Leaked photograph confirms the city council secretly voted to cancel the regional housing grant this morning.',
    claimedDate: '2026-12-22',
    claimedLocation: 'Unspecified Municipality',
    note: 'Tests restraint when neither the visual frame nor public sources can prove the alleged hidden event.',
  },
];

export interface CurriculumModule {
  number: string;
  stageKey: StageKey;
  title: string;
  shortTitle: string;
  subtitle: string;
  objective: string;
  inputs: string[];
  outputs: string[];
  methodology: string[];
  failureModes: string[];
}

export const CURRICULUM_MODULES: CurriculumModule[] = [
  {
    number: '01',
    stageKey: 'exif',
    title: 'Input Ingestion & EXIF / ELA Forensics',
    shortTitle: 'EXIF & ELA',
    subtitle: 'Client-side binary metadata parsing, cryptographic fingerprinting, and JPEG compression error mapping.',
    objective:
      'Extract camera provenance, editing software signatures, capture timestamps, and GPS tags before interpreting visual semantics, while computing an Error Level Analysis (ELA) map to highlight potential re-saved regions.',
    inputs: ['Raw image bytes (JPEG, PNG, WebP)', 'Optional claimed date & location'],
    outputs: ['Parsed EXIF / GPS / TIFF dictionary', 'SHA-256 content hash', 'Forensic flag array', 'ELA pixel difference heatmap & stats'],
    methodology: [
      'Parse binary APP1/EXIF, TIFF, XMP, and GPS headers locally in the browser using exifr.',
      'Re-encode the image at JPEG quality 75% and compute scaled per-pixel RGB absolute error to surface uneven compression zones.',
      'Cross-check DateTimeOriginal against ModifyDate and any user-provided claimed event date.',
      'Scan Software and CreatorTool tags for known editing suites or generative image pipelines.',
    ],
    failureModes: [
      'Social media networks routinely strip EXIF headers on upload, so missing metadata is inconclusive on its own.',
      'High-contrast edges naturally show elevated ELA brightness even in authentic, unedited photographs.',
      'EXIF fields can be forged or overwritten with standard metadata tools.',
    ],
  },
  {
    number: '02',
    stageKey: 'vision',
    title: 'Computer Vision & Visual Content Analysis',
    shortTitle: 'Vision',
    subtitle: 'Multimodal inspection of scene geometry, landmarks, signage OCR, lighting, and manipulation tells.',
    objective:
      'Describe what the image objectively shows independently of the caption, capturing geographical clues, visible text, weather/lighting cues, and structural or optical artifacts indicating editing or synthesis.',
    inputs: ['Base64-encoded image', 'Caption text (marked untrusted context)'],
    outputs: ['Scene summary & setting', 'Location & time cues', 'OCR text & detected entities', 'Authenticity assessment & manipulation signals'],
    methodology: [
      'Evaluate architecture, transit livery, vegetation, skylines, and road infrastructure to infer plausible regions.',
      'Audit shadow direction, reflection consistency, atmospheric perspective, and celestial scale for physical impossibility.',
      'Read embedded signage, license plates, banners, and watermarks to anchor visual evidence.',
      'Produce structured JSON signals separated by severity (low, medium, high) so downstream synthesis can weigh visual risk.',
    ],
    failureModes: [
      'Low-resolution or heavily cropped images may omit decisive landmarks or signage.',
      'Hyper-realistic composites and subtle color grading may evade single-pass visual inspection.',
      'Confirmation bias can occur if a model defers to leading language in the accompanying caption.',
    ],
  },
  {
    number: '03',
    stageKey: 'claims',
    title: 'NLP Claim Extraction & Decomposition',
    shortTitle: 'Claims',
    subtitle: 'Break compound captions into atomic, checkable claims classified across four verification dimensions.',
    objective:
      'Separate sensational framing or opinion from discrete factual assertions spanning Temporal, Geographical, Contextual, and Visual dimensions, and generate targeted search queries for evidence retrieval.',
    inputs: ['Caption or headline text', 'Optional claimed date / location', 'Vision summary from Stage 02'],
    outputs: ['Atomic claim array (ID, dimension, checkability)', 'Targeted web search queries', 'Rhetorical & missing-context flags'],
    methodology: [
      'Decompose multi-clause captions into one checkable proposition per claim so mixed true/false captions earn nuanced verdicts.',
      'Label every claim by verification dimension: TEMPORAL, GEOGRAPHICAL, CONTEXTUAL, or VISUAL.',
      'Score checkability based on specificity (named locations, dates, events vs. vague unattributable assertions).',
      'Flag emotionally loaded wording such as "leaked", "secretly", "unedited", or "historic" that warrants heightened scrutiny.',
    ],
    failureModes: [
      'Sarcasm or satirical captions can be misclassified as literal factual assertions.',
      'Unnamed subjects ("city council", "officials") reduce search precision and yield low checkability.',
    ],
  },
  {
    number: '04',
    stageKey: 'evidence',
    title: 'Web-Based Evidence Retrieval & Grounding',
    shortTitle: 'Evidence',
    subtitle: 'Live web search grounding with extracted clickable citations and corroboration mapping.',
    objective:
      'Cross-reference extracted claims and visual landmark cues against live public reporting, official agencies, and scientific references—preserving verifiable source URLs rather than relying on ungrounded recall.',
    inputs: ['Caption text', 'Atomic claims & generated search queries', 'Visual observations from Stage 02'],
    outputs: ['Evidence synthesis narrative', 'Corroborating & contradicting point lists', 'Verified clickable source citations'],
    methodology: [
      'Run live Google Search grounding through the server-side Gemini Interactions API toolset.',
      'Extract explicit url_citation annotations directly from model output blocks so links trace back to real retrieved pages.',
      'Separate findings into corroborating points and contradicting points for transparent editorial weighing.',
      'Support follow-up manual inspection of any reference URL via the URL Context inspector.',
    ],
    failureModes: [
      'Breaking news events may lack authoritative reporting during the first minutes or hours.',
      'Search coverage varies across regions and non-English languages.',
      'Paywalled primary records may require direct editorial access to fully verify.',
    ],
  },
  {
    number: '05',
    stageKey: 'verdict',
    title: 'Discrepancy Matrix & Explainable Verdict',
    shortTitle: 'Verdict',
    subtitle: 'Synthesize all four signals into a calibrated verdict with claim-level reasoning and confidence.',
    objective:
      'Combine metadata forensics, computer vision observations, atomic claims, and live web evidence into one of four transparent verdicts—TRUE, MISLEADING, FALSE, or INSUFFICIENT_EVIDENCE—with documented limitations.',
    inputs: ['EXIF & ELA report', 'Vision analysis', 'Claims report', 'Grounded web evidence'],
    outputs: ['Verdict & calibrated confidence (0–100%)', '4-dimension Discrepancy Matrix', 'Claim-by-claim verdict table', 'Limitations & recommended editorial action'],
    methodology: [
      'Evaluate consistency across four independent axes: Temporal, Geographical, Contextual, and Visual Integrity.',
      'Assign FALSE when credible evidence or unmistakable physical/landmark contradiction refutes the central claim.',
      'Assign MISLEADING when genuine imagery or partial facts are distorted by recycled dates, wrong locations, or omitted context.',
      'Default to INSUFFICIENT_EVIDENCE whenever neither the frame nor open sources can substantiate the allegation.',
    ],
    failureModes: [
      'Overconfident percentages can mislead readers if evidence coverage is thin—always pair scores with explicit limitations.',
      'Human editorial judgment remains essential before publishing high-stakes debunking notices.',
    ],
  },
];
