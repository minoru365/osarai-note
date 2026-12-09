/* The QR contains a request ID. The credential stays in the requesting tab. */
(() => {
  const scan = new URLSearchParams(location.hash.slice(1)).get('pair');
  window.addEventListener('hashchange', () => location.reload());
  const storageKey = 'habit-qr-pending';
  let pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
  let checking = false;
  let inspected = false;

  async function post(action, data) {
    const response = await fetch('/api/qr-' + action, {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token},
      body:JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error || '登録先に接続できません。');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function showRequest(request) {
    pending = request;
    $('qrWait').hidden = !request;
    $('qrStart').hidden = Boolean(request);
    if (!request) {
      sessionStorage.removeItem(storageKey);
      return;
    }
    sessionStorage.setItem(storageKey, JSON.stringify(request));
    $('qrNumber').textContent = request.number;
    const link = new URL('/', location.origin);
    link.hash = 'pair=' + request.id;
    const qr = new BoardQRCode(-1,0);
    qr.addData(link.href);
    qr.make();
    const count = qr.getModuleCount();
    const canvas = $('qrCanvas');
    const scale = 8;
    canvas.width = canvas.height = (count+8)*scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = 'black';
    for (let y=0;y<count;y++) {
      for (let x=0;x<count;x++) {
        if (qr.isDark(y,x)) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
      }
    }
  }
  $('qrStart').onclick = run(async () => {
    // Use the existing editing-only pairing role for new browsers.
    showRequest(await post('start',{kind:'tv'}));
    $('status').textContent = '';
  });
  $('qrCancel').onclick = run(async () => {
    if (pending) await post('cancel',pending);
    showRequest(null);
  });

  function closeScan() {
    history.replaceState(null,'',location.pathname+location.search);
    $('qrApproval').hidden = true;
    $('qrSetup').hidden = false;
    inspected = true;
  }
  $('qrBack').onclick = closeScan;
  $('qrAllow').onclick = run(async () => {
    await post('approve',{id:scan});
    closeScan();
    $('status').textContent = '許可しました。端末のボードが自動で開きます。';
  });
  async function check() {
    if (checking) return;
    checking = true;
    try {
      if (scan && !inspected) {
        $('qrApproval').hidden = false;
        $('qrSetup').hidden = true;
        if (!token) {
          $('qrDetails').textContent = '登録済みのスマホのブラウザでこのQRを開いてください。まだ登録した端末がなければ、予定ボードのPCで「しゅうかん」→「スマホを追加」の登録コードを使ってください。';
          return;
        }
        const result = await post('info',{id:scan});
        $('qrDetails').textContent = (result.kind === 'tv' ? '予定を編集できる端末' : '予定の編集と端末の承認ができる端末')+'を登録します。確認番号が '+result.number+' と同じなら許可してください。';
        $('qrAllow').hidden = false;
        inspected = true;
      } else if (pending && !token) {
        const request = pending;
        const result = await post('claim',{id:request.id,secret:request.secret});
        if (pending !== request || !result.ready) return;
        localStorage.setItem('habit-device',request.secret);
        showRequest(null);
        location.reload();
      }
    } catch (error) {
      if (error.status === 410 || error.status === 403) {
        if (pending) showRequest(null);
        if (scan) {
          inspected = true;
          $('qrDetails').textContent = error.message;
          $('qrAllow').hidden = true;
        }
      }
      $('status').textContent = error.message;
    } finally {
      checking = false;
    }
  }
  showRequest(token || scan ? null : pending);
  check();
  setInterval(check,1800);
})();
