export type SupportedLanguage = 'odia' | 'english' | 'hindi';

export interface ShristiPromptExample {
  id: string;
  label: string;
  lang: SupportedLanguage;
  prompt: string;
  category: 'Education' | 'Governance' | 'Business' | 'Agriculture';
}

export interface ShristiResponse {
  query: string;
  lang: SupportedLanguage;
  responseText: string;
  odiaTranslation?: string;
  suggestedActions: string[];
  latencyMs: number;
}

export type ShristiIntent =
  | 'attendance_notice'
  | 'biometric_audit'
  | 'fee_dues'
  | 'scholarship'
  | 'whatsapp_ai'
  | 'general';

export const SAMPLE_PROMPTS: ShristiPromptExample[] = [
  {
    id: 'p-1',
    label: 'College ERP Parent Notice (Odia)',
    lang: 'odia',
    prompt: 'ଛାତ୍ର ଅନୁପସ୍ଥିତି ଥିବା ବାବଦରେ ଅଭିଭାବକଙ୍କୁ ଓଡ଼ିଆରେ WhatsApp ସନ୍ଦେଶ ପ୍ରସ୍ତୁତ କରନ୍ତୁ।',
    category: 'Education',
  },
  {
    id: 'p-2',
    label: 'Odisha Higher Education Scholarships',
    lang: 'odia',
    prompt: 'ଓଡ଼ିଶା ରାଜ୍ୟର ମେଧାବୃତ୍ତି (Scholarships) ଏବଂ କଲେଜ ଯୋଗ୍ୟତା ମାନଦଣ୍ଡ କ’ଣ?',
    category: 'Education',
  },
  {
    id: 'p-3',
    label: 'Enterprise ERP Capabilities',
    lang: 'english',
    prompt: 'How does Dhanexa ERP prevent proxy attendance in large colleges with 3000+ students?',
    category: 'Business',
  },
  {
    id: 'p-4',
    label: 'Multilingual Voice AI for MSMEs',
    lang: 'english',
    prompt: 'Can ShristiAI be integrated into WhatsApp to handle customer inquiries in Odia and English?',
    category: 'Business',
  },
  {
    id: 'p-5',
    label: 'Farmer Agriculture Advisories (Odia)',
    lang: 'odia',
    prompt: 'ଖରିଫ୍ ଋତୁ ଧାନ ଫସଲ ସୁରକ୍ଷା ପାଇଁ କୃଷି ପରାମର୍ଶ ଦିଅନ୍ତୁ।',
    category: 'Agriculture',
  },
];

export function detectShristiIntent(query: string): ShristiIntent {
  const lower = query.toLowerCase();

  if (
    lower.includes('fee') ||
    lower.includes('dues') ||
    lower.includes('admit') ||
    lower.includes('ଫି') ||
    lower.includes('ପ୍ରବେଶପତ୍ର') ||
    lower.includes('शुल्क') ||
    lower.includes('फीस') ||
    lower.includes('प्रवेश पत्र')
  ) {
    return 'fee_dues';
  }

  if (
    lower.includes('proxy') ||
    lower.includes('biometric') ||
    lower.includes('audit') ||
    lower.includes('turnstile') ||
    lower.includes('anomal') ||
    lower.includes('ବାୟୋମେଟ୍ରିକ୍') ||
    lower.includes('ନକଲି') ||
    lower.includes('बायोमेट्रिक') ||
    lower.includes('प्रॉक्सी') ||
    lower.includes('ऑडिट')
  ) {
    return 'biometric_audit';
  }

  if (
    lower.includes('scholarship') ||
    lower.includes('ବୃତ୍ତି') ||
    lower.includes('ମେଧାବୃତ୍ତି') ||
    lower.includes('ଶିକ୍ଷା') ||
    lower.includes('छात्रवृत्ति') ||
    lower.includes('स्कॉलरशिप')
  ) {
    return 'scholarship';
  }

  if (
    lower.includes('ଅନୁପସ୍ଥିତ') ||
    lower.includes('ଉପସ୍ଥିତି') ||
    lower.includes('ନୋଟିସ୍') ||
    lower.includes('debarment') ||
    lower.includes('75%') ||
    lower.includes('୭୫%') ||
    lower.includes('७५%') ||
    lower.includes('attendance') ||
    lower.includes('erp') ||
    lower.includes('उपस्थिति') ||
    lower.includes('अनुपस्थित') ||
    lower.includes('नोटिस')
  ) {
    return 'attendance_notice';
  }

  if (
    lower.includes('whatsapp') ||
    lower.includes('multilingual') ||
    lower.includes('shristi') ||
    lower.includes('sristi') ||
    lower.includes('voice') ||
    lower.includes('ସୃଷ୍ଟି') ||
    lower.includes('सृष्टि') ||
    lower.includes('व्हाट्सएप')
  ) {
    return 'whatsapp_ai';
  }

  return 'general';
}

export function getShristiResponse(query: string, lang: SupportedLanguage): ShristiResponse {
  const intent = detectShristiIntent(query);

  // Explicit Hindi language output
  if (lang === 'hindi') {
    switch (intent) {
      case 'attendance_notice':
        return {
          query,
          lang: 'hindi',
          responseText:
            'नमस्ते! धनेक्सा कॉलेज ERP अभिभावक सूचना संदेश:\n\n"प्रिय अभिभावक, आपका बच्चा आज कॉलेज में अनुपस्थित है। सेमेस्टर परीक्षा में शामिल होने के लिए AICTE/UGC नियमों के अनुसार 75% उपस्थिति अनिवार्य है। कृपया अधिक जानकारी के लिए कॉलेज प्रशासन से संपर्क करें।"\n\nयह संदेश स्वचालित रूप से WhatsApp और SMS के माध्यम से भेजा जा सकता है।',
          suggestedActions: [
            'कॉलेज ERP डेमो बुक करें',
            'स्वचालित WhatsApp अलर्ट देखें',
            'धनेक्सा टीम से संपर्क करें',
          ],
          latencyMs: 132,
        };

      case 'biometric_audit':
        return {
          query,
          lang: 'hindi',
          responseText:
            'बायोमेट्रिक उपस्थिति ऑडिट रिपोर्ट (CS विभाग):\n\n• 3D लाइवनेस फेस रिकग्निशन और जियो-फेंसिंग द्वारा 100% प्रॉक्सी चेक-इन रोके गए।\n• 2 संदिग्ध डुप्लिकेट पंचिंग प्रयासों को रियल-टाइम में ब्लॉक कर HOD डैशबोर्ड पर फ्लैग किया गया।\n• सभी सत्यापित उपस्थिति लॉग स्वचालित रूप से AICTE 75% अनुपालन रजिस्टर से सिंक हैं।',
          suggestedActions: [
            'प्रॉक्सी ऑडिट रिपोर्ट डाउनलोड करें',
            'कैंपस बायोमेट्रिक डेमो शेड्यूल करें',
          ],
          latencyMs: 124,
        };

      case 'fee_dues':
        return {
          query,
          lang: 'hindi',
          responseText:
            'धनेक्सा ERP शुल्क एवं सेमेस्टर प्रवेश-पत्र सूचना (WhatsApp ब्रॉडकास्ट):\n\n"प्रिय अभिभावक, आगामी सेमेस्टर परीक्षा के लिए शुल्क जमा करने की अंतिम तिथि निकट है। कृपया समय पर बकाया शुल्क जमा करें ताकि छात्र का प्रवेश-पत्र (Admit Card) बिना किसी बाधा के जारी हो सके।"\n\nसृष्टि AI एक क्लिक में सभी अभिभावकों को हिंदी, ओड़िया और अंग्रेजी में यह संदेश भेज सकता है।',
          suggestedActions: [
            'अभिभावक ब्रॉडकास्ट शेड्यूल करें',
            'शुल्क अनुस्मारक टेम्पलेट देखें',
          ],
          latencyMs: 128,
        };

      case 'scholarship':
        return {
          query,
          lang: 'hindi',
          responseText:
            'ओडिशा राज्य छात्रवृत्ति पोर्टल के अंतर्गत मेधावृत्ति, प्रेरणा और नवकृष्ण चौधरी योजनाएं उपलब्ध हैं। धनेक्सा कॉलेज ERP स्वचालित रूप से छात्रों की 75% उपस्थिति और अंकों के आधार पर छात्रवृत्ति पात्रता सूची तैयार करता है।',
          suggestedActions: [
            'छात्रवृत्ति पात्रता रिपोर्ट बनाएं',
            '75% उपस्थिति सूची जांचें',
          ],
          latencyMs: 148,
        };

      case 'whatsapp_ai':
        return {
          query,
          lang: 'hindi',
          responseText:
            'सृष्टि AI (ShristiAI) सीधे WhatsApp Business Cloud API, कॉलेज पोर्टल और एंटरप्राइज CRM के साथ जुड़ता है। यह ओड़िया, हिंदी और अंग्रेजी में 24/7 छात्र प्रवेश, उपस्थिति और ग्राहक सहायता प्रश्नों का सटीक उत्तर देता है।',
          suggestedActions: [
            'सृष्टि AI एकीकरण देखें',
            'संस्थान के लिए डेमो बुक करें',
          ],
          latencyMs: 130,
        };

      default:
        return {
          query,
          lang: 'hindi',
          responseText:
            'नमस्ते! मैं सृष्टि AI (ShristiAI) हूँ — धनेक्सा टेक्नोलॉजीज द्वारा विकसित ओडिशा का पहला बहुभाषी AI सहायक। मैं कॉलेज ERP, बायोमेट्रिक उपस्थिति, अभिभावक WhatsApp अलर्ट और व्यावसायिक स्वचालन में हिंदी, ओड़िया और अंग्रेजी में आपकी सहायता कर सकता हूँ।',
          suggestedActions: [
            'कॉलेज ERP समाधान देखें',
            'सृष्टि AI डेमो आज़माएं',
            'प्रोजेक्ट पूछताछ भेजें',
          ],
          latencyMs: 118,
        };
    }
  }

  // Explicit Odia language output
  if (lang === 'odia') {
    switch (intent) {
      case 'attendance_notice':
        return {
          query,
          lang: 'odia',
          responseText:
            'ନମସ୍କାର! ଧନେକ୍ସା କଲେଜ୍ ERP ଅଭିଭାବକ ସୂଚନା ସନ୍ଦେଶ:\n\n"ପ୍ରିୟ ଅଭିଭାବକ, ଆପଣଙ୍କ ସନ୍ତାନ ଆଜି କଲେଜ୍‌ରେ ଅନୁପସ୍ଥିତ ଅଛନ୍ତି। ସେମିଷ୍ଟାର ପରୀକ୍ଷା ପାଇଁ ୭୫% ଉପସ୍ଥାନ ବାଧ୍ୟତାମୂଳକ। ବିଶେଷ ସୂଚନା ପାଇଁ କଲେଜ ପ୍ରଶାସନ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ।"\n\nଏହି ସନ୍ଦେଶ ସ୍ୱୟଂଚାଳିତ ଭାବେ WhatsApp ଏବଂ SMS ମାଧ୍ୟମରେ ପ୍ରେରିତ ହୋଇପାରିବ।',
          suggestedActions: [
            'କଲେଜ୍ ERP ଡେମୋ ଅନୁରୋଧ କରନ୍ତୁ',
            'ସ୍ୱୟଂଚାଳିତ WhatsApp ସେଟିଂସ୍ ଦେଖନ୍ତୁ',
            'ଧନେକ୍ସା ଦଳ ସହ କଥା ହୁଅନ୍ତୁ',
          ],
          latencyMs: 142,
        };

      case 'biometric_audit':
        return {
          query,
          lang: 'odia',
          responseText:
            'ବାୟୋମେଟ୍ରିକ୍ ଉପସ୍ଥାନ ଅଡିଟ୍ ରିପୋର୍ଟ (CS ବିଭାଗ):\n\n• 3D ଲାଇଭନେସ୍ ଫେସ୍ ରେକଗ୍ନିସନ୍ ଏବଂ ଜିଓ-ଫେନ୍ସିଂ ମାଧ୍ୟମରେ ୧୦୦% ନକଲି (Proxy) ଉପସ୍ଥାନ ରୋକାଯାଇଛି।\n• ୨ଟି ସନ୍ଦିଗ୍ଧ ଡୁପ୍ଲିକେଟ୍ ଚେକ୍-ଇନ୍ ପ୍ରୟାସକୁ ତୁରନ୍ତ ବ୍ଲକ୍ କରି HOD ଡ୍ୟାସବୋର୍ଡରେ ସୂଚିତ କରାଯାଇଛି।\n• ସମସ୍ତ ଯାଞ୍ଚ ହୋଇଥିବା ଉପସ୍ଥାନ ତଥ୍ୟ AICTE ୭୫% ନିୟମ ଅନୁଯାୟୀ ଅପଡେଟ୍ ରହିଛି।',
          suggestedActions: [
            'ଅଡିଟ୍ ରିପୋର୍ଟ ଡାଉନଲୋଡ୍ କରନ୍ତୁ',
            'ବାୟୋମେଟ୍ରିକ୍ ERP ଡେମୋ ବୁକ୍ କରନ୍ତୁ',
          ],
          latencyMs: 136,
        };

      case 'fee_dues':
        return {
          query,
          lang: 'odia',
          responseText:
            'ଧନେକ୍ସା ERP ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା (WhatsApp ସନ୍ଦେଶ):\n\n"ପ୍ରିୟ ଅଭିଭାବକ, ଆଗାମୀ ସେମିଷ୍ଟାର ପରୀକ୍ଷା ପାଇଁ ବକେୟା ଫି ଦାଖଲ କରିବାର ଶେଷ ତାରିଖ ନିକଟତର ହେଉଛି। ସମୟ ମଧ୍ୟରେ ଫି ଜମା କରି ଛାତ୍ରଙ୍କ ପ୍ରବେଶପତ୍ର (Admit Card) ନିଶ୍ଚିତ କରନ୍ତୁ।"\n\nଏହି ସନ୍ଦେଶ ଗୋଟିଏ କ୍ଲିକ୍‌ରେ ସମସ୍ତ ଅଭିଭାବକଙ୍କୁ ଓଡ଼ିଆ, ହିନ୍ଦୀ ଓ ଇଂରାଜୀରେ ପଠାଯାଇପାରିବ।',
          suggestedActions: [
            'ଅଭିଭାବକ ସନ୍ଦେଶ ପଠାନ୍ତୁ',
            'ଫି ରିମାଇଣ୍ଡର ସେଟିଂସ୍ ଦେଖନ୍ତୁ',
          ],
          latencyMs: 138,
        };

      case 'scholarship':
        return {
          query,
          lang: 'odia',
          responseText:
            'ଓଡ଼ିଶା ରାଜ୍ୟ ସ୍କଲାରସିପ୍ ପୋର୍ଟାଲ୍ ଅଧୀନରେ ମେଧାବୃତ୍ତି, ପ୍ରେରଣା, ଏବଂ ନବକୃଷ୍ଣ ଚୌଧୁରୀ ଯୋଜନା ଉପଲବ୍ଧ। ଧନେକ୍ସା କଲେଜ ERP ସିଧାସଳଖ ଛାତ୍ର ଉପସ୍ଥାନ ଏବଂ ମାର୍କ ରେକର୍ଡକୁ ସ୍କଲାରସିପ୍ ଯୋଗ୍ୟତା ପାଇଁ ଯାଞ୍ଚ କରିଥାଏ।',
          suggestedActions: [
            'ସ୍କଲାରସିପ୍ ରିପୋର୍ଟ ଜେନେରେଟ୍ କରନ୍ତୁ',
            '୭୫% ଉପସ୍ଥାନ ତାଲିକା ଯାଞ୍ଚ କରନ୍ତୁ',
          ],
          latencyMs: 165,
        };

      case 'whatsapp_ai':
        return {
          query,
          lang: 'odia',
          responseText:
            'ସୃଷ୍ଟି AI (ShristiAI) ସିଧାସଳଖ WhatsApp Business Cloud API ଏବଂ କଲେଜ ପୋର୍ଟାଲ୍ ସହ ଯୋଡ଼ି ହୋଇ ଓଡ଼ିଆ, ହିନ୍ଦୀ ଓ ଇଂରାଜୀ ଭାଷାରେ ୨୪×୭ ଛାତ୍ର ଓ ଅଭିଭାବକଙ୍କ ପ୍ରଶ୍ନର ତୁରନ୍ତ ଉତ୍ତର ଦେଇଥାଏ।',
          suggestedActions: [
            'ସୃଷ୍ଟି AI ଇଣ୍ଟିଗ୍ରେସନ୍ ଦେଖନ୍ତୁ',
            'କ୍ୟାମ୍ପସ୍ ଡେମୋ ବୁକ୍ କରନ୍ତୁ',
          ],
          latencyMs: 134,
        };

      default:
        return {
          query,
          lang: 'odia',
          responseText:
            'ନମସ୍କାର! ମୁଁ ସୃଷ୍ଟି AI (ShristiAI) — ଓଡ଼ିଶାର ପ୍ରଥମ ବହୁଭାଷୀ କୃତ୍ରିମ ବୁଦ୍ଧିମତା (AI) ସହାୟକ। ଧନେକ୍ସା ଟେକ୍ନୋଲୋଜିସ୍ ଦ୍ୱାରା ପ୍ରସ୍ତୁତ। ମୁଁ ଶିକ୍ଷା, ବ୍ୟବସାୟ ଏବଂ ପ୍ରଶାସନ କ୍ଷେତ୍ରରେ ଓଡ଼ିଆ, ହିନ୍ଦୀ ଓ ଇଂରାଜୀ ଭାଷାରେ ଆପଣଙ୍କୁ ସହଯୋଗ କରିପାରିବି।',
          suggestedActions: [
            'କଲେଜ ERP ବ୍ୟବସ୍ଥା ବିଷୟରେ ଜାଣନ୍ତୁ',
            'ଆମର ସେବା ସମୂହ ଦେଖନ୍ତୁ',
            'ସୃଷ୍ଟି AI ପାର୍ଟନରସିପ୍ ବିଷୟରେ ପଚାରନ୍ତୁ',
          ],
          latencyMs: 130,
        };
    }
  }

  // Explicit English language output
  switch (intent) {
    case 'attendance_notice':
      return {
        query,
        lang: 'english',
        responseText:
          'Dhanexa College ERP Parent Alert Draft:\n\n"Dear Parent, your ward is marked absent today. Per AICTE/UGC guidelines, a minimum of 75% attendance is mandatory for semester exam eligibility. Please contact the college administration for detailed attendance records."\n\nDispatched automatically via verified WhatsApp & SMS gateways.',
        odiaTranslation:
          'ପ୍ରିୟ ଅଭିଭାବକ, ଆପଣଙ୍କ ସନ୍ତାନ ଆଜି କଲେଜ୍‌ରେ ଅନୁପସ୍ଥିତ ଅଛନ୍ତି। ସେମିଷ୍ଟାର ପରୀକ୍ଷା ପାଇଁ ୭୫% ଉପସ୍ଥାନ ବାଧ୍ୟତାମୂଳକ।',
        suggestedActions: [
          'Request For ERP Demo',
          'Preview WhatsApp Parent Gateway',
        ],
        latencyMs: 118,
      };

    case 'biometric_audit':
      return {
        query,
        lang: 'english',
        responseText:
          'Dhanexa College ERP eliminates proxy attendance through a dual-authentication mechanism: AI-powered facial recognition with 3D liveness detection paired with geofenced biometric kiosks. Attendance data syncs instantly, flagging anomalies for HODs and generating automated UGC/AICTE 75% compliance debarment warnings.',
        odiaTranslation:
          'ଧନେକ୍ସା କଲେଜ ERP ଫେସ୍ ରେକଗ୍ନିସନ ଏବଂ ବାୟୋମେଟ୍ରିକ୍ ସାହାଯ୍ୟରେ ନକଲି ଉପସ୍ଥାନକୁ ସମ୍ପୂର୍ଣ୍ଣ ରୋକିଥାଏ ଏବଂ ଅଭିଭାବକଙ୍କୁ ତୁରନ୍ତ ସୂଚନା ଦିଏ।',
        suggestedActions: [
          'Launch Interactive Attendance Simulator',
          'Book Campus Technical Assessment',
          'Download ERP Feature Matrix',
        ],
        latencyMs: 120,
      };

    case 'fee_dues':
      return {
        query,
        lang: 'english',
        responseText:
          'Dhanexa ERP Fee & Semester Admit Card Broadcast:\n\n"Dear Parent, the deadline for semester examination fees is approaching. Kindly clear pending dues via the institutional portal so your ward’s hall ticket can be generated on schedule."\n\nDelivered simultaneously in English, Odia, and Hindi with instant payment receipt tracking.',
        odiaTranslation:
          'ଆଗାମୀ ସେମିଷ୍ଟାର ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା ଗୋଟିଏ କ୍ଲିକ୍‌ରେ ଅଭିଭାବକଙ୍କୁ WhatsApp ମାଧ୍ୟମରେ ପଠାଯାଇପାରିବ।',
        suggestedActions: [
          'Preview Fee Reminder Flow',
          'Schedule Campus Demo',
        ],
        latencyMs: 122,
      };

    case 'scholarship':
      return {
        query,
        lang: 'english',
        responseText:
          'Under the Odisha State Scholarship Portal (Medhabruti, Prerana, and Nabakrushna Choudhury schemes), Dhanexa College ERP automatically validates student 75% attendance and academic records to generate audit-ready scholarship eligibility lists.',
        odiaTranslation:
          'ଧନେକ୍ସା କଲେଜ ERP ଛାତ୍ର ଉପସ୍ଥାନ ଏବଂ ମାର୍କ ଆଧାରରେ ସ୍କଲାରସିପ୍ ଯୋଗ୍ୟତା ତାଲିକା ପ୍ରସ୍ତୁତ କରିଥାଏ।',
        suggestedActions: [
          'Generate Eligibility Report',
          'Explore College ERP Modules',
        ],
        latencyMs: 126,
      };

    case 'whatsapp_ai':
      return {
        query,
        lang: 'english',
        responseText:
          'ShristiAI is purpose-built for regional linguistic nuance. It integrates directly into WhatsApp Business Cloud API, official college portals, and enterprise CRMs to communicate seamlessly in Odia (Coastal, Sambalpuri/Kosal & Southern dialects), English, and Hindi without translation degradation.',
        odiaTranslation:
          'ସୃଷ୍ଟି AI ଓଡ଼ିଆ, ଇଂରାଜୀ ଏବଂ ହିନ୍ଦୀ ଭାଷାରେ WhatsApp ଏବଂ ୱେବ୍ ପୋର୍ଟାଲ୍ ସହ ସହଜରେ କାର୍ଯ୍ୟ କରିଥାଏ।',
        suggestedActions: [
          'Explore ShristiAI Integration',
          'Schedule Institution Demo',
          'Contact AI Engineering Team',
        ],
        latencyMs: 135,
      };

    default:
      return {
        query,
        lang: 'english',
        responseText:
          'Welcome to Dhanexa Technologies & ShristiAI. We are Odisha’s pioneering AI and digital solutions house, specializing in high-impact Educational ERPs, multilingual voice/text AI agents, bespoke software, and full-spectrum digital marketing. How can we empower your organization today?',
        suggestedActions: [
          'Explore College ERP Solutions',
          'Test Multilingual ShristiAI Demo',
          'Submit Project Enquiry',
        ],
        latencyMs: 110,
      };
  }
}
