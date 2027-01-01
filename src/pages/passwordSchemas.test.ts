import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getPasswordCategoryConfig, PASSWORD_CATEGORIES } from './passwordSchemas.ts';

describe('password category configuration', () => {
  it('keeps Utilities & Others first-class and defaulted without extra fields', () => {
    assert.equal(getPasswordCategoryConfig().id, 'utilities_others');
    assert.deepEqual(getPasswordCategoryConfig().fields, []);
  });

  it('defines all ten categories and unique IDs', () => {
    assert.equal(PASSWORD_CATEGORIES.length, 10);
    assert.equal(new Set(PASSWORD_CATEGORIES.map((item) => item.id)).size, 10);
  });

  it('gives every category a distinct visual treatment and icon', () => {
    assert.equal(
      new Set(PASSWORD_CATEGORIES.map((item) => item.cardBorderClass)).size,
      PASSWORD_CATEGORIES.length,
    );
    assert.ok(PASSWORD_CATEGORIES.every((item) => item.icon && item.iconClass));
  });

  it('marks sensitive category-specific fields for masked input', () => {
    const finance = getPasswordCategoryConfig('finance_banking');
    assert.deepEqual(
      finance.fields.filter((field) => field.type === 'secret').map((field) => field.key),
      ['transactionPin', 'securityAnswer'],
    );
  });
});
