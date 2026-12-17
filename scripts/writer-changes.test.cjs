const {test}=require('node:test');
const assert=require('node:assert/strict');
const {diff}=require('../assets/writer-changes.js');

function compare(before,after) {
  const parts=diff(before,after);
  assert.equal(parts.filter(p=>p.type!=='added').map(p=>p.text).join(''),before);
  assert.equal(parts.filter(p=>p.type!=='removed').map(p=>p.text).join(''),after);
  return parts;
}

test('long posts retain unchanged words between scattered grammar and punctuation edits',()=>{
  const middle='The same words, links and paragraph content remain here.\n'.repeat(100);
  const before='I spend three months. '+middle+'It has to added. '+middle+'Finally we finish';
  const after='I spent three months. '+middle+'It has to be added. '+middle+'Finally, we finish.';
  const parts=compare(before,after);
  assert.equal(parts.filter(p=>p.type==='removed').map(p=>p.text).join(''),'spend');
  assert.equal(parts.filter(p=>p.type==='added').map(p=>p.text).join(''),'spentbe ,.');
  assert.ok(parts.filter(p=>p.type==='same').reduce((n,p)=>n+p.text.length,0)>middle.length*2);
});

test('large comparisons preserve Unicode, repeated words and paragraph breaks in both directions',()=>{
  const before=Array.from({length:450},(_,i)=>`Paragraph ${i}: café, 光 and repeated repeated words.\n`).join('');
  const after=before.replace('Paragraph 0:', 'Paragraph zero:').replace('Paragraph 200:', 'Section 200:').replace('Paragraph 449:', 'Paragraph last:');
  for(const [a,b] of [[before,after],[after,before]]) {
    const parts=compare(a,b);
    assert.ok(parts.filter(p=>p.type!=='same').every(p=>p.text.length<20));
  }
});

test('large insertion-only and deletion-only comparisons reconstruct their input',()=>{
  const before='Keep this paragraph.\n'.repeat(400);
  compare('',before);compare(before,'');compare(before,before);
});

test('unrelated long documents fall back within bounded search work',()=>{
  const parts=compare('old '.repeat(2000),'new '.repeat(2000));
  assert.ok(parts.some(p=>p.type==='removed'));
  assert.ok(parts.some(p=>p.type==='added'));
});

test('comparison retains both originals, including punctuation, Unicode and whitespace',()=>{
  for(const [before,after] of [['',''],['old',''],['','new'],['The old words.','The new words!'],['one\ntwo','one\n\ntwo'],['你好 café 🌱','你好 café 🌿'],['repeat repeat end','repeat end'],['a '.repeat(600),'b '.repeat(600)]]) {
    const parts=diff(before,after);
    assert.equal(parts.filter(p=>p.type!=='added').map(p=>p.text).join(''),before);
    assert.equal(parts.filter(p=>p.type!=='removed').map(p=>p.text).join(''),after);
    if(before===after)assert.ok(parts.every(p=>p.type==='same'));
  }
});
test('separate edits preserve unchanged text between them',()=>{
  assert.deepEqual(diff('An old sentence with a full stop.','An edited sentence with a full stop!'),[
    {type:'same',text:'An '},{type:'removed',text:'old'},{type:'added',text:'edited'},
    {type:'same',text:' sentence with a full stop'},{type:'removed',text:'.'},{type:'added',text:'!'}
  ]);
});
