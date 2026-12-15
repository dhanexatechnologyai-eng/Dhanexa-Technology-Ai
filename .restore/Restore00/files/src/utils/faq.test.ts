import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAQ_ITEMS, FAQ_CATEGORIES } from '../data/faqData.ts';

test('FAQ data has valid categories and non-empty items', () => {
  assert.ok(FAQ_CATEGORIES.length >= 4, 'Should have at least 4 category filters');
  assert.ok(FAQ_ITEMS.length >= 6, 'Should have at least 6 FAQ items');

  for (const item of FAQ_ITEMS) {
    assert.ok(item.id.length > 0, 'Every FAQ item must have an id');
    assert.ok(item.question.length > 10, 'Every question must be descriptive');
    assert.ok(item.answer.length > 20, 'Every answer must provide a meaningful explanation');
    assert.ok(Array.isArray(item.tags) && item.tags.length > 0, 'Every item must have tags');
  }
});

test('FAQ filtering by category filters accurately', () => {
  const erpItems = FAQ_ITEMS.filter((item) => item.category === 'college-erp');
  assert.ok(erpItems.length >= 2, 'Should have multiple College ERP items');
  for (const item of erpItems) {
    assert.equal(item.category, 'college-erp');
  }
});

test('FAQ search query matches questions, answers, and tags', () => {
  const query = 'whatsapp';
  const matches = FAQ_ITEMS.filter((item) => {
    const q = query.toLowerCase();
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  assert.ok(matches.length >= 1, 'Should find at least 1 FAQ item mentioning WhatsApp');
  const alertItem = matches.find((m) => m.id === 'erp-whatsapp-alerts');
  assert.ok(alertItem, 'Should find erp-whatsapp-alerts question');
});
