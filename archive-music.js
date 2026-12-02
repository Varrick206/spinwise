/* Spinwise open music source: Internet Archive */
(() => {
  const root = document.getElementById('v');
  if (!root) return;
  const STORE = 'spinwise_archive_library_v1';
  let results = [], saved = [];
  try { saved = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch {}
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const panel = () => {
    if (document.querySelector('#ia-search-panel')) return;
    const h = root.querySelector('h2');
    if (!h || h.textContent.trim() !== 'Your library') return;
    const box = document.createElement('section');
    box.id = 'ia-search-panel';
    box.className = 'card';
    box.innerHTML = '<h2>Discover open music</h2><p class="mu">Search real audio recordings from the Internet Archive. Results include their item licence where available. Preview tracks before saving them to your Spinwise picks.</p><form id="ia-form" class="row"><input id="ia-query" type="text" placeholder="Search artist, track, genre…" aria-label="Search open music" required style="flex:1;min-width:180px"><button class="btn" type="submit">Search music</button></form><p id="ia-status" class="mu" aria-live="polite">Public catalogue · no account or API key required.</p><div id="ia-results"></div><h3>My Archive picks</h3><div id="ia-saved"></div><audio id="ia-player" controls preload="none" style="width:100%;margin-top:12px"></audio>';
    h.insertAdjacentElement('afterend', box);
    renderSaved();
  };
  function renderSaved() {
    const el = document.getElementById('ia-saved'); if (!el) return;
    el.innerHTML = saved.length ? saved.map((t,i) => '<div class="tr"><span>♫</span><span><b>'+esc(t.title)+'</b><span class="mu">'+esc(t.artist)+' · '+esc(t.license || 'Licence not stated')+'</span></span><button class="btn alt" data-ia-remove="'+i+'">Remove</button></div>').join('') : '<p class="mu">No tracks saved yet.</p>';
  }
  async function findAudio(item) {
    const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(item.identifier));
    if (!r.ok) throw new Error('Could not load recording metadata');
    const data = await r.json(), files = data.files || [];
    const file = files.find(f => /\.(mp3|ogg|oga|wav|flac|m4a)$/i.test(f.name || '') && !f.name.startsWith('__'));
    if (!file) return null;
    const meta = data.metadata || {};
    const title = meta.title || item.title || item.identifier;
    const creator = meta.creator || item.creator || 'Unknown artist';
    const license = meta.licenseurl || meta.rights || item.licenseurl || 'Licence not stated — check item page';
    return {id:item.identifier,title:String(Array.isArray(title)?title[0]:title),artist:String(Array.isArray(creator)?creator[0]:creator),license:String(Array.isArray(license)?license[0]:license),url:'https://archive.org/download/'+encodeURIComponent(item.identifier)+'/'+file.name.split('/').map(encodeURIComponent).join('/'),page:'https://archive.org/details/'+encodeURIComponent(item.identifier)};
  }
  async function search(q) {
    const status = document.getElementById('ia-status'), out = document.getElementById('ia-results');
    status.textContent = 'Searching the Internet Archive…'; out.innerHTML = '';
    try {
      const params = new URLSearchParams({q:'mediatype:audio AND ('+q.replace(/[():"]/g,' ') + ')', 'fl[]':'identifier,title,creator,licenseurl', rows:'18', page:'1', output:'json'});
      const response = await fetch('https://archive.org/advancedsearch.php?'+params.toString());
      if (!response.ok) throw new Error('The music catalogue is temporarily unavailable.');
      const data = await response.json(), docs = data.response?.docs || [];
      const found = await Promise.all(docs.map(async item => { try { return await findAudio(item); } catch { return null; } }));
      results = found.filter(Boolean);
      status.textContent = results.length ? 'Found '+results.length+' playable audio item(s). Audio availability varies by recording.' : 'No playable audio files found. Try another search.';
      out.innerHTML = results.map((t,i) => '<div class="tr"><span>♫</span><span><b>'+esc(t.title)+'</b><span class="mu">'+esc(t.artist)+' · '+esc(t.license)+'</span><a href="'+esc(t.page)+'" target="_blank" rel="noopener" style="display:block;color:var(--ac2)">View source and licence ↗</a></span><span class="row"><button class="btn" data-ia-play="'+i+'">Play</button><button class="btn alt" data-ia-save="'+i+'">Save</button></span></div>').join('');
    } catch (e) { status.textContent = e.message || 'Search failed. Please try again.'; }
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'ia-form') return;
    e.preventDefault(); const q = document.getElementById('ia-query').value.trim(); if (q) search(q);
  });
  document.addEventListener('click', e => {
    const play = e.target.closest('[data-ia-play]');
    if (play) {
      const t = results[Number(play.dataset.iaPlay)], audio = document.getElementById('ia-player');
      if (t && audio) { audio.src = t.url; audio.play().catch(() => { document.getElementById('ia-status').textContent = 'Playback could not start. Try another recording or open its source page.'; }); }
    }
    const save = e.target.closest('[data-ia-save]');
    if (save) { const t = results[Number(save.dataset.iaSave)]; if (t && !saved.some(x => x.id === t.id)) { saved.push(t); localStorage.setItem(STORE, JSON.stringify(saved)); renderSaved(); } }
    const remove = e.target.closest('[data-ia-remove]');
    if (remove) { saved.splice(Number(remove.dataset.iaRemove),1); localStorage.setItem(STORE,JSON.stringify(saved)); renderSaved(); }
  });
  const observer = new MutationObserver(panel);
  observer.observe(root, {childList:true});
  panel();
})();