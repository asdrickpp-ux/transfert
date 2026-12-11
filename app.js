(() => {
  'use strict';
  const ORDER = [
    '8_de_carreau','roi_de_pique','3_de_coeur','valet_de_trefle','10_de_carreau','2_de_trefle','as_de_coeur','6_de_pique','dame_de_carreau','9_de_trefle','4_de_pique','7_de_coeur','roi_de_carreau',
    '5_de_trefle','2_de_coeur','10_de_pique','valet_de_carreau','3_de_trefle','as_de_pique','8_de_coeur','6_de_carreau','dame_de_trefle','4_de_coeur','9_de_pique','roi_de_coeur','7_de_trefle',
    '2_de_carreau','valet_de_pique','5_de_coeur','as_de_trefle','10_de_trefle','3_de_pique','dame_de_coeur','8_de_trefle','6_de_coeur','4_de_carreau','9_de_coeur','roi_de_trefle','7_de_pique',
    '5_de_carreau','valet_de_coeur','2_de_pique','as_de_carreau','10_de_coeur','3_de_carreau','dame_de_pique','8_de_pique','6_de_trefle','4_de_trefle','9_de_carreau','5_de_pique','7_de_carreau'
  ];
  const API = String(window.ASDRICK_API || '').replace(/\/$/, '');
  const params = new URLSearchParams(location.search);
  const roomKey = 'asdrick-transfer-room-v1';
  const secretKey = 'asdrick-transfer-secret-v1';
  const $ = id => document.getElementById(id);
  const show = id => { for (const screen of ['magicianScreen','spectatorScreen','errorScreen']) $(screen).hidden = screen !== id; };
  const displayName = slug => slug.split('_de_').map((part,i) => i ? part[0].toUpperCase()+part.slice(1) : ({as:'As',roi:'Roi',dame:'Dame',valet:'Valet'}[part] || part)).join(' de ');
  const api = async (path, options={}) => {
    if (!API || API.includes('REMPLACER-PAR')) throw new Error('API de synchronisation pas encore configurée.');
    const response = await fetch(`${API}${path}`, {cache:'no-store',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || `Erreur serveur (${response.status}).`);
    return data;
  };
  const showError = message => { $('errorMessage').textContent=message; show('errorScreen'); };
  const makeId = () => crypto.randomUUID();
  const makeSecret = () => { const bytes=crypto.getRandomValues(new Uint8Array(32)); return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''); };
  const magicianToken = () => localStorage.getItem(secretKey) || '';
  const auth = () => ({'X-Asdrick-Token':magicianToken()});

  async function startMagician({nfc=false}={}) {
    show('magicianScreen');
    $('qrFallback').textContent='Connexion en cours…';
    $('magicianStatus').textContent='Création d’une session privée…';
    let roomId=localStorage.getItem(roomKey), token=magicianToken();
    try {
      if (!roomId || !token) {
        roomId=makeId(); token=makeSecret();
        await api('/rooms',{method:'POST',body:JSON.stringify({roomId,token})});
        localStorage.setItem(roomKey,roomId); localStorage.setItem(secretKey,token);
      } else {
        // Valide que l'ancienne session est encore active.
        try { await api(`/rooms/${encodeURIComponent(roomId)}`); }
        catch(error) {
          if(!error.message.includes('introuvable ou expirée')) throw error;
          roomId=makeId(); token=makeSecret();
          await api('/rooms',{method:'POST',body:JSON.stringify({roomId,token})});
          localStorage.setItem(roomKey,roomId); localStorage.setItem(secretKey,token);
        }
      }
      const joinUrl=new URL(location.href); joinUrl.search=''; joinUrl.hash=''; joinUrl.searchParams.set('room',roomId);
      $('roomLabel').textContent='Session prête · QR à scanner';
      $('magicianStatus').textContent='Prêt. Fais scanner le QR, puis approche ta bague de ton téléphone.';
      $('joinQr').replaceChildren(); $('qrFallback').hidden=false;
      if (window.QRCode) { new QRCode($('joinQr'),{text:joinUrl.href,width:116,height:116,colorDark:'#090808',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M}); $('qrFallback').hidden=true; }
      $('copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(joinUrl.href);$('magicianStatus').textContent='Lien QR copié.';}catch{$('magicianStatus').textContent=joinUrl.href;}};
      if (nfc) await advance();
      else if (params.get('nfc')==='next') $('magicianStatus').textContent='Page NFC prête. Si tu viens de scanner la bague, recharge le lien pour déclencher le transfert.';
      $('resetOrder').onclick=resetSequence;
      pollMagician(roomId);
    } catch (error) { $('roomLabel').textContent='À déployer avant utilisation'; $('magicianStatus').textContent=error.message; $('qrFallback').textContent='QR disponible après configuration'; }
  }

  let magicianPollTimer;
  async function pollMagician(roomId) {
    clearTimeout(magicianPollTimer);
    try {
      const state=await api(`/rooms/${encodeURIComponent(roomId)}`);
      $('roomLabel').textContent=`Session prête · ${state.scanCount} transfert${state.scanCount>1?'s':''}`;
    } catch (error) { $('magicianStatus').textContent=error.message; }
    magicianPollTimer=setTimeout(()=>pollMagician(roomId),4500);
  }

  async function advance() {
    const roomId=localStorage.getItem(roomKey);
    if (!roomId || !magicianToken()) { $('magicianStatus').textContent='Ouvre d’abord la page magicien sur ce téléphone pour créer la session.'; return; }
    $('magicianStatus').textContent='Transfert de la carte…';
    const stage=$('magicianStage'); stage.classList.remove('transferring'); void stage.offsetWidth; stage.classList.add('transferring');
    try {
      const result=await api(`/rooms/${encodeURIComponent(roomId)}/advance`,{method:'POST',headers:auth(),body:'{}'});
      $('magicianStatus').textContent=`Transfert lancé · carte ${String(result.position).padStart(2,'0')} sur 52`;
      clearTimeout(magicianPollTimer); magicianPollTimer=setTimeout(()=>pollMagician(roomId),1500);
    } catch(error) { stage.classList.remove('transferring'); $('magicianStatus').textContent=error.message; }
  }

  async function resetSequence() {
    const dialog=$('pinDialog'); $('pinError').textContent=''; $('pinInput').value=''; dialog.showModal();
    $('pinForm').onsubmit=async event=>{
      event.preventDefault();
      if ($('pinInput').value!=='1006') { $('pinError').textContent='Code incorrect.'; return; }
      try { await api(`/rooms/${encodeURIComponent(localStorage.getItem(roomKey))}/reset`,{method:'POST',headers:auth(),body:'{}'}); $('magicianStatus').textContent='Séquence remise à la carte 01.'; dialog.close(); $('magicianStage').classList.remove('transferring'); }
      catch(error) { $('pinError').textContent=error.message; }
    };
  }

  let lastEvent=0, spectatorTimer, revealTimer;
  async function startSpectator(roomId) {
    show('spectatorScreen'); $('spectatorStatus').textContent='En attente du magicien…';
    try {
      const state=await api(`/rooms/${encodeURIComponent(roomId)}`);
      if(state.eventId && state.cardId) revealCard(state, true);
      pollSpectator(roomId);
    } catch(error) { showError(error.message.includes('introuvable')?'Scanne à nouveau le QR code affiché par le magicien.':error.message); }
  }
  async function pollSpectator(roomId) {
    clearTimeout(spectatorTimer);
    try {
      const state=await api(`/rooms/${encodeURIComponent(roomId)}`);
      if(state.eventId && state.eventId!==lastEvent && state.cardId) revealCard(state,false);
      else if(state.eventId!==lastEvent && !state.cardId) { lastEvent=state.eventId; clearTimeout(revealTimer); $('spectatorScreen').classList.remove('arriving'); $('spectatorStatus').textContent='En attente du magicien…'; $('waitingState').hidden=false; $('revealState').hidden=true; }
      else if(!state.eventId) { $('spectatorStatus').textContent='En attente du magicien…'; $('waitingState').hidden=false; $('revealState').hidden=true; }
      spectatorTimer=setTimeout(()=>pollSpectator(roomId),550);
    } catch { $('spectatorStatus').textContent='Connexion interrompue. Reconnexion…'; spectatorTimer=setTimeout(()=>pollSpectator(roomId),2000); }
  }
  function revealCard(state, immediate) {
    if (state.eventId===lastEvent) return;
    lastEvent=state.eventId; clearTimeout(revealTimer);
    const slug=state.cardId;
    $('waitingState').hidden=false; $('revealState').hidden=true;
    $('spectatorScreen').classList.add('arriving');
    $('spectatorStatus').textContent='La carte traverse l’écran…';
    const finish=()=>{
      $('receivedPhoto').src=`images/cartes/${slug}.webp`;
      $('receivedPhoto').alt=`${displayName(slug)} dans l’éventail d’Asdrick`;
      $('receivedName').textContent=displayName(slug);
      $('waitingState').hidden=true; $('revealState').hidden=false;
      $('spectatorScreen').classList.remove('arriving'); $('spectatorStatus').textContent='';
    };
    if(immediate) finish(); else revealTimer=setTimeout(finish,1100);
  }

  if(params.get('room')) startSpectator(params.get('room'));
  else startMagician({nfc:params.get('nfc')==='next'});
})();
