import {test} from 'node:test';
import assert from 'node:assert/strict';
import {patchEditorHero,serializeEditorHeroes} from '../app/admin/(panel)/content/hero-editor-state.ts';

const first={editorKey:1,photo:'one',alt:'First'};
const second={editorKey:2,photo:'two',alt:'Second'};
test('an upload follows its editor identity after reorder',()=>{
  assert.deepEqual(patchEditorHero([second,first],1,{photo:'updated'}),[second,{...first,photo:'updated'}]);
});
test('a late response does not overwrite another slide after deletion',()=>{
  assert.deepEqual(patchEditorHero([second],1,{photo:'updated'}),[second]);
});
test('editor identities are never sent to the strict content schema',()=>{
  assert.deepEqual(serializeEditorHeroes([first]),[{photo:'one',alt:'First'}]);
});
