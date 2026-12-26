import test from 'node:test';
import assert from 'node:assert/strict';
import { needsSession } from '../src/services/sessionRules.ts';

const page = 'https://empresa.example/Frm_Main';

test('la sesión va a los servicios de esta instalación', () => {
  for (const url of ['/api/WebGetSalesInvoices?year=2026', 'https://empresa.example/api/api/gestdoc/list?entity=X', '/api/gestdoc/users/3/photoPerfil.jpg'])
    assert.equal(needsSession(url, '/api/', page), true, url);
  assert.equal(needsSession('/WebGetSalesInvoices', '/', page), true);
  assert.equal(needsSession('https://back.example:8083/WebGetTasks', 'https://back.example:8083/', page), true);
});

test('nunca sale a otra web, a otro puerto ni a archivos de la página', () => {
  for (const url of ['https://otra.example/api/WebGetTasks', 'https://empresa.example.malo.example/api/x', '//otra.example/api/x', 'blob:https://empresa.example/1', 'data:text/plain,x', '/apis/x', '/logos/logo.png', 'http://localhost:9100/printer'])
    assert.equal(needsSession(url, '/api/', page), false, url);
  assert.equal(needsSession('https://back.example/WebGetTasks', 'https://back.example:8083/', page), false);
});

test('ni a la entrada, la instalación o el Portal', () => {
  for (const path of ['WebLoginUser', 'WebPasswordRecovery', 'WebPasswordRecoveryConfirm', 'WebTpv/quickLogin', 'WebGetCompanyBrand', 'WebAppVersion', 'WebPortalTasks?token=x', 'WebPortalInspections/list', 'WebRequestPortalLink', 'api/installation/status', 'WebPushPairing/ABC'])
    assert.equal(needsSession(`/api/${path}`, '/api/', page), false, path);
  assert.equal(needsSession('/api/WebLoginUserOther', '/api/', page), true);
});
