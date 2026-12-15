import test from 'node:test';
import assert from 'node:assert/strict';
import { detectShristiIntent, getShristiResponse } from './shristiAiEngine.ts';

test('detectShristiIntent classifies Odia, English, and Hindi institutional queries accurately', () => {
  assert.equal(
    detectShristiIntent('ସେମେଷ୍ଟର ୭୫% କମ୍ ଉପସ୍ଥିତି ଥିବା ଛାତ୍ରମାନଙ୍କ ପାଇଁ ଓଡ଼ିଆରେ ନୋଟିସ୍ ଲେଖନ୍ତୁ।'),
    'attendance_notice'
  );
  assert.equal(
    detectShristiIntent('Audit college biometric attendance logs for the CS Department and flag proxies'),
    'biometric_audit'
  );
  assert.equal(
    detectShristiIntent('କଲେଜ ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା ଅଭିଭାବକଙ୍କୁ କିପରି ପଠାଯିବ?'),
    'fee_dues'
  );
  assert.equal(
    detectShristiIntent('कॉलेज उपस्थिति और छात्र रिकॉर्ड कैसे ट्रैक करें?'),
    'attendance_notice'
  );
});

test('getShristiResponse outputs authentic Devanagari Hindi when lang is hindi regardless of source script', () => {
  const queries = [
    'ସେମେଷ୍ଟର ୭୫% କମ୍ ଉପସ୍ଥିତି ଥିବା ଛାତ୍ରମାନଙ୍କ ପାଇଁ ଓଡ଼ିଆରେ ନୋଟିସ୍ ଲେଖନ୍ତୁ।',
    'Audit college biometric attendance logs for the CS Department and flag proxies',
    'କଲେଜ ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା ଅଭିଭାବକଙ୍କୁ କିପରି ପଠାଯିବ?',
    'Tell me about Dhanexa',
  ];

  for (const q of queries) {
    const res = getShristiResponse(q, 'hindi');
    assert.equal(res.lang, 'hindi');
    assert.match(res.responseText, /[\u0900-\u097F]/, `Expected Hindi Devanagari output for query: ${q}`);
    assert.ok(!res.responseText.includes('Welcome to Dhanexa Technologies'));
  }
});

test('getShristiResponse outputs authentic Odia script when lang is odia and English when lang is english', () => {
  const auditPrompt = 'Audit college biometric attendance logs for the CS Department and flag proxies';

  const odiaRes = getShristiResponse(auditPrompt, 'odia');
  assert.equal(odiaRes.lang, 'odia');
  assert.match(odiaRes.responseText, /[\u0B00-\u0B7F]/);

  const engRes = getShristiResponse(auditPrompt, 'english');
  assert.equal(engRes.lang, 'english');
  assert.match(engRes.responseText, /Dhanexa College ERP/i);
  assert.ok(engRes.odiaTranslation && /[\u0B00-\u0B7F]/.test(engRes.odiaTranslation));
});
