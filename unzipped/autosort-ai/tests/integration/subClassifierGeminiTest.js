#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const CATEGORIES = [
  'Buitenkant Auto',
  'Binnenkant Auto',
  'Motorruimte',
  'Kofferbak',
  'Velgen/Details',
  'Documenten',
];

const SUPPORTED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

const SYSTEM_PROMPT = [
  'Je bent de eerste fase van AutoSort AI: de Sub-classifier.',
  `Classificeer elke afbeelding in exact één harde categorie uit deze lijst: ${CATEGORIES.join(' | ')}.`,
  'Geef geen uitleg, geen markdown en geen extra tekst terug.',
  'Retourneer uitsluitend strikte JSON met precies deze vorm:',
  '{"category":"<exacte categorie uit de lijst>","confidence_pct":<geheel getal 0-100>}',
  'De waarde van "category" moet exact overeenkomen met één van de toegestane termen.',
].join(' ');

function usage() {
  console.error('Gebruik: GEMINI_API_KEY=... npm run test:subclassifier -- <map-met-testafbeeldingen>');
  console.error('Voorbeeld: GEMINI_API_KEY=... npm run test:subclassifier -- ./tests/fixtures/sub-classifier');
}

function normaliseFileCategory(filename) {
  const lower = filename.toLowerCase();

  if (lower.includes('buitenkant')) return 'Buitenkant Auto';
  if (lower.includes('binnenkant') || lower.includes('interieur')) return 'Binnenkant Auto';
  if (lower.includes('motorruimte')) return 'Motorruimte';
  if (lower.includes('kofferbak')) return 'Kofferbak';
  if (lower.includes('velgen') || lower.includes('details')) return 'Velgen/Details';
  if (lower.includes('documenten') || lower.includes('document')) return 'Documenten';

  throw new Error(`Kan geen ground truth categorie afleiden uit bestandsnaam: ${filename}`);
}

function mimeTypeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      throw new Error(`Niet-ondersteund bestandstype: ${ext}`);
  }
}

function stripCodeFences(text) {
  return text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseGeminiJson(text, filename) {
  const cleaned = stripCodeFences(text);
  let parsed;

  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    throw new Error(`Ongeldige JSON van Gemini voor ${filename}: ${cleaned}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Lege of ongeldige JSON-structuur voor ${filename}`);
  }

  const category = typeof parsed.category === 'string' ? parsed.category.trim() : '';
  const confidencePct = Number(parsed.confidence_pct);

  if (!CATEGORIES.includes(category)) {
    throw new Error(`Gemini gaf ongeldige categorie terug voor ${filename}: ${category}`);
  }

  if (!Number.isFinite(confidencePct) || confidencePct < 0 || confidencePct > 100) {
    throw new Error(`Gemini gaf ongeldige confidence_pct terug voor ${filename}: ${parsed.confidence_pct}`);
  }

  return {
    category,
    confidence_pct: Math.round(confidencePct),
  };
}

async function classifyImage(filePath, apiKey) {
  const imageBase64 = fs.readFileSync(filePath).toString('base64');
  const mimeType = mimeTypeForFile(filePath);
  const filename = path.basename(filePath);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [{
          parts: [
            {
              text: [
                'Classificeer deze afbeelding voor de AutoSort AI sub-classifier.',
                'Gebruik alleen de harde categorieën uit de system prompt.',
                'Retourneer alleen de verplichte JSON.',
                `Bestandsnaam ter referentie: ${filename}`,
              ].join(' '),
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 64,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini request mislukt voor ${filename}: ${response.status} ${errorText}`);
  }

  const payload = await response.json();
  const modelText = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

  if (!modelText) {
    throw new Error(`Geen tekst ontvangen van Gemini voor ${filename}`);
  }

  return parseGeminiJson(modelText, filename);
}

function buildConfusionMatrix(results) {
  const matrix = {};

  for (const expected of CATEGORIES) {
    matrix[expected] = {};
    for (const predicted of CATEGORIES) {
      matrix[expected][predicted] = 0;
    }
  }

  for (const result of results) {
    matrix[result.expected][result.predicted] += 1;
  }

  return matrix;
}

function printConfusionMatrix(matrix) {
  console.log('\nConfusion Matrix');
  console.log(`Expected \\ Predicted\t${CATEGORIES.join('\t')}`);

  for (const expected of CATEGORIES) {
    const counts = CATEGORIES.map((predicted) => String(matrix[expected][predicted]));
    console.log(`${expected}\t${counts.join('\t')}`);
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  const inputDir = process.argv[2];

  if (!apiKey || !inputDir) {
    usage();
    process.exit(1);
  }

  const absoluteDir = path.resolve(process.cwd(), inputDir);
  if (!fs.existsSync(absoluteDir)) {
    throw new Error(`Map bestaat niet: ${absoluteDir}`);
  }

  const files = fs.readdirSync(absoluteDir)
    .filter((entry) => SUPPORTED_EXTENSIONS.has(path.extname(entry).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  if (files.length !== 20) {
    throw new Error(`Verwacht precies 20 test-afbeeldingen, gevonden: ${files.length}`);
  }

  const results = [];

  console.log(`Sub-classifier test gestart voor ${files.length} afbeeldingen in ${absoluteDir}`);
  console.log(`Model: ${MODEL}`);

  for (const filename of files) {
    const filePath = path.join(absoluteDir, filename);
    const expected = normaliseFileCategory(filename);
    const prediction = await classifyImage(filePath, apiKey);
    const isCorrect = prediction.category === expected;

    results.push({
      filename,
      expected,
      predicted: prediction.category,
      confidence_pct: prediction.confidence_pct,
      correct: isCorrect,
    });

    console.log(
      `${isCorrect ? 'OK ' : 'ERR'} ${filename} | expected=${expected} | predicted=${prediction.category} | confidence=${prediction.confidence_pct}%`
    );
  }

  const confusionMatrix = buildConfusionMatrix(results);
  const correct = results.filter((result) => result.correct).length;
  const wrong = results.length - correct;
  const avgConfidence = Math.round(
    results.reduce((sum, result) => sum + result.confidence_pct, 0) / results.length
  );
  const outsideAsInside = confusionMatrix['Buitenkant Auto']['Binnenkant Auto'];

  printConfusionMatrix(confusionMatrix);

  console.log('\nSamenvatting');
  console.log(`Juist: ${correct}/${results.length}`);
  console.log(`Fout: ${wrong}/${results.length}`);
  console.log(`Gemiddelde confidence: ${avgConfidence}%`);
  console.log(`Buitenkant Auto -> Binnenkant Auto fouten: ${outsideAsInside}`);

  if (wrong > 0) {
    console.log('\nFouten');
    for (const result of results.filter((entry) => !entry.correct)) {
      console.log(
        `- ${result.filename}: expected=${result.expected}, predicted=${result.predicted}, confidence=${result.confidence_pct}%`
      );
    }
  }

  process.exit(wrong > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error('\nSub-classifier test mislukt.');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
