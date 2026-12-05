# MedCo — Smart Healthcare Appointment & AI Triage Platform

MedCo is a full-stack healthcare web application featuring an **English & Hinglish AI Health Assistant**, verified doctor discovery, appointment booking, video consultations, vitals monitoring, and digital prescription management.

## Key Features
- **AI Health Assistant (English & Hinglish):** Powered by Node.js, Express, and Groq LLM (`llama-3.3-70b-versatile`) with multi-turn conversation history, structured 4-part clinical triage guidance (Possible Causes, Immediate Home Care, Red-Flag Warning Signs, and Specialist Routing), and automated out-of-scope guardrails.
- **Automated Evaluation Suite:** Includes a 10-case evaluation runner (`backend/eval_assistant.js`) verifying English/Hinglish language detection, medical triage accuracy, and non-medical fallback handling.
- **Interactive Patient Dashboards:** Vitals Monitoring, Prescriptions & Records, and NMC-Verified Doctors Directory with appointment scheduling.

## Tech Stack
- **Frontend:** React, JavaScript (ES6+), CSS3
- **Backend:** Node.js, Express.js, Groq SDK, dotenv, CORS

## Local Setup
1. **Backend:** `cd backend && npm install && cp .env.example .env` (add `GROQ_API_KEY`) then `node server.js`
2. **Frontend:** `cd frontend && npm install && npm start` (runs on `http://localhost:3000`)
