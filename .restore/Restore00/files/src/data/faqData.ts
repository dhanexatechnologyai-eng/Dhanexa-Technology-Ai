export interface FAQItem {
  id: string;
  category: 'college-erp' | 'software-services' | 'shristi-ai' | 'implementation-security';
  question: string;
  answer: string;
  tags: string[];
  featured?: boolean;
}

export interface FAQCategory {
  id: string;
  label: string;
  description: string;
}

export const FAQ_CATEGORIES: FAQCategory[] = [
  { id: 'all', label: 'All Questions', description: 'Complete knowledge base across ERP, software, and AI' },
  { id: 'college-erp', label: 'College ERP & Attendance', description: 'Biometric terminals, proxy elimination, and campus management' },
  { id: 'software-services', label: 'Software & Cloud Services', description: 'Custom web, mobile, GST billing, and enterprise suites' },
  { id: 'shristi-ai', label: 'ShristiAI & Regional AI', description: 'Native Odia language bots, student counseling, and automation' },
  { id: 'implementation-security', label: 'Deployment & Security', description: 'Implementation timelines, hardware integration, and data privacy' },
];

export const FAQ_ITEMS: FAQItem[] = [
  {
    id: 'erp-anti-proxy',
    category: 'college-erp',
    question: 'How does Dhanexa’s College ERP prevent proxy attendance and buddy punching?',
    answer: 'Our biometric face attendance terminals deploy 3D optical liveness detection and anti-spoofing neural models that analyze micro-facial contours and eye blink signatures in under 300 milliseconds. This completely eliminates buddy punching, proxy check-ins using photographs or recorded video screens, and manual paper register manipulation.',
    tags: ['Biometrics', 'Anti-Proxy', 'Face Scan', 'Security'],
    featured: true,
  },
  {
    id: 'erp-turnstile-hardware',
    category: 'college-erp',
    question: 'Can the ERP integrate with our campus’s existing turnstiles, gates, and biometric hardware?',
    answer: 'Yes. The system is built with an open hardware bridge supporting industry protocols including Wiegand, TCP/IP, RS485, and ONVIF optical sensors. Whether your campus currently uses RFID smartcards, flap barriers, tripod turnstiles, or existing network cameras, Dhanexa integrates seamlessly without requiring institutions to scrap their past capital investments.',
    tags: ['Hardware Integration', 'Turnstiles', 'RFID', 'Gate Control'],
    featured: true,
  },
  {
    id: 'erp-whatsapp-alerts',
    category: 'college-erp',
    question: 'How do automated WhatsApp notifications work for parents and guardians?',
    answer: 'Whenever a student is flagged absent or late past the morning grace period (e.g., 9:15 AM), our cloud notification worker dispatches an immediate verified WhatsApp alert directly to the registered parent’s mobile. The message clearly mentions the timestamp, current monthly attendance percentage, and warns before semester debarment thresholds are breached.',
    tags: ['WhatsApp', 'Parent Alerts', 'Attendance SMS', 'Student Safety'],
    featured: true,
  },
  {
    id: 'erp-offline-resilience',
    category: 'college-erp',
    question: 'What happens if campus Wi-Fi or broadband connectivity drops during peak morning check-in?',
    answer: 'All Dhanexa edge recognition hardware and localized kiosk units operate with local offline buffering. Scans are cryptographically hashed and verified locally on the edge device with zero delay. As soon as connectivity returns, the local terminal automatically replicates and reconciles the records with the cloud database with zero data loss.',
    tags: ['Offline Mode', 'Network Resilience', 'Edge Computing', 'Fault Tolerance'],
  },
  {
    id: 'software-services-scope',
    category: 'software-services',
    question: 'What custom software engineering services does Dhanexa provide beyond College ERP?',
    answer: 'Dhanexa Technologies is a full-spectrum engineering partner. Our verticals include multi-depot GST billing & inventory suites, high-speed headless e-commerce stores, custom mobile applications (React Native & Flutter), enterprise web applications, technical SEO engines, and performance growth marketing for institutions and businesses across Eastern India.',
    tags: ['Custom Software', 'GST Billing', 'Web Development', 'Mobile Apps'],
    featured: true,
  },
  {
    id: 'shristi-ai-odia-capabilities',
    category: 'shristi-ai',
    question: 'What is ShristiAI and how does it support Odia and regional language interactions?',
    answer: 'ShristiAI is our proprietary regional language AI engine specifically fine-tuned for Odia linguistics, colloquial phrasing, and Romanized script (Odia written in English letters). Colleges and businesses use it to power 24/7 admission counselor bots, student grievance desks, and citizen service workflows that communicate fluently in both Odia and English.',
    tags: ['ShristiAI', 'Odia NLP', 'Multilingual', 'Chatbots'],
    featured: true,
  },
  {
    id: 'implementation-timeline',
    category: 'implementation-security',
    question: 'How long does a complete campus ERP deployment take from agreement to go-live?',
    answer: 'A standard campus deployment for institutions with 1,500 to 5,000 students typically completes in 7 to 14 working days. This includes legacy database migration (importing student profiles, semester schemes, faculty assignments), gate hardware mounting and calibration, administrative staff onboarding, and parent directory verification.',
    tags: ['Deployment Timeline', 'Onboarding', 'Data Migration'],
  },
  {
    id: 'student-data-privacy',
    category: 'implementation-security',
    question: 'How is student data privacy and biometric security protected?',
    answer: 'We strictly adhere to zero-raw-photo biometric policies: our camera sensors extract irreversible, encrypted mathematical facial vector representations (embeddings) rather than storing raw biometric face photographs. All student records are hosted on ISO 27001 and SOC-2 compliant Tier-4 Indian cloud servers, adhering to AICTE and UGC guidelines.',
    tags: ['Data Privacy', 'Encryption', 'Biometric Security', 'ISO Compliance'],
    featured: true,
  },
  {
    id: 'pricing-and-demo-booking',
    category: 'implementation-security',
    question: 'How does Dhanexa price its solutions and how can we schedule an on-campus demonstration?',
    answer: 'We provide transparent institutional pricing based on active student tier volumes, with zero hidden maintenance fees and complimentary hardware calibration. You can schedule an interactive on-campus demonstration by clicking "Request a Demo" on this website, calling our Bhubaneswar office at +91 82801 16812, or pinging us directly on WhatsApp.',
    tags: ['Pricing', 'Live Demo', 'O-Hub Bhubaneswar', 'Consultation'],
  },
];
