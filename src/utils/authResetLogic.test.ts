import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPasswordResetContinueUrl,
  classifyGoogleSignInError,
  formatFirebaseAuthError,
  parsePortalResetUrlParams,
  validateFirebaseConfig,
  validateNewPasswordPair,
  validateResetEmailInput,
} from './authResetLogic.ts';

test('parsePortalResetUrlParams extracts oobCode, resetVerified, and normalized email', () => {
  const oob = parsePortalResetUrlParams('?mode=resetPassword&oobCode=RESET-CODE-99');
  assert.equal(oob.oobCode, 'RESET-CODE-99');
  assert.equal(oob.resetVerified, false);

  const verified = parsePortalResetUrlParams('?resetVerified=1&email=User%40Dhanexa.Site');
  assert.equal(verified.oobCode, null);
  assert.equal(verified.resetVerified, true);
  assert.equal(verified.email, 'user@dhanexa.site');

  const unrelated = parsePortalResetUrlParams('?mode=verifyEmail&oobCode=IGNORED');
  assert.equal(unrelated.oobCode, null);
  assert.equal(unrelated.resetVerified, false);
});

test('buildPasswordResetContinueUrl formats origin and encoded email cleanly', () => {
  assert.equal(
    buildPasswordResetContinueUrl('https://dhanexa.site/', 'Alice@Org.com'),
    'https://dhanexa.site/?resetVerified=1&email=alice%40org.com'
  );
  assert.equal(buildPasswordResetContinueUrl('', 'alice@org.com'), undefined);
});

test('validateResetEmailInput and validateNewPasswordPair enforce clean validation rules', () => {
  assert.equal(validateResetEmailInput('').valid, false);
  assert.equal(validateResetEmailInput('not-an-email').valid, false);
  const okEmail = validateResetEmailInput('  Priya@College.edu.in ');
  assert.equal(okEmail.valid, true);
  assert.equal(okEmail.normalizedEmail, 'priya@college.edu.in');

  assert.equal(validateNewPasswordPair('12345', '12345').valid, false);
  assert.equal(validateNewPasswordPair('secret123', 'secret123').valid, false);
  assert.equal(validateNewPasswordPair('Secret123', 'Secret124').valid, false);
  assert.equal(validateNewPasswordPair('Secret123', 'Secret123').valid, true);
});

test('formatFirebaseAuthError maps Firebase Auth error codes to user-friendly messages', () => {
  assert.match(
    formatFirebaseAuthError({ code: 'auth/invalid-credential' }),
    /Forgot password/i
  );
  assert.equal(
    formatFirebaseAuthError({ code: 'auth/user-not-found' }),
    formatFirebaseAuthError({ code: 'auth/wrong-password' })
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/email-already-in-use' }),
    /Unable to complete registration/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/expired-action-code' }),
    /expired/i
  );
  assert.match(
    formatFirebaseAuthError(new Error('Firebase: Error (auth/too-many-requests).')),
    /wait a few minutes/i
  );
  assert.equal(
    formatFirebaseAuthError(new Error('Firebase: Custom message')),
    'Custom message'
  );
  assert.match(
    formatFirebaseAuthError(
      { code: 'auth/unauthorized-domain' },
      'Fallback',
      'dhanexatechnologies.site',
      'inspiring-bank-wbcxw'
    ),
    /dhanexatechnologies\.site.*Authorized domains.*inspiring-bank-wbcxw/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/popup-blocked' }),
    /allow popups/i
  );
});

test('validateFirebaseConfig and classifyGoogleSignInError verify config and popup failures', () => {
  assert.deepEqual(
    validateFirebaseConfig({
      apiKey: 'AIzaTest',
      authDomain: 'demo.firebaseapp.com',
      projectId: 'inspiring-bank-wbcxw',
      appId: '1:123:web:abc',
      firestoreDatabaseId: 'db-id',
    }),
    { valid: true, missingKeys: [] }
  );

  const invalid = validateFirebaseConfig({ apiKey: 'AIzaTest', projectId: '' });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.missingKeys.includes('authDomain'));
  assert.ok(invalid.missingKeys.includes('projectId'));

  const unauth = classifyGoogleSignInError(
    { code: 'auth/unauthorized-domain' },
    'dhanexatechnologies.site',
    'inspiring-bank-wbcxw'
  );
  assert.equal(unauth.isConfigurationError, true);
  assert.equal(unauth.isUserCancellation, false);
  assert.match(unauth.message, /dhanexatechnologies\.site/);

  const cancelled = classifyGoogleSignInError({ code: 'auth/popup-closed-by-user' });
  assert.equal(cancelled.isUserCancellation, true);
  assert.equal(cancelled.isConfigurationError, false);
});
