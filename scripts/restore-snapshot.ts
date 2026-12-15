/**
 * CLI Backup Restore Script
 *
 * Restores Firestore collections from a downloaded Dhanexa backup JSON snapshot
 * (or restores baseline catalog defaults when `--defaults` is passed).
 * Usage:
 *   tsx scripts/restore-snapshot.ts ./path/to/dhanexa-backup.json
 *   tsx scripts/restore-snapshot.ts --defaults
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { validateBackupPayload } from '../src/utils/adminLogic.ts';
import { SERVICES_DATA } from '../src/data/servicesData.ts';
import { CASE_STUDIES } from '../src/data/portfolioData.ts';
import { DEFAULT_SITE_SETTINGS } from '../src/lib/adminService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

async function run() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: tsx scripts/restore-snapshot.ts <backup.json | --defaults>');
    process.exit(1);
  }

  let payload: any;
  if (arg === '--defaults') {
    payload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      collections: {
        services: SERVICES_DATA,
        portfolio: CASE_STUDIES,
        settings: { site: DEFAULT_SITE_SETTINGS },
        leads: [],
        partners: [],
      },
    };
  } else {
    const raw = fs.readFileSync(path.resolve(process.cwd(), arg), 'utf-8');
    payload = JSON.parse(raw);
    const check = validateBackupPayload(payload);
    if (!check.valid) {
      console.error('Invalid backup file:', check.error);
      process.exit(1);
    }
  }

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env to run CLI restore,');
    console.log('or use the built-in Backup & Restore Center inside /admin -> Site & Restore.');
    process.exit(0);
  }

  const configPath = path.join(rootDir, 'firebase-applet-config.json');
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);

  await signInWithEmailAndPassword(auth, email, password);
  const now = new Date().toISOString();
  let count = 0;

  for (const svc of payload.collections.services || []) {
    await setDoc(doc(db, 'services', svc.id), { ...svc, updatedAt: now });
    count++;
  }
  for (const study of payload.collections.portfolio || []) {
    await setDoc(doc(db, 'portfolio', study.id), { ...study, updatedAt: now });
    count++;
  }
  if (payload.collections.settings?.site) {
    await setDoc(doc(db, 'settings', 'site'), {
      ...payload.collections.settings.site,
      id: 'site',
      updatedAt: now,
    });
    count++;
  }
  for (const lead of payload.collections.leads || []) {
    await setDoc(doc(db, 'leads', lead.id), { ...lead, updatedAt: now });
    count++;
  }
  for (const partner of payload.collections.partners || []) {
    await setDoc(doc(db, 'partners', partner.id), { ...partner, updatedAt: now });
    count++;
  }

  console.log(`Restored ${count} Firestore documents successfully.`);
}

run().catch((err) => {
  console.error('Restore failed:', err.message);
  process.exit(1);
});
