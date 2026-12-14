import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScanRequestBody, isAllowedModel } from './scanRequest.js';

test('only Gemini model ids are accepted', () => {
  assert.ok(isAllowedModel('gemini-3.5-flash-lite'));
  assert.ok(!isAllowedModel('text-embedding-004'));
  assert.ok(!isAllowedModel('gemini-x/../../other'));
  assert.ok(!isAllowedModel(undefined));
});

test('the request carries the prompt, image and JSON schema', () => {
  const body = buildScanRequestBody({ imageBase64: 'AAA', mimeType: 'image/jpeg', categories: ['groceries'] });
  assert.match(body.contents[0].parts[0].text, /groceries/);
  assert.equal(body.contents[0].parts[1].inlineData.data, 'AAA');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
});
