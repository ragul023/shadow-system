import assert from 'node:assert/strict';
import test from 'node:test';
import { ASSET_SLOTS, validateSlotDimensions } from '../../src/modules/assets/assets.routes.js';

test('validateSlotDimensions enforces minimum dimensions per slot', () => {
  const hq = ASSET_SLOTS.find((s) => s.key === 'hq_monarch');
  assert.ok(hq);

  const tooSmall = validateSlotDimensions(hq, 400, 300);
  assert.equal(tooSmall.valid, false);
  assert.ok(tooSmall.reason.includes('800×500px'));

  const valid = validateSlotDimensions(hq, 1200, 760);
  assert.equal(valid.valid, true);
});
