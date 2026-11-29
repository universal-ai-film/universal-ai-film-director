'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateLocalReferences}=require('../package/validate-package.js');
function check(target){
 const files=['SKILL.md','references/guide.md','assets/template.md'];
 validateLocalReferences(files,f=>f==='references/guide.md'?'[link]('+target+')':'');
}
test('isolated references resolve from the containing document',()=>{
 check('../assets/template.md#section');check('https://example.org');check('#section');
});
test('isolated references reject missing and escaping files',()=>{
 for(const target of ['missing.md','../../README.md','/assets/template.md','C:/assets/template.md','..\\assets\\template.md'])
  assert.throws(()=>check(target),/isolated/);
});
