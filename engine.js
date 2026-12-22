/* Çevrimdışı özet ve quiz motoru. Yapay zeka kullanmaz: cümleleri istatistiksel olarak puanlar. */
(function (root) {
  const STOP = new Set(('ve veya ile de da ki bu şu o bir iki üç için gibi daha en çok az ise ama fakat ancak çünkü hem ne ya mi mı mu mü olan olarak olur olup oldu olduğu olduğunu olması olmak olduğu ' +
    'sonra önce kadar göre diğer her hiç bazı tüm bütün aynı ayrıca yani şey şekilde böyle şöyle zaman var yok değil dir dır dur dür tir tır tur tür ise eğer gibi nasıl neden niçin nedir hangi kendi kendisi ' +
    'biz siz onlar ben sen bunu şunu onu bunun onun bunlar şunlar bunların arasında üzerinde içinde içerisinde tarafından yapılan yapılır yapılması etmek eder eden edilen edilir olmuştur bulunur bulunan ' +
    'ilk son yıl yılı yılında yıllarında dönem dönemi döneminde sırasında kez bey han paşa nin nın nun nün ' +
    'the a an and or of to in on for with as by at from is are was were be been being this that these those it its into than then there their they he she we you not no but if so such can may will would should could also which who whom what when where how all any each more most other some only own same very').split(/\s+/));

  const low = s => s.toLocaleLowerCase('tr');
  const cap = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
  const words = s => (low(s).replace(/['’][a-zçğıöşü]+/g, '').match(/[a-zçğıöşüâîû0-9]+/g) || []);
  const stem = w => (/^\d/.test(w) ? w : w.slice(0, 6));
  const VERB = /((d|t)[ıiuü]r|[ıiuü]l[ıiuü]r|[ıiuüae]r|[mn][ıiuü]ş|[dt][ıiuü][ğk][ıiuü]|[dt][ıiuü][ğ][ıiuü]n[ıiuü]|ma[sk]ı?|me[sk]i?|acak|ecek|arak|erek|[ıiuü]yor|ken|mak|mek)$/;
  const verbal = w => w.length > 3 && VERB.test(w) && !/(l[ae]r)$/.test(w) || (/[^dt](an|en)$/.test(w) && w.length > 4 && !/(l[ae]r)/.test(w.slice(-3)));
  const isContent = w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w);

  function clean(text) {
    return text.replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/-\n(?=[a-zçğıöşü])/g, '').replace(/\n{3,}/g, '\n\n');
  }

  // ---------- kısaltmalar: özet okuyanın çözmesi gereken kısaltma bırakmasın ----------
  const ABBR = [[/(^|[\s(,;])vb\.?(?=[\s,;)]|$)/g, '$1ve benzeri'], [/(^|[\s(,;])vs\.?(?=[\s,;)]|$)/g, '$1vesaire'], [/(^|[\s(,;])vd\.(?=[\s,;)]|$)/g, '$1ve diğerleri'],
    [/(^|[\s(,;])[öÖ]rn(?:\.|:)\s*:?(?=\s|\S)/g, '$1örneğin '], [/(^|[\s(,;])[bB]kz\.\s*:?/g, '$1bakınız '], [/(^|\s)yy\.(?=\s|$)/g, '$1yüzyıl'], [/(^|\s)md\.(?=\s|$)/g, '$1madde'],
    [/(^|[\s(])M\.\s?Ö\.(?=\s|$|\))/g, '$1milattan önce'], [/(^|[\s(])M\.\s?S\.(?=\s|$|\))/g, '$1milattan sonra'], [/(^|\s)yy(?=['’\s,;])/g, '$1yüzyıl'],
    [/(^|\s)çev\.(?=\s)/g, '$1çeviren'], [/(^|[\s(])Alm\.(?=\s)/g, '$1Almanca'], [/(^|[\s(])İng\.(?=\s)/g, '$1İngilizce'], [/(^|[\s(])Lat\.(?=\s)/g, '$1Latince'], [/(^|[\s(])Yun\.(?=\s)/g, '$1Yunanca']];
  function expandCommon(t) {
    let x = t; for (const [re, to] of ABBR) x = x.replace(re, to);
    if (x === t) return t;
    x = x.replace(/ {2,}/g, ' ').replace(/ ([,;.)])/g, '$1');
    if (/^[a-zçğıöşü]/.test(x) && !/^[a-zçğıöşü]/.test(t)) x = cap(x);
    // "vb." cümle sonundaysa noktası da gitmişti
    if (/[.]$/.test(t) && !/[.!?…]$/.test(x)) x += '.';
    return x;
  }
  // anlamı bağlama göre değişmeyen büyük harfli kısaltmalar (belgede açılımı varsa her zaman belgedeki geçerli)
  const KNOWN = { DNA: 'deoksiribonükleik asit', RNA: 'ribonükleik asit', mRNA: 'mesajcı RNA', tRNA: 'taşıyıcı RNA', rRNA: 'ribozomal RNA', ATP: 'adenozin trifosfat', ADP: 'adenozin difosfat', EKG: 'elektrokardiyografi', EEG: 'elektroensefalografi', EMG: 'elektromiyografi',
    MSS: 'merkezi sinir sistemi', KOAH: 'kronik obstrüktif akciğer hastalığı', HIV: 'insan immün yetmezlik virüsü', AIDS: 'edinilmiş immün yetmezlik sendromu', MRG: 'manyetik rezonans görüntüleme', DSÖ: 'Dünya Sağlık Örgütü', WHO: 'Dünya Sağlık Örgütü', TBMM: 'Türkiye Büyük Millet Meclisi',
    KVKK: 'Kişisel Verilerin Korunması Kanunu', GSYH: 'gayrisafi yurt içi hasıla', GSYİH: 'gayrisafi yurt içi hasıla', TCMB: 'Türkiye Cumhuriyet Merkez Bankası', TÜİK: 'Türkiye İstatistik Kurumu', TDK: 'Türk Dil Kurumu', NATO: 'Kuzey Atlantik Antlaşması Örgütü', UNESCO: 'Birleşmiş Milletler Eğitim, Bilim ve Kültür Örgütü', UNICEF: 'Birleşmiş Milletler Çocuklara Yardım Fonu' };
  const ABR = /[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,6}/;
  // "Kan basıncı (KB)" ya da "KB (kan basıncı)" : baş harfleri tutan açılımları belgeden öğren
  function learnAbbr(text) {
    const M = new Map(); const ini = w => low(w).charAt(0);
    const fits = (ab, ws) => { const L = [...low(ab).replace(/\d/g, '')]; const W = ws.filter(w => !/^(ve|ile|veya|of|and|the|in)$/i.test(w)); return L.length >= 2 && W.length === L.length && W.every((w, i) => ini(w) === L[i]); };
    for (const m of text.matchAll(/([^\s()"“”,;:.]+(?:\s+[^\s()"“”,;:.]+){1,8})\s*\(([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,6})\)/g)) {
      const ws = m[1].split(/\s+/); for (let k = 2; k <= ws.length; k++) { const c = ws.slice(-k); if (!/^(ve|ile|veya)$/i.test(c[0]) && fits(m[2], c)) { if (!M.has(m[2])) M.set(m[2], c.slice(1).every(w => /^[a-zçğıöşü]/.test(w)) ? low(c[0]) + ' ' + c.slice(1).join(' ') : c.join(' ')); break; } }
    }
    for (const m of text.matchAll(/(?:^|[\s(])([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,6})\s*\(([^()]{5,90})\)/gm)) { const c = m[2].trim(); if (!M.has(m[1]) && fits(m[1], c.split(/\s+/))) M.set(m[1], c); }
    return M;
  }
  // her bölümde kısaltmanın ilk geçtiği yere açılımını ekle
  function abbrExpander(text) {
    const L = learnAbbr(text); const get = k => L.get(k) || (Object.prototype.hasOwnProperty.call(KNOWN, k) ? KNOWN[k] : null);
    return (t, seen) => {
      if (!/[a-zçğıöşü]/.test(t)) return t;
      return t.replace(/(^|[\s"“'‘/-])([mtr]RNA|[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,6})(['’][a-zçğıöşü]+)?(?=[\s.,;:!?)/-]|$)/g, (m, pre, ab, suf, off, all) => {
        const full = get(ab); if (!full || seen.has(ab)) return m; seen.add(ab);
        if (low(all).includes(low(full).slice(0, Math.max(6, full.length - 3))) || /^\s*\(/.test(all.slice(off + m.length)) || /-$/.test(pre) || /^-/.test(all.slice(off + m.length))) return m;
        return `${pre}${ab}${suf || ''} (${full})`;
      });
    };
  }

  const SEP = ' › ';
  const HMARK = /^(#{2,6}) /;
  // özete girmemesi gereken bölümler
  const DROP_SEC = /^(\d+[.)]?\s*)?(kaynak(ça|lar|lar dizini)?|yararlanılan kaynaklar|referanslar|references|bibliography|içindekiler|contents|table of contents|teşekkür|özgeçmiş)\s*:?$/i;
  const numDepth = t => { const m = t.match(/^(\d{1,2}(?:\.\d{1,2})*)[.)]?\s+\D/); return m ? m[1].split('.').length : 0; };
  const hClean = t => t.replace(/^(\d{1,2}(\.\d{1,2})*[.)]?|[-•])\s+(?=\D)(?!(bölüm|ünite|hafta|konu|kısım|ders|gün|yüzyıl|dönem|sınıf|evre|aşama|dünya|basamak)(\s|$|[:.-]))/i, '').replace(/\s*:$/, '').replace(/\s*\((devam[ıi]?|devam ediyor)\)$/i, '').replace(/ › /g, ' - ').trim();

  // Satırları paragrafa, paragrafları cümleye böl; başlık ve alt başlıkları izle.
  // Her cümle: heading ("Konu › Alt konu"), slide (konum işareti), lead (altındaki maddeleri tanıtan cümle), madde
  function segment(text) {
    const lines = clean(text).split('\n').map(l => l.trim());
    let out = []; let path = []; let buf = ''; let slide = 0; let fileNo = 0; let lead = null; let gid = 0; let drop = 0;
    const explicit = lines.some(l => HMARK.test(l));
    const isCaps = t => /[A-ZÇĞİÖŞÜ]{3}/.test(t) && !/[a-zçğıöşü]/.test(t);
    const anyCaps = !explicit && lines.some(l => l.split(/\s+/).length <= 8 && isCaps(l));
    const marks = new Map(); // konum işareti -> o anda geçerli başlık yolu
    let explLv = 1, fresh = false;
    const setHead = (lv, t, ex) => {
      if (drop && lv > drop) return; drop = 0; lead = null;
      if (DROP_SEC.test(t)) { drop = lv; return; }
      const c = hClean(t); if (!c) return;
      path = [...path.filter(h => h.lv < lv), { lv, t: c, file: fileNo }]; if (ex) explLv = lv; if (fresh) { marks.set(slide, path); fresh = false; }
    };
    const put = o => { fresh = false; if (drop) return null; const s = { heading: '', idx: out.length, slide, path, ...o }; out.push(s); return s; };
    const flush = (madde) => {
      if (!buf) return;
      // kısaltmalardaki noktayı koru ki cümle ortadan bölünmesin
      let t = buf.replace(/(^|[\s(“"])(vb|vs|vd|örn|bkz|Dr|Prof|Doç|Sn|yy|Alm|İng|Lat|age|çev|haz|Şek|Bkz|Örn|Hz|No|Fig|[A-ZÇĞİÖŞÜa-z])\.(?=\s)/g, '$1$2\u0002')
        .replace(/(^|[\s(])([IVX]{1,4}|\d{1,2})\.(?=\s)/g, '$1$2\u0002');
      const parts = t.replace(/([.!?…])\s+(?=["“(«]?[A-ZÇĞİÖŞÜ0-9])/g, '$1\u0001').split('\u0001');
      parts.forEach((p, i) => {
        p = expandCommon(p.replace(/\u0002/g, '.').trim());
        const n = p.split(/\s+/).length;
        if (madde && lead && i === 0) { put({ text: p, madde: true, g: lead.g, kisa: n < 4 }); return; }
        if (madde && n < 3 && parts.length === 1 && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(p)) { put({ text: p, madde: true, kisa: true, g: 0 }); return; }
        if (n === 2 && !madde && /[a-zçğıöşü]{3}\.$/.test(p) && !/\d/.test(p)) { put({ text: p, kisa: true }); return; }
        if ((n >= 3 || !madde && /:$/.test(p)) && /[a-zçğıöşü]/i.test(p)) { const s = put({ text: p }); if (s && madde && i === 0) s.madde = true; if (s && madde && i > 0) s.ek = true; if (s && !madde && i === parts.length - 1 && /:$/.test(p)) { s.g = ++gid; s.lead = true; lead = s; } }
      });
      buf = '';
    };
    const BULLET = /^([•*▪●○◦■□➢➤►✓✔·\uF000-\uF0FF]\s*|[-–]\s+)/;
    for (let li = 0; li < lines.length; li++) {
      let l = lines[li]; const nx = lines[li + 1] || '';
      { const sm = l.match(/^--- Slayt (\d+)/); if (sm) { flush(); lead = null; slide = fileNo * 10000 + +sm[1]; marks.set(slide, path); fresh = true; continue; } }
      // sayfa/görsel işareti: cümle yarıda kalmışsa bölme, sadece konumu güncelle
      { const pm2 = l.match(/^--- Sayfa (\d+)/); if (pm2) { if (!buf || /[.!?:]$/.test(buf)) flush(); slide = fileNo * 10000 + +pm2[1]; fresh = false; marks.set(slide, path); continue; } }
      if (/^=====/.test(l)) { flush(); fileNo++; path = []; slide = 0; lead = null; drop = 0; explLv = 1; continue; }
      if (!l) { flush(); continue; }
      if (/\.{4,}\s*\d+$/.test(l) || /(\s\.){4,}\s*\d+$/.test(l)) { flush(); continue; } // içindekiler satırı
      { const hm = l.match(HMARK); if (hm) { flush(); setHead(hm[1].length - 1, l.slice(hm[0].length).trim(), true); continue; } }
      // "• Terim :: anlam" sözlük satırı
      const pm = l.match(/^•\s*(.+?) :: (.+)$/);
      if (pm) { flush(); const term = expandCommon(pm[1].trim()), def = expandCommon(pm[2].trim()); put({ text: term + ': ' + def, pair: { term, def }, ...(lead ? { madde: true, g: lead.g } : {}) }); continue; }
      const wc = l.split(/\s+/).length;
      if (wc <= 8 && !/[.,;:]$/.test(l) && /^[A-ZÇĞİÖŞÜ0-9"“(]/.test(l) && (!buf || /[.!?:]$/.test(buf)) && !/[.!?;]\s/.test(l.replace(/^\d{1,2}(\.\d{1,2})*[.)]\s/, '')) && !/^[a-zçğıöşü]/.test(nx) && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(l) && !/^\d+$/.test(l)
        && !(buf && /:$/.test(buf))) {
        flush(); const d = numDepth(l); setHead(explicit ? explLv + 1 : d ? d + (anyCaps && !isCaps(l) ? 1 : 0) : isCaps(l) || !anyCaps ? 1 : 2, l); continue; }
      // madde işaretli satır kendi başına bir cümle olabilir
      if (BULLET.test(l)) { flush(); l = l.replace(BULLET, ''); if (!l) continue; buf = l; if (!/[.!?:]$/.test(buf)) buf += '.'; flush(true); continue; }
      const ol = l.match(/^(\d{1,2}|[a-zçğıöşü])[.)]\s+(.*)$/);
      if (ol && (lead || !buf)) { flush(); buf = ol[2]; if (!/[.!?:,;]$/.test(buf) && !/^[a-zçğıöşü(]/.test(nx)) buf += '.'; if (/[.!?:]$/.test(buf)) flush(true); else { while (/^[a-zçğıöşü(]/.test(lines[li + 1] || '')) buf += ' ' + lines[++li]; if (!/[.!?:]$/.test(buf)) buf = buf.replace(/[,;]$/, '') + '.'; flush(true); } continue; }
      if (!buf) lead = null;
      buf += (buf ? ' ' : '') + l;
    }
    flush();
    // belgenin tek olan en üst başlığı kitap/ders adıdır: her başlığın önüne yazma
    const files = new Set(out.map(s => Math.floor(s.slide / 10000)).concat([...marks.keys()].map(k => Math.floor(k / 10000))));
    const all = [...out.map(s => s.path), ...marks.values()];
    for (const f of new Set(all.flat().map(h => h.file))) {
      const tops = new Set(all.filter(p => p.length && p[0].file === f).map(p => p[0]));
      const deep = all.some(p => p.length > 1 && p[0].file === f);
      if (tops.size === 1 && deep) { const root = [...tops][0]; root.root = true; }
    }
    const name = p => { const q = p.length > 1 ? p.filter(h => !h.root) : p; return q.map(h => h.t).join(SEP); };
    out.forEach(s => { s.heading = name(s.path); s.kok = (s.path[0] && s.path[0].root && s.path[0].t) || ''; delete s.path; });
    // tekrarları at (maddeler farklı başlıklarda aynı olabilir)
    const seen = new Set();
    out = out.filter(s => { const k = (s.madde || s.pair || s.lead ? s.heading + '|' + (s.g || '') + '|' : '') + low(s.text); if (seen.has(k)) return false; seen.add(k); return true; });
    out.forEach((s, i) => { s.idx = i; });
    out.marks = new Map([...marks].map(([k, p]) => [k, name(p)]));
    return out;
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
      if (s.kisa) sc *= 0.2; if (s.lead) sc *= 0.6;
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
    const pick = cands.length ? cands : sd.shapes.filter(sh => { const t = sh.paras.join(' '); return sh.paras.length <= 3 && WC(t) <= 9 && !sh.paras.some(pairOf) && !/(^|\s)[=+]/.test(t) && !/[.!?]$/.test(t) && !JUNK(t); });
    if (!pick.length) return '';
    const best = [...pick].sort((a, b) => (b.sz - a.sz) || (a.y - b.y))[0];
    if (!cands.length && pick.length > 1 && best.sz === 0) { const top = [...pick].sort((a, b) => a.y - b.y)[0]; return tidy(top.paras.join(' ')); }
    return tidy(best.paras.join(' '));
  }
  function slidesToText(slides) {
    const out = []; let lastTitle = null;
    const J = ',\u2009'; // liste birleştirici: ekranda virgül gibi görünür, gösterirken maddelere geri ayrılır
    const DROP_SLIDE = /^(teşekkür|tesekkur|dinlediğiniz|kaynak|kaynakça|kaynaklar|referanslar|references|bibliography|sorular|soru[\s-]*cevap|q\s*&\s*a|thank)/i;
    slides.forEach((sd, si) => {
      let title = slideTitle(sd).replace(/\s*\((devam[ıi]?|\d+(\/\d+)?)\)$/i, '').replace(/ › /g, ' - ');
      sd.heading = null;
      if (DROP_SLIDE.test(title)) return;
      if (META.test(title)) title = '';
      const isMeta = !title && sd.shapes.some(sh => sh.paras.some(p => META.test(p)));
      sd.heading = isMeta ? null : (title || lastTitle || '');
      const lines = []; let inSub = false; const back = () => { if (inSub && (title || lastTitle)) lines.push('## ' + (title || lastTitle)); inSub = false; }; const metaSlide = sd.shapes.some(sh => sh.paras.some(p => META.test(p)));
      for (const sh of sd.shapes) {
        const own = tidy(sh.paras.join(' '));
        if (own === title) continue;
        let ps = joinWrapped(sh.paras).filter(p => !JUNK(p) && !META.test(p));
        // ilk slaytlarda ve künye slaytlarında isim satırlarını at
        if (metaSlide || si === 0) ps = ps.filter(p => !NAMEISH(p) && WC(p) >= 4);
        if (!ps.length) continue;
        back();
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
          if (label !== title && title) { lines.push('### ' + label.slice(title.length + 2)); inSub = true; label = label.slice(title.length + 2); }
          lines.push('• ' + (label ? label + ' :: ' : '') + items.join(J));
        } else {
          ps.forEach((p, i) => { const pr = pairs[i]; const sub = /:$/.test(p) && WC(p) <= 7 && i < ps.length - 1 && (title || lastTitle); if (sub) { lines.push('### ' + p.replace(/^\d+[.)]\s*/, '').replace(/\s*:$/, '')); inSub = true; return; } if (pr && WC(pr.def) <= 8) lines.push('• ' + pr.term + ' :: ' + pr.def.replace(/[.]$/, '')); else lines.push('• ' + (/[.!?:]$/.test(p) ? p : p + '.')); });
        }
      }
      if (sd.notes) { back(); lines.push(sd.notes); }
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
      if (r.includes('\t') && !/^(--- |#{2,6} |=====)/.test(r.trim())) {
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
      const plain = x => x && !/^(--- |#{2,6} |=====|• .* :: )/.test(x);
      if (prev !== undefined && !inS[M.length - 1] && /^[•▪●○◦■□➢➤►✓✔·\uF000-\uF0FF]$/.test(prev) && l) { M[M.length - 1] = '• ' + l; continue; }
      if (!inS[M.length - 1] && plain(prev) && plain(l) && !/[.!?:]$/.test(prev) && /^[a-zçğıöşü(]/.test(l) && !BUL.test(l)) M[M.length - 1] = prev + ' ' + l;
      else M.push(l);
    }
    // künye satırları (hazırlayan, öğretim üyesi, teşekkür...) özete girmesin
    for (let i = 0; i < M.length; i++) if (M[i] && !inS[i] && !/^(--- |=====)/.test(M[i]) && META.test(M[i]) && WC(M[i]) <= 14 && !DROP_SEC.test(M[i].replace(HMARK, ''))) M[i] = '';
    // 3) terim-anlam satırları: art arda en az iki tane ya da madde işaretli olanlar
    const cand = M.map((l, i) => {
      if (!l || inS[i] || /^(--- |#{2,6} |=====)/.test(l) || / :: /.test(l)) return null;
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

  // Belgenin her bölümünü kapsayan, sırayı koruyan seçim (tight: video için kısa liste)
  function selectCovering(list, tight) {
    const secs = []; let cur = null;
    list.forEach(s => { if (!cur || cur.heading !== s.heading) { cur = { heading: s.heading, items: [] }; secs.push(cur); } cur.items.push(s); });
    const n = list.length;
    if (n <= (tight ? 30 : 90)) return [...list];
    const target = tight ? Math.min(40, Math.round(n * 0.75)) : Math.min(260, Math.max(90, Math.round(n * 0.65)));
    const chosen = [];
    for (const sec of secs) {
      const quota = Math.min(sec.items.length, Math.max(tight ? 1 : Math.min(4, sec.items.length), Math.round(sec.items.length / n * target)));
      pickSoft(sec.items, quota).forEach(s => chosen.push(s));
    }
    return chosen.sort((a, b) => a.idx - b.idx);
  }

  // ---------- sınavda çıkabilecek konular (tahmin): sınav sorusuna dönüşen içerik türlerini ara ----------
  function examTopics(sents) {
    const S = new Map();
    for (const s of sents) { if (!s.heading) continue; if (!S.has(s.heading)) S.set(s.heading, []); S.get(s.heading).push(s); }
    const res = [];
    for (const [h, L] of S) {
      const t = L.map(s => low(s.pair && s.pair.term === h.split(SEP).pop() ? s.pair.def : s.text)).join('\n'), hl = low(h.split(SEP).pop()); let p = 0; const why = [];
      const add = (v, w) => { p += v; why.push(w); };
      if (/(sınavda|sınavlarda|sınav sorusu|unutulmamalı|unutmay|mutlaka|dikkat edil|çok önemli|en önemli|önemlidir|kritik)/.test(t)) add(3, 'metinde özellikle vurgulanıyor');
      const defs = L.filter(s => !s.pair && /(denir|denilir|denmektedir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|is called)/.test(low(s.text))).length;
      if (defs) add(Math.min(3, 1 + defs), 'tanım var');
      const pr = L.filter(s => s.pair).length; if (pr >= 3) add(2, 'terim listesi var');
      if (L.filter(s => s.madde).length >= 3 || /(ayrılır|sınıflandırıl|çeşitleri|türleri|grupta|gruba|evrede|aşamada|basamak)/.test(t) || L.some(s => s.pair && s.pair.def.includes('\u2009'))) add(2, 'sınıflandırma veya maddeler var');
      if (/(fark|karşılaştır|çeşit|tür|sınıf|evre|aşama|belirti|bulgu|neden|sebep|sonuç|özellik|görev|işlev|tedavi|tanı|ilke|formül)/.test(hl)) add(2, 'sık sorulan bir başlık türü');
      if (/(^|\s)en (sık|büyük|küçük|uzun|kısa|geniş|yaygın|fazla|az|çok|yüksek|düşük|kalın|ince|hızlı|yavaş|güçlü)(\s|$)|hariç|dışında|yalnızca|(^|\s)sadece\s|(^|\s)ilk (kez|defa|olarak)/.test(t)) add(2, 'ayırt edici bilgi var');
      if (/\d/.test(t.replace(/^\d+[.)]/gm, ''))) add(1, 'sayı veya tarih var');
      res.push({ h, p, why });
    }
    const max = Math.max(0, ...res.map(x => x.p));
    if (max < 3) return new Map();
    const k = Math.max(1, Math.ceil(res.length * 0.4));
    const top = res.filter(x => x.p >= 3).sort((a, b) => b.p - a.p).slice(0, k);
    return new Map(top.map(x => [x.h, x.why.slice(0, 3)]));
  }
  // önceki cümleye bağlı cümle tek başına anlaşılmaz: öncekiyle aynı maddede kalsın
  const LINKED = /^(Bu|Bunlar|Bunun|Bunu|Buna|Bunların|Bunlardan|Bunlara|Böylece|Böylelikle|Ancak|Fakat|Ama|Ayrıca|Örneğin|Dolayısıyla|Çünkü|Yani|Oysa|Aksi|Bundan|O|Onlar|This|These|It|They|However|Therefore)[\s,]/;

  function summarize(text) {
    const FT = flatToText(text); const A = analyze(FT); const EX = abbrExpander(FT);
    const h0 = (FT.match(/^#{2,6} (.{2,120})$/m) || [])[1];
    if (A.sents.length < 2) throw new Error('Dosyada özetlenecek kadar metin bulunamadı');
    const isShortPair = s => s.pair && !s.g && s.pair.def.length <= 70;
    // neredeyse aynı cümleleri bir kez al
    const kept = [];
    const prose = A.sents.filter(s => !isShortPair(s)).filter(s => { if (s.madde || s.lead) return true; if (s.stems.size >= 3 && kept.some(k => jacc(k, s.stems) >= 0.8)) return false; kept.push(s.stems); return true; });
    // kısa terim-anlam çiftleri: bölüm bölüm, hiçbirini atlamadan listele
    const groups = []; let g = null;
    A.sents.filter(isShortPair).forEach(s => {
      const same = g && g.heading === s.heading && g.items.find(x => low(x.term) === low(s.pair.term));
      if (same) { if (!low(same.def).includes(low(s.pair.def))) same.def += '; ' + s.pair.def; return; }
      if (!g || g.heading !== s.heading || g.items.length >= 8) { if (groups.length >= 60) return; g = { heading: s.heading, idx: s.idx, slide: s.slide, items: [] }; groups.push(g); } g.items.push({ ...s.pair }); });
    const tight = new Set(selectCovering(prose.filter(s => !s.kisa), true));
    const sel = new Set(selectCovering(prose));
    // seçilen maddenin tanıtım cümlesi ve diğer maddeleri, "Bu ..." cümlesinin öncesi de gelsin
    for (const s of prose) if (s.g && sel.has(s)) prose.forEach(o => { if (o.g === s.g) sel.add(o); });
    for (let i = prose.length - 1; i > 0; i--) if (sel.has(prose[i]) && LINKED.test(prose[i].text) && prose[i - 1].heading === prose[i].heading && prose[i].idx === prose[i - 1].idx + 1) sel.add(prose[i - 1]);
    const pts = []; let last = null;
    for (const s of prose) {
      if (!sel.has(s)) continue;
      const oz = tight.has(s);
      const same = last && last.baslik === (s.heading || '') && last.s.idx === s.idx - 1;
      if (last && s.madde && s.g && last.g === s.g) { last.maddeler.push(s.text); last.s = s; last.oz = last.oz || oz; continue; }
      if (last && s.kisa && !s.g && last.kisa && last.baslik === (s.heading || '')) { last.maddeler.push(s.text); last.s = s; continue; }
      if (same && !s.madde && !s.lead && !last.kisa && !last.g && (s.ek || LINKED.test(s.text)) && last.cumleler.join(' ').length < 420) { last.cumleler.push(s.text); last.s = s; last.oz = last.oz || oz; continue; }
      if (s.pair) { last = null; pts.push({ idx: s.idx, slayt: s.slide || 0, baslik: s.heading || '', oz, liste: [{ ...s.pair }] }); continue; }
      last = { idx: s.idx, slayt: s.slide || 0, baslik: s.heading || '', cumleler: s.kisa && !s.g ? [] : [s.text], maddeler: s.kisa && !s.g ? [s.text] : [], g: s.lead ? s.g : 0, kisa: !!(s.kisa && !s.g), oz: oz || !!s.kisa, s };
      pts.push(last);
    }
    const all = [...pts.map(({ s, g: g0, kisa, ...x }) => x),
      ...groups.map(x => ({ idx: x.idx, slayt: x.slide || 0, baslik: x.heading || '', oz: true, liste: x.items }))].sort((a, b) => a.idx - b.idx);
    const exam = examTopics(A.sents);
    const seenAb = new Map(); const nodot = t => t.replace(/([^.])\.$/, '$1');
    const top = all.map(({ cumleler, maddeler, ...x }) => {
      if (!seenAb.has(x.baslik)) seenAb.set(x.baslik, new Set()); const sn = seenAb.get(x.baslik);
      x.sinav = exam.get(x.baslik) || null;
      if (x.liste) { x.liste = x.liste.map(p => ({ term: p.term, def: EX(p.def, sn) })); x.aciklama = x.liste.map(p => p.term + ': ' + p.def).join(' · '); return x; }
      x.metin = EX(cumleler.join(' '), sn); if (maddeler.length) x.maddeler = maddeler.map(m => EX(m.length < 60 ? nodot(m) : m, sn));
      x.aciklama = x.maddeler ? (x.metin ? x.metin + ' ' : '') + x.maddeler.map(nodot).join(x.maddeler.some(m => m.includes(',')) ? '; ' : ', ') + '.' : x.metin;
      return x;
    });
    // sınavlık bölümlerin cümleleri quizde öne çıksın
    A.sents.forEach(s => { if (exam.has(s.heading)) s.score *= 1.2; });
    const heads = []; for (const s of A.sents) { const h = (s.heading || '').split(SEP)[0]; if (h && !heads.includes(h)) heads.push(h); }
    const whole = prose.filter(s => !s.kisa && !s.lead && !s.madde && !s.pair && !LINKED.test(s.text)); const lsrc = whole.length >= 2 ? whole : prose.length >= 2 ? prose.filter(s => !s.kisa) : A.sents;
    const lead0 = pickTop(lsrc, Math.min(2, lsrc.length)).sort((a, b) => a.idx - b.idx).map(s => /[.!?…]$/.test(s.text) ? s.text : s.text.replace(/:$/, '') + '.').join(' ');
    const overview = heads.length >= 4 ? 'Bu dosyada şu konular var. ' + heads.slice(0, 14).join(', ') + (heads.length > 14 ? ' ve diğerleri' : '') + '. ' + lead0 : pickTop(lsrc, Math.min(3, lsrc.length)).sort((a, b) => a.idx - b.idx).map(s => s.text).join(' ');
    const pairs = []; const seenT = new Set();
    for (const s of A.sents) if (s.pair) { const k = low(s.pair.term); const ex = pairs.find(x => low(x.terim) === k);
      if (!ex) pairs.push({ terim: s.pair.term, tanim: s.pair.def, bolum: s.heading || '' }); else if (!low(ex.tanim).includes(low(s.pair.def))) ex.tanim += '; ' + s.pair.def; }
    const termList = pairs.length >= 4 ? pairs.slice(0, 120) : conceptList();
    function conceptList() {
      // kavram kartı ancak metinde o kavramla başlayan açıklayıcı bir cümle varsa yapılır
      const DEF = /(denir|tanımlanır|adı verilir|olarak bilinir|anlamına gelir|demektir|ifade eder|is defined|refers to|means|d[ıiuü]r\.$|t[ıiuü]r\.$|[ıiuüae]r\.$)/i;
      const out = [], used = new Set();
      const label = x => { const m = x.match(/^([^,.;:]{3,40}?) \(([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,6})\)/) || x.match(/^([^,.;:]{3,40}?),\s/); if (m && WC(m[1]) <= 4) return m[2] ? `${m[1]} (${m[2]})` : m[1]; return x.split(/\s+/)[0].replace(/[,;:]$/, ''); };
      for (const t of A.terms.slice(0, 40)) {
        if (out.length >= 14) break;
        const ss = A.sents.filter(s => !s.kisa && !s.lead && !s.pair && !LINKED.test(s.text) && s.stems.has(t.st) && low(s.text).startsWith(t.st) && DEF.test(s.text) && !used.has(s.text)).sort((a, b) => b.score - a.score);
        const s = ss.find(x => low(label(x.text)) !== '' && !out.some(o => low(o.terim) === low(label(x.text)))); if (!s) continue;
        used.add(s.text); out.push({ terim: cap(label(s.text)), tanim: EX(s.text, new Set()) });
      }
      for (const s of A.sents) if (s.pair && out.length < 14 && !out.some(o => low(o.terim) === low(s.pair.term))) out.push({ terim: s.pair.term, tanim: s.pair.def.replace(/\u2009/g, ' ') });
      return out;
    }
    const kok = (A.sents.find(s => s.kok) || {}).kok;
    const firstH = A.sents.find(s => s.heading);
    const s1 = (FT.match(/^--- Slayt 1 ---\n## (.{2,120})$/m) || [])[1];
    const title = s1 ? [s1.trim()] : h0 && !/^--- Slayt /m.test(FT) ? [hClean(h0.trim())] : kok ? [kok] : firstH ? [firstH.heading.split(SEP)[0]] : null;
    return {
      baslik: title ? title[0] : (A.terms[0] ? cap(A.terms[0].word) + ' özeti' : 'Özet'),
      genel_bakis: EX(overview.replace(/\u2009/g, ' '), new Set()),
      onemli_noktalar: top.map(({ idx, ...x }) => x),
      sinav_konulari: [...exam.entries()].map(([baslik, neden]) => ({ baslik, neden })),
      konum_baslik: A.sents.marks,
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
    const ranked = [...A.sents].filter(s => s.text.length < 320 && !s.pair && !s.kisa && !s.lead).sort((a, b) => b.score - a.score);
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

  root.Engine = { summarize, build, segment, slidesToText, slideTitle, flatToText, hClean, SEP };
})(typeof window !== 'undefined' ? window : globalThis);
