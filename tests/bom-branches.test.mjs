import { test } from 'node:test';
import assert from 'node:assert/strict';
import { branchText, innerBranches, innerBranchText, repeatedComponents, viaText } from '../src/services/Fabricacion/bomBranches.ts';

const screw = q => ({ componentId: 1, componentCode: 'TOR', quantity: q });
test('un componente directo que también está dentro de un conjunto se conserva y se suma por rama', () => {
    const lines = [screw(4), { componentId: 2, componentCode: 'CONJ', quantity: 2, children: [screw(3), { componentId: 3, componentCode: 'INT', quantity: 1, children: [screw(0.5)] }] }];
    assert.deepEqual(innerBranches(lines).get('1'), [{ origin: 'CONJ', quantity: 7 }]);
    assert.equal(innerBranchText(innerBranches(lines).get('1')), '7 en CONJ');
    assert.deepEqual(repeatedComponents(lines), []);
    assert.deepEqual(repeatedComponents([screw(4), screw(1)]), ['TOR']);
});
test('las ramas de una OF se explican solo si hay más de una', () => {
    assert.equal(branchText([{ via: null, quantity: '2', sequence: 10 }, { via: 'CONJ', quantity: '1.5', sequence: 20 }]), '2 directo (fase 10)\n1,5 en CONJ (fase 20)');
    assert.equal(branchText([{ via: 'CONJ', quantity: '2', sequence: 10 }]), '');
});
test('una línea de la OF dice de qué conjunto fantasma sale y con qué revisión', () => {
    assert.equal(viaText({ via: 'BLOQUE > INTERIOR', viaRevision: '01 > 02' }), 'En BLOQUE > INTERIOR (rev. 01 > 02)');
    assert.equal(viaText({ via: null }), '');
});
