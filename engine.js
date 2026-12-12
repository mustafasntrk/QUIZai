/* Çevrimdışı özet ve quiz motoru. Yapay zeka kullanmaz: cümleleri istatistiksel olarak puanlar. */
(function (root) {
  const STOP = new Set(('ve veya ile de da ki bu şu o bir iki üç için gibi daha en çok az ise ama fakat ancak çünkü hem ne ya mi mı mu mü olan olarak olur olup oldu olduğu olduğunu olması olmak olduğu ' +
    'sonra önce kadar göre diğer her hiç bazı tüm bütün aynı ayrıca yani şey şekilde böyle şöyle zaman var yok değil dir dır dur dür tir tır tur tür ise eğer gibi nasıl neden niçin nedir hangi kendi kendisi ' +
    'biz siz onlar ben sen bunu şunu onu bunun onun bunlar şunlar bunların arasında üzerinde içinde içerisinde tarafından yapılan yapılır yapılması etmek eder eden edilen edilir olmuştur bulunur bulunan ' +
    'ilk son yıl yılı yılında yıllarında dönem dönemi döneminde sırasında kez bey han paşa nin nın nun nün ' +
    'the a an and or of to in on for with as by at from is are was were be been being this that these those it its into than then there their they he she we you not no but if so such can may will would should could also which who whom what when where how all any each more most other some only own same very').split(/\s+/));

  const low = s => s.toLocaleLowerCase('tr');
  const words = s => (low(s).replace(/['’][a-zçğıöşü]+/g, '').match(/[a-zçğıöşüâîû0-9]+/g) || []);
  const stem = w => (/^\d/.test(w) ? w : w.slice(0, 6));
  const VERB = /((d|t)[ıiuü]r|[ıiuü]l[ıiuü]r|[ıiuüae]r|[mn][ıiuü]ş|[dt][ıiuü][ğk][ıiuü]|[dt][ıiuü][ğ][ıiuü]n[ıiuü]|ma[sk]ı?|me[sk]i?|acak|ecek|arak|erek|[ıiuü]yor|ken|mak|mek)$/;
  const verbal = w => w.length > 3 && VERB.test(w) && !/(l[ae]r)$/.test(w) || (/[^dt](an|en)$/.test(w) && w.length > 4 && !/(l[ae]r)/.test(w.slice(-3)));
  const isContent = w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w);

  function clean(text) {
    return text.replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/-\n(?=[a-zçğıöşü])/g, '').replace(/\n{3,}/g, '\n\n');
  }

  // Satırları paragrafa, paragrafları cümleye böl; kısa başlık satırlarını işaretle
  function segment(text) {
    const lines = clean(text).split('\n').map(l => l.trim());
    const out = []; let heading = ''; let buf = '';
    const flush = () => {
      if (!buf) return;
      // kısaltmalardaki noktayı koru ki cümle ortadan bölünmesin
      let t = buf.replace(/\b(vb|vs|örn|bkz|Dr|Prof|Doç|Sn|yy|Alm|İng|age|çev|haz)\.(?=\s)/gi, '$1\u0002')
        .replace(/(^|[\s(])([IVX]{1,4}|\d{1,2})\.(?=\s)/g, '$1$2\u0002');
      const parts = t.replace(/([.!?…])\s+(?=["“(«]?[A-ZÇĞİÖŞÜ0-9])/g, '$1\u0001').split('\u0001');
      for (let p of parts) {
        p = p.replace(/\u0002/g, '.').trim();
        const n = p.split(/\s+/).length;
        if (n >= 4 && n <= 90 && /[a-zçğıöşü]/i.test(p)) out.push({ text: p, heading, idx: out.length });
      }
      buf = '';
    };
    for (const l of lines) {
      if (!l || /^--- (Sayfa|Slayt)/.test(l) || /^=====/.test(l)) { flush(); continue; }
      const wc = l.split(/\s+/).length;
      if (wc <= 8 && !/[.,;:]$/.test(l) && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(l) && !/^\d+$/.test(l)) { flush(); heading = l.replace(/^[\d.\-•\s]+/, ''); continue; }
      // madde işaretli satır kendi başına bir cümle olabilir
      if (/^[•\-–*▪●○]\s*/.test(l)) { flush(); buf = l.replace(/^[•\-–*▪●○]\s*/, ''); if (!/[.!?]$/.test(buf)) buf += '.'; flush(); continue; }
      buf += (buf ? ' ' : '') + l;
    }
    flush();
    // tekrarları at
    const seen = new Set();
    return out.filter(s => { const k = low(s.text); if (seen.has(k)) return false; seen.add(k); return true; });
  }

  function analyze(text) {
    const sents = segment(text);
    const df = new Map(), tf = new Map(), surface = new Map();
    for (const s of sents) {
      const ws = s.text.replace(/['’][a-zçğıöşü]+/gi, '').match(/[A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû0-9]+/g) || [];
      s.stems = new Set();
      ws.forEach((orig, j) => {
        const w = low(orig);
        if (!isContent(w)) return;
        const st = stem(w);
        s.stems.add(st);
        tf.set(st, (tf.get(st) || 0) + 1);
        // cümle başındaki büyük harfi korumaya gerek yok, kısaltmaları (DNA) koru
        const form = j === 0 && !/^[A-ZÇĞİÖŞÜ]{2,}$/.test(orig) ? w : (/^[A-ZÇĞİÖŞÜ]{2,}$/.test(orig) || /^[A-ZÇĞİÖŞÜ]/.test(orig) ? orig : w);
        const m = surface.get(st) || new Map(); m.set(form, (m.get(form) || 0) + 1); surface.set(st, m);
      });
      for (const st of s.stems) df.set(st, (df.get(st) || 0) + 1);
    }
    const N = Math.max(sents.length, 1);
    const weight = st => (tf.get(st) || 0) > 1 ? Math.log(1 + tf.get(st)) * Math.log(1 + N / (df.get(st) || 1)) : 0.2;
    const hstems = new Set();
    sents.forEach(s => words(s.heading).filter(isContent).forEach(w => hstems.add(stem(w))));
    // bölüm içi sıra: bölümün ilk cümlesi genelde ana tanımdır
    let prevH = null, pos = 0;
    for (const s of sents) { pos = s.heading === prevH ? pos + 1 : 0; prevH = s.heading; s.pos = pos; }
    for (const s of sents) {
      let sc = 0; for (const st of s.stems) sc += weight(st) + (hstems.has(st) ? 0.6 : 0);
      sc /= Math.sqrt(s.stems.size + 3);
      const t = low(s.text);
      if (/\d/.test(t)) sc *= 1.15;
      if (/(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|ifade eder|demektir|is defined|refers to|is called|means)/.test(t)) sc *= 1.45;
      if (/(önemli|temel|ana|en büyük|en küçük|ilk|sonuç|neden|amaç|özellik|important|key|main)/.test(t)) sc *= 1.1;
      if (/\?$/.test(s.text)) sc *= 0.5;
      // bölüm konusunu tanımlayan cümle ("Çekirdek, ... merkezidir.") öne çıksın
      const hs = new Set(words(s.heading).filter(isContent).map(stem));
      const first = words(s.text).filter(isContent).map(stem)[0];
      if (first && hs.has(first)) sc *= 1.35;
      if (s.pos === 0) sc *= 1.5; else if (s.pos === 1) sc *= 1.1;
      if (/^[^,]{2,40},\s/.test(s.text) && /(d|t)[ıiuü]r\.$|(d|t)[ıiuü]r\s*\.?$/i.test(s.text)) sc *= 1.2;
      s.score = sc;
    }
    // anahtar kavramlar
    const bestSurface = st => [...surface.get(st).entries()].sort((a, b) => (verbal(low(a[0])) - verbal(low(b[0]))) || a[0].length - b[0].length || b[1] - a[1])[0][0];
    const nominal = st => [...surface.get(st).keys()].some(f => !verbal(low(f)));
    const terms = [...tf.keys()].filter(st => tf.get(st) >= 2 && st.length >= 3 && nominal(st))
      .map(st => ({ st, w: weight(st) * (hstems.has(st) ? 1.4 : 1) * Math.log(1 + tf.get(st)), word: bestSurface(st) }))
      .sort((a, b) => b.w - a.w)
      .filter((t, i, arr) => !arr.slice(0, i).some(u => u.st.slice(0, 5) === t.st.slice(0, 5)));
    return { sents, terms, weight, surface };
  }

  const jacc = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };

  function pickTop(sents, k) {
    const pool = [...sents].sort((a, b) => b.score - a.score).slice(0, k * 4);
    const chosen = [];
    while (chosen.length < k && pool.length) {
      let bi = 0, bv = -1e9;
      pool.forEach((s, i) => { const red = Math.max(0, ...chosen.map(c => jacc(s.stems, c.stems))); const v = s.score - 1.5 * red * s.score; if (v > bv) { bv = v; bi = i; } });
      chosen.push(pool.splice(bi, 1)[0]);
    }
    return chosen;
  }

  // Az tekrar eden, detay kaçırmayan seçim (hafif ceza)
  function pickSoft(items, k) {
    const pool = [...items].sort((a, b) => b.score - a.score);
    const chosen = [];
    while (chosen.length < k && pool.length) {
      let bi = 0, bv = -1e9;
      pool.forEach((s, i) => { const red = Math.max(0, ...chosen.map(c => jacc(s.stems, c.stems))); const v = s.score * (1 - 0.7 * red); if (v > bv) { bv = v; bi = i; } });
      chosen.push(pool.splice(bi, 1)[0]);
    }
    return chosen;
  }

  // Belgenin her bölümünü kapsayan, sırayı koruyan seçim
  function selectCovering(A) {
    const secs = []; let cur = null;
    A.sents.forEach(s => { if (!cur || cur.heading !== s.heading) { cur = { heading: s.heading, items: [] }; secs.push(cur); } cur.items.push(s); });
    const n = A.sents.length;
    const target = Math.min(40, Math.max(8, Math.round(n * 0.75)));
    const chosen = [];
    for (const sec of secs) {
      const quota = Math.min(sec.items.length, Math.max(1, Math.round(sec.items.length / n * target)));
      pickSoft(sec.items, quota).forEach(s => chosen.push(s));
    }
    return chosen.sort((a, b) => a.idx - b.idx);
  }

  const cap = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

  function summarize(text) {
    const A = analyze(text);
    if (A.sents.length < 2) throw new Error('Dosyada özetlenecek kadar metin bulunamadı');
    const top = selectCovering(A);
    const overview = pickTop(A.sents, Math.min(3, A.sents.length)).sort((a, b) => a.idx - b.idx).map(s => s.text).join(' ');
    const termList = A.terms.slice(0, 12).map(t => {
      const ss = A.sents.filter(s => s.stems.has(t.st)).sort((a, b) => b.score - a.score);
      const starts = s => low(s.text).startsWith(t.st);
      const DEF = /(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|means|d[ıiuü]r\.$|t[ıiuü]r\.$)/i;
      const def = ss.find(s => starts(s) && DEF.test(s.text)) || ss.find(starts) || ss.find(s => /(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|means)/i.test(s.text)) || ss[0];
      return { terim: /^[a-zçğıöşü]/.test(t.word) ? cap(t.word) : t.word, tanim: def ? def.text : '' };
    });
    const heads = {};
    for (const s of A.sents) if (s.heading) heads[s.heading] = (heads[s.heading] || 0) + s.score;
    const firstH = A.sents.find(s => s.heading);
    const title = firstH ? [firstH.heading] : null;
    return {
      baslik: title ? title[0] : (A.terms[0] ? cap(A.terms[0].word) + ' özeti' : 'Özet'),
      genel_bakis: overview,
      onemli_noktalar: top.map(s => ({ baslik: s.heading || '', aciklama: s.text })),
      anahtar_kavramlar: termList,
      _A: A
    };
  }

  // ---------- quiz ----------
  function rnd(seed) { let x = seed || Date.now() % 2147483647; return () => (x = x * 48271 % 2147483647) / 2147483647; }
  function shuffle(a, r) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // cümledeki bir kelimeyi (son ekleriyle) bul
  function tokensOf(text) { const re = /[A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû0-9][A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû0-9'’.,]*[A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû0-9]|[A-Za-zÇĞİÖŞÜçğıöşü0-9]/g; const out = []; let m; while ((m = re.exec(text))) out.push({ t: m[0], i: m.index }); return out; }

  function numVariants(n, r) {
    const v = parseFloat(n.replace(',', '.')); if (!isFinite(v)) return [];
    const dec = /[.,]\d/.test(n) && !/^\d{1,3}([.,]\d{3})+$/.test(n);
    const isYear = /^(1[5-9]|20)\d\d$/.test(n);
    const set = new Set();
    const deltas = isYear ? [-10, -5, -3, 3, 5, 10, -1, 1, 20, -20] : dec ? [-0.5, 0.5, -1, 1, 2, -2] : [-2, -1, 1, 2, 3, 5, 10, -5];
    const mult = !isYear && !dec && v >= 10 ? [0.5, 2, 1.5, 0.75] : [];
    for (const d of shuffle(deltas, r)) { const x = v + d; if (x > 0) set.add(dec ? String(+x.toFixed(2)).replace('.', n.includes(',') ? ',' : '.') : String(Math.round(x))); }
    for (const m of mult) set.add(String(Math.round(v * m)));
    set.delete(n); set.delete(String(v));
    return [...set];
  }

  function build(sum, opts) {
    const { n = 10, tip = 'karisik', zorluk = 'orta' } = opts || {};
    const A = sum._A; const r = rnd(opts && opts.seed);
    const termStems = new Set(A.terms.slice(0, 60).map(t => t.st));
    const allWordsByStem = A.surface;
    // aday cümleler: en yüksek puanlılar
    const ranked = [...A.sents].filter(s => s.text.length < 320).sort((a, b) => b.score - a.score);
    const poolSize = zorluk === 'kolay' ? Math.max(n * 2, 12) : zorluk === 'zor' ? Math.max(n * 5, 40) : Math.max(n * 3, 25);
    const pool = shuffle(ranked.slice(0, poolSize), r).sort((a, b) => b.score - a.score * (0.6 + r() * 0.8));
    const used = new Set(); const qs = [];

    // bir cümlede boşluğa uygun hedef kelimeyi seç
    function target(s) {
      const toks = tokensOf(s.text); const cands = [];
      toks.forEach((tk, i) => {
        const w = low(tk.t).replace(/['’.,]/g, '');
        if (/^\d+([.,]\d+)?$/.test(tk.t.replace(/[’']\w+$/, '')) && w.length <= 10) { cands.push({ ...tk, kind: 'num', val: tk.t.replace(/[’'].*$/, ''), w: 2.2 }); return; }
        if (!isContent(w) || verbal(w) || i === 0 && toks.length < 6) return;
        const st = stem(w); if (!termStems.has(st)) return;
        cands.push({ ...tk, kind: 'word', st, w: A.weight(st) + (r() * 0.5) });
      });
      if (!cands.length) return null;
      cands.sort((a, b) => b.w - a.w);
      return cands[0];
    }
    function distractors(tg, k, sent) {
      const sl = low(sent || '');
      if (tg.kind === 'num') {
        const fromDoc = shuffle([...new Set(A.sents.flatMap(s => (s.text.match(/\b\d+([.,]\d+)?\b/g) || [])))].filter(x => x !== tg.val && x.length === tg.val.length), r);
        const v = numVariants(tg.val, r);
        const out = [...new Set([...v.slice(0, 2), ...fromDoc, ...v.slice(2)])].filter(x => x !== tg.val);
        return out.slice(0, k);
      }
      const orig = low(tg.t);
      // aynı ekle biten başka anahtar kelimeler tercih edilir
      const suf = orig.slice(Math.min(orig.length, Math.max(tg.st.length, 3)));
      const cands = A.terms.filter(t => t.st !== tg.st && !orig.startsWith(t.st)).slice(0, 60).map(t => {
        const forms = [...allWordsByStem.get(t.st).keys()].filter(f => !verbal(low(f)));
        if (!forms.length) return { f: '', sc: -9 };
        const f = forms.find(x => suf && x.endsWith(suf)) || forms.sort((a, b) => Math.abs(a.length - orig.length) - Math.abs(b.length - orig.length))[0];
        return { f, sc: (suf && f.endsWith(suf) ? 2 : 0) + (zorluk === 'zor' ? 1 - Math.abs(f.length - orig.length) / 10 : r()) + r() };
      }).sort((a, b) => b.sc - a.sc).map(x => x.f);
      const outs = [...new Set(cands)].filter(f => f && low(f) !== orig && low(f).slice(0, 5) !== orig.slice(0, 5) && !sl.includes(low(f).slice(0, 5)));
      const upper = /^[A-ZÇĞİÖŞÜ]/.test(tg.t);
      return outs.slice(0, k).map(f => upper ? cap(f) : f);
    }

    function cloze(s) {
      const tg = target(s); if (!tg) return null;
      const ds = distractors(tg, 3, s.text); if (ds.length < 3) return null;
      const blank = s.text.slice(0, tg.i) + '_____' + s.text.slice(tg.i + (tg.kind === 'num' ? tg.val.length : tg.t.length));
      const right = tg.kind === 'num' ? tg.val : tg.t;
      const opts = shuffle([right, ...ds], r);
      return { tur: 'Boşluk doldurma', soru: 'Boşluğa hangisi gelmelidir?\n\n' + blank, secenekler: opts, dogru: opts.indexOf(right), aciklama: s.text, kaynak: s.heading };
    }
    function tf(s) {
      const tg = target(s); if (!tg) return null;
      const truth = r() < 0.5;
      let text = s.text;
      if (!truth) {
        const d = distractors(tg, 1, s.text)[0]; if (!d) return null;
        const len = tg.kind === 'num' ? tg.val.length : tg.t.length;
        text = s.text.slice(0, tg.i) + d + s.text.slice(tg.i + len);
      }
      return { tur: 'Doğru / Yanlış', soru: 'Bu ifade doğru mu?\n\n' + text, secenekler: ['Doğru', 'Yanlış'], dogru: truth ? 0 : 1, aciklama: truth ? 'İfade metinde aynen geçiyor: ' + s.text : 'Doğrusu: ' + s.text, kaynak: s.heading };
    }
    function which(s) {
      // biri doğru, üçü değiştirilmiş ifade
      const tg = target(s); if (!tg) return null;
      const ds = distractors(tg, 3, s.text); if (ds.length < 3) return null;
      const len = tg.kind === 'num' ? tg.val.length : tg.t.length;
      const wrong = ds.map(d => s.text.slice(0, tg.i) + d + s.text.slice(tg.i + len));
      if (s.text.length > 220) return null;
      const opts = shuffle([s.text, ...wrong], r);
      return { tur: 'Hangisi doğru', soru: 'Aşağıdaki ifadelerden hangisi doğrudur?', secenekler: opts, dogru: opts.indexOf(s.text), aciklama: 'Metinde geçen doğru ifade: ' + s.text, kaynak: s.heading };
    }
    function defQ() {
      // anahtar kavramın tanımı hangisi
      const t = shuffle(sum.anahtar_kavramlar.filter(k => k.tanim && !used.has(k.tanim) && k.tanim.length < 240), r)[0]; if (!t) return null;
      const others = shuffle(sum.anahtar_kavramlar.filter(k => k !== t && k.tanim && k.tanim !== t.tanim), r).slice(0, 3);
      if (others.length < 3) return null;
      const mask = (txt, term) => txt.replace(new RegExp(term.slice(0, Math.max(3, Math.min(6, term.length))).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\wçğıöşüÇĞİÖŞÜ]*', 'gi'), '…');
      const opts = shuffle([t, ...others], r);
      used.add(t.tanim);
      return { tur: 'Kavram', soru: `"${t.terim}" kavramıyla ilgili olan ifade hangisidir?`, secenekler: opts.map(o => mask(o.tanim, o.terim)), dogru: opts.indexOf(t), aciklama: t.tanim };
    }

    const kinds = tip === 'dy' ? [tf] : tip === 'coktan' ? [cloze, cloze, which] : [cloze, tf, cloze, which, tf];
    let defs = tip === 'dy' ? 0 : Math.round(n / 6);
    for (let d = 0; d < defs && qs.length < n; d++) { const q = defQ(); if (q) qs.push(q); }
    let ki = 0;
    for (const s of pool) {
      if (qs.length >= n) break;
      if (used.has(s.text)) continue;
      let q = null;
      for (let t = 0; t < kinds.length && !q; t++) q = kinds[(ki + t) % kinds.length](s);
      if (q) { qs.push(q); used.add(s.text); ki++; }
    }
    if (qs.length < n) for (const s of ranked) { if (qs.length >= n) break; if (used.has(s.text)) continue; const q = cloze(s) || tf(s); if (q) { qs.push(q); used.add(s.text); } }
    return shuffle(qs, r);
  }

  root.Engine = { summarize, build, segment };
})(typeof window !== 'undefined' ? window : globalThis);
