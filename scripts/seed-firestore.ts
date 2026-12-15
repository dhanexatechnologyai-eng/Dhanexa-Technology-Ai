/**
 * Seed Script: Populates Firestore `services`, `portfolio`, and `settings`
 * using the 8 default Dhanexa services, 4 case studies, and baseline site settings.
 *
 * Works on Starter Tier via Firebase Web SDK OR upgraded IAM projects via Admin SDK.
 * Also runnable directly inside /admin -> Services Catalog -> "Seed 8 Default Services".
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp as initClientApp } from 'firebase/app';
import { getFirestore as getClientDb, doc, setDoc } from 'firebase/firestore';
import { getAuth as getClientAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { SERVICES_DATA } from '../src/data/servicesData.ts';
import { CASE_STUDIES } from '../src/data/portfolioData.ts';
import { DEFAULT_SITE_SETTINGS } from '../src/lib/adminService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

async function seedViaClientSdk() {
  const configPath = path.join(rootDir, 'firebase-applet-config.json');
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  const app = initClientApp(firebaseConfig);
  const auth = getClientAuth(app);
  const db = firebaseConfig.firestoreDatabaseId
    ? getClientDb(app, firebaseConfig.firestoreDatabaseId)
    : getClientDb(app);

  const seedEmail = process.env.SEED_ADMIN_EMAIL;
  const seedPass = process.env.SEED_ADMIN_PASSWORD;

  if (!seedEmail || !seedPass) {
    console.log('SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set in environment.');
    console.log('To seed without CLI credentials on Starter Tier:');
    console.log('1. Sign in as Super Admin or Content Admin at /admin');
    console.log('2. Go to Services Catalog -> Click "Seed 8 Default Services"');
    console.log(`Catalog ready: ${SERVICES_DATA.length} services, ${CASE_STUDIES.length} case studies.`);
    process.exit(0);
  }

  await signInWithEmailAndPassword(auth, seedEmail, seedPass);
  const now = new Date().toISOString();

  for (let i = 0; i < SERVICES_DATA.length; i++) {
    const svc = SERVICES_DATA[i];
    await setDoc(
      doc(db, 'services', svc.id),
      {
        ...svc,
        order: i + 1,
        published: true,
        createdAt: svc.createdAt || now,
        updatedAt: now,
        deletedAt: null,
      },
      { merge: true }
    );
  }

  for (let i = 0; i < CASE_STUDIES.length; i++) {
    const study = CASE_STUDIES[i];
    await setDoc(
      doc(db, 'portfolio', study.id),
      {
        ...study,
        order: i + 1,
        published: true,
        createdAt: study.createdAt || now,
        updatedAt: now,
        deletedAt: null,
      },
      { merge: true }
    );
  }

  await setDoc(doc(db, 'settings', 'site'), { ...DEFAULT_SITE_SETTINGS, updatedAt: now }, { merge: true });

  console.log(`Seeded ${SERVICES_DATA.length} services, ${CASE_STUDIES.length} case studies, and default settings.`);
}

seedViaClientSdk().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
