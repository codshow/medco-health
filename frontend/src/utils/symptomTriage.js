import { evaluateVitalsAlert } from './smartwatchTelemetry';

const SYMPTOM_KB = [
  {
    id: 'emergency',
    keywords: ['chest pain', 'seene mein dard', 'seene me dard', 'breath', 'saans', 'unconscious', 'stroke', 'numb', 'bleeding'],
    isEmergency: true,
    department: 'Cardiology',
    followUpEn: null,
    followUpHi: null,
    possibleCauses: 'Possible acute cardiac, respiratory, or vascular emergency.',
    homeRelief: 'Stop physical exertion immediately and sit upright in a calm, ventilated space.',
    restrictions: 'Do NOT drive yourself, avoid exertion, and do not ignore radiating arm/jaw pain.',
    basicOtc: 'None — emergency clinical evaluation required immediately (Call 112 / 108).'
  },
  {
    id: 'eye',
    keywords: ['eye', 'aankh', 'aankhon', 'vision', 'blur', 'red eye', 'itching eye', 'jalan aankh'],
    department: 'Ophthalmology',
    followUpEn: 'How long have you noticed this eye irritation/redness, and do you have watery discharge, pain, or blurred vision?',
    followUpHi: 'Aankh mein jalan ya laali kitne samay se hai? Kya paani aa raha hai, dard hai, ya dhundhla dikh raha hai?',
    possibleCauses: 'Allergic conjunctivitis, digital eye strain, dry eyes, or dust irritation.',
    homeRelief: 'Rinse gently with clean cool water, use lubricating preservative-free tear drops, and rest eyes away from screens.',
    restrictions: 'Avoid rubbing your eyes, contact lenses, and harsh cosmetics until cleared.',
    basicOtc: 'Lubricating artificial tears (carboxymethylcellulose eye drops) for mild dryness.'
  },
  {
    id: 'headache',
    keywords: ['headache', 'sar dard', 'sar mein dard', 'sar me dard', 'migraine', 'sir dard', 'head pain'],
    department: 'General Physician',
    followUpEn: 'How long have you had this headache, and is it throbbing with nausea, fever, or sensitivity to bright light?',
    followUpHi: 'Yeh sar dard kab se hai? Kya iske saath chakkar, ulti jaisa lagna, ya tez roshni se dikkat ho rahi hai?',
    possibleCauses: 'Tension headache, dehydration, screen fatigue, lack of sleep, or migraine.',
    homeRelief: 'Drink 1-2 glasses of water, rest in a quiet dimly lit room, and apply a cool compress on your forehead.',
    restrictions: 'Avoid bright screens, loud noise, skipped meals, and excess caffeine.',
    basicOtc: 'Desprin or Paracetamol (consult pharmacist if you have acidity or liver issues; avoid exceeding label limits).'
  },
  {
    id: 'ortho',
    keywords: ['joint', 'knee', 'back pain', 'kamar', 'ghutne', 'haddi', 'sprain', 'moch', 'ankle', 'shoulder', 'neck pain', 'orthoped', 'fracture'],
    department: 'Orthopedics',
    followUpEn: 'How long have you had this joint/muscle pain, and did it begin after a fall, twist, or heavy lifting?',
    followUpHi: 'Yeh dard ya moch kab se hai, aur kya yeh kisi chot, girne, ya bhaari saaman uthane ke baad shuru hua?',
    possibleCauses: 'Musculoskeletal strain, ligament sprain, posture fatigue, or mild joint inflammation.',
    homeRelief: 'Follow R.I.C.E. (Rest, Ice pack for 15 mins, gentle Compression, Elevation) and maintain neutral posture.',
    restrictions: 'Avoid heavy lifting, sudden twisting, and high-impact exercise until pain subsides.',
    basicOtc: 'Topical diclofenac pain-relief gel or Paracetamol for mild soreness; consult an Orthopedist if swelling persists.'
  },
  {
    id: 'vomiting',
    keywords: ['vomit', 'nausea', 'ulti', 'ji machal', 'matli', 'chakkar ulti'],
    department: 'Stomach & digestion',
    followUpEn: 'How many times have you felt nauseous or vomited today, and are you able to keep small sips of water down?',
    followUpHi: 'Aaj kitni baar ulti ya ji machalne ki dikkat hui, aur kya aap thoda-thoda paani pi pa rahe hain?',
    possibleCauses: 'Gastritis, food intolerance, mild viral stomach bug, or motion/dehydration.',
    homeRelief: 'Take small sips of ORS, plain water, or ginger-lemon water every 10-15 minutes.',
    restrictions: 'Avoid spicy, oily, fried foods, dairy, and large heavy meals for 24 hours.',
    basicOtc: 'Oral Rehydration Salts (ORS) and plain antacid suspension after consulting a pharmacist.'
  },
  {
    id: 'skin',
    keywords: ['rash', 'itch', 'khujli', 'daane', 'skin', 'allergy', 'hives', 'redness'],
    department: 'Dermatology',
    followUpEn: 'When did the skin rash or itching start, and did you try a new soap, detergent, food, or outdoor exposure?',
    followUpHi: 'Skin par daane ya khujli kab se hai? Kya aapne koi naya sabun, detergent, ya naya khana try kiya tha?',
    possibleCauses: 'Contact dermatitis (detergent/soap allergy), heat rash, or mild urticaria.',
    homeRelief: 'Wash the area with cool water, apply a cool damp compress, and wear loose cotton clothing.',
    restrictions: 'Avoid scratching, scented soaps, hot showers, and tight synthetic fabrics.',
    basicOtc: 'Cetirizine (non-prescription antihistamine) or soothing Calamine lotion for mild itching.'
  },
  {
    id: 'loose_motion',
    keywords: ['loose motion', 'diarrhea', 'dast', 'pet kharab', 'watery stool', 'latrine'],
    department: 'Stomach & digestion',
    followUpEn: 'How long have the loose motions lasted, and do you have stomach cramps, fever, or signs of dehydration?',
    followUpHi: 'Dast / loose motion kab se ho rahe hain, aur kya pet mein marod ya bukhar bhi hai?',
    possibleCauses: 'Acute gastroenteritis, contaminated food/water, or mild gut infection.',
    homeRelief: 'Sip ORS solution frequently, eat plain khichdi, curd rice, banana, or toast.',
    restrictions: 'Avoid street food, milk, raw salads, caffeine, and sugary sodas.',
    basicOtc: 'ORS (WHO formula) and Zinc / Probiotic sachets; see a doctor if fever or blood in stool occurs.'
  },
  {
    id: 'acidity',
    keywords: ['acidity', 'heartburn', 'gas', 'pet mein jalan', 'pet me jalan', 'gastric', 'reflux', 'pet dard', 'stomach'],
    department: 'Stomach & digestion',
    followUpEn: 'Did this acidity or stomach discomfort start after a heavy/spicy meal, and how long has it lasted?',
    followUpHi: 'Kya yeh pet mein jalan ya acidity teekha/bahar ka khana khane ke baad shuru hui, aur kab se hai?',
    possibleCauses: 'Acid reflux (GERD), gastritis, irregular meal timings, or spicy/oily food.',
    homeRelief: 'Drink lukewarm water, chew fennel seeds (saunf), and stay upright for 45 minutes after meals.',
    restrictions: 'Avoid spicy/fried foods, carbonated drinks, late-night dinners, and lying down right after eating.',
    basicOtc: 'Antacid gel or chewable antacid tablet (e.g., Digene / Gelusil) for temporary relief.'
  },
  {
    id: 'cold_fever',
    keywords: ['fever', 'bukhar', 'cold', 'cough', 'khansi', 'zukam', 'sore throat', 'gala', 'throat', 'flu'],
    department: 'General Physician',
    followUpEn: 'How many days have you had cold/fever symptoms, and is there body ache or a sore throat?',
    followUpHi: 'Bukhar ya zukam-khansi kitne din se hai, aur kya gale mein dard ya badan dard bhi hai?',
    possibleCauses: 'Viral upper respiratory infection, seasonal flu, or mild throat inflammation.',
    homeRelief: 'Warm saline gargles, steam inhalation, warm fluids (ginger-tulsi tea/soup), and adequate rest.',
    restrictions: 'Avoid cold beverages, ice cream, dusty air, and smoking.',
    basicOtc: 'Paracetamol for fever/body ache and Cetirizine for runny nose/sneezing.'
  },
  {
    id: 'cardio',
    keywords: ['bp', 'blood pressure', 'palpitation', 'heart', 'dhadkan', 'dizzy', 'chakkar'],
    department: 'Cardiology',
    followUpEn: 'Are you feeling lightheaded or noticing rapid heartbeat right now? Let us also review your live smartwatch readings.',
    followUpHi: 'Kya aapko abhi chakkar ya tez dhadkan mehsoos ho rahi hai? Main aapki live smartwatch BP/HR readings bhi check kar rahi hoon.',
    possibleCauses: 'Blood pressure fluctuation, stress/anxiety, dehydration, or cardiac rhythm change.',
    homeRelief: 'Sit down quietly, take slow deep breaths, and check your live smartwatch BP and Heart Rate.',
    restrictions: 'Avoid salty snacks, caffeine, energy drinks, and sudden physical exertion.',
    basicOtc: 'Do not self-medicate BP drugs — consult a Cardiologist or General Physician.'
  }
];

export const FOLLOW_UP_QUICK_REPLIES = [
  'Just started today (Mild)',
  '2–3 days (Moderate)',
  'More than 3 days / Severe',
  'With fever or nausea'
];

export function normalizeDepartment(specialty) {
  if (!specialty) return 'General Physician';
  const s = specialty.toLowerCase();
  if (s.includes('ophthalm') || s.includes('eye')) return 'Ophthalmology';
  if (s.includes('cardio') || s.includes('heart')) return 'Cardiology';
  if (s.includes('derma') || s.includes('skin')) return 'Dermatology';
  if (s.includes('orthoped') || s.includes('bone') || s.includes('joint') || s.includes('knee') || s.includes('back')) return 'Orthopedics';
  if (s.includes('gastro') || s.includes('stomach') || s.includes('digest')) return 'Stomach & digestion';
  if (s.includes('pediat')) return 'Pediatrics';
  if (s.includes('psych')) return 'Psychiatry';
  if (s.includes('uro')) return 'Urology';
  if (s.includes('gyne')) return 'Gynecology';
  return 'General Physician';
}

export function detectHinglish(text) {
  const hinglishHints = ['hai', 'hain', 'ho raha', 'rahi', 'karu', 'kare', 'pet', 'bukhar', 'dard', 'jalan', 'aankh', 'khujli', 'sar', 'saans', 'seene', 'dawai', 'khana', 'chakkar', 'kamar', 'ghutne', 'din', 'raat'];
  const lower = text.toLowerCase();
  return hinglishHints.some((w) => lower.includes(w));
}

export function findSymptomMatch(userText) {
  const lower = userText.toLowerCase();
  return SYMPTOM_KB.find((entry) => entry.keywords.some((kw) => lower.includes(kw))) || null;
}

export function getFollowUpQuestion(userText, vitals) {
  const matched = findSymptomMatch(userText);
  const isHinglish = detectHinglish(userText);
  const vitalsAlert = evaluateVitalsAlert(vitals);

  if (matched?.isEmergency || vitalsAlert.severity === 'critical') {
    return null;
  }

  if (matched) {
    return isHinglish ? matched.followUpHi : matched.followUpEn;
  }

  return isHinglish
    ? 'Yeh lakshan aapko kab se hain, aur kya saath mein bukhar, thakan, ya koi aur problem bhi ho rahi hai?'
    : 'How long have you been experiencing this, and do you have any accompanying symptoms like fever, fatigue, or pain?';
}

/**
 * Generates structured Personal Nurse triage guidance, checks patient allergies, and cross-references smartwatch vitals.
 */
export function analyzeSymptomsLocally(userText, vitals, allergies = []) {
  const lower = userText.toLowerCase();
  const isHinglish = detectHinglish(lower);
  const vitalsStatus = evaluateVitalsAlert(vitals);
  const matched = findSymptomMatch(userText);
  const allergyList = (allergies || []).map((a) => String(a).toLowerCase());

  const isSevereFollowUp = lower.includes('severe') || lower.includes('more than 3') || lower.includes('tez') || lower.includes('zyada');

  const department = vitalsStatus.isAbnormal && (!matched || matched.id === 'cardio')
    ? vitalsStatus.recommendedDept
    : matched
    ? matched.department
    : 'General Physician';

  const vitalsNote = vitals
    ? vitalsStatus.isAbnormal
      ? `⚠️ Smartwatch Alert: Your live vitals show ${vitalsStatus.reasons.join(' & ')}. Immediate physician review is strongly advised.`
      : `⌚ Smartwatch Cross-Check: Live HR ${vitals.heartRate} bpm, BP ${vitals.systolic}/${vitals.diastolic} mmHg, SpO2 ${vitals.spo2}% (within normal baseline).`
    : null;

  const checkAllergySafeOtc = (rawOtc) => {
    if (!rawOtc || allergyList.length === 0) return rawOtc;
    const warnings = [];
    if (rawOtc.toLowerCase().includes('desprin') && allergyList.some((a) => a.includes('aspirin') || a.includes('nsaid') || a.includes('desprin'))) {
      warnings.push('ALLERGY GUARD: Avoid Desprin/Aspirin due to your recorded NSAID/Aspirin allergy.');
    }
    if (rawOtc.toLowerCase().includes('cetirizine') && allergyList.some((a) => a.includes('cetirizine') || a.includes('antihistamine'))) {
      warnings.push('ALLERGY GUARD: Avoid Cetirizine due to your recorded antihistamine allergy.');
    }
    if (rawOtc.toLowerCase().includes('paracetamol') && allergyList.some((a) => a.includes('paracetamol') || a.includes('acetaminophen'))) {
      warnings.push('ALLERGY GUARD: Avoid Paracetamol due to your recorded allergy.');
    }
    if (warnings.length > 0) {
      return `⛔ ${warnings.join(' ')} Consult a MedCo physician before taking any medication.`;
    }
    return rawOtc;
  };

  if (!matched) {
    return {
      isEmergency: vitalsStatus.severity === 'critical',
      department,
      vitalsNote,
      structured: {
        possibleCauses: isHinglish
          ? 'Aapke lakshanon ke liye kai samanya karan ho sakte hain (thakan, dehydration, ya viral).'
          : 'Symptoms may relate to mild fatigue, dehydration, stress, or an early viral/systemic issue.',
        homeRelief: isHinglish
          ? 'Paani piyen, poora aaram karein, aur apni smartwatch BP/HR readings monitor karte rahein.'
          : 'Stay well hydrated, rest adequately, and keep monitoring your live smartwatch BP and HR.',
        restrictions: isHinglish
          ? 'Bina doctor ki salah ke heavy dawaiyan ya painkillers na lein.'
          : 'Avoid unprescribed medications or strenuous exertion until evaluated.',
        basicOtc: isHinglish
          ? 'Zaroorat parne par General Physician ya pharmacist se basic supportive care poochein.'
          : 'Consult a General Physician before taking targeted OTC medication if symptoms are unclear.'
      }
    };
  }

  return {
    isEmergency: Boolean(matched.isEmergency),
    department,
    vitalsNote,
    structured: {
      possibleCauses: isSevereFollowUp
        ? `${matched.possibleCauses} Given the longer duration/severity, a direct doctor consultation is strongly advised.`
        : matched.possibleCauses,
      homeRelief: matched.homeRelief,
      restrictions: matched.restrictions,
      basicOtc: checkAllergySafeOtc(matched.basicOtc)
    }
  };
}
