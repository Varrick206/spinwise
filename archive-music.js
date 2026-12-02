/* Spinwise: Internet Archive music search + intelligent browser DJ */
(() => {
  const root = document.getElementById('v');
  if (!root) return;
  const STORE = 'spinwise_archive_library_v1';
  let results = [], saved = [], queue = [], current = 0, playing = false, fading = false, fadeTimer = null, active = 0;
  const players = [new Audio(), new Audio()];
  players.forEach(a => { a.preload = 'auto'; a.volume = 0; });
  try { saved = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch {}
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const persist = () => localStorage.setItem(STORE, JSON.stringify(saved));
  const status = msg => { const el = document.getElementById('dj-status'); if (el) el.textContent = msg; };
  const moods = {
    Chill: ['ambient','chill','acoustic','soft','piano','downtempo','lounge'],
    Party: ['dance','disco','funk','house','electronic','pop','reggae','afrobeats'],
    Focus: ['classical','instrumental','ambient','jazz','piano','soundtrack'],
    Workout: ['rock','metal','dance','drum','techno','electronic','hip hop'],
    Romantic: ['love','soul','jazz','acoustic','r&b','romantic','slow']
  };
  function renderSaved() {
    const el = document.getElementById('ia-saved'); if (!el) return;
    el.innerHTML = saved.length ? saved.map((t,i) => '<div class="tr"><span>♫</span><span><b>'+esc(t.title)+'</b><span class="mu">'+esc(t.artist)+' · '+esc(t.license || 'Licence not stated')+'</span></span><button class="btn alt" data-ia-remove="'+i+'">Remove</button></div>').join('') : '<p class="mu">No tracks saved yet. Search and save tracks above to build your DJ library.</p>';
  }
  function panel() {
    const h = root.querySelector('h2');
    if (!h) return;
    if (h.textContent.trim() === 'Your library' && !document.querySelector('#ia-search-panel')) {
      const box = document.createElement('section');
      box.id = 'ia-search-panel'; box.className = 'card';
      box.innerHTML = '<h2>Discover open music</h2><p class="mu">Search real audio recordings from the Internet Archive. Preview tracks, check the source licence, and save tracks to your Spinwise DJ library.</p><form id="ia-form" class="row"><input id="ia-query" type="text" placeholder="Search artist, track, genre…" aria-label="Search open music" required style="flex:1;min-width:180px"><button class="btn" type="submit">Search music</button></form><p id="ia-status" class="mu" aria-live="polite">Public catalogue · no account or API key required.</p><div id="ia-results"></div><h3>My Archive picks</h3><div id="ia-saved"></div><audio id="ia-player" controls preload="none" style="width:100%;margin-top:12px"></audio>';
      h.insertAdjacentElement('afterend', box); renderSaved();
    }
    if (h.textContent.trim() === 'Auto-DJ' && !document.querySelector('#spinwise-ai-dj')) {
      const box = document.createElement('section'); box.id = 'spinwise-ai-dj'; box.className = 'card';
      box.innerHTML = '<h2>Spinwise Music AI · Auto-DJ</h2><p class="mu">Build a real playlist from your saved Internet Archive tracks. The DJ intelligence beta reads titles and artist metadata to match your mood and sequence a set. Playback uses the actual recordings.</p><div class="row"><label for="dj-mood">Mood</label><select id="dj-mood" style="padding:9px;border:2px solid var(--ln);border-radius:9px;background:var(--sf);color:var(--tx)"><option>Party</option><option>Chill</option><option>Focus</option><option>Workout</option><option>Romantic</option></select><button class="btn" id="dj-build">Build AI mix</button></div><p class="mu" id="dj-status" aria-live="polite">Save at least two tracks from Discover open music, then build your mix.</p><div id="dj-queue"></div><div class="row"><button class="btn" id="dj-play" disabled>Play Auto-DJ</button><button class="btn alt" id="dj-stop" disabled>Stop</button></div><p class="mu">Crossfade: 6 seconds where track duration information is available. This beta uses metadata-based mood matching, not a trained generative music model.</p>';
      h.insertAdjacentElement('afterend', box);
    }
  }
  async function findAudio(item) {
    const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(item.identifier));
    if (!r.ok) throw new Error('Could not load recording metadata');
    const data = await r.json(), files = data.files || [];
    const file = files.find(f => /\.(mp3|ogg|oga|wav|flac|m4a)$/i.test(f.name || '') && !f.name.startsWith('__') && !f.name.endsWith('_spectrogram.png'));
    if (!file) return null;
    const meta = data.metadata || {};
    const first = x => Array.isArray(x) ? x[0] : x;
    const title = first(meta.title) || item.title || item.identifier;
    const creator = first(meta.creator) || item.creator || 'Unknown artist';
    const license = first(meta.licenseurl) || first(meta.rights) || item.licenseurl || 'Licence not stated — check item page';
    return {id:item.identifier,title:String(title),artist:String(creator),license:String(license),url:'https://archive.org/download/'+encodeURIComponent(item.identifier)+'/'+file.name.split('/').map(encodeURIComponent).join('/'),page:'https://archive.org/details/'+encodeURIComponent(item.identifier)};
  }
  async function search(q) {
    const st = document.getElementById('ia-status'), out = document.getElementById('ia-results');
    st.textContent = 'Searching the Internet Archive…'; out.innerHTML = '';
    try {
      const params = new URLSearchParams();
      params.set('q','mediatype:audio AND ('+q.replace(/[():"]/g,' ') + ')');
      ['identifier','title','creator','licenseurl'].forEach(f => params.append('fl[]',f));
      params.set('rows','18'); params.set('page','1'); params.set('output','json');
      const response = await fetch('https://archive.org/advancedsearch.php?'+params.toString());
      if (!response.ok) throw new Error('The music catalogue is temporarily unavailable.');
      const data = await response.json(), docs = data.response?.docs || [];
      const found = await Promise.all(docs.map(async item => { try { return await findAudio(item); } catch { return null; } }));
      results = found.filter(Boolean);
      st.textContent = results.length ? 'Found '+results.length+' playable audio item(s). Availability varies by recording.' : 'No playable audio files found. Try another search.';
      out.innerHTML = results.map((t,i) => '<div class="tr"><span>♫</span><span><b>'+esc(t.title)+'</b><span class="mu">'+esc(t.artist)+' · '+esc(t.license)+'</span><a href="'+esc(t.page)+'" target="_blank" rel="noopener" style="display:block;color:var(--ac2)">View source and licence ↗</a></span><span class="row"><button class="btn" data-ia-play="'+i+'">Play</button><button class="btn alt" data-ia-save="'+i+'">Save</button></span></div>').join('');
    } catch (e) { st.textContent = e.message || 'Search failed. Please try again.'; }
  }
  function buildMix() {
    const mood = document.getElementById('dj-mood')?.value || 'Party';
    if (!saved.length) { status('Your DJ library is empty. Search music in Library and save some tracks first.'); return; }
    const words = moods[mood] || [];
    const ranked = saved.map(t => {
      const text = (t.title+' '+t.artist+' '+t.license).toLowerCase();
      const score = words.reduce((n,w) => n + (text.includes(w) ? 3 : 0), 0);
      return {track:t,score};
    }).sort((a,b) => b.score-a.score);
    queue = ranked.map(x => x.track);
    // Keep the strongest mood matches near the start, then vary artists to avoid consecutive repeats.
    const ordered = [];
    while (ranked.length) {
      const prev = ordered[ordered.length-1];
      let idx = 0;
      if (prev) { const alt = ranked.findIndex(x => x.track.artist !== prev.artist); if (alt > 0) idx = alt; }
      ordered.push(ranked.splice(idx,1)[0].track);
    }
    queue = ordered;
    document.getElementById('dj-queue').innerHTML = queue.map((t,i) => '<div class="tr"><span>'+(i+1)+'</span><span><b>'+esc(t.title)+'</b><span class="mu">'+esc(t.artist)+'</span></span><a class="tag" href="'+esc(t.page)+'" target="_blank" rel="noopener">Source</a></div>').join('');
    document.getElementById('dj-play').disabled = false;
    status('AI-style '+mood+' mix ready: '+queue.length+' real tracks. Press Play Auto-DJ.');
  }
  function stopDJ() {
    playing = false; fading = false; if (fadeTimer) clearInterval(fadeTimer); fadeTimer = null;
    players.forEach(a => { a.pause(); a.currentTime = 0; a.volume = 0; });
    document.getElementById('dj-play')?.removeAttribute('disabled');
    const stop = document.getElementById('dj-stop'); if (stop) stop.disabled = true;
    status('Auto-DJ stopped.');
  }
  function playTrack(index, slot) {
    if (!playing || index >= queue.length) { if (index >= queue.length) { stopDJ(); status('Your mix has finished. Build another mix whenever you like.'); } return; }
    current = index; active = slot;
    const a = players[slot], t = queue[index];
    a.src = t.url; a.volume = 1; a.onended = () => { if (playing && !fading) playTrack(current+1,1-active); };
    a.onerror = () => { status('Could not play "'+t.title+'". Skipping to the next recording…'); playTrack(current+1,1-active); };
    a.play().then(() => status('Now playing '+(index+1)+'/'+queue.length+': '+t.title+' — '+t.artist)).catch(() => { status('Playback was blocked or unavailable. Press Play Auto-DJ again, or try another recording.'); stopDJ(); });
    a.ontimeupdate = () => {
      if (!playing || fading || !Number.isFinite(a.duration) || a.duration < 12) return;
      if (a.duration-a.currentTime <= 6 && index+1 < queue.length) {
        fading = true; const nextSlot = 1-slot, next = players[nextSlot];
        next.src = queue[index+1].url; next.volume = 0;
        next.play().then(() => {
          let step = 0;
          fadeTimer = setInterval(() => {
            step++; const p = Math.min(step/30,1);
            a.volume = 1-p; next.volume = p;
            if (p >= 1) { clearInterval(fadeTimer); fadeTimer = null; a.pause(); a.onended = null; fading = false; current = index+1; active = nextSlot; status('Now playing '+(current+1)+'/'+queue.length+': '+queue[current].title+' — '+queue[current].artist); }
          },200);
        }).catch(() => { fading = false; });
      }
    };
  }
  function startDJ() {
    if (!queue.length) { status('Build a mix first.'); return; }
    stopDJ(); playing = true;
    document.getElementById('dj-stop').disabled = false;
    document.getElementById('dj-play').disabled = true;
    playTrack(0,0);
  }
  document.addEventListener('submit', e => { if (e.target.id === 'ia-form') { e.preventDefault(); const q = document.getElementById('ia-query').value.trim(); if (q) search(q); } });
  document.addEventListener('click', e => {
    const play = e.target.closest('[data-ia-play]');
    if (play) { const t = results[Number(play.dataset.iaPlay)], audio = document.getElementById('ia-player'); if (t && audio) { audio.src=t.url; audio.play().catch(() => { document.getElementById('ia-status').textContent='Playback could not start. Try another recording or open its source page.'; }); } }
    const save = e.target.closest('[data-ia-save]');
    if (save) { const t=results[Number(save.dataset.iaSave)]; if (t && !saved.some(x=>x.id===t.id)) { saved.push(t); persist(); renderSaved(); status('Track saved to your DJ library.'); } }
    const remove = e.target.closest('[data-ia-remove]');
    if (remove) { saved.splice(Number(remove.dataset.iaRemove),1); persist(); renderSaved(); }
    if (e.target.closest('#dj-build')) buildMix();
    if (e.target.closest('#dj-play')) startDJ();
    if (e.target.closest('#dj-stop')) stopDJ();
  });
  const observer = new MutationObserver(panel);
  observer.observe(root,{childList:true});
  panel();
})();