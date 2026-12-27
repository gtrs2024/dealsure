// Checks that only real, plain pictures get through.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCleanImage, maxUploadBytes, readImageInfo, uploadProblem } from '../shared/images.ts';

const bytes = (...parts: (string | number[])[]) => Uint8Array.from(parts.flatMap((part) => (typeof part === 'string' ? Array.from(part, (letter) => letter.charCodeAt(0)) : part)));
const two = (value: number) => [value >> 8, value & 255];
const png = (width: number, height: number) => bytes([0x89], 'PNG\r\n', [0x1a, 0x0a, 0, 0, 0, 13], 'IHDR', [0, 0, ...two(width), 0, 0, ...two(height), 8, 6, 0, 0, 0, 0, 0, 0, 0]);

/** A small JPEG skeleton. `extra` goes before the picture, and `after` behind its end. */
const jpeg = (extra: number[] = [], after = '') => bytes(
  [0xff, 0xd8, 0xff, 0xe0, 0, 16], 'JFIF', [0, 1, 1, 0, 0, 1, 0, 1, 0, 0], extra,
  [0xff, 0xc0, 0, 11, 8, ...two(20), ...two(10), 1, 1, 0x11, 0], [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0], [1, 2, 0xff, 0, 3, 0xff, 0xd0, 4], [0xff, 0xd9], after,
);
const asData = (image: Uint8Array, type = 'image/jpeg') => `data:${type};base64,${Buffer.from(image).toString('base64')}`;
const part = (marker: number, content: string) => [0xff, marker, ...two(content.length + 2), ...bytes(content)];

test('a real image is recognised by its bytes', () => {
  assert.deepEqual(readImageInfo(png(300, 200)), { type: 'image/png', width: 300, height: 200 });
  assert.deepEqual(readImageInfo(jpeg()), { type: 'image/jpeg', width: 10, height: 20 });
  assert.deepEqual(readImageInfo(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', [10, 0, 0, 0, 0, 0, 0, 0, 0x2b, 1, 0, 0xc7, 0, 0])), { type: 'image/webp', width: 300, height: 200 });
  assert.equal(uploadProblem(png(1170, 2532)), null);
});

test('anything else is refused, whatever its name says', () => {
  const padding = ' '.repeat(40);
  for (const [what, file] of Object.entries({
    program: bytes('MZ', [0x90, 0], padding), 'Mac program': bytes([0xcf, 0xfa, 0xed, 0xfe], padding), script: bytes('#!/bin/sh\nrm -rf ~', padding),
    'web page': bytes('<!doctype html><script>alert(1)</script>', padding), SVG: bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', padding),
    PDF: bytes('%PDF-1.7', padding), ZIP: bytes('PK', [3, 4], padding), GIF: bytes('GIF89a', padding), 'almost a JPEG': bytes([0xff, 0xd8, 0xff], padding), nothing: bytes(),
  })) assert.match(uploadProblem(file) ?? 'accepted', /not a real/, what);
});

test('an image that would unpack into something huge is refused before it is opened', () => {
  assert.match(uploadProblem(png(60000, 60000))!, /too many pixels/);
  assert.match(uploadProblem(png(12000, 12000))!, /too many pixels/);
  assert.match(uploadProblem(png(0, 10))!, /too many pixels/);
  assert.match(uploadProblem(new Uint8Array(maxUploadBytes + 1))!, /larger than 10 MB/);
});

test('only a plain JPG with nothing hidden in it is kept', () => {
  assert.ok(isCleanImage(asData(jpeg())));
  assert.ok(!isCleanImage(asData(jpeg([], '<script>alert(1)</script>'))), 'code after the end');
  assert.ok(!isCleanImage(asData(jpeg([], 'PK\x03\x04 and a zip \xff\xd9'))), 'a second file that ends like an image');
  assert.ok(!isCleanImage(asData(jpeg(part(0xfe, '<?php system($_GET[1]) ?>')))), 'code in a comment');
  assert.ok(!isCleanImage(asData(jpeg(part(0xe1, 'Exif GPS 19.07N')))), 'where it was taken');
  assert.ok(!isCleanImage(asData(png(10, 10))), 'a PNG called a JPG');
  assert.ok(!isCleanImage(asData(jpeg(), 'image/svg+xml')));
  assert.ok(!isCleanImage(`${asData(jpeg())}" onerror="alert(1)`));
  for (const wrong of ['https://evil.example/a.jpg', 'data:text/html,<script>1</script>', '', null, undefined, { length: 1 }]) assert.ok(!isCleanImage(wrong));
});
