import { useEffect } from 'react';

export const MEDCO_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' }
];

const BUILTIN_UI_TRANSLATIONS = {
  hi: {
    Home: 'होम',
    'Vitals & Watch': 'वाइटल्स और घड़ी',
    'Personal Nurse AI': 'पर्सनल नर्स AI',
    'Book Appointment': 'अपॉइंटमेंट बुक करें',
    'Billing & Pay': 'बिलिंग और भुगतान',
    'My Records & Rx': 'मेरे रिकॉर्ड और Rx',
    'Doctor Portal': 'डॉक्टर पोर्टल',
    'Doctor Login': 'डॉक्टर लॉगिन',
    'Log in': 'लॉग इन',
    'Sign up': 'साइन अप',
    'Log out': 'लॉग आउट',
    Dark: 'डार्क',
    Light: 'लाइट',
    'Good Morning,': 'सुप्रभात,',
    'Good Afternoon,': 'नमस्कार,',
    'Good Evening,': 'शुभ संध्या,',
    'Welcome back,': 'वापसी पर स्वागत है,',
    'Connected Care,': 'कनेक्टेड केयर,',
    'Clinical Clarity.': 'सटीक क्लिनिकल देखभाल।',
    'Connect Smartwatch (Live BP & HR Sync)': 'स्मार्टवॉच कनेक्ट करें (लाइव BP और HR सिंक)',
    'Ask Personal Nurse AI →': 'पर्सनल नर्स AI से पूछें →',
    '3D Live Smartwatch Vitals Dashboard': '3D लाइव स्मार्टवॉच वाइटल्स डैशबोर्ड',
    'Connect Smartwatch (BLE)': 'स्मार्टवॉच कनेक्ट करें (BLE)',
    'Start Demo Sync': 'डेमो सिंक शुरू करें',
    'Pause Demo Sync': 'डेमो सिंक रोकें',
    'Emergency SOS': 'आपातकालीन SOS',
    'MedCo AI Personal Nurse': 'मेडको AI पर्सनल नर्स',
    'MedCo Payment Portal & Billing': 'मेडको भुगतान पोर्टल और बिलिंग',
    'My Medical Records, Appointments & Rx': 'मेरे मेडिकल रिकॉर्ड, अपॉइंटमेंट और Rx'
  },
  bn: {
    Home: 'হোম',
    'Vitals & Watch': 'ভাইটালস ও ঘড়ি',
    'Personal Nurse AI': 'পার্সোনাল নার্স AI',
    'Book Appointment': 'অ্যাপয়েন্টমেন্ট বুক করুন',
    'Billing & Pay': 'বিলিং ও পেমেন্ট',
    'My Records & Rx': 'আমার রেকর্ড ও Rx',
    'Doctor Portal': 'ডক্টর পোর্টাল',
    'Doctor Login': 'ডক্টর লগইন',
    'Log in': 'লগ ইন',
    'Sign up': 'সাইন আপ',
    'Log out': 'লগ আউট',
    Dark: 'ডার্ক',
    Light: 'লাইট',
    'Good Morning,': 'সুপ্রভাত,',
    'Good Afternoon,': 'শুভ অপরাহ্ণ,',
    'Good Evening,': 'শুভ সন্ধ্যা,',
    'Connected Care,': 'সংযুক্ত স্বাস্থ্যসেবা,',
    'Clinical Clarity.': 'নির্ভুল ক্লিনিক্যাল যত্ন।',
    'Connect Smartwatch (Live BP & HR Sync)': 'স্মার্টওয়াচ সংযুক্ত করুন (লাইভ BP ও HR)',
    'Ask Personal Nurse AI →': 'পার্সোনাল নার্স AI-কে জিজ্ঞাসা করুন →',
    'Emergency SOS': 'জরুরি SOS'
  },
  mr: {
    Home: 'मुख्यपृष्ठ',
    'Vitals & Watch': 'व्हायटल्स आणि घड्याळ',
    'Personal Nurse AI': 'पर्सनल नर्स AI',
    'Book Appointment': 'अपॉइंटमेंट बुक करा',
    'Billing & Pay': 'बिलिंग आणि पेमेंट',
    'My Records & Rx': 'माझे रेकॉर्ड आणि Rx',
    'Doctor Login': 'डॉक्टर लॉगिन',
    'Log in': 'लॉग इन',
    'Sign up': 'साइन अप',
    'Log out': 'लॉग आउट',
    'Connected Care,': 'कनेक्टेड केअर,',
    'Clinical Clarity.': 'अचूक वैद्यकीय सेवा.'
  },
  ta: {
    Home: 'முகப்பு',
    'Vitals & Watch': 'உடல் அளவுகள் & வாட்ச்',
    'Personal Nurse AI': 'தனிப்பட்ட செவிலியர் AI',
    'Book Appointment': 'நேரம் முன்பதிவு',
    'Billing & Pay': 'பில்லிங் & பணம்',
    'My Records & Rx': 'என் பதிவுகள் & Rx',
    'Doctor Login': 'மருத்துவர் உள்நுழைவு',
    'Log in': 'உள்நுழைக',
    'Sign up': 'பதிவு செய்க',
    'Log out': 'வெளியேறு'
  },
  te: {
    Home: 'హోమ్',
    'Vitals & Watch': 'వైటల్స్ & వాచ్',
    'Personal Nurse AI': 'పర్సనల్ నర్స్ AI',
    'Book Appointment': 'అపాయింట్‌మెంట్ బుక్',
    'Billing & Pay': 'బిల్లింగ్ & పేమెంట్',
    'My Records & Rx': 'నా రికార్డులు & Rx',
    'Doctor Login': 'డాక్టర్ లాగిన్',
    'Log in': 'లాగిన్',
    'Sign up': 'సైన్ అప్',
    'Log out': 'లాగ్ అవుట్'
  },
  gu: {
    Home: 'હોમ',
    'Vitals & Watch': 'વાઇટલ્સ અને ઘડિયાળ',
    'Personal Nurse AI': 'પર્સનલ નર્સ AI',
    'Book Appointment': 'એપોઇન્ટમેન્ટ બુક કરો',
    'Billing & Pay': 'બિલિંગ અને ચુકવણી',
    'My Records & Rx': 'મારા રેકોર્ડ્સ અને Rx',
    'Doctor Login': 'ડૉક્ટર લૉગિન',
    'Log in': 'લૉગ ઇન',
    'Sign up': 'સાઇન અપ',
    'Log out': 'લૉગ આઉટ'
  },
  kn: {
    Home: 'ಮುಖಪುಟ',
    'Vitals & Watch': 'ವೈಟಲ್ಸ್ ಮತ್ತು ವಾಚ್',
    'Personal Nurse AI': 'ಪರ್ಸನಲ್ ನರ್ಸ್ AI',
    'Book Appointment': 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಿ',
    'Billing & Pay': 'ಬಿಲ್ಲಿಂಗ್ ಮತ್ತು ಪಾವತಿ',
    'My Records & Rx': 'ನನ್ನ ದಾಖಲೆಗಳು ಮತ್ತು Rx',
    'Doctor Login': 'ಡಾಕ್ಟರ್ ಲಾಗಿನ್',
    'Log in': 'ಲಾಗಿನ್',
    'Sign up': 'ಸೈನ್ ಅಪ್',
    'Log out': 'ಲಾಗ್ ಔಟ್'
  },
  ml: {
    Home: 'ഹോം',
    'Vitals & Watch': 'വൈറ്റൽസ് & വാച്ച്',
    'Personal Nurse AI': 'പേഴ്‌സണൽ നഴ്സ് AI',
    'Book Appointment': 'അപ്പോയിന്റ്മെന്റ് ബുക്ക്',
    'Billing & Pay': 'ബില്ലിംഗ് & പേയ്‌മെന്റ്',
    'My Records & Rx': 'എന്റെ രേഖകൾ & Rx',
    'Doctor Login': 'ഡോക്ടർ ലോഗിൻ',
    'Log in': 'ലോഗിൻ',
    'Sign up': 'സൈൻ അപ്പ്',
    'Log out': 'ലോഗ് ഔട്ട്'
  },
  pa: {
    Home: 'ਹੋਮ',
    'Vitals & Watch': 'ਵਾਈਟਲਜ਼ ਅਤੇ ਘੜੀ',
    'Personal Nurse AI': 'ਪਰਸਨਲ ਨਰਸ AI',
    'Book Appointment': 'ਅਪਾਇੰਟਮੈਂਟ ਬੁੱਕ ਕਰੋ',
    'Billing & Pay': 'ਬਿਲਿੰਗ ਅਤੇ ਭੁਗਤਾਨ',
    'My Records & Rx': 'ਮੇਰੇ ਰਿਕਾਰਡ ਅਤੇ Rx',
    'Doctor Login': 'ਡਾਕਟਰ ਲੌਗਇਨ',
    'Log in': 'ਲੌਗ ਇਨ',
    'Sign up': 'ਸਾਈਨ ਅੱਪ',
    'Log out': 'ਲੌਗ ਆਊਟ'
  }
};

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'SVG']);
const MEM_CACHE = new Map();
const ORIG_MAP = new WeakMap();
const WRITTEN_MAP = new WeakMap();
const TRACKED_NODES = new Set();
const ORIG_PH_MAP = new WeakMap();
const WRITTEN_PH_MAP = new WeakMap();
const TRACKED_INPUTS = new Set();

function loadLangCache(lang) {
  const preset = BUILTIN_UI_TRANSLATIONS[lang] || {};
  if (MEM_CACHE.has(lang)) {
    return { ...preset, ...MEM_CACHE.get(lang) };
  }
  let stored = {};
  try {
    const raw = localStorage.getItem(`medco_dom_tr_v1_${lang}`);
    if (raw) stored = JSON.parse(raw) || {};
  } catch (err) {
    stored = {};
  }
  const merged = { ...preset, ...stored };
  MEM_CACHE.set(lang, merged);
  return merged;
}

function saveLangCache(lang, obj) {
  MEM_CACHE.set(lang, obj);
  try {
    localStorage.setItem(`medco_dom_tr_v1_${lang}`, JSON.stringify(obj));
  } catch (err) {
    // Ignore quota errors
  }
}

function shouldSkipText(trimmed) {
  if (!trimmed || trimmed.length < 2 || trimmed.length > 260) return true;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return true;
  if (/@|https?:\/\/|localhost:\d+/i.test(trimmed)) return true;
  if (/^[\d\s₹Rs.,:%+\-–—•/()]+$/i.test(trimmed)) return true;
  if (/^(MC|RX|INV|REF|PAYREC|MAIL)-/i.test(trimmed)) return true;
  return false;
}

function restoreOriginals() {
  for (const node of Array.from(TRACKED_NODES)) {
    if (!node.isConnected) {
      TRACKED_NODES.delete(node);
      continue;
    }
    const orig = ORIG_MAP.get(node);
    const written = WRITTEN_MAP.get(node);
    if (orig && written && node.nodeValue === written) {
      node.nodeValue = orig;
      WRITTEN_MAP.delete(node);
    }
  }
  for (const el of Array.from(TRACKED_INPUTS)) {
    if (!el.isConnected) {
      TRACKED_INPUTS.delete(el);
      continue;
    }
    const orig = ORIG_PH_MAP.get(el);
    const written = WRITTEN_PH_MAP.get(el);
    if (orig && written && el.getAttribute('placeholder') === written) {
      el.setAttribute('placeholder', orig);
      WRITTEN_PH_MAP.delete(el);
    }
  }
}

export function useDomAutoTranslate(lang, activeView, apiUrl = '') {
  useEffect(() => {
    restoreOriginals();
    if (!lang || lang === 'en' || typeof document === 'undefined') {
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    let isTranslating = false;
    let needsRescan = false;

    const collectAndTranslate = async () => {
      if (cancelled) return;
      if (isTranslating) {
        needsRescan = true;
        return;
      }
      isTranslating = true;
      needsRescan = false;

      try {
        const cache = loadLangCache(lang);
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const pendingNodes = [];
        const pendingInputs = [];
        const uniqueStrings = new Set();

        let current;
        while ((current = walker.nextNode())) {
          const parent = current.parentElement;
          if (!parent) continue;
          if (SKIP_TAGS.has(parent.tagName)) continue;
          if (parent.closest('[data-no-translate="true"]')) continue;

          const rawVal = current.nodeValue || '';
          const trimmed = rawVal.trim();
          if (!trimmed) continue;

          if (WRITTEN_MAP.get(current) === rawVal) continue;
          if (shouldSkipText(trimmed)) continue;

          if (!ORIG_MAP.has(current)) {
            ORIG_MAP.set(current, rawVal);
          }
          const origRaw = ORIG_MAP.get(current);
          const origTrimmed = origRaw.trim();
          TRACKED_NODES.add(current);

          const cachedTr = cache[origTrimmed];
          if (cachedTr && cachedTr !== origTrimmed) {
            const lead = origRaw.match(/^\s*/)?.[0] || '';
            const trail = origRaw.match(/\s*$/)?.[0] || '';
            const finalStr = `${lead}${cachedTr}${trail}`;
            if (current.nodeValue !== finalStr) {
              current.nodeValue = finalStr;
              WRITTEN_MAP.set(current, finalStr);
            }
          } else {
            pendingNodes.push({ node: current, origRaw, origTrimmed });
            uniqueStrings.add(origTrimmed);
          }
        }

        document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
          if (el.closest('[data-no-translate="true"]')) return;
          const ph = (el.getAttribute('placeholder') || '').trim();
          if (!ph || WRITTEN_PH_MAP.get(el) === ph || shouldSkipText(ph)) return;
          if (!ORIG_PH_MAP.has(el)) ORIG_PH_MAP.set(el, ph);
          const origPh = ORIG_PH_MAP.get(el);
          TRACKED_INPUTS.add(el);
          const cachedTr = cache[origPh];
          if (cachedTr && cachedTr !== origPh) {
            el.setAttribute('placeholder', cachedTr);
            WRITTEN_PH_MAP.set(el, cachedTr);
          } else {
            pendingInputs.push({ el, origPh });
            uniqueStrings.add(origPh);
          }
        });

        const missing = Array.from(uniqueStrings);
        if (missing.length > 0 && !cancelled && apiUrl) {
          for (let i = 0; i < missing.length; i += 35) {
            if (cancelled) break;
            const batch = missing.slice(i, i + 35);
            try {
              const res = await fetch(`${apiUrl}/api/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ language: lang, texts: batch })
              });
              if (!res.ok) continue;
              const data = await res.json().catch(() => null);
              const trs = data?.translations;
              if (!Array.isArray(trs) || trs.length !== batch.length) continue;

              let updatedCache = false;
              batch.forEach((origStr, idx) => {
                const trVal = String(trs[idx] || '').trim();
                if (trVal && trVal !== origStr) {
                  cache[origStr] = trVal;
                  updatedCache = true;
                }
              });
              if (updatedCache) saveLangCache(lang, cache);
            } catch (err) {
              break;
            }
          }
        }

        if (cancelled) return;
        for (const item of pendingNodes) {
          if (!item.node.isConnected) continue;
          const trVal = cache[item.origTrimmed];
          if (!trVal || trVal === item.origTrimmed) continue;
          const lead = item.origRaw.match(/^\s*/)?.[0] || '';
          const trail = item.origRaw.match(/\s*$/)?.[0] || '';
          const finalStr = `${lead}${trVal}${trail}`;
          item.node.nodeValue = finalStr;
          WRITTEN_MAP.set(item.node, finalStr);
        }
        for (const item of pendingInputs) {
          if (!item.el.isConnected) continue;
          const trVal = cache[item.origPh];
          if (!trVal || trVal === item.origPh) continue;
          item.el.setAttribute('placeholder', trVal);
          WRITTEN_PH_MAP.set(item.el, trVal);
        }
      } catch (err) {
        // Silent fallback
      } finally {
        isTranslating = false;
        if (!cancelled && needsRescan) {
          needsRescan = false;
          schedulePass(80);
        }
      }
    };

    const schedulePass = (delay = 120) => {
      clearTimeout(timer);
      timer = setTimeout(collectAndTranslate, delay);
    };

    schedulePass(60);

    let observer = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (isTranslating) {
          needsRescan = true;
        } else {
          schedulePass(140);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (observer) observer.disconnect();
      restoreOriginals();
    };
  }, [lang, activeView, apiUrl]);
}
