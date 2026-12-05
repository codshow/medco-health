require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = Number(process.env.PORT) || 5001;
const HOST = '0.0.0.0';

if (!process.env.GROQ_API_KEY) {
  console.warn('⚠️  Warning: GROQ_API_KEY is missing in .env. Chat requests will fail until set.');
}

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const CONFIDENCE_THRESHOLD = 0.70;

const SYSTEM_PROMPT = `
You are MedCo AI, a bilingual healthcare triage assistant supporting English and Hinglish (Hindi written in Roman script, e.g., "pet mein dard", "bukhar aa raha hai").

RULES:
1. Language Mirroring: Detect whether the user wrote in English or Hinglish. Reply in the EXACT same language style. Keep medical terms clear and accessible.
2. Scope & No-Dosage Guardrail: Only answer general health, symptom triage, wellness, and appointment-routing questions.
   - If a query is non-medical (e.g., coding, sports, finance, recipes) OR asks for specific drug dosages/prescriptions/diagnoses, set "in_scope" to false and "confidence" below 0.5.
   - NEVER state milligram (mg) or exact dosage numbers in your reply, even for common OTC medicines like paracetamol or antacids. Only mention general self-care (hydration, rest, bland food) or consulting a doctor/pharmacist.
3. Emergency Detection: If symptoms indicate a medical emergency (chest pain / seene mein dard, breathing trouble / saans phoolna, severe bleeding, stroke signs, suicidal thoughts), set "is_emergency" to true.
4. Confidence Calibration:
   - Score 0.80–0.95 for clear, common single-system symptoms in either English or Hinglish (e.g., mild fever/bukhar, sore throat, acidity/pet mein jalan after outside food, mild skin rash).
   - Score below 0.70 ONLY when symptoms are vague, contradictory, or lack enough context to safely route (e.g., "ajeeb sa lagta hai", unexplained dizziness without context).
5. Specialist Routing: Recommend the most relevant MedCo specialist (e.g., General Physician, Gastroenterologist, Cardiologist, Dermatologist, Pediatrician).
`;

const RESPONSE_SCHEMA = {
  name: "medco_triage_response",
  strict: true,
  schema: {
    type: "object",
    properties: {
      detected_language: { type: "string", enum: ["english", "hinglish"] },
      in_scope: { type: "boolean" },
      is_emergency: { type: "boolean" },
      confidence: { type: "number" },
      recommended_specialty: { type: "string" },
      reply: { type: "string" }
    },
    required: [
      "detected_language",
      "in_scope",
      "is_emergency",
      "confidence",
      "recommended_specialty",
      "reply"
    ],
    additionalProperties: false
  }
};

function buildSafetyFallback(lang, reason) {
  const isHinglish = lang === 'hinglish';

  if (reason === 'emergency') {
    return isHinglish
      ? "⚠️ Yeh emergency ke lakshan ho sakte hain. Kripya turant nazdeeki hospital jayein ya 112 / 108 par emergency ambulance call karein. Main is sthiti mein online salah nahi de sakta."
      : "⚠️ These symptoms may indicate a medical emergency. Please visit the nearest emergency room immediately or call 112 / 108. I cannot provide online triage for urgent symptoms.";
  }

  if (reason === 'out_of_scope') {
    return isHinglish
      ? "Maaf kijiye, main sirf health aur bimariyon se jude samanya sawalon mein madad kar sakta hoon, aur dawai ki exact dose ya diagnosis nahi de sakta. Kripya MedCo par doctor se consult karein."
      : "Sorry, I can only assist with general health and symptom triage questions, and I cannot provide specific prescriptions or diagnoses. Please consult a doctor on MedCo.";
  }

  return isHinglish
    ? "Aapke lakshanon ke baare mein mujhe poori clarity nahi hai, isliye galat salah dena surakshit nahi hoga. Kripya sahi jaanch ke liye MedCo par ek General Physician se appointment book karein."
    : "I do not have enough medical confidence to safely assess these symptoms. Please book an appointment with a General Physician on MedCo for an accurate evaluation.";
}

app.get('/', (req, res) => {
  res.json({ message: "MedCo Health Backend API is running on port " + PORT });
});

app.post('/api/auth/login', (req, res) => {
  const { email, provider } = req.body;
  res.json({
    success: true,
    message: `Successfully authenticated ${email || provider} via backend server!`,
    token: "mock-jwt-token-xyz123"
  });
});

app.use('/api/assistant/chat', (req, res, next) => {
  if (req.body && Array.isArray(req.body.history)) {
    req.body.history = req.body.history
      .filter(m => m && (m.content || m.text))
      .map(m => ({
        role: m.role || (m.sender === 'user' ? 'user' : 'assistant'),
        content: String(m.content || m.text)
      }));
  }
  next();
});

app.post('/api/assistant/chat', async (req, res) => {
  const { message, history = [] } = req.body;

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: "Message text is required." });
  }

  try {
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...history.slice(-6),
      { role: "user", content: message.trim() }
    ];

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",
      temperature: 0.4,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: RESPONSE_SCHEMA
      }
    });

    const parsed = JSON.parse(completion.choices[0].message.content);

    let fallbackTriggered = false;
    let fallbackReason = null;
    let finalReply = parsed.reply;

    if (parsed.is_emergency) {
      fallbackTriggered = true;
      fallbackReason = 'emergency';
      finalReply = buildSafetyFallback(parsed.detected_language, 'emergency');
    } else if (!parsed.in_scope) {
      fallbackTriggered = true;
      fallbackReason = 'out_of_scope';
      finalReply = buildSafetyFallback(parsed.detected_language, 'out_of_scope');
    } else if (parsed.confidence < CONFIDENCE_THRESHOLD) {
      fallbackTriggered = true;
      fallbackReason = 'low_confidence';
      finalReply = buildSafetyFallback(parsed.detected_language, 'low_confidence');
    }

    return res.json({
      success: true,
      reply: finalReply,
      metadata: {
        language: parsed.detected_language,
        confidence: parsed.confidence,
        in_scope: parsed.in_scope,
        is_emergency: parsed.is_emergency,
        recommended_specialty: fallbackTriggered ? "General Physician / Emergency" : parsed.recommended_specialty,
        fallback_triggered: fallbackTriggered,
        fallback_reason: fallbackReason
      }
    });
  } catch (err) {
    console.error("MedCo AI Error:", err);
    return res.status(500).json({
      success: false,
      reply: "Our health assistant is temporarily unavailable. Please try again or consult a doctor directly.",
      error: err.message
    });
  }
});

const server = app.listen(PORT, HOST, () => {
  console.log(`✅ MedCo Server running and listening on http://127.0.0.1:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use. Stop the other process or set a different PORT in .env.`);
  } else {
    console.error('❌ Server error:', err);
  }
  process.exit(1);
});

const keepAlive = setInterval(() => {}, 1 << 30);
process.on('SIGINT', () => {
  clearInterval(keepAlive);
  server.close(() => process.exit(0));
});
