(() => {
  'use strict';
  const $=id=>document.getElementById(id), core=BlogWriter;
  const key='heavenly-horses-writing-desk-v1', backupKey=key+'-backup';
  const syncKey=key+'-synced-v3', sync=BlogDraftSync;
  const store=(name,value)=>sync.store(localStorage,name,value,key,syncKey);
  let deletedDrafts=new Set(), baseline=[], saveQueue=Promise.resolve();
  let drafts=[], active, published=[], selectionRange=null, saveFailed=false;
  let publishedPreview=null, previewPath='';
  const newDraft=()=>({id:crypto.randomUUID(),kind:'post',title:'',quote:'',doc:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
  function acceptDraft(d) {
    return d && typeof d.id==='string' && typeof d.title==='string' && typeof d.quote==='string' && ['post','page'].includes(d.kind) && core.validNotes(d.notes || []) && (core.validDocument(d.doc) || typeof d.body==='string');
  }
  function restore(value) {
    if(!value || !Array.isArray(value.drafts) || !value.drafts.every(acceptDraft)) throw new Error('Invalid draft backup.');
    drafts=value.drafts.map(d=>({...d,doc:d.doc || core.plainDocument(d.body)})); active=value.active;
  }
  try {
    const saved=localStorage.getItem(syncKey) || localStorage.getItem(key);
    let state={};
    if(saved) { try { state=JSON.parse(saved);restore(state); } catch { state=JSON.parse(localStorage.getItem(backupKey));restore(state); } }
    deletedDrafts=new Set(state.deleted || []);
    drafts=drafts.filter(d=>!deletedDrafts.has(d.id));baseline=structuredClone(drafts);
    active=sessionStorage.getItem(key+'-active') || active;
    previewPath=sessionStorage.getItem(key+'-published-preview') || '';
  } catch { $('index-status').textContent='Could not read stored drafts. Check this browser’s storage before continuing.'; saveFailed=true; }
  let initialPlaceholder='';
  if(!drafts.length) {const blank=newDraft();initialPlaceholder=blank.id;drafts.push(blank);}
  if(!drafts.some(d=>d.id===active)) active=drafts[0].id;
  const current=()=>publishedPreview || drafts.find(d=>d.id===active);
  function leavePublishedPreview(){publishedPreview=null;previewPath='';sessionStorage.removeItem(key+'-published-preview');}
  const privateOrigin='https://yoga-jiaqi.taile0df21.ts.net:8447';
  const isPrivate=document.body.dataset.privateDesk==='true';
  const blankDraft=d=>!d.pendingTitle && !d.sourcePath && !d.targetPath && !d.title.trim() && !d.quote.trim() && !d.doc.some(b=>b.runs.some(r=>r.text.trim() || r.reference || r.note));
  const openDesk=()=>window.open(privateOrigin+'/write/','_blank','noopener');
  let feedbackTimer;
  function message(text,temporary=false){
    clearTimeout(feedbackTimer);
    $('desk-message').textContent=text;$('desk-message').hidden=!text;
    if(temporary)feedbackTimer=setTimeout(()=>message(''),4000);
  }
  $('dismiss-status').onclick=()=>$('publish-panel').hidden=true;
  const sidebar=document.querySelector('.writer .sidebar');
  function toggleList(open) {
    sidebar.classList.toggle('open',open);
    $('draft-toggle').setAttribute('aria-expanded',String(open));
    $('draft-toggle').textContent=open?'Close':'Drafts';
  }
  $('draft-toggle').onclick=()=>toggleList(!sidebar.classList.contains('open'));
  $('writing-main').addEventListener('pointerdown',()=>toggleList(false));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && sidebar.classList.contains('open')){toggleList(false);$('draft-toggle').focus();}
  });
  let pendingLocal=0,localError=false;
  let publishing=false, authPolling=false, pendingPublishId=null, publicationRevision=0;
  const cloudBaseKey=syncKey+'-yoga-base';
  let cloudBase={drafts:[],deleted:[]}, cloudSynced='', syncTimer, syncDue=0, syncing=false, syncAgain=false, syncFailures=0, syncError='', githubHealthy=false;
  const syncTimeout=45000;
  try{cloudBase=JSON.parse(localStorage.getItem(cloudBaseKey)) || cloudBase;}catch{}
  const draftSnapshot=()=>({drafts,deleted:[...deletedDrafts]});
  function paintPublicRefresh(state) {
    if(isPrivate)return;
    const button=$('connect-github');
    button.textContent=state==='loading'?'Refreshing…':state==='ready'?'Refresh':'Retry';button.dataset.connected=String(state==='ready');button.dataset.syncing=String(state==='loading');
    const label=state==='loading'?'Refreshing published posts…':state==='ready'?'Published posts refreshed. Drafts stay in this browser. Click to refresh again.':state==='save-error'?'Local saving failed. Use Download backup, then click to retry.':'Published posts could not refresh. Click to retry. Drafts stay in this browser.';
    button.title=label;button.setAttribute('aria-label',label);
  }
  function paintSync() {
    const button=$('connect-github');
    if(!isPrivate)return;
    const clean=cloudSynced===JSON.stringify(draftSnapshot());
    if(!clean && syncError.startsWith('Saved on Yoga.'))syncError='New changes pending. GitHub could not be verified.';
    const good=clean && !titleConflict && !pendingLocal && !localError && githubHealthy && !syncing && !syncError && !saveFailed && navigator.onLine;
    button.textContent=saveFailed||localError?'Save failed':titleConflict?'Check title':!navigator.onLine?'Offline':syncing?'Syncing…':syncError?'Retry':good?'Synced':'Pending';
    button.dataset.state=button.textContent;
    if(!titleConflict && !saveFailed)$('save-status').textContent=localError?'Could not save. Download a backup.':pendingLocal?'Saving…':!navigator.onLine?'Offline · Saved on this device only':syncError || (clean?'Saved on Yoga':'Saved on this device · Waiting for Yoga');
    button.dataset.connected=String(good);button.dataset.syncing=String(syncing || (!syncError && !clean && navigator.onLine));
    const label=saveFailed||localError?'Local saving failed. Download a backup.':titleConflict?titleConflict:good?'Drafts synced to Yoga; GitHub checked. Click to sync again.':!navigator.onLine?'Offline. Drafts saved on this device. Sync resumes automatically when online.':syncError?syncError+' Retrying automatically. Click to retry now.':syncing?'Syncing drafts with Yoga…':'Changes waiting to sync with Yoga.';
    button.title=label;button.setAttribute('aria-label',label);
    if(!titleConflict && syncError && !syncing)message(syncError+(saveFailed||localError?'':' Retrying automatically.'));
    else if(!titleConflict && $('desk-message').dataset.sync)message('');
    $('desk-message').dataset.sync=syncError && !syncing?'yes':'';
  }
  function queueSync(delay) {
    if(!navigator.onLine)return;
    const due=Date.now()+delay;
    // A later save must not postpone a retry that is already waiting.
    if(syncTimer && syncDue<=due)return;
    clearTimeout(syncTimer);syncDue=due;
    syncTimer=setTimeout(()=>{syncTimer=null;syncDesk();},delay);
  }
  function scheduleSync() {
    if(!isPrivate)return;
    paintSync();
    if(syncing)return;
    if(syncError)queueSync(Math.min(30000,2000*2**Math.min(Math.max(syncFailures-1,0),4)));
    else if(!githubHealthy || cloudSynced!==JSON.stringify(draftSnapshot()))queueSync(800);
  }
  async function syncDesk() {
    if(!isPrivate){if(await save())await refreshIndex();else paintPublicRefresh('save-error');return;}
    if(syncing){syncAgain=true;return;}
    clearTimeout(syncTimer);syncTimer=null;
    if(!navigator.onLine){paintSync();return;}
    syncing=true;syncError='';paintSync();
    try {
      if(!await save())throw new Error('Local saving failed. Use Download backup.');
      for(let attempt=0;attempt<4;attempt++) {
        const remote=await api('/api/drafts',undefined,syncTimeout);
        if(!Array.isArray(remote.drafts) || !remote.drafts.every(acceptDraft) || !Array.isArray(remote.deleted))throw new Error('Invalid saved drafts on Yoga.');
        let outgoing;
        await navigator.locks.request(syncKey,()=>{
          const stored=localStorage.getItem(syncKey), local=stored?JSON.parse(stored):draftSnapshot();
          const latest=sync.merge(baseline,drafts,local,[...deletedDrafts],()=>crypto.randomUUID());
          if(remote.drafts.length && initialPlaceholder) {
            const blank=latest.drafts.find(d=>d.id===initialPlaceholder);
            if(blank && blankDraft(blank)) {
              latest.drafts=latest.drafts.filter(d=>d.id!==initialPlaceholder);latest.deleted.push(initialPlaceholder);
            }
          }
          // Only explicit tombstones delete a draft if Yoga restores an older backup.
          const serverBase=cloudBase.drafts.filter(d=>remote.drafts.some(r=>r.id===d.id) || remote.deleted.includes(d.id));
          const merged=sync.merge(serverBase,latest.drafts,remote,latest.deleted,()=>crypto.randomUUID());
          if(!merged.drafts.length)merged.drafts.push(newDraft());
          outgoing=structuredClone({drafts:merged.drafts,deleted:merged.deleted});
          const view=captureWriterView(), before=current();
          if(stored)store(backupKey,stored);
          store(syncKey,JSON.stringify({version:3,...outgoing}));
          const nextActive=merged.remapped.get(active) || active;
          restore({...merged,active:nextActive});
          if(!current())active=drafts[0].id;
          baseline=structuredClone(drafts);deletedDrafts=new Set(merged.deleted);
          cloudBase={drafts:remote.drafts,deleted:remote.deleted};store(cloudBaseKey,JSON.stringify(cloudBase));
          if(!sync.same(before,current()))reloadWriter(view);else renderNav();
        });
        try {
          const saved=await api('/api/drafts',{revision:remote.revision,...outgoing},syncTimeout);
          if(!Number.isInteger(saved.revision) || !sync.same(saved.drafts,outgoing.drafts) || !sync.same(saved.deleted,outgoing.deleted))
            throw new Error('Yoga did not confirm these changes. Retrying sync.');
          cloudBase={drafts:saved.drafts,deleted:saved.deleted};
          store(cloudBaseKey,JSON.stringify(cloudBase));cloudSynced=JSON.stringify(cloudBase);
          break;
        }catch(error){if(error.status!==409 || attempt===3)throw error;}
      }
      const [session,indexOK]=await Promise.all([api('/api/session?fresh=1',undefined,syncTimeout).catch(()=>({connected:false})),refreshIndex()]);
      githubHealthy=session.connected && indexOK;
      if(!githubHealthy)throw new Error((cloudSynced===JSON.stringify(draftSnapshot())?'Saved on Yoga. ':'New changes pending. ')+'GitHub could not be verified.');
      syncFailures=0;
      if(!titleConflict && cloudSynced===JSON.stringify(draftSnapshot()))$('save-status').textContent='Saved on Yoga';
    }catch(error){syncFailures++;syncError=error.message || 'Sync failed. Drafts remain saved on this device.';}
    finally{
      syncing=false;paintSync();
      if(syncAgain){syncAgain=false;queueSync(0);}else scheduleSync();
    }
  }
  const removedPaths=new Set();
  function connectionStatus(connected) {
    githubHealthy=connected;paintSync();
  }
  async function api(path,body,timeout=0,timeoutMessage='Sync request timed out. Drafts remain saved on this device.') {
    const controller=timeout?new AbortController():null;
    const timer=controller?setTimeout(()=>controller.abort(),timeout):null;
    try{
      const response=await fetch(path,{cache:'no-store',...(controller?{signal:controller.signal}:{}),...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
      const data=await response.json();
      if(!response.ok){const error=new Error(data.error || 'The server could not complete the request.');error.status=response.status;throw error;}
      return data;
    }catch(error){
      if(controller?.signal.aborted)throw new Error(timeoutMessage);
      throw error;
    }finally{clearTimeout(timer);}
  }
  function publicationStatus(text,heading='Publish') {
    message('');
    $('publish-panel').hidden=false;$('publish-heading').textContent=heading;$('publication-status').textContent=text;
  }
  function handoff() {
    if(blankDraft(current()) || writingState(current())==='published'){openDesk();return;}
    const desk=window.open(privateOrigin+'/write/?import=1','_blank');
    if(!desk){message('Allow pop-ups to open the private desk. Your draft stays here.');return;}
    message('Connecting to Yoga over Tailscale…');
    const transfer={version:3,drafts:[structuredClone(current())],active,deleted:[]};
    function receive(event) {
      if(event.origin!==privateOrigin || event.source!==desk)return;
      if(event.data?.type==='horses-desk-ready')desk.postMessage({type:'horses-desk-import',data:transfer},privateOrigin);
      if(event.data?.type==='horses-desk-imported'){
        window.removeEventListener('message',receive);clearTimeout(timer);
        message(event.data.conflict?'A different copy exists on Yoga. Both are kept.':'Opened in the private desk. Check sync there before closing.');
      }
    }
    window.addEventListener('message',receive);
    const timer=setTimeout(()=>{window.removeEventListener('message',receive);message('No reply from Yoga. Check Tailscale and retry. This draft stays here.');},45000);
  }
  async function connectGitHub() {
    if(!isPrivate){handoff();return;}
    if(authPolling)return;
    authPolling=true;$('connect-github').disabled=true;
    try {
      const session=await api('/api/session',undefined,syncTimeout);
      connectionStatus(session.connected);
      if(session.connected){publicationStatus('Connected as '+session.login+'. Click Publish to send your post.');return;}
      await api('/api/auth/start',{});
      publicationStatus('Preparing GitHub sign-in…','Connect GitHub');
      for(let attempt=0;attempt<300;attempt++) {
        await new Promise(resolve=>setTimeout(resolve,3000));
        const state=await api('/api/session');
        if(state.connected) {
          $('github-login').hidden=true;connectionStatus(true);
          publicationStatus('Connected as '+state.login+'. Yoga will remember this connection.');
          const pending=pendingPublishId;pendingPublishId=null;
          if(pending && active===pending)publicationStatus('Connected. Review your draft and click Publish when ready.');
          return;
        }
        if(state.code){$('github-code').textContent=state.code;$('github-login').hidden=false;publicationStatus('Finish sign-in on GitHub, then return here.','Connect GitHub');}
        if(state.error)throw new Error(state.error);
      }
      throw new Error('Sign-in timed out. Click Connect GitHub to try again.');
    }catch(error){connectionStatus(false);publicationStatus(error.message,'Connection needed');}
    finally{authPolling=false;$('connect-github').disabled=false;}
  }
  async function watchDeployment(commit,title,removed=false,draftId=current()?.id,revision=publicationRevision) {
    const ownsStatus=()=>current()?.id===draftId && revision===publicationRevision;
    for(let attempt=0;attempt<36;attempt++) {
      await new Promise(resolve=>setTimeout(resolve,5000));
      if(!ownsStatus())return;
      try {
        const result=await api('/api/deployment?commit='+encodeURIComponent(commit),undefined,syncTimeout);
        if(!ownsStatus())return;
        if(result.status==='completed') {
          publicationStatus(result.conclusion==='success'?'“'+title+'” '+(removed?'has been removed from the public site.':'is live.'):result.conclusion==='cancelled'?'Saved to GitHub. A newer site update replaced this build.':'Saved to GitHub, but the site build failed. Your writing is safe in GitHub.',result.conclusion==='success'?(removed?'Deleted':'Published'):'Saved to GitHub');
          if(result.conclusion==='success'){if(!removed)$('view-published').hidden=false;refreshIndex();}
          return;
        }
      }catch{if(ownsStatus())publicationStatus('Saved to GitHub. Deployment status is unavailable; the site may still be updating.','Saved to GitHub');return;}
    }
    publicationStatus('Saved to GitHub. The site is still updating; check the site shortly.','Saved to GitHub');
  }
  async function publishCurrent() {
    if(publishing || publishedPreview)return;
    let publishingDraft;
    try {
      changed();if(titleConflict)throw new Error(titleConflict);
      if(!isPrivate){handoff();return;}
      let d=current();publishingDraft=d;core.prepare(d);
      const requested=writingFingerprint(d);
      publishing=true;publicationRevision++;$('publish').disabled=true;$('publish').textContent='Publishing…';$('view-published').hidden=true;
      const session=await api('/api/session',undefined,syncTimeout);
      connectionStatus(session.connected);
      if(!session.connected){pendingPublishId=d.id;publishing=false;$('publish').disabled=false;$('publish').textContent='Publish';await connectGitHub();return;}
      if(!await refreshIndex())throw new Error('Could not verify the current publication. Check your connection and retry.');
      d=drafts.find(item=>item.id===d.id);
      if(!d || d.id!==active || publishedPreview || titleConflict || requested!==writingFingerprint(d))
        throw new Error('The draft changed during the check. Review it and click Publish again.');
      publishingDraft=d;
      const titleKey=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();
      if(published.some(p=>p.kind===d.kind && p.path!==d.sourcePath && p.path!==d.targetPath && titleKey(p.title)===titleKey(d.title)))throw new Error((d.kind==='page'?'An archive entry':'A post')+' with this title already exists. Open it to edit, or choose a different title.');
      // Keep the exact request for a safe retry if the response is lost.
      const fingerprint=JSON.stringify([d.title,d.quote,d.doc,d.kind,d.references,d.quoteReference,d.quoteLocator,d.notes]);
      if(!d.pendingPublication || d.pendingPublication.fingerprint!==fingerprint) {
        const prepared=core.prepare(d);d.targetPath=prepared.filename;
        d.pendingPublication={fingerprint,path:prepared.filename,content:prepared.content,baseSha:d.sourceSha || null};
      }
      const prepared=d.pendingPublication;
      if(!Object.prototype.hasOwnProperty.call(prepared,'baseSha'))prepared.baseSha=d.sourceSha || null;
      const submitted=structuredClone(d);
      const originalDate=d.kind==='post'?JSON.parse(prepared.content.match(/^date: (.+)$/m)[1]):null;
      const permalinkLine=prepared.content.match(/^permalink: (.+)$/m);
      const permalink=permalinkLine?JSON.parse(permalinkLine[1]):null;
      const previousSourceShaLine=prepared.content.match(/^previous_source_sha: (.+)$/m);
      const previousSourceSha=previousSourceShaLine?JSON.parse(previousSourceShaLine[1]):undefined;
      if(!await save())throw new Error('Could not save the publication request. Use Download backup before trying again.');
      publicationStatus('Sending “'+submitted.title+'” to GitHub…');
      const result=await api('/api/publish',{path:prepared.path,content:prepared.content,baseSha:prepared.baseSha},120000,'Publishing response timed out. Your draft is saved; retry safely.');
      const replacements=result.linkReplacements || {}, publicSubmitted=core.replaceDraftLinks(submitted,replacements);
      const wasPublished=!!submitted.sourcePath;
      const live=drafts.find(item=>item.id===submitted.id);
      const publication={sourcePath:prepared.path,sourceSha:result.sha,publishedFingerprint:writingFingerprint(publicSubmitted),previousSourceSha};
      removedPaths.delete(prepared.path);
      if(submitted.kind==='post')publication.originalDate=originalDate;
      if(permalink)publication.permalink=permalink;
      if(!result.unchanged){if(wasPublished)publication.editedAt=result.time;else publication.publishedAt=result.time;}
      // Sync may replace draft objects while GitHub is responding. Update the live
      // record, retaining anything typed after the submitted version was captured.
      if(live){
        Object.assign(live,core.replaceDraftLinks(live,replacements),publication);delete live.pendingPublication;
        if(!publishedPreview && current()?.id===live.id){
          // Change destinations in place: text nodes, selection and any new prose
          // typed while the request was in flight must remain the user's own.
          for(const link of $('body').closest('.post-copy').querySelectorAll('a[href]')){
            const href=link.getAttribute('href');
            if(Object.prototype.hasOwnProperty.call(replacements,href))link.setAttribute('href',replacements[href]);
          }
        }
      }
      const saved={...publicSubmitted,...publication};delete saved.pendingPublication;
      const entry={...saved,path:prepared.path,date:originalDate,html:core.render(saved.doc,core.usedReferences(saved),core.referenceKey(saved),saved.notes),references:core.usedReferences(saved),notes:core.usedNotes(saved.doc,saved.notes),referenceKey:saved.referenceKey || saved.id};
      published=[entry,...published.filter(p=>p.path!==entry.path)];indexRequest++;
      await save();refreshIndex();renderNav();if(current()?.id===submitted.id){timestamp(current());$('kind').disabled=true;updateDeleteButton();}
      if(result.mediaPublished || Object.keys(replacements).length)window.dispatchEvent(new CustomEvent('blog-media-published'));
      const slug=prepared.path.split('/').pop().replace(/^\d{4}-\d{2}-\d{2}-/,'').replace(/\.md$/,'');
      if(current()?.id===submitted.id) {
        $('view-published').href='https://sjaakiechen.github.io/the-war-for-the-heavenly-horses'+(saved.permalink || '/posts/'+slug+'/');$('view-published').hidden=!!result.commit;
        publicationStatus(result.unchanged?'This version is already saved on GitHub.':'Saved to GitHub. The site is updating…','Saved to GitHub');
      }
      if(result.commit)watchDeployment(result.commit,submitted.title,false,submitted.id);
    }catch(error){if(error.status===409 && publishingDraft){const live=drafts.find(d=>d.id===publishingDraft.id);if(live)live.conflict=true;save();refreshIndex();}if(!publishingDraft || current()?.id===publishingDraft.id)publicationStatus(error.message || 'Publishing failed. Your draft is still saved.','Not published');}
    finally{publishing=false;$('publish').disabled=false;$('publish').textContent='Publish';updateDeleteButton();}
  }
  function updateDeleteButton() {
    const state=writingState(current());
    const d=current();
    if(!isPrivate)$('publish').textContent=blankDraft(d) || state==='published'?'Open Yoga ↗':'Send to Yoga ↗';
    $('publish').title=isPrivate?'Make this '+(d.kind==='page'?'archive entry':'post')+' public':blankDraft(d)||state==='published'?'Open the synced desk over Tailscale':'Copy only this draft to the private desk for review';
    $('desk-mode').textContent=isPrivate?(publishedPreview?'Live copy · Resume edits to continue':d.kind==='page'?'Archive · Separate from the timeline':state==='edit'?'Unpublished changes':'Private until published'):'Browser only · Open Yoga over Tailscale to sync and publish';
    $('desk-mode').hidden=isPrivate && state==='published' && !publishedPreview;
    $('delete-draft').hidden=!!publishedPreview || state==='published' || (blankDraft(d) && drafts.length===1);
    $('delete-draft').textContent=state==='edit'?'Discard edits':'Delete draft';
    $('delete-draft').disabled=publishing;
    $('delete-post').hidden=!isPrivate || !current().sourcePath;
    $('delete-post').disabled=publishing || !current().sourceSha;
    $('delete-post').textContent=current().kind==='page'?'Delete archive entry':'Delete post';
  }
  let deletionTarget=null;
  $('delete-draft').addEventListener('click',()=>{
    if(publishing)return;
    changed();const d=current(),editing=writingState(d)==='edit';deletionTarget={id:d.id,draftOnly:true,sourcePath:d.sourcePath};
    $('delete-heading').textContent=editing?'Discard unpublished edits?':'Delete draft?';
    $('delete-description').textContent=(editing?'Discard changes to “':'Delete “')+(d.title || 'Untitled draft')+'”?';
    $('delete-detail').textContent=(editing?'The published version stays on the site. ':'')+(isPrivate?'This removes the '+(editing?'edits':'draft')+' from all synced devices.':'This affects only this browser. Copies on Yoga stay unchanged.');
    $('confirm-delete').textContent=editing?'Discard edits':'Delete draft';
    $('delete-dialog').showModal();
  });
  $('delete-post').addEventListener('click',()=>{
    if(publishing || !current().sourcePath || !current().sourceSha)return;
    changed();const d=current();deletionTarget={id:d.id,path:d.sourcePath,sha:d.sourceSha,title:d.title};
    $('delete-heading').textContent=d.kind==='page'?'Delete archive entry?':'Delete published post?';
    $('delete-description').textContent='Remove “'+d.title+'” from the public site?'+(d.kind==='page'?' Existing references to this archive entry will stop working.':'');
    $('delete-detail').textContent='This also removes synced copies and unpublished edits. The published version remains in GitHub history.';
    $('confirm-delete').textContent='Delete from site';
    $('delete-dialog').showModal();
  });
  $('cancel-delete').addEventListener('click',()=>$('delete-dialog').close());
  $('confirm-delete').addEventListener('click',async()=>{
    if(publishing || !deletionTarget)return;
    const target=deletionTarget;deletionTarget=null;$('delete-dialog').close();
    if(target.draftOnly){
      deletedDrafts.add(target.id);
      if(!await save()){
        deletedDrafts.delete(target.id);
        $('save-status').textContent='Could not save the deletion. Your draft has been kept. Use Download backup before closing.';
        return;
      }
      if(pendingPublishId===target.id)pendingPublishId=null;
      const entry=published.find(p=>p.path===target.sourcePath);
      if(entry)openPublished(entry);else load();
      $('save-status').textContent=entry?'Unpublished edits discarded.':'Draft deleted.';
      return;
    }
    publishing=true;publicationRevision++;$('publish').disabled=true;updateDeleteButton();$('view-published').hidden=true;
    try {
      publicationStatus('Removing “'+target.title+'” from GitHub…','Deleting');
      const result=await api('/api/delete',{path:target.path,baseSha:target.sha},syncTimeout,'Deletion could not be confirmed. Refresh before trying again.');
      removedPaths.add(target.path);published=published.filter(p=>p.path!==target.path);
      if(previewPath===target.path)leavePublishedPreview();
      for(const d of drafts)if(d.sourcePath===target.path)deletedDrafts.add(d.id);
      const saved=await save();load();
      publicationStatus(!saved?'Removed from GitHub, but local draft cleanup could not be saved. Use Download backup before closing.':result.alreadyRemoved?'Already removed from GitHub.':'Removed from GitHub and your drafts. The public site is updating…','Deleted from GitHub');
      if(result.commit)watchDeployment(result.commit,target.title,true);
    }catch(error){
      if(error.status===409){const d=drafts.find(d=>d.id===target.id);if(d)d.conflict=true;save();refreshIndex();}
      if(error.status===401)connectionStatus(false);
      publicationStatus(error.message,'Deletion not confirmed');
    }finally{publishing=false;$('publish').disabled=false;updateDeleteButton();}
  });
  // Native highlight operations keep Undo, paragraph boundaries and existing links.
  let editingHighlight=0;
  function highlightId(node) {
    const match=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(node.style.backgroundColor);
    if(!match)return 0;
    const [,r,g,b]=match.map(Number);
    return r>=240 && g>=218 && g<=249 && b>=64 && b<=191 ? ((r-240)<<12)+((g-218)<<7)+b-64 : 0;
  }
  function markedNodes(id) {
    return [...$('body').querySelectorAll('[style]')].filter(n=>highlightId(n)===id);
  }
  function closeHighlight() {
    editingHighlight=0;$('comment-panel').hidden=true;$('comment-text').value='';
  }
  function editHighlight(id) {
    editingHighlight=id;
    $('comment-text').value=current().highlightComments?.[id] || '';
    $('comment-panel').hidden=false;
    $('comment-text').focus({preventScroll:true});
  }
  function colourSelection(colour) {
    document.execCommand('styleWithCSS',false,true);
    try{return document.execCommand('hiliteColor',false,colour);}
    finally{document.execCommand('styleWithCSS',false,false);}
  }
  function highlightSelection() {
    if(publishedPreview)return;
    const liveSelection=getSelection();
    const range=liveSelection.rangeCount && $('body').contains(liveSelection.anchorNode) && $('body').contains(liveSelection.focusNode)?liveSelection.getRangeAt(0).cloneRange():selectionRange;
    if(!range || !$('body').contains(range.commonAncestorContainer) || !range.toString().trim()){
      message('Select text in the body first. Click a highlight to edit its comment.');return;
    }
    const selected=[...$('body').querySelectorAll('[style]')].filter(n=>highlightId(n) && range.intersectsNode(n));
    if(selected.length){
      if(selected.every(n=>highlightId(n)===highlightId(selected[0])))editHighlight(highlightId(selected[0]));
      else message('Choose a single highlight to edit.');
      return;
    }
    const ids=new Set([...$('body').querySelectorAll('[style]')].map(highlightId));
    let id=1+Math.floor(Math.random()*65535),tries=0;
    while(ids.has(id) || current().highlightComments?.[id]){
      if(++tries===65535){message('This draft has reached the highlight limit.');return;}
      id=id%65535+1;
    }
    const selection=getSelection();
    $('body').focus({preventScroll:true});selection.removeAllRanges();selection.addRange(range);
    colourSelection(core.highlightColor(id));
    if(!markedNodes(id).length){message('Select editable text in the body.');return;}
    selection.collapseToEnd();selectionRange=selection.getRangeAt(0).cloneRange();
    changed();editHighlight(id);
  }
  $('highlight').addEventListener('mousedown',e=>e.preventDefault());
  $('highlight').addEventListener('click',highlightSelection);
  $('body').addEventListener('keydown',e=>{
    if((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase()==='h'){e.preventDefault();highlightSelection();}
  });
  $('body').addEventListener('click',e=>{
    if(publishedPreview || e.target.closest('a') || !getSelection().isCollapsed)return;
    const mark=e.target.closest('[style*="background-color"]');
    if(mark && highlightId(mark))editHighlight(highlightId(mark));else closeHighlight();
  });
  $('comment-text').addEventListener('input',()=>{
    if(!editingHighlight || publishedPreview)return;
    const draft=current(),comments=draft.highlightComments ||= {};
    if($('comment-text').value)comments[editingHighlight]=$('comment-text').value;
    else delete comments[editingHighlight];
    draft.updatedAt=new Date().toISOString();message('');save();
  });
  function finishHighlight(remove=false){
    const id=editingHighlight,nodes=markedNodes(id);closeHighlight();
    if(!nodes.length || publishedPreview)return;
    const range=document.createRange(),selection=getSelection();
    range.setStartBefore(nodes[0]);range.setEndAfter(nodes.at(-1));
    $('body').focus({preventScroll:true});selection.removeAllRanges();selection.addRange(range);
    if(remove){
      colourSelection('transparent');
      if(!markedNodes(id).length && current().highlightComments)delete current().highlightComments[id];
      changed();
    }
    selection.collapseToEnd();
    // Start the next word outside the marker, even when it ends the paragraph.
    if(!remove)colourSelection('transparent');
    selectionRange=selection.getRangeAt(0).cloneRange();
  }
  $('remove-highlight').onclick=()=>finishHighlight(true);
  $('comment-panel').onsubmit=e=>{e.preventDefault();finishHighlight();};
  $('comment-text').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();finishHighlight();}};
  function readDocument(container) {
    const blocks=[]; let runs=[];
    const flush=()=>{if(runs.length){blocks.push({runs});runs=[];}};
    function walk(node,marks={}) {
      if(node.nodeType===Node.TEXT_NODE) {
        if(node.parentNode===container && !node.textContent.trim()) return;
        if(node.textContent) runs.push({text:node.textContent,...marks}); return;
      }
      if(node.nodeType!==Node.ELEMENT_NODE) return;
      const tag=node.tagName.toLowerCase();
      if(node.hasAttribute('data-references') || node.hasAttribute('data-notes')) return;
      if(node.dataset.note) {runs.push({text:'',note:node.dataset.note});return;}
      if(node.dataset.reference) {
        const citation={reference:node.dataset.reference,locator:node.dataset.locator || ''};
        if(node.dataset.label){citation.label=node.dataset.label;citation.labelStyle=node.dataset.labelStyle==='small'?'small':'normal';}
        if(!citation.label && runs.at(-1)?.quoted) Object.assign(runs.at(-1),citation);
        else runs.push({text:'',...citation});
        return;
      }
      if(tag==='q') {runs.push({text:node.textContent,quoted:true});return;}
      if(['script','style','iframe','object','svg','math','img','video','audio'].includes(tag)) return;
      if(tag==='br') { runs.push({text:'\n',...marks});return; }
      const block=['p','div','li','h1','h2','h3','blockquote'].includes(tag);
      if(block) flush();
      const next={...marks};
      if(container===$('body') && node.style.backgroundColor) {
        const id=highlightId(node);
        if(id)next.highlightId=id;else delete next.highlightId;
      }
      if(tag==='a' && core.safeURL(node.getAttribute('href'))) next.link=node.getAttribute('href');
      if(['b','strong'].includes(tag) || (node.style.fontWeight==='bold' || Number(node.style.fontWeight)>=600)) next.bold=true;
      if(['i','em'].includes(tag) || node.style.fontStyle==='italic') next.italic=true;
      if(tag==='u' || node.style.textDecoration.includes('underline')) next.underline=true;
      const before=blocks.length;
      node.childNodes.forEach(child=>walk(child,next));
      if(block) {flush(); if(blocks.length===before) blocks.push({runs:[{text:''}]});}
    }
    container.childNodes.forEach(child=>walk(child)); flush(); return blocks;
  }
  function save() {
    if(saveFailed) { $('download').hidden=false;$('save-status').textContent='Autosave unavailable. Use Download backup before closing.'; return Promise.resolve(false); }
    pendingLocal++;if(isPrivate)paintSync();
    const commit=()=>{
      const stored=localStorage.getItem(syncKey);
      const remote=stored?JSON.parse(stored):{drafts:baseline,deleted:[]};
      if(!Array.isArray(remote.drafts) || !remote.drafts.every(acceptDraft))throw new Error('Invalid stored drafts');
      const previous=current(), oldActive=active;
      const merged=sync.merge(baseline,drafts,remote,[...deletedDrafts],()=>crypto.randomUUID());
      if(!merged.drafts.length)merged.drafts.push(newDraft());
      const nextActive=merged.remapped.get(active) || (merged.drafts.some(d=>d.id===active)?active:merged.drafts[0].id);
      const next=JSON.stringify({version:3,drafts:merged.drafts,deleted:merged.deleted});
      if(stored!==next){
        const backup=stored || localStorage.getItem(key);if(backup)store(backupKey,backup);
        store(syncKey,next);
      }
      drafts=merged.drafts;deletedDrafts=new Set(merged.deleted);active=nextActive;baseline=structuredClone(drafts);
      // The legacy copy is only an export for older tabs; it cannot replace the canonical store.
      // Do not recreate a redundant export removed to recover storage space.
      try{if(localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:3,drafts,active,deleted:merged.deleted}));sessionStorage.setItem(key+'-active',active);}catch{}
      if(!sync.same(previous,current()) || oldActive!==active)reloadWriter({...captureWriterView(),draft:oldActive});
      else renderNav();
      $('save-status').textContent=titleConflict || 'Saved on this device'+(current().updatedAt?' · '+new Date(current().updatedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'');
      return true;
    };
    saveQueue=saveQueue.then(()=>navigator.locks.request(syncKey,commit)).then(result=>{
      pendingLocal--;localError=false;$('download').hidden=true;scheduleSync();return result;
    }).catch(()=>{
      pendingLocal--;localError=true;syncError='Local saving failed.';$('download').hidden=false;
      if(isPrivate)paintSync();else paintPublicRefresh('save-error');
      $('save-status').textContent='Could not save. Use Download backup before closing.';return false;
    });
    return saveQueue;
  }
  window.addEventListener('storage',event=>{if(event.key===syncKey && event.newValue)save();});
  function writingFingerprint(d){return JSON.stringify([d.kind,d.title.trim(),(d.quote || '').trim(),core.render(d.doc || core.plainDocument(d.body || ''),core.usedReferences(d),'comparison',d.notes),core.usedReferences(d),d.quote?.trim()?d.quoteReference || '':'',d.quote?.trim()?d.quoteLocator || '':'',core.usedNotes(d.doc || core.plainDocument(d.body || ''),d.notes)]);}
  function entryDraft(entry){const template=document.createElement('template');template.innerHTML=entry.html;return {...entry,doc:readDocument(template.content),quote:entry.quote || '',references:entry.references || [],notes:entry.notes || []};}
  function writingState(d) {
    if(!d?.sourcePath)return 'draft';
    const entry=published.find(p=>p.path===d.sourcePath), fingerprint=writingFingerprint(d);
    return fingerprint===(entry && writingFingerprint(entryDraft(entry))) || fingerprint===d.publishedFingerprint?'published':'edit';
  }
  function refreshPublishedSnapshot(d,entry,fresh=entryDraft(entry)) {
    Object.assign(d,{title:fresh.title,quote:fresh.quote,doc:fresh.doc,references:fresh.references,notes:fresh.notes,referenceKey:fresh.referenceKey,quoteReference:fresh.quoteReference,quoteLocator:fresh.quoteLocator,sourceSha:entry.sourceSha,originalDate:entry.date,permalink:entry.permalink,publishedAt:entry.publishedAt,editedAt:entry.editedAt,previousPaths:entry.previousPaths,previousSourceSha:entry.previousSourceSha});
    d.publishedFingerprint=writingFingerprint(d);delete d.conflict;delete d.pendingPublication;
  }
  function reconcilePublished() {
    const migration=sync.migratePublished(drafts,published);
    drafts=migration.drafts;
    if(migration.paths.has(previewPath)){previewPath=migration.paths.get(previewPath);sessionStorage.setItem(key+'-published-preview',previewPath);}
    let changed=migration.changed;
    for(const d of drafts) {
      const entry=published.find(p=>p.path===(d.sourcePath || d.targetPath)) || (!d.sourcePath && !d.recoveredFrom && published.find(p=>p.kind===d.kind && sync.titleKey(p.title)===sync.titleKey(d.title)));
      if(!entry)continue;
      const fresh=entryDraft(entry),fingerprint=writingFingerprint(fresh);
      // Refresh clean cached writing when another device publishes. Real edits keep
      // their old base SHA so publishing them still detects a concurrent change.
      if(d.sourcePath && d.sourceSha!==entry.sourceSha && d.publishedFingerprint===writingFingerprint(d)) {
        refreshPublishedSnapshot(d,entry,fresh);changed=true;
      }
      const metadata={previousPaths:entry.previousPaths,previousSourceSha:entry.previousSourceSha};
      if(!d.sourcePath){Object.assign(metadata,{sourcePath:entry.path,sourceSha:entry.sourceSha,referenceKey:d.referenceKey || entry.referenceKey,publishedFingerprint:fingerprint,originalDate:entry.date,permalink:entry.permalink,publishedAt:entry.publishedAt,editedAt:entry.editedAt});}
      if(!d.publishedFingerprint || writingFingerprint(d)===fingerprint) {
        metadata.publishedFingerprint=fingerprint;
        if(writingFingerprint(d)===fingerprint)Object.assign(metadata,{sourceSha:entry.sourceSha,publishedAt:entry.publishedAt,editedAt:entry.editedAt});
      }
      for(const [key,value] of Object.entries(metadata))if(value!==undefined && !sync.same(d[key],value)){d[key]=value;changed=true;}
    }
    return changed;
  }
  const newestFirst=field=>(a,b)=>(Date.parse(b[field] || b.date) || 0)-(Date.parse(a[field] || a.date) || 0) || String(a.path || a.id).localeCompare(String(b.path || b.id));
  let changesTimer;
  function scheduleChanges() {
    clearTimeout(changesTimer);
    changesTimer=setTimeout(()=>{
      const d=current(),entry=!publishedPreview && published.find(p=>p.path===d?.sourcePath);
      window.BlogWritingChanges?.update(entry?d:null,entry?entryDraft(entry):null);
    },120);
  }
  function renderNav() {
    scheduleChanges();
    const nav=$('writing-nav'),sidebar=document.querySelector('.sidebar'),scroll=sidebar.scrollTop; nav.replaceChildren();
    let section='';
    const selected=publishedPreview?'published:'+publishedPreview.sourcePath:writingState(current())==='published'?'published:'+current().sourcePath:active;
    function heading(text) {section=text.toLowerCase();const el=document.createElement('span');el.className='nav-date';el.textContent=text;nav.append(el);}
    function item(title,id,click,label) {
      const b=document.createElement('button');b.type='button';b.textContent=title || 'Untitled draft';
      b.dataset.writingState=section;
      if(id===selected) b.setAttribute('aria-current','page');
      if(label) {const small=document.createElement('span');small.className='draft-label';small.textContent=label;b.append(small);}
      b.addEventListener('click',()=>{toggleList(false);click();$('writing-main').scrollTop=0;});nav.append(b);
    }
    for(const [state,label,field] of [['draft','Drafts','createdAt'],['edit','Edits','updatedAt']]) {
      heading(label);
      [...drafts].filter(d=>writingState(d)===state).sort(newestFirst(field)).forEach(d=>{
        item(d.pendingTitle || d.title || d.doc.flatMap(b=>b.runs.map(r=>r.text)).join(' ').trim().slice(0,42) || d.quote.slice(0,42),d.id,()=>{leavePublishedPreview();active=d.id;load();save();},d.kind==='page'?'Archive':null);
      });
    }
    heading('Published');
    for(const [kind,label] of [['post','Posts'],['page','Archive']]) {
      const entries=published.filter(entry=>entry.kind===kind).sort(newestFirst('publishedAt'));
      if(!entries.length)continue;
      const category=document.createElement('span');category.className='nav-category';category.textContent=label;nav.append(category);
      entries.forEach(entry=>item(entry.title,'published:'+entry.path,()=>openPublished(entry)));
    }
    sidebar.scrollTop=scroll;
  }
  function timestamp(entry) {
    if(!entry.publishedAt) {$('post-time').textContent=entry.recoveredFrom?'Recovered unpublished writing.':'';return;}
    const format=s=>{const d=new Date(s);return new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',day:'numeric',month:'long',year:'numeric'}).format(d);};
    $('post-time').textContent=format(entry.publishedAt)+(entry.editedAt?' · Edited '+format(entry.editedAt):'');
  }
  function empties() {for(const id of ['title','quote','body']) $(id).dataset.empty=String(!$(id).textContent.trim());}
  function load(preserveEditing=false) {
    titleConflict='';$('title').removeAttribute('aria-invalid');
    const d=current();
    if(editingHighlight && !d.doc.some(b=>b.runs.some(r=>r.highlightId===editingHighlight)))closeHighlight();
    for(const id of ['title','quote'])if(!preserveEditing || $(id).textContent!==d[id])$(id).textContent=d[id];
    const html=core.render(d.doc,d.references,core.referenceKey(d),d.notes,true);
    // Sync also changes history and publication metadata. Leave unchanged writing
    // nodes in place so the browser retains its caret, composition and undo state.
    const replaceBody=!preserveEditing || core.render(readDocument($('body')),d.references,core.referenceKey(d),d.notes,true)!==html;
    if(replaceBody)$('body').innerHTML=html;
    $('kind').value=d.kind;$('kind').disabled=!!d.sourcePath || !!d.targetPath;
    for(const id of ['title','quote','body']){$(id).contentEditable=publishedPreview?'false':id==='body'?'true':'plaintext-only';$(id).setAttribute('aria-readonly',String(!!publishedPreview));}
    for(const button of document.querySelectorAll('[data-command],#highlight'))button.disabled=!!publishedPreview;
    $('publish').hidden=!!publishedPreview;$('resume-edits').hidden=!publishedPreview;$('published-version').hidden=!publishedPreview;
    // Background sync can refresh publication metadata without changing the
    // selected writing. Keep its result and public link visible through that.
    if(!preserveEditing){closeHighlight();message('');$('publish-panel').hidden=true;$('view-published').hidden=true;}
    if(d.pendingTitle!==undefined){
      $('title').textContent=d.pendingTitle;$('kind').value=d.pendingKind;
      titleConflict='Check this duplicate title before publishing.';
      $('title').setAttribute('aria-invalid','true');message(titleConflict);
    }
    if(replaceBody)selectionRange=null;timestamp(d);empties();renderNav();
    renderReferencePreview();
    updateDeleteButton();
  }
  let titleConflict='';
  function duplicateTitle(title,d){
    const normalized=sync.titleKey(title);
    return normalized && (drafts.some(other=>other.id!==d.id && other.kind===d.kind && sync.titleKey(other.title)===normalized) || published.some(other=>other.path!==d.sourcePath && other.path!==d.targetPath && other.kind===d.kind && sync.titleKey(other.title)===normalized));
  }
  function changed() {
    if(publishedPreview)return;
    const d=current(),title=$('title').textContent,kind=$('kind').value;
    if(editingHighlight && !markedNodes(editingHighlight).length)closeHighlight();
    titleConflict=duplicateTitle(title,{...d,kind})?'This title already exists. Open the existing draft or post, or choose another title.':'';
    if(!titleConflict){d.title=title;d.kind=kind;delete d.pendingTitle;delete d.pendingKind;}
    else {d.pendingTitle=title;d.pendingKind=kind;}
    $('title').setAttribute('aria-invalid',String(!!titleConflict));
    message(titleConflict);
    d.quote=$('quote').textContent;d.doc=readDocument($('body'));d.updatedAt=new Date().toISOString();
    $('publish-panel').hidden=true;empties();renderNav();renderReferencePreview();updateDeleteButton();save();
  }
  function resetTypingFormat() {
    // At the new caret position, change typing state without touching the previous line.
    for(const command of ['underline','italic','bold']) {
      if(document.queryCommandState(command)) document.execCommand(command,false,null);
      document.querySelector('[data-command="'+command+'"]').setAttribute('aria-pressed','false');
    }
  }
  $('body').addEventListener('beforeinput',event=>{
    if(!['insertParagraph','insertLineBreak'].includes(event.inputType) || !event.cancelable) return;
    event.preventDefault();
    document.execCommand(event.inputType,false,null);
    resetTypingFormat();
    changed();
  });
  const toolbar=document.querySelector('.editor-chrome');
  new ResizeObserver(()=>{
    $('writing-main').style.scrollPaddingTop=(toolbar.offsetHeight+16)+'px';
  }).observe(toolbar);
  for(const id of ['title','quote','body']) $(id).addEventListener('input',changed);
  for(const id of ['title','quote'])$(id).addEventListener('focus',()=>{closeHighlight();selectionRange=null;});
  for(const id of ['title','quote']) $(id).addEventListener('keydown',e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();$('body').focus();}});
  $('kind').addEventListener('change',changed);
  $('body').addEventListener('paste',e=>{
    e.preventDefault(); const html=e.clipboardData.getData('text/html'); let doc;
    if(html) {const template=document.createElement('template');template.innerHTML=html;doc=readDocument(template.content);}
    else doc=core.plainDocument(e.clipboardData.getData('text/plain'));
    doc.forEach(b=>b.runs.forEach(r=>{if(r.label)r.text+=r.label;delete r.label;delete r.labelStyle;delete r.reference;delete r.locator;delete r.quoted;delete r.note;}));
    document.execCommand('insertHTML',false,core.render(doc));changed();
  });
  $('body').addEventListener('drop',e=>e.preventDefault());
  document.execCommand('defaultParagraphSeparator',false,'p');
  document.execCommand('styleWithCSS',false,false);
  document.addEventListener('selectionchange',()=>{
    const s=window.getSelection();
    if(s.rangeCount && $('body').contains(s.anchorNode) && $('body').contains(s.focusNode)) {
      selectionRange=s.getRangeAt(0).cloneRange();
      document.querySelectorAll('[data-command]').forEach(b=>b.setAttribute('aria-pressed',String(document.queryCommandState(b.dataset.command))));
    }
  });
  document.querySelectorAll('[data-command]').forEach(button=>{
    button.addEventListener('mousedown',e=>e.preventDefault());
    button.addEventListener('click',()=>{
      $('body').focus({preventScroll:true});
      if(selectionRange && $('body').contains(selectionRange.commonAncestorContainer)) {const s=window.getSelection();s.removeAllRanges();s.addRange(selectionRange);}
      document.execCommand(button.dataset.command,false,null);changed();
    });
  });
  $('new-draft').addEventListener('click',()=>{
    leavePublishedPreview();
    toggleList(false);const blank=drafts.find(d=>d.kind==='post' && blankDraft(d));
    const d=blank || newDraft();if(!blank)drafts.unshift(d);
    active=d.id;load();save();$('writing-main').scrollTop=0;$('title').focus();
  });
  function openPublished(entry) {
    const existing=drafts.find(d=>d.sourcePath===entry.path);
    if(existing && writingState(existing)==='edit') {
      active=existing.id;previewPath=entry.path;sessionStorage.setItem(key+'-published-preview',previewPath);
      publishedPreview={...entryDraft(entry),id:existing.id,sourcePath:entry.path,sourceSha:entry.sourceSha,originalDate:entry.date};
      load();save();return;
    }
    leavePublishedPreview();
    if(existing){
      // Refresh an untouched cached copy in place, keeping a single sidebar entry.
      if(existing.sourceSha!==entry.sourceSha && existing.publishedFingerprint===writingFingerprint(existing)){
        refreshPublishedSnapshot(existing,entry);
      }
      active=existing.id;
    }
    else {
      const template=document.createElement('template');template.innerHTML=entry.html;
      const d={...newDraft(),title:entry.title,quote:entry.quote || '',kind:entry.kind,doc:readDocument(template.content),references:entry.references || [],notes:entry.notes || [],referenceKey:entry.referenceKey,quoteReference:entry.quoteReference,quoteLocator:entry.quoteLocator,sourcePath:entry.path,sourceSha:entry.sourceSha,originalDate:entry.date,permalink:entry.permalink,publishedAt:entry.publishedAt,editedAt:entry.editedAt,previousPaths:entry.previousPaths,previousSourceSha:entry.previousSourceSha};
      d.publishedFingerprint=writingFingerprint(d);
      drafts.unshift(d);active=d.id;
    }
    load();save();
  }
  $('resume-edits').addEventListener('click',()=>{
    const draft=drafts.find(d=>d.sourcePath===previewPath);
    leavePublishedPreview();if(draft)active=draft.id;load();save();
  });
  $('publish').addEventListener('click',publishCurrent);
  $('connect-github').addEventListener('click',async()=>{
    if(!navigator.onLine){message('Offline. Reconnect to retry.',true);return;}
    if(syncing){message('A sync is already running.',true);return;}
    if(titleConflict){message(titleConflict);$('title').focus();return;}
    message('');
    await syncDesk();
    if(isPrivate && $('connect-github').dataset.connected==='true')message('Synced with Yoga just now.',true);
    if(!isPrivate)message($('connect-github').dataset.connected==='true'?'Posts refreshed. Drafts stay in this browser.':'Refresh failed. Check your connection.',true);
  });
  function captureWriterView() {
    return {draft:active,positions:[$('writing-main'),document.querySelector('.sidebar')].map(el=>({el,top:el.scrollTop,left:el.scrollLeft}))};
  }
  function restoreWriterView(view) {
    const restore=()=>{if(view?.draft===active)for(const p of view.positions)p.el.scrollTo(p.left,p.top);};
    restore();requestAnimationFrame(restore);
  }
  function editorStructure(node) {
    return node.nodeType===Node.TEXT_NODE?'#text':'('+node.nodeName+Array.from(node.childNodes,editorStructure).join('')+')';
  }
  function captureEditorSelection() {
    const editor=document.activeElement, s=window.getSelection();
    if(!['title','quote','body'].includes(editor?.id) || !s.rangeCount || !editor.contains(s.anchorNode) || !editor.contains(s.focusNode))return null;
    const point=(node,offset)=>{
      const path=[];let child=node;
      while(child!==editor){path.unshift(Array.prototype.indexOf.call(child.parentNode.childNodes,child));child=child.parentNode;}
      const prefix=document.createRange();prefix.selectNodeContents(editor);prefix.setEnd(node,offset);
      return {node,offset,path,textOffset:prefix.toString().length};
    };
    return {editor,structure:editorStructure(editor),anchor:point(s.anchorNode,s.anchorOffset),focus:point(s.focusNode,s.focusOffset)};
  }
  function restoreEditorSelection(saved) {
    if(!saved)return;
    const {editor,anchor,focus}=saved;
    const sameStructure=saved.structure===editorStructure(editor);
    const resolve=point=>{
      const boundary=node=>[node,Math.min(point.offset,node.nodeType===Node.TEXT_NODE?node.length:node.childNodes.length)];
      if(editor.contains(point.node))return boundary(point.node);
      let node=editor;
      for(const index of point.path){node=node.childNodes[index];if(!node)break;}
      // Keep paragraph/line-break boundaries when the replacement has the same
      // structure; clamp a caret if the remote text became shorter.
      if(sameStructure && node?.nodeType===point.node.nodeType)return boundary(node);
      const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let remaining=point.textOffset,last=null;
      while((node=walker.nextNode())){if(remaining<=node.length)return [node,remaining];remaining-=node.length;last=node;}
      return last?[last,last.length]:[editor,editor.childNodes.length];
    };
    const start=resolve(anchor),end=resolve(focus),s=window.getSelection();
    if(s.anchorNode!==start[0] || s.anchorOffset!==start[1] || s.focusNode!==end[0] || s.focusOffset!==end[1]) {
      editor.focus({preventScroll:true});s.setBaseAndExtent(...start,...end);
    }
    if(editor.id==='body')selectionRange=s.getRangeAt(0).cloneRange();
  }
  function reloadWriter(view=captureWriterView()) {
    const sameDraft=view.draft===active, selection=sameDraft?captureEditorSelection():null;
    load(sameDraft);restoreEditorSelection(selection);restoreWriterView(view);
  }
  function renderNotePreview() {
    const d=current(), key=core.referenceKey(d), notes=core.usedNotes(d.doc,d.notes);
    $('note-preview').innerHTML=core.renderNotes(d.doc,d.notes,key,core.usedReferences(d));
    $('body').querySelectorAll('[data-note]').forEach(marker=>{
      const i=notes.findIndex(n=>n.id===marker.dataset.note), a=marker.querySelector('a');
      if(a){a.textContent=i<0?'*?':'*'.repeat(i+1);a.href='#'+key+'-note-'+(i+1);a.removeAttribute('target');a.removeAttribute('rel');a.setAttribute('aria-label','Explanation '+(i+1));}
    });
  }
  function renderReferencePreview() {
    renderNotePreview();
    // Keep source metadata in the local draft so Undo can restore a deleted citation.
    // Only sources still cited belong in the visible or published reference list.
    const d=current(), refs=core.usedReferences(d), key=core.referenceKey(d);
    $('body').querySelectorAll('[data-reference]').forEach(marker=>{
      const index=refs.findIndex(r=>r.id===marker.dataset.reference), source=refs[index], link=marker.querySelector('a');
      if(!source || !link)return;
      if(marker.dataset.label){link.href=core.safeURL(source.url);link.title=source.title+(marker.dataset.locator?' — '+marker.dataset.locator:'');}
      else {link.textContent='['+(index+1)+']';link.href='#'+key+'-'+(index+1);link.setAttribute('aria-label','Reference '+(index+1)+(marker.dataset.locator?', '+marker.dataset.locator:''));}
    });
    $('reference-preview').innerHTML=core.renderReferences(refs,key);
    $('quote-block').hidden=!!publishedPreview && !d.quote.trim();
    $('quote-citation').innerHTML=d.quote.trim() && d.quoteReference?core.citation(d.quoteReference,refs,key,d.quoteLocator || ''):'';
  }
  $('download').addEventListener('click',()=>{
    const blob=new Blob([JSON.stringify({version:2,drafts,active},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='heavenly-horses-drafts-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  // Only accept one explicit browser transfer. Keep both versions on a conflict.
  function receiveDraft(incoming) {
    const draft=structuredClone(incoming);
    const existing=drafts.find(d=>d.id===draft.id || d.importedFrom===draft.id ||
      (draft.sourcePath && d.sourcePath===draft.sourcePath) ||
      (draft.title.trim() && d.kind===draft.kind && sync.titleKey(d.title)===sync.titleKey(draft.title)));
    const same=existing && writingFingerprint(existing)===writingFingerprint(draft) &&
      sync.same(existing.doc,draft.doc) && sync.same(existing.highlightComments,draft.highlightComments);
    leavePublishedPreview();
    if(same){active=existing.id;return false;}
    if(existing || deletedDrafts.has(draft.id)){
      draft.importedFrom=draft.id;draft.id=crypto.randomUUID();
      for(const field of ['sourcePath','targetPath','sourceSha','publishedFingerprint','pendingPublication','permalink','originalDate','publishedAt','editedAt','previousPaths','previousSourceSha'])delete draft[field];
      const title=(draft.title.trim() || 'Untitled')+' (browser copy)';
      draft.title=title;
      for(let n=2;duplicateTitle(draft.title,draft);n++)draft.title=title+' '+n;
    }
    drafts.unshift(draft);active=draft.id;return !!existing;
  }
  let indexRequest=0, indexFlight=null;
  function refreshIndex(){
    if(indexFlight?.request===indexRequest)return indexFlight.promise;
    const request=++indexRequest;
    paintPublicRefresh('loading');
    const promise=api(document.body.dataset.index,undefined,syncTimeout).then(async data=>{
    if(request!==indexRequest)return refreshIndex();
    if(!sync.validPublishedIndex(data,isPrivate))throw new Error('Incomplete published index.');
    published=[...data.posts,...data.pages].filter(p=>!removedPaths.has(p.path)).sort(newestFirst('publishedAt'));
    const beforeReconcile=structuredClone(current()),reconcileView=captureWriterView();
    const reconciled=reconcilePublished();
    if(!publishedPreview && !sync.same(beforeReconcile,current()))reloadWriter(reconcileView);
    let cleanup=false;
    if(isPrivate && !publishing) {
      const result=sync.reconcileMissing(drafts,published.map(p=>p.path),writingFingerprint,()=>crypto.randomUUID());
      if(result.deleted.length) {
        const previous=current(),view=captureWriterView();
        drafts=result.drafts;for(const id of result.deleted)deletedDrafts.add(id);
        if(!drafts.length)drafts.push(newDraft());
        active=result.remapped.get(active) || (drafts.some(d=>d.id===active)?active:drafts[0].id);
        cleanup=true;
        if(!sync.same(previous,current()))reloadWriter(view);
      }
    }
    renderNav();updateDeleteButton();
    if(previewPath) {
      const entry=published.find(p=>p.path===previewPath);
      if(!entry){leavePublishedPreview();load();}
      else if(!publishedPreview || publishedPreview.sourceSha!==entry.sourceSha){const view=captureWriterView();openPublished(entry);restoreWriterView(view);}
    }
    if((cleanup || reconciled) && !await save())throw new Error('Could not save reconciled drafts.');
    $('index-status').textContent='';paintPublicRefresh('ready');return true;
  }).catch(()=>{
    if(request!==indexRequest)return refreshIndex();
    $('index-status').textContent='Published posts could not load. Your saved drafts are still available.';paintPublicRefresh('error');return false;
  }).finally(()=>{if(indexFlight?.request===request)indexFlight=null;});
    indexFlight={request,promise};return promise;
  }
  load();save();if(!isPrivate)refreshIndex();
  if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'center'}));
  if(isPrivate) {
    syncDesk();setInterval(()=>{if(!document.hidden && !syncing && !syncTimer)syncDesk();},30000);
    window.addEventListener('focus',syncDesk);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncDesk();});
    window.addEventListener('pageshow',event=>{if(event.persisted)syncDesk();});
    window.addEventListener('online',()=>{message('');syncDesk();});
    window.addEventListener('offline',()=>{clearTimeout(syncTimer);syncTimer=null;paintSync();});
    if(window.opener && new URLSearchParams(location.search).has('import')) {
      const receive=async event=>{
        if(event.origin!=='https://sjaakiechen.github.io' || event.source!==window.opener || event.data?.type!=='horses-desk-import')return;
        const data=event.data.data;if(!data || !Array.isArray(data.drafts) || !data.drafts.every(acceptDraft))return;
        if(data.drafts.length!==1 || data.drafts[0].id!==data.active || !data.drafts[0].doc)return;
        const conflict=receiveDraft(data.drafts[0]);
        load();if(!await save())return;event.source.postMessage({type:'horses-desk-imported',conflict},event.origin);window.removeEventListener('message',receive);
        history.replaceState(null,'','/write/');message(conflict?'Kept your previous draft and opened a separate browser copy.':'Draft received. Publish when ready.');
      };
      window.addEventListener('message',receive);
      // Wait for the first read so incoming writing cannot replace an unseen remote copy.
      const ready=setInterval(()=>{
        if(!cloudSynced || syncing || !window.opener)return;
        clearInterval(ready);window.opener.postMessage({type:'horses-desk-ready'},'https://sjaakiechen.github.io');
      },100);
      setTimeout(()=>clearInterval(ready),44000);
    }
  }
})();
