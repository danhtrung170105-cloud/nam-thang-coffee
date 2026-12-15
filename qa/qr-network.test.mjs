import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveQrAddress } from '../frontend/src/lib/qrAddress.js';

test('localhost uses the current Windows address', () => {
  assert.equal(resolveQrAddress('http://localhost:5180', 'http://192.168.1.31:5180'), 'http://192.168.1.31:5180');
});
test('a changed network replaces the previous LAN origin', () => {
  assert.equal(resolveQrAddress('http://192.168.1.31:5180', 'http://10.0.0.25:5180'), 'http://10.0.0.25:5180');
});
test('localhost without a discovered address does not produce an unusable QR', () => {
  assert.equal(resolveQrAddress('http://localhost:5180', null), null);
});
test('a reachable LAN origin works without the Windows helper', () => {
  assert.equal(resolveQrAddress('http://172.20.10.2:5180', null), 'http://172.20.10.2:5180');
});
test('public HTTPS deployment keeps its own origin', () => {
  assert.equal(resolveQrAddress('https://demo.example.com', 'http://192.168.1.31:5180'), 'https://demo.example.com');
});
test('invalid, loopback or credential-bearing runtime URLs are rejected', () => {
  for (const invalid of ['not a url', 'javascript:alert(1)', 'http://localhost:5180', 'http://user:secret@192.168.1.31:5180', 'http://192.168.1.31:5180/wrong']) {
    assert.equal(resolveQrAddress('http://localhost:5180', invalid), null);
  }
});
