/* SpeakNow 無料カウンセリング 独自予約の部品（試作）。
   使い方: <div id="sn-booking" data-api=""></div><script src="widget.js"></script>
   data-api = 予約サーバーの場所（空なら同じサイト）。サーバーに届かない時は見本の枠を出す（予約は記録しない）。 */
(function(){
  var root = document.getElementById('sn-booking');
  if (!root) return;
  var API = (root.getAttribute('data-api') || '').replace(/\/$/, '');
  var WD = ['日','月','火','水','木','金','土'];
  var SURVEY = [
    {id:'level', label:'現在の英語のレベル(スコアや資格等)', placeholder:'例）TOEIC 600点／日常会話は少しできる', required:true},
    {id:'purpose', label:'英語の目的(仕事・趣味・留学など)', placeholder:'例）仕事で英語の会議に出る', required:true},
    {id:'other', label:'その他（お悩み、気になっていること）', placeholder:'例）続けられるか不安', required:false}];
  var data = null, day = 0, chosen = null, token = null, demo = false;

  root.className = 'snb';
  root.innerHTML =
    '<p class="snb-demo" data-r="demo" hidden>見本の表示です（予約サーバーにつながっていないため、空き枠は見本で、予約は記録されません）</p>' +
    '<div class="snb-steps" role="list" aria-label="予約の流れ"><span role="listitem" data-s="1">1 日時</span><span role="listitem" data-s="2">2 ご連絡先</span><span role="listitem" data-s="3">3 完了</span></div>' +
    '<section data-v="1">' +
      '<div class="snb-early" data-r="early" hidden><p>いちばん早い空き</p><b data-r="early-l"></b><button class="snb-btn snb-btn-s" data-r="early-b" type="button">この日時で進む</button></div>' +
      '<h3>日にち</h3><div class="snb-days" data-r="days" role="group" aria-label="日にち"></div>' +
      '<h3 data-r="times-h">時間</h3><p class="snb-msg" data-r="msg" role="alert" hidden></p><div class="snb-times" data-r="times"></div>' +
      '<p class="snb-none" data-r="load">空き枠を読み込んでいます…</p>' +
      '<p class="snb-none" data-r="none" hidden>いま選べる空き枠がありません。時間をおいて開き直してください。</p>' +
      '<p class="snb-note">※選べるのは、今から12時間後〜2週間後の空き日時です</p>' +
    '</section>' +
    '<section data-v="2" hidden>' +
      '<div class="snb-pick"><p>選んだ日時（約60分）</p><b data-r="pick-l"></b><button class="snb-link" data-r="back" type="button">日時を選び直す</button></div>' +
      '<form data-r="f" novalidate>' +
        '<label>お名前<span class="snb-req">必須</span><input name="name" autocomplete="name" placeholder="山田 太郎"></label>' +
        '<label>電話番号<span class="snb-req">必須</span><input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="09012345678"></label>' +
        '<label>メールアドレス<span class="snb-req">必須</span><input name="email" type="email" inputmode="email" autocomplete="email" placeholder="example@mail.com"></label>' +
        '<p class="snb-sv">面談前にご記入のお願い</p><div data-r="survey"></div>' +
        '<p class="snb-note">予約の確認と、当日のご案内だけに使います</p>' +
        '<p class="snb-err" data-r="err" role="alert" hidden></p>' +
        '<button class="snb-btn" data-r="go" type="submit">この日時で予約する</button>' +
      '</form>' +
    '</section>' +
    '<section data-v="3" class="snb-done" hidden>' +
      '<p class="snb-ok">ご予約を<br>承りました</p>' +
      '<dl><dt>日時</dt><dd data-r="d-l"></dd></dl>' +
      '<p class="snb-note" data-r="d-n">確認のメールをお送りします（試作では送っていません）</p>' +
      '<button class="snb-link" data-r="cancel" type="button">この予約を取り消す</button>' +
      '<p class="snb-note" data-r="cancel-m" hidden>取り消しました。枠は空きに戻りました。</p>' +
      '<button class="snb-link" data-r="again" type="button">もう一度、日時から選ぶ</button>' +
    '</section>';
  var $ = function(n){ return root.querySelector('[data-r="' + n + '"]'); };

  function step(n, keep){
    [1,2,3].forEach(function(i){
      root.querySelector('[data-s="' + i + '"]').className = i < n ? 'done' : (i === n ? 'on' : '');
      root.querySelector('[data-v="' + i + '"]').hidden = i !== n;
    });
    if (!keep) {
      var y = root.getBoundingClientRect().top + window.pageYOffset - 70;
      if (window.pageYOffset > y) window.scrollTo(0, Math.max(0, y));
    }
  }

  /* ---- 流入の情報（今の予約ページがTimeRexに渡しているものと同じ） ---- */
  function cookie(name){ var v = document.cookie.match('(^|;) ?' + name + '=([^;]*)(;|$)'); return v ? v[2] : ''; }
  function track(){
    var u = new URL(location.href), t = {page: location.href.slice(0, 300)};
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(function(k){ t[k] = u.searchParams.get(k) || cookie('pys_' + k) || ''; });
    var g = u.searchParams.get('gclid'), gl = u.searchParams.get('_gl'), m = gl ? gl.match(/\*_gcl_aw\*([^\*]+)/) : null;
    if (!g && m) g = m[1].split('.').pop();
    if (!g && cookie('_gcl_aw')) g = cookie('_gcl_aw').split('.').pop();
    t.gclid = g || '';
    var ga = cookie('_ga').match(/GA\d\.\d+\.(\d+)\.(\d+)/); t.cid = ga ? ga[1] + '.' + ga[2] : '';
    return t;
  }

  /* ---- 見本の枠（サーバーに届かない時だけ） ---- */
  function sample(){
    var now = new Date(), first = now.getTime() + 12*3600e3, limit = now.getTime() + 14*86400e3, days = [];
    for (var i = 0; i <= 14; i++){
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), slots = [];
      for (var h = 10; h <= 21; h += 0.5){
        var t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(h), h % 1 ? 30 : 0);
        var seed = (d.getDate() * 7 + h * 2 * 13) % 10;
        if (t.getTime() >= first && t.getTime() <= limit && seed < 4)
          slots.push({start: t.toISOString(), time: ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2), free: 2});
      }
      if (slots.length) days.push({date: d.getFullYear() + '-' + ('0' + (d.getMonth()+1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2),
        label: (d.getMonth()+1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）', slots: slots});
    }
    var e = days.length ? days[0] : null;
    return {days: days, earliest: e && {start: e.slots[0].start, label: e.label + e.slots[0].time}, survey: SURVEY};
  }

  function load(msg){
    return fetch(API + '/api/slots').then(function(r){ if (!r.ok) throw 0; return r.json(); })
      .catch(function(){ demo = true; $('demo').hidden = false; return sample(); })
      .then(function(d){
        data = d; $('load').hidden = true; $('none').hidden = d.days.length > 0;
        if (day >= d.days.length) day = 0;
        $('early').hidden = !d.earliest;
        if (d.earliest) $('early-l').textContent = d.earliest.label + '〜';
        $('msg').hidden = !msg; $('msg').textContent = msg || '';
        drawDays(); drawTimes(); drawSurvey(d.survey || SURVEY);
      });
  }
  function drawDays(){
    var box = $('days'); box.innerHTML = '';
    data.days.forEach(function(d, i){
      var dt = new Date(d.date + 'T00:00:00'), b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-pressed', i === day ? 'true' : 'false');
      b.className = dt.getDay() === 6 ? 'sat' : (dt.getDay() === 0 ? 'sun' : '');
      b.innerHTML = '<small>' + (dt.getMonth()+1) + '月 ' + WD[dt.getDay()] + '</small><b>' + dt.getDate() + '</b>';
      b.onclick = function(){ day = i; $('msg').hidden = true; drawDays(); drawTimes(); };
      box.appendChild(b);
    });
  }
  function drawTimes(){
    var box = $('times'); box.innerHTML = '';
    if (!data.days.length) { $('times-h').hidden = true; return; }
    var d = data.days[day];
    $('times-h').hidden = false; $('times-h').textContent = d.label + ' の時間';
    d.slots.forEach(function(s){
      var b = document.createElement('button'); b.type = 'button';
      b.innerHTML = '<span>' + s.time + '</span>' + (s.free === 1 ? '<small>残り1枠</small>' : '');
      b.onclick = function(){ pick(s.start, d.label + s.time); };
      box.appendChild(b);
    });
  }
  function drawSurvey(qs){
    var box = $('survey');
    if (box.childNodes.length) return;
    qs.forEach(function(q){
      var l = document.createElement('label');
      l.innerHTML = '・' + q.label + (q.required ? '<span class="snb-req">必須</span>' : '<span class="snb-opt">任意</span>') + '<textarea rows="2"></textarea>';
      var ta = l.querySelector('textarea'); ta.name = 'sv_' + q.id; ta.placeholder = q.placeholder || '';
      box.appendChild(l);
    });
  }
  function pick(start, label){ chosen = start; $('pick-l').textContent = label + '〜'; $('err').hidden = true; step(2); }

  $('early-b').onclick = function(){ pick(data.earliest.start, data.earliest.label); };
  $('back').onclick = function(){ step(1); load(); };
  $('f').onsubmit = function(e){
    e.preventDefault();
    var f = e.target, go = $('go'), err = $('err'), sv = {};
    (data.survey || SURVEY).forEach(function(q){ sv[q.id] = f['sv_' + q.id].value; });
    function fail(m){ go.disabled = false; go.textContent = 'この日時で予約する'; err.textContent = m; err.hidden = false; }
    function done(lbl){ $('d-l').textContent = lbl + '〜（約60分）'; $('cancel').hidden = demo; $('cancel-m').hidden = true;
      if (demo) $('d-n').textContent = '見本の表示です。この予約は記録されていません';
      step(3);
      root.dispatchEvent(new CustomEvent('sn-booking-complete', {bubbles: true})); }
    go.disabled = true; go.textContent = '予約しています…'; err.hidden = true;
    if (demo){
      if (!f.name.value.trim()) return fail('お名前を入力してください');
      if (f.tel.value.replace(/\D/g, '').length < 10) return fail('電話番号を入力してください');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) return fail('メールアドレスを確認してください');
      var miss = (data.survey || SURVEY).filter(function(q){ return q.required && !sv[q.id].trim(); })[0];
      if (miss) return fail('「' + miss.label + '」をご記入ください');
      go.disabled = false; go.textContent = 'この日時で予約する';
      return done($('pick-l').textContent.replace(/〜.*$/, ''));
    }
    fetch(API + '/api/book', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({start: chosen, name: f.name.value, tel: f.tel.value, email: f.email.value, survey: sv, track: track(), source: location.pathname})})
    .then(function(r){ return r.json().then(function(j){ return {st: r.status, j: j}; }); })
    .then(function(x){
      if (x.st === 200){ go.disabled = false; go.textContent = 'この日時で予約する'; token = x.j.token; return done(x.j.label); }
      if (x.st === 409){ go.disabled = false; go.textContent = 'この日時で予約する'; step(1); return load(x.j.detail || '選んだ枠が埋まりました。別の時間をお選びください'); }
      fail(typeof x.j.detail === 'string' ? x.j.detail : '入力内容をご確認ください');
    }).catch(function(){ fail('通信に失敗しました。もう一度お試しください'); });
  };
  $('cancel').onclick = function(){ fetch(API + '/api/cancel/' + token, {method: 'POST'}).then(function(r){ if (r.ok){ $('cancel').hidden = true; $('cancel-m').hidden = false; } }); };
  $('again').onclick = function(){ $('f').reset(); step(1); load(); };
  step(1, true); load();
})();
