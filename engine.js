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
    const out = []; let heading = ''; let buf = ''; let slide = 0; let fileNo = 0;
    const flush = () => {
      if (!buf) return;
      // kısaltmalardaki noktayı koru ki cümle ortadan bölünmesin
      let t = buf.replace(/\b(vb|vs|örn|bkz|Dr|Prof|Doç|Sn|yy|Alm|İng|age|çev|haz)\.(?=\s)/gi, '$1\u0002')
        .replace(/(^|[\s(])([IVX]{1,4}|\d{1,2})\.(?=\s)/g, '$1$2\u0002');
      const parts = t.replace(/([.!?…])\s+(?=["“(«]?[A-ZÇĞİÖŞÜ0-9])/g, '$1\u0001').split('\u0001');
      for (let p of parts) {
        p = p.replace(/\u0002/g, '.').trim();
        const n = p.split(/\s+/).length;
        if (n >= 3 && n <= 90 && /[a-zçğıöşü]/i.test(p)) out.push({ text: p, heading, idx: out.length, slide });
      }
      buf = '';
    };
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li], nx = lines[li + 1] || '';
      { const sm = l.match(/^--- Slayt (\d+)/); if (sm) { flush(); slide = fileNo * 10000 + +sm[1]; continue; } }
      // sayfa/görsel işareti: cümle yarıda kalmışsa bölme, sadece konumu güncelle
      { const pm2 = l.match(/^--- Sayfa (\d+)/); if (pm2) { if (!buf || /[.!?:]$/.test(buf)) flush(); slide = fileNo * 10000 + +pm2[1]; continue; } }
      if (/^=====/.test(l)) { flush(); fileNo++; heading = ''; slide = 0; continue; }
      if (!l) { flush(); continue; }
      if (/^## /.test(l)) { flush(); heading = l.slice(3).trim(); continue; }
      // "• Terim :: anlam" sözlük satırı
      const pm = l.match(/^•\s*(.+?) :: (.+)$/);
      if (pm) { flush(); const term = pm[1].trim(), def = pm[2].trim(); out.push({ text: term + ': ' + def, heading, idx: out.length, slide, pair: { term, def } }); continue; }
      const wc = l.split(/\s+/).length;
      if (wc <= 8 && !/[.,;:]$/.test(l) && /^[A-ZÇĞİÖŞÜ0-9"“(]/.test(l) && (!buf || /[.!?:]$/.test(buf)) && !/[.!?;]\s/.test(l) && !/^[a-zçğıöşü]/.test(nx) && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(l) && !/^\d+$/.test(l)) { flush(); heading = l.replace(/^[\d.\-•\s]+/, ''); continue; }
      // madde işaretli satır kendi başına bir cümle olabilir
      if (/^[•\-–*▪●○◦■□➢➤►✓✔\uF000-\uF0FF]\s*/.test(l)) { flush(); buf = l.replace(/^[•\-–*▪●○◦■□➢➤►✓✔\uF000-\uF0FF]\s*/, ''); if (!/[.!?]$/.test(buf)) buf += '.'; flush(); continue; }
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


  // ---------- sunum (slayt) okuma ----------
  const WC = t => t.split(/\s+/).filter(Boolean).length;
  // hazırlayan, editör, öğretmen, teşekkür gibi içerikle ilgisiz satırlar
  const META = /(\b(uzm|prof|doç|doc|dr|öğr|ogr|arş|ars|yrd)\.?\s*(dr|gör|gor|üyesi|uyesi)\b|\b(editör|editor|editörler|hazırlayan|hazırlayanlar|hazırlayan(?:lar)?ın|sunan|sunanlar|sunum yapan|danışman|ders sorumlusu|dersin (?:adı|hocası|sorumlusu)|öğretim (?:üyesi|görevlisi)|öğrenci (?:no|numarası|adı)|okul numarası|prepared by|presented by|instructor|lecturer|supervisor|teşekkür(?:ler| ederim| ederiz)|dinlediğiniz|kaynakça|kaynaklar|referanslar|references|bibliography)\b|uzmanı$|@[a-z0-9-]+\.[a-z]|https?:\/\/|www\.)/i;
  const NAMEISH = t => { const w = t.replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean); return w.length >= 2 && w.length <= 6 && w.every(x => /^[A-ZÇĞİÖŞÜ]/.test(x) || /^(ve|&|-)$/.test(x)) && !/[:=→–-]\s/.test(t); };
  const JUNK = t => /^[\d\s\-–—_.,|*•]+$/.test(t);
  // "Terim - anlam", "Terim = anlam", "Terim → anlam", "Terim: anlam"
  const PAIR = /^([^\-–—=→:]{2,48}?)\s*(?:\s-\s?|-\s|–|—|=|→|:)\s*(\S.*)$/;
  const PAIR_TIGHT = /^([A-ZÇĞİÖŞÜa-zçğıöşü][^\s\-–—=→:]{2,24})-([a-zçğıöşü].*)$/; // Epifiz-uzun kemiklerin uç kısmı
  function pairOf(t) {
    if (/^\d/.test(t)) return null;
    let m = t.match(PAIR) || t.match(PAIR_TIGHT); if (!m) return null;
    const term = m[1].trim(), def = m[2].trim().replace(/^[-–—=→:]\s*/, '');
    if (!def || WC(term) > 5 || WC(term) < 1 || term.length < 2 || /[!?]$/.test(term) || /[.]$/.test(term) && !/\b[a-zçğıöşü]{1,4}\.$/i.test(term)) return null;
    if (VERB.test(low(term.split(/\s+/).pop())) && WC(term) > 2) return null;
    return { term, def };
  }
  function tidy(t) {
    return t.replace(/\s+/g, ' ').replace(/([a-zçğıöşüA-ZÇĞİÖŞÜ])\(/g, '$1 (').replace(/,(?=[A-Za-zÇĞİÖŞÜçğıöşü])/g, ', ').replace(/\s+([,.;:!?)])/g, '$1').replace(/\(\s+/g, '(').trim();
  }
  // sarılmış satırları birleştir: küçük harfle ya da parantezle devam eden satır öncekine aittir
  function joinWrapped(ps) {
    const out = [];
    for (const raw of ps) {
      const t = tidy(raw); if (!t) continue;
      const prev = out[out.length - 1];
      if (prev && !/[.!?:]$/.test(prev) && (/^[a-zçğıöşü]|^\((?!\d)/.test(t) || /[,;]$/.test(prev) || /\b(ve|ile|veya|ya da|ki|gibi|olan|bir)$/i.test(prev) || /^=/.test(t) && !pairOf(prev))) out[out.length - 1] = prev + ' ' + t;
      else out.push(t);
    }
    return out;
  }
  function slideTitle(sd) {
    const cands = sd.shapes.filter(sh => /title|ctrTitle/i.test(sh.type));
    const pick = cands.length ? cands : sd.shapes.filter(sh => { const t = sh.paras.join(' '); return sh.paras.length <= 3 && WC(t) <= 9 && !sh.paras.some(pairOf) && !/[.!?]$/.test(t) && !JUNK(t); });
    if (!pick.length) return '';
    const best = [...pick].sort((a, b) => (b.sz - a.sz) || (a.y - b.y))[0];
    if (!cands.length && pick.length > 1 && best.sz === 0) { const top = [...pick].sort((a, b) => a.y - b.y)[0]; return tidy(top.paras.join(' ')); }
    return tidy(best.paras.join(' '));
  }
  function slidesToText(slides) {
    const out = []; let lastTitle = null;
    const DROP_SLIDE = /^(teşekkür|tesekkur|dinlediğiniz|kaynak|kaynakça|kaynaklar|referanslar|references|bibliography|sorular|soru[\s-]*cevap|q\s*&\s*a|thank)/i;
    slides.forEach((sd, si) => {
      let title = slideTitle(sd);
      sd.heading = null;
      if (DROP_SLIDE.test(title)) return;
      if (META.test(title)) title = '';
      const isMeta = !title && sd.shapes.some(sh => sh.paras.some(p => META.test(p)));
      sd.heading = isMeta ? null : (title || lastTitle || '');
      const lines = []; const metaSlide = sd.shapes.some(sh => sh.paras.some(p => META.test(p)));
      for (const sh of sd.shapes) {
        const own = tidy(sh.paras.join(' '));
        if (own === title) continue;
        let ps = joinWrapped(sh.paras).filter(p => !JUNK(p) && !META.test(p));
        // ilk slaytlarda ve künye slaytlarında isim satırlarını at
        if (metaSlide || si === 0) ps = ps.filter(p => !NAMEISH(p) && WC(p) >= 4);
        if (!ps.length) continue;
        const pairs = ps.map(pairOf);
        const nPair = pairs.filter(Boolean).length;
        if (nPair >= 2 && nPair >= ps.length * 0.5) {
          ps.forEach((p, i) => {
            let pr = pairs[i];
            if (!pr && /^=/.test(p) && title) pr = { term: title, def: p.replace(/^=\s*/, '') };
            if (!pr && WC(p) >= 2 && WC(p) <= 4 && !/[.!?]$/.test(p)) { const w = p.split(/\s+/); pr = { term: w[0], def: w.slice(1).join(' ') }; }
            if (pr) lines.push('• ' + pr.term + ' :: ' + pr.def.replace(/[.]$/, '')); else lines.push('• ' + p);
          });
        } else if (ps.every(p => WC(p) <= 6 && !/[.!?]$/.test(p))) {
          // kısa maddeler: başlıkla birlikte tek bir liste cümlesi
          let label = title, items = ps;
          if (ps.length > 1 && (/:$/.test(ps[0]) || /^\d+\.\s/.test(ps[0]))) { label = (title ? title + ', ' : '') + ps[0].replace(/:$/, '').replace(/^\d+\.\s*/, ''); items = ps.slice(1); }
          if (items.length === 1 && pairs[ps.indexOf(items[0])]) { const pr = pairs[ps.indexOf(items[0])]; lines.push('• ' + pr.term + ' :: ' + pr.def); continue; }
          items = items.map(x => x.replace(/^\d+\.\s*/, ''));
          lines.push('• ' + (label ? label + ' :: ' : '') + items.join(', '));
        } else {
          ps.forEach((p, i) => { const pr = pairs[i]; if (pr && WC(pr.def) <= 8) lines.push('• ' + pr.term + ' :: ' + pr.def.replace(/[.]$/, '')); else lines.push('• ' + (/[.!?:]$/.test(p) ? p : p + '.')); });
        }
      }
      if (sd.notes) lines.push(sd.notes);
      if (!lines.length && !title) return;
      const head = title && title !== lastTitle ? '## ' + title : '';
      if (title) lastTitle = title;
      out.push(`--- Slayt ${sd.n} ---` + (head ? '\n' + head : '') + (lines.length ? '\n' + lines.join('\n') : ''));
    });
    return out.join('\n\n');
  }

  // Düz metin (Word, PDF, ODT, TXT...): terim-anlam satırlarını ve tablo satırlarını sözlük satırına çevir
  const BUL = /^[•\-–*▪●○◦■□➢➤►✓✔·\uF000-\uF0FF]\s*/;
  const HEADER_ROW = /^(terim|terimler|kavram|kavramlar|term|terms|latince|türkçe|ingilizce|kelime|sözcük|anlam|anlamı|anlamlar|açıklama|tanım|meaning|definition)$/i;
  function flatToText(text) {
    const raw = String(text).replace(/\r/g, '').split('\n');
    // 1) tablo satırları (sekmeyle ayrılmış hücreler)
    const L = [];
    for (const r of raw) {
      if (r.includes('\t') && !/^(--- |## |=====)/.test(r.trim())) {
        const cells = r.split('\t').map(c => tidy(c)).filter(Boolean);
        if (cells.length === 2 && HEADER_ROW.test(cells[0]) && HEADER_ROW.test(cells[1])) continue;
        if (cells.length === 2 && WC(cells[0]) <= 6 && !/[.!?]$/.test(cells[0])) { L.push('• ' + cells[0] + ' :: ' + cells[1].replace(/[.]$/, '')); continue; }
        L.push(cells.join(', ') + (cells.length > 1 && !/[.!?:]$/.test(cells[cells.length - 1]) ? '.' : ''));
        continue;
      }
      L.push(r.replace(/[ \t ]+/g, ' ').trim());
    }
    // 2) sarılmış satırları birleştir (küçük harfle devam eden satır öncekine aittir)
    const M = [], inS = []; let sl = false;
    for (const l of L) {
      if (/^--- Slayt /.test(l)) sl = true; else if (/^=====/.test(l)) sl = false;
      if (sl) { M.push(l); inS[M.length - 1] = true; continue; }
      const prev = M[M.length - 1];
      const plain = x => x && !/^(--- |## |=====|• .* :: )/.test(x);
      if (prev !== undefined && !inS[M.length - 1] && /^[•▪●○◦■□➢➤►✓✔·\uF000-\uF0FF]$/.test(prev) && l) { M[M.length - 1] = '• ' + l; continue; }
      if (!inS[M.length - 1] && plain(prev) && plain(l) && !/[.!?:]$/.test(prev) && /^[a-zçğıöşü(]/.test(l) && !BUL.test(l)) M[M.length - 1] = prev + ' ' + l;
      else M.push(l);
    }
    // künye satırları (hazırlayan, öğretim üyesi, teşekkür...) özete girmesin
    for (let i = 0; i < M.length; i++) if (M[i] && !inS[i] && !/^(--- |=====)/.test(M[i]) && META.test(M[i]) && WC(M[i]) <= 14) M[i] = '';
    // 3) terim-anlam satırları: art arda en az iki tane ya da madde işaretli olanlar
    const cand = M.map((l, i) => {
      if (!l || inS[i] || /^(--- |## |=====)/.test(l) || / :: /.test(l)) return null;
      const t = tidy(l.replace(BUL, '')); const pr = pairOf(t);
      if (!pr || WC(pr.def) > 14 || /[.!?]$/.test(pr.term)) return null;
      return { pr, bul: BUL.test(l) };
    });
    const near = (i, d) => { for (let k = i + d; k >= 0 && k < M.length; k += d) { if (!M[k]) continue; if (/^(--- Sayfa)/.test(M[k])) continue; return k; } return -1; };
    return M.map((l, i) => {
      const c = cand[i]; if (!c) return l;
      const a = near(i, -1), b = near(i, 1);
      const run = (a >= 0 && (cand[a] || / :: /.test(M[a]))) || (b >= 0 && (cand[b] || / :: /.test(M[b])));
      if (!run && !c.bul) return l;
      return '• ' + c.pr.term + ' :: ' + c.pr.def.replace(/[.]$/, '');
    }).join('\n');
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
  function selectCovering(list) {
    const secs = []; let cur = null;
    list.forEach(s => { if (!cur || cur.heading !== s.heading) { cur = { heading: s.heading, items: [] }; secs.push(cur); } cur.items.push(s); });
    const n = list.length;
    if (n <= 30) return [...list].sort((a, b) => a.idx - b.idx);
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
    const FT = flatToText(text); const A = analyze(FT);
    const h0 = (FT.match(/^## (.{2,120})$/m) || [])[1];
    if (A.sents.length < 2) throw new Error('Dosyada özetlenecek kadar metin bulunamadı');
    const isShortPair = s => s.pair && s.pair.def.length <= 70;
    // neredeyse aynı cümleleri bir kez al
    const kept = [];
    const prose = A.sents.filter(s => !isShortPair(s)).filter(s => { if (s.stems.size >= 3 && kept.some(k => jacc(k, s.stems) >= 0.8)) return false; kept.push(s.stems); return true; });
    // kısa terim-anlam çiftleri: bölüm bölüm, hiçbirini atlamadan listele
    const groups = []; let g = null;
    A.sents.filter(isShortPair).forEach(s => {
      const same = g && g.heading === s.heading && g.items.find(x => low(x.term) === low(s.pair.term));
      if (same) { if (!low(same.def).includes(low(s.pair.def))) same.def += '; ' + s.pair.def; return; }
      if (!g || g.heading !== s.heading || g.items.length >= 8) { if (groups.length >= 30) return; g = { heading: s.heading, idx: s.idx, slide: s.slide, items: [] }; groups.push(g); } g.items.push({ ...s.pair }); });
    const top = [...selectCovering(prose).map(s => ({ idx: s.idx, slayt: s.slide || 0, baslik: s.heading || '', aciklama: s.text })),
      ...groups.map(x => ({ idx: x.idx, slayt: x.slide || 0, baslik: x.heading || '', aciklama: x.items.map(p => p.term + ': ' + p.def).join(' · '), liste: x.items }))].sort((a, b) => a.idx - b.idx);
    const heads = []; for (const s of A.sents) if (s.heading && !heads.includes(s.heading)) heads.push(s.heading);
    const lead = pickTop(prose.length >= 2 ? prose : A.sents, Math.min(2, prose.length || A.sents.length)).sort((a, b) => a.idx - b.idx).map(s => s.text).join(' ');
    const overview = heads.length >= 4 ? 'Bu dosyada şu konular var. ' + heads.slice(0, 14).join(', ') + (heads.length > 14 ? ' ve diğerleri' : '') + '. ' + lead : pickTop(A.sents, Math.min(3, A.sents.length)).sort((a, b) => a.idx - b.idx).map(s => s.text).join(' ');
    const pairs = []; const seenT = new Set();
    for (const s of A.sents) if (s.pair) { const k = low(s.pair.term); const ex = pairs.find(x => low(x.terim) === k);
      if (!ex) pairs.push({ terim: s.pair.term, tanim: s.pair.def, bolum: s.heading || '' }); else if (!low(ex.tanim).includes(low(s.pair.def))) ex.tanim += '; ' + s.pair.def; }
    const termList = pairs.length >= 4 ? pairs.slice(0, 120) : A.terms.slice(0, 12).map(t => {
      const ss = A.sents.filter(s => s.stems.has(t.st)).sort((a, b) => b.score - a.score);
      const starts = s => low(s.text).startsWith(t.st);
      const DEF = /(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|means|d[ıiuü]r\.$|t[ıiuü]r\.$)/i;
      const def = ss.find(s => starts(s) && DEF.test(s.text)) || ss.find(starts) || ss.find(s => /(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|means)/i.test(s.text)) || ss[0];
      return { terim: /^[a-zçğıöşü]/.test(t.word) ? cap(t.word) : t.word, tanim: def ? def.text : '' };
    });
    const firstH = A.sents.find(s => s.heading);
    const s1 = (FT.match(/^--- Slayt 1 ---\n## (.{2,120})$/m) || [])[1];
    const title = s1 ? [s1.trim()] : h0 && !/^--- Slayt /m.test(FT) ? [h0.trim()] : firstH ? [firstH.heading] : null;
    return {
      baslik: title ? title[0] : (A.terms[0] ? cap(A.terms[0].word) + ' özeti' : 'Özet'),
      genel_bakis: overview,
      onemli_noktalar: top.map(({ idx, ...x }) => x),
      anahtar_kavramlar: termList,
      sozluk: pairs.length >= 4,
      tahmini_baslik: !title,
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
    const ranked = [...A.sents].filter(s => s.text.length < 320 && !s.pair).sort((a, b) => b.score - a.score);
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

    // terim-anlam çiftlerinden soru
    const PR = A.sents.filter(s => s.pair && s.pair.def.length <= 120).map(s => ({ ...s.pair, heading: s.heading }));
    const PRu = []; for (const x of PR) { const ex = PRu.find(y => low(y.term) === low(x.term)); if (!ex) PRu.push({ ...x }); else if (!low(ex.def).includes(low(x.def))) ex.def += '; ' + x.def; }
    function pairQ() {
      const cand = shuffle(PRu.filter(x => !used.has('p:' + x.term)), r);
      for (const x of cand) {
        const others = PRu.filter(o => o !== x && low(o.def) !== low(x.def) && low(o.term) !== low(x.term));
        const near = shuffle(others.filter(o => o.heading === x.heading), r), far = shuffle(others.filter(o => o.heading !== x.heading), r);
        const pool3 = [...near, ...far].slice(0, 3); if (pool3.length < 3) continue;
        used.add('p:' + x.term);
        const expl = `${x.term}: ${x.def}`;
        if (tip === 'dy') {
          const truth = r() < 0.5, d = truth ? x.def : pool3[0].def;
          return { tur: 'Doğru / Yanlış', soru: `Bu eşleşme doğru mu?\n\n${x.term}: ${d}`, secenekler: ['Doğru', 'Yanlış'], dogru: truth ? 0 : 1, aciklama: truth ? 'Evet. ' + expl : 'Doğrusu: ' + expl, kaynak: x.heading };
        }
        if (r() < 0.4 && WC(x.def) <= 6) {
          const opts = shuffle([x.term, ...pool3.map(o => o.term)], r);
          return { tur: 'Terim', soru: `"${x.def}" hangi terimin karşılığıdır?`, secenekler: opts, dogru: opts.indexOf(x.term), aciklama: expl, kaynak: x.heading };
        }
        const opts = shuffle([x.def, ...pool3.map(o => o.def)], r);
        return { tur: 'Terim', soru: `"${x.term}" ne anlama gelir?`, secenekler: opts, dogru: opts.indexOf(x.def), aciklama: expl, kaynak: x.heading };
      }
      return null;
    }
    if (PRu.length >= 4) {
      const share = PRu.length / (PRu.length + ranked.length);
      const k = Math.round(n * Math.min(0.75, Math.max(0.35, share)));
      for (let i = 0; i < k && qs.length < n; i++) { const q = pairQ(); if (!q) break; qs.push(q); }
    }
    const kinds = tip === 'dy' ? [tf] : tip === 'coktan' ? [cloze, cloze, which] : [cloze, tf, cloze, which, tf];
    let defs = tip === 'dy' || PRu.length >= 4 ? 0 : Math.round(n / 6);
    for (let d = 0; d < defs && qs.length < n; d++) { const q = defQ(); if (q) qs.push(q); }
    let ki = 0;
    for (const s of pool) {
      if (qs.length >= n) break;
      if (used.has(s.text)) continue;
      let q = null;
      for (let t = 0; t < kinds.length && !q; t++) q = kinds[(ki + t) % kinds.length](s);
      if (q) { qs.push(q); used.add(s.text); ki++; }
    }
    while (qs.length < n && PRu.length >= 4) { const q = pairQ(); if (!q) break; qs.push(q); }
    if (qs.length < n) for (const s of ranked) { if (qs.length >= n) break; if (used.has(s.text)) continue; const q = cloze(s) || tf(s); if (q) { qs.push(q); used.add(s.text); } }
    return shuffle(qs, r);
  }

  root.Engine = { summarize, build, segment, slidesToText, slideTitle, flatToText };
})(typeof window !== 'undefined' ? window : globalThis);
