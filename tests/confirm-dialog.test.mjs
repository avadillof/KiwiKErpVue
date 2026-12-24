import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

test('solo App.vue monta el diálogo de confirmación: con otro, se pregunta y se ejecuta dos veces', () => {
    const found = readdirSync('src', { recursive: true }).map(f => String(f).replaceAll('\\', '/'))
        .filter(f => f.endsWith('.vue') && /<(ConfirmDialog|confirm-dialog)[\s/>]/.test(readFileSync(`src/${f}`, 'utf8').replace(/<!--[\s\S]*?-->/g, '')));
    assert.deepEqual(found, ['App.vue']);
});
