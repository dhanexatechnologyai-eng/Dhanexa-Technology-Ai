/**
 * One-time Super Admin Bootstrap Script
 *
 * Uses BOOTSTRAP_SUPER_ADMIN_EMAIL from .env to initialize the first super_admin.
 * Note on Starter Tier projects:
 * If running against an AI Studio Starter Tier Firebase project (no Cloud IAM billing),
 * server-side Firebase Admin SDK calls to getFirestore()/setCustomUserClaims() require IAM.
 * Therefore, this script checks if Google ADC/service account credentials exist; if on
 * Starter Tier without service account IAM, it prepares the authenticated user bootstrap
 * instructions for the one-time atomic bootstrap built into /admin.
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

async function run() {
  const email = (
    process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL ||
    process.argv[2] ||
    'dhanexatechnologyai@gmail.com'
  ).trim();

  const configPath = path.join(rootDir, 'firebase-applet-config.json');
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath || !fs.existsSync(credPath)) {
    console.log('===============================================================');
    console.log('Starter Tier Project Detected (No Service Account IAM JSON found)');
    console.log('===============================================================');
    console.log(`Configured bootstrap email: ${email}`);
    console.log('Steps to initialize your first Super Admin securely:');
    console.log('1. Set VITE_BOOTSTRAP_SUPER_ADMIN_EMAIL in .env to:', email);
    console.log('2. Start the portal (npm run dev) and open /admin.');
    console.log(`3. Sign in with ${email}.`);
    console.log('4. Click "Initialize First Super Admin" to atomically create');
    console.log('   admins/{uid} (role: super_admin) and settings/bootstrap.');
    console.log('===============================================================');
    process.exit(0);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(credPath, 'utf-8'));
  if (!getApps().length) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId: firebaseConfig.projectId,
    });
  }

  const auth = getAuth();
  const db = firebaseConfig.firestoreDatabaseId
    ? getFirestore(firebaseConfig.firestoreDatabaseId)
    : getFirestore();

  const bootstrapDoc = await db.doc('settings/bootstrap').get();
  if (bootstrapDoc.exists) {
    console.log('Bootstrap already completed:', bootstrapDoc.data());
    process.exit(0);
  }

  const userRecord = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(userRecord.uid, { role: 'super_admin' });

  const now = new Date().toISOString();
  const batch = db.batch();
  batch.set(db.doc(`admins/${userRecord.uid}`), {
    uid: userRecord.uid,
    email: userRecord.email || email,
    displayName: userRecord.displayName || email.split('@')[0],
    role: 'super_admin',
    active: true,
    createdAt: now,
    updatedAt: now,
    createdBy: userRecord.uid,
  });
  batch.set(db.doc('settings/bootstrap'), {
    id: 'bootstrap',
    superAdminUid: userRecord.uid,
    superAdminEmail: userRecord.email || email,
    initializedAt: now,
    updatedAt: now,
  });
  await batch.commit();

  console.log(`Super Admin custom claim + Firestore doc initialized for ${email} (${userRecord.uid}).`);
}

run().catch((err) => {
  console.error('Bootstrap failed:', err.message);
  process.exit(1);
});
