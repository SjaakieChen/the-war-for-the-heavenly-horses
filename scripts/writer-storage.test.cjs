const {test}=require('node:test'),assert=require('node:assert/strict');
const {store}=require('../assets/writer-sync.js');
function storage(legacy,current){
  const values=new Map([['legacy',JSON.stringify(legacy)],['current',JSON.stringify(current)]]);
  return {getItem:k=>values.get(k)||null,removeItem:k=>values.delete(k),setItem(k,v){
    if(values.has('legacy'))throw Object.assign(new Error('full'),{name:'QuotaExceededError'});
    values.set(k,v);
  }};
}
test('quota recovery removes only an identical legacy export and retains complete history',()=>{
  const state={drafts:[{id:'one',text:'current',savedVersions:[{text:'older'}]}],deleted:['two']};
  const s=storage({...state,active:'one'},state);
  store(s,'backup',JSON.stringify(state),'legacy','current');
  assert.equal(s.getItem('legacy'),null);
  assert.deepEqual(JSON.parse(s.getItem('current')),state);
  assert.deepEqual(JSON.parse(s.getItem('backup')),state);
});
test('quota recovery refuses to discard distinct writing, history or deletion records',()=>{
  const state={drafts:[{id:'one',text:'current',savedVersions:[{text:'older'}]}],deleted:['two']};
  for(const legacy of [{...state,drafts:[{id:'one',text:'different'}]},
    {...state,drafts:[{...state.drafts[0],savedVersions:[{text:'unique'}]}]},
    {...state,deleted:['three']}]){
    const s=storage(legacy,state);
    assert.throws(()=>store(s,'backup','new','legacy','current'),{name:'QuotaExceededError'});
    assert.deepEqual(JSON.parse(s.getItem('legacy')),legacy);
    assert.deepEqual(JSON.parse(s.getItem('current')),state);
  }
});
