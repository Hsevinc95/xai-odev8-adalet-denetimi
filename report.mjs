function makePDF(result, url="") {
const W=595,H=842, base=[.08,.15,.22], ink=[.07,.19,.29], teal=[.02,.42,.41], grey=[.33,.39,.43], amber=[.68,.31,.09];
const objs=[],add=v=>(objs.push(v),objs.length);
const map={'ı':128,'İ':129,'Ğ':130,'ğ':131,'Ş':132,'ş':133,'–':150,'—':151,'“':147,'”':148,'’':146,'•':149,'≤':134,'≥':135};
const enc=s=>[...s.replaceAll('−','-').replaceAll('α','alfa')].map(c=>map[c]??(c.charCodeAt(0)<256?c.charCodeAt(0):63));
const hex=s=>'<'+enc(s).map(i=>i.toString(16).padStart(2,'0')).join('')+'>';
const root=add(''),pages=add('');
const dif=add('<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 /dotlessi /Idotaccent /Gbreve /gbreve /Scedilla /scedilla /lessequal /greaterequal] >>');
const unicode=Array.from({length:256},(_,k)=>{const c=Object.entries(map).find(e=>e[1]===k);return (c?c[0].charCodeAt(0):k).toString(16).padStart(4,'0')});
const stream=s=>'<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream';
const cm=add(stream('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /TR def /CMapType 2 def 1 begincodespacerange <00> <ff> endcodespacerange\n'+[0,64,128,192].map(low=>'64 beginbfchar\n'+unicode.slice(low,low+64).map((u,i)=>'<'+(low+i).toString(16).padStart(2,'0')+'> <'+u+'>').join('\n')+'\nendbfchar').join('\n')+'\nendcmap CMapName currentdict /CMap defineresource pop end end'));
const fonts=['Helvetica','Helvetica-Bold'].map(n=>add('<< /Type /Font /Subtype /Type1 /BaseFont /'+n+' /Encoding '+dif+' 0 R /ToUnicode '+cm+' 0 R >>'));
const ids=[];let cmd=[],links=[],y=0;
const round=n=>Math.round(n*100)/100, rgb=v=>v.join(' '), fix=(n,d=2)=>n.toFixed(d).replace('.',',');
function widths(s,bold=false) {
  const normalized=s.replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  let w=0;for(const c of normalized){
    if(" il.,:;'!|".includes(c))w+=c===' '?278:245;
    else if('tfr()[]'.includes(c))w+=340;
    else if('mwMW@%'.includes(c))w+=c==='m'?833:900;
    else if('ABCDEFGHKNOPQRSTUVXYZ'.includes(c))w+=700;
    else if(c==='I'||c==='J'||c==='j'||c==='l')w+=300;
    else w+=555;
  }
  return w/1000*(bold?1.04:1);
}
function txt(x,h,s,size=10,color=base,b=false){
  cmd.push('BT /F'+(b?2:1)+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+round(x)+' '+round(H-h)+' Tm '+hex(s)+' Tj ET');
}
function line(x1,y1,x2,y2,c=grey,width=.6,dashed=false){
 cmd.push('q '+rgb(c)+' RG '+width+' w '+(dashed?'[3 3] 0 d ':'')+round(x1)+' '+round(H-y1)+' m '+round(x2)+' '+round(H-y2)+' l S Q');
}
function rect(x,h,w,hh,c){cmd.push(rgb(c)+' rg '+[x,H-h-hh,w,hh].map(round).join(' ')+' re f');}
function para(s,size=10.7){const max=491;let buf='';for(const w of s.split(/\s+/)){let n=buf?buf+' '+w:w;if(buf&&widths(n)*size>max){txt(48,y,buf,size);y+=size*1.46;buf=w;}else buf=n;}if(buf){txt(48,y,buf,size);y+=size*1.46;}y+=5;}
function section(s){y+=7;txt(48,y,s,14,teal,true);y+=22;}
function begin(num,title){cmd=[];links=[];txt(48,38,'AÇIKLANABİLİR YAPAY ZEKÂ',9,teal,true);txt(489,38,'ÖDEV 9',9,teal,true);line(48,48,547,48,[.73,.81,.82]);txt(48,88,title,Math.min(22,497/widths(title,true)),ink,true);y=116;txt(48,809,'Harun Sevinç   /   Cleveland kalp hastalığı projesi',8,grey);txt(515,809,num+' / 5',8,grey);}
function end(){if(y>797)throw Error('Page overflow '+ids.length+' at '+y);const st=add(stream(cmd.join('\n')));const ann=links.map(([s,x,h,w])=>add('<< /Type /Annot /Subtype /Link /Rect ['+[x,H-h-2,x+w,H-h+10].join(' ')+'] /Border [0 0 0] /A << /S /URI /URI ('+s+') >> >>'));ids.push(add('<< /Type /Page /Parent '+pages+' 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+fonts[0]+' 0 R /F2 '+fonts[1]+' 0 R >> >> /Contents '+st+' 0 R /Annots ['+ann.map(v=>v+' 0 R').join(' ')+'] >>'));}
function table(head,rows,width){const pos=width.map((_,i)=>48+width.slice(0,i).reduce((a,b)=>a+b,0));rect(48,y-12,499,19,[.88,.93,.93]);head.forEach((s,i)=>txt(pos[i]+4,y+1,s,8.8,ink,true));y+=19;const height=ids.length===2?15.5:18;for(let j=0;j<rows.length;j++){if(j%2===1)rect(48,y-12,499,height,[.96,.97,.974]);rows[j].forEach((s,i)=>txt(pos[i]+4,y+1,String(s),9.3));y+=height;}line(48,y-10,547,y-10,[.72,.79,.80]);y+=6;}
function link(name,url){txt(48,y,name,9,teal);links.push([url,48,y,Math.min(495,widths(name)*9)]);y+=14;}
const conf=v=>[fix(v.coverage.avg*100),fix(v.coverage.lo*100,1)+'–'+fix(v.coverage.hi*100,1),fix(v.size.avg,3),fix(v.empty.avg*100)];
const columns=['Kapsama %','P5–P95 %','Boyut','Boş %'];
begin(1,'Cleveland modelinde belirsizlik ve konformal tahmin');
para('150 rastgele bölmede ortak eşikli LAC, test etiketlerinin ortalama %91,15’ini kapsadı. Hastalık etiketi pozitif olan kayıtlarda bu oran %86,73’e indi.');
section('Veri ve deney düzeni');
para('UCI Cleveland verisi 303 kayıt içerir. Hedef, anjiyografik hastalık düzeyinin ikili kodudur (num > 0). 164 kayıtta etiket 0, 139 kayıtta 1’dir. Önceki ödevin 13 özniteliğini ve gradyan artırmalı ağaç hiperparametrelerini korudum, modelleri JavaScript uygulamasıyla yeniden eğittim. Eksik dört ca ve iki thal değeri eğitim medyanıyla tamamlandı.');
para('Her tekrarda 128 kaydı model eğitimine, 30’unu sıcaklık ayarına, 45’ini konformal eşiğe, 100’ünü teste ayırdım. Bu dört küme kesişmez. Tekrarlar arasında hastalar yeniden yer alır. P5–P95 aralıkları bölme sonuçlarının ampirik yüzdelikleridir.');
section('Olasılık kalibrasyonu');
para('Ham logit z için p = 1 / (1 + exp(−z/T)). Sıcaklığı 30 kayıtta ikili negatif log-olabilirliği (NLL) en aza indirerek seçtim (0,1 ≤ T ≤ 10). ECE, eşit genişlikte beş dilimde ortalama pozitif sınıf olasılığı ile gözlenen pozitif oranının mutlak farklarının ağırlıklı ortalamasıdır.');
table(['İşlem','ECE','P5–P95','NLL','P5–P95'],[['Ham puan','0,118','0,072–0,164','0,444','0,401–0,491'],['Sıcaklık ayarlı','0,089','0,043–0,157','0,433','0,344–0,582']],[145,58,106,57,120]);
const left=92,top=y+2,gw=241,gh=131;const point=(p,q)=>[left+p*gw,top+gh-q*gh];
for(let i=0;i<=5;i++){let v=i/5;line(...point(v,0),...point(v,1),[.84,.87,.88]);line(...point(0,v),...point(1,v),[.84,.87,.88]);txt(point(v,0)[0]-5,top+gh+12,fix(v,1),7,grey);txt(left-22,point(0,v)[1]+2,fix(v,1),7,grey);}
line(...point(0,0),...point(1,1),grey,.7,true);
result.bins.forEach((bins,phase)=>{let prev=null;for(const b of bins){const xy=point(b.p/b.n,b.y/b.n);if(prev)line(...prev,...xy,phase?teal:amber,1.5,!!phase);rect(xy[0]-2,xy[1]-2,4,4,phase?teal:amber);prev=xy;}});
txt(352,top+18,'Güvenilirlik diyagramı',11,ink,true);txt(352,top+41,'Dikey: Gözlenen pozitif oranı',8.5,grey);txt(352,top+56,'Yatay: Ortalama tahmin olasılığı',8.5,grey);
txt(352,top+80,'Düz çizgi: Ham puan',9,amber);txt(352,top+97,'Kesikli renkli çizgi: Ayarlı',9,teal);txt(352,top+114,'Gri köşegen: İdeal kalibrasyon',8.5,grey);
y=top+gh+31;para('Şekil 1. Diyagram test tahminlerini 150 tekrardan birleştirir. Tabloda önce her bölmenin ECE’si hesaplandı. Ortalama sıcaklık 0,576 oldu. Ayardan sonra 34 bölmede test NLL’si, 29 bölmede ECE yükseldi.',9.5);end();
begin(2,'Tahmin kümeleri nasıl oluşturuldu?');
para('Hedef marjinal kapsama %90. Her hasta için aday etiketler 0 ve 1’dir. Her iki yöntem de aynı sıcaklık ayarlı sınıf olasılıklarını kullanır.');
section('Etiket puanları');para('LAC. Aday etiketin puanı bir eksi o etikete atanan olasılıktır. Her iki puan da eşiği aşarsa küme boş kalır.');
para('Rastgeleleştirilmiş APS. Etiketleri azalan olasılığa göre sıraladım. Bir adayın önündeki etiketlerin olasılık toplamına kendi olasılığının U katını ekledim. Her kayıt için bağımsız ve (0,1) üzerinde düzgün bir U çekip iki aday için aynı değeri kullandım. Eşit olasılıkta etiket 0 önce gelir.');
section('Sonlu örneklem eşiği');para('Kalibrasyon kayıtlarında gözlenen etiketin puanlarını küçükten büyüğe sıraladım. Eşik q, k = tavan((n + 1)(1 − α)) sırasındaki gözlenen puandır. Test kümesine, puanı q’dan küçük veya q’ya eşit olan her aday etiketi aldım. n = 45 için k = 42, n = 20 için k = 19. k > n ise eşik sonsuzdur ve her iki etiket döner.');
section('Marjinal test sonuçları');
table(['Eşik','Yöntem',...columns],['pooled','sex','class'].flatMap(k=>['LAC','APS'].map(m=>[k==='pooled'?'Ortak':k==='sex'?'Cinsiyete göre':'Sınıfa göre',m,...conf(result.coverage[m+'/'+k+'/all'])])),[110,65,87,91,72,74]);
para('Kapsama, kümenin gerçek etiketi içerdiği hasta oranıdır. Boyut döndürülen ortalama etiket sayısını, boş sütunu hiç etiket döndürülmeyen hasta yüzdesini gösterir. Bölmeler eşit ağırlıklıdır.');
para('Ortak eşikli LAC ortalamada daha kısa ve daha az boş küme verdi. Her iki yöntemde de bölmelerin alt yüzdeliği %90’ın altında kaldı. Değiştirilebilir kalibrasyon ve gelecek kayıtlar altında alt sınır yeni bir kaydın marjinal kapsama olasılığı içindir. Her bir hasta, sınıf veya sonlu test kümesi için ayrı güvence sağlamaz.');end();
begin(3,'Koşullu kapsama');
para('Ödev 8’deki kayıtlı cinsiyet gruplarını ve iki gerçek etiket sınıfını inceledim. Verideki ikili cinsiyet kodunda 97 kadın ve 206 erkek kaydı bulunuyor. Tablolar aynı 150 test kümesine dayanıyor.');
for(const k of ['pooled','sex']){
section(k==='pooled'?'Bütün hastalar için ortak eşik':'Kayıtlı cinsiyete göre ayrı eşikler');
if(k==='sex')para('Her grupta 45 kalibrasyon kaydından o gruba ait olanları seçtim. Grubun kendi kayıt sayısıyla sıra ve eşiği belirleyip testte kayıtlı cinsiyete karşılık gelen eşiği kullandım.',10);
table(['Yöntem','Test alt kümesi',...columns],['LAC','APS'].flatMap(m=>[['F','Kadın'],['M','Erkek'],['negative','Etiket 0'],['positive','Etiket 1']].map(([g,l])=>[m,l,...conf(result.coverage[m+'/'+k+'/'+g])])),[65,110,85,95,70,74]);
}
para('Ortak eşikte en düşük kapsama pozitif hastalardaydı. Erkeklerde iki yöntemin ortalaması da %90’ın altındaydı. Cinsiyete göre ayrı eşik erkeklerde kapsamayı LAC ile %91,36’ya, APS ile %91,13’e yükseltti. Ortalama küme boyutu büyüdü. Kadınlarda LAC boş küme oranı %0,12’den %2,25’e çıktı. Pozitif sınıf iki yöntemde de hedefin altında kaldı.',10);
section('Pozitif sınıftaki açığa yönelik eşikler');
para('Kalibrasyon etiketine göre iki eşik hesapladım. Testte her aday kendi eşiğiyle karşılaştırıldı. Gerçek test etiketi yalnız değerlendirmede kullanıldı.',9.8);
table(['Yöntem','Test alt kümesi',...columns],['LAC','APS'].flatMap(m=>[['negative','Etiket 0'],['positive','Etiket 1']].map(([k,l])=>[m,l,...conf(result.coverage[m+'/class/'+k])])),[65,110,85,95,70,74]);end();
begin(4,'Yaş dağılımı kaydığında');para('Aynı hastane verisinden daha yaşlı bir hedef örneklem oluşturdum. Hedefe kabul yalnız yaşa bağlı olduğundan tasarım gereği P(Y|X) korunur. Bu kovaryat kayması deneyi, başka bir hastanede dış doğrulama sağlamaz.');
section('Örnekleme ve yeniden kalibrasyon');para('Her tekrardaki 100 test kaydının ilk 25’i kaynak testi oldu. Kalan 75 kayıttan 55 yaş ve üzerini 1, daha gençleri 0,15 olasılıkla kabul ettim. Karışık sıradaki kabul edilmiş kayıtların ilk 20’sini hedef kalibrasyonuna, kalanını hedef testine ayırdım. Hedef testinde ortalama 25,5 kayıt kaldı (P5–P95 19–31). 55 yaş ve üzerinin payı kaynak testinde %52,9’dan hedef testinde %87,8’e çıktı.');
para('Model ve sıcaklık sabitken önce 45 kaynak etiketiyle hesaplanan eşiği taşıdım. Ardından 20 hedef etiketiyle yeni eşik seçtim. Örneklem büyüklüğünün etkisini görmek için 20 kaynak etiketli bir kontrol de ekledim. Üç hedef değerlendirmesinde aynı test hastaları kullanıldı.');
table(['Yöntem','Eşik / test',...columns],['LAC','APS'].flatMap(m=>[['source','Kaynak 45 / kaynak'],['target','Kaynak 45 / hedef'],['target_source20','Kaynak 20 / hedef'],['target_recal20','Hedef 20 / hedef']].map(([k,l])=>[m,l,...conf(result.shift[m+'/'+k])])),[55,135,83,88,68,70]);
para('Kaynak eşiği taşındığında ortalama kapsama LAC için %91,28’den %89,57’ye, APS için %90,53’ten %89,36’ya düştü. Yirmi hedef etiketiyle aynı hedef testinde sırasıyla %90,68 ve %90,70 kapsama elde edildi. İki yöntemin ortalama küme boyutu da arttı.');
para('Hedef kalibrasyonu, eşit büyüklükteki kaynak kalibrasyonuna göre ortalama kapsamayı LAC’ta 1,63, APS’de 1,30 yüzde puan artırdı. Yeniden kalibre edilen APS’nin P5 kapsaması yaklaşık %74’tü. Hedef testi küçük olduğu için tek bir hasta bile oranı birkaç yüzde puan değiştirebilir.');end();
begin(5,'Açıklamanın belirsizliği');para('İlk bölmenin 128 eğitim kaydından yerine koyarak 24 önyükleme örneği çektim. Modelleri yeniden eğitip aynı 100 test hastasını açıkladım. Ağaç yollarındaki eğitim sıklıklarına dayalı SHAP katkılarını pozitif sınıfın ham log-odds ölçeğinde hesapladım. Her sığ ağaçta en çok üç farklı özniteliğin tüm alt kümeleri sayıldı. Temel değer ve katkıların toplamı model puanını en fazla 2,7 × 10^-15 farkla yeniden verdi.');
const feats=[...result.exp.table].sort((a,b)=>b.global.avg-a.global.avg).slice(0,5);
table(['Öznitelik','Ort. |SHAP|','İlk üç %','Kişi ort. SHAP','Kişi P5–P95'],feats.map(t=>[t.name,fix(t.global.avg,3),fix(t.top*100,1),fix(t.example.avg,3),fix(t.example.lo,3)+' / '+fix(t.example.hi,3)]),[96,87,80,106,130]);
para('Beş öznitelik 100 hastadaki ortalama mutlak katkıya göre seçildi. İlk üç sıklığı 24 model üzerinden hesaplandı. Örnek kişi ilk bölmenin ilk test hastasıdır (veri satırı 291).',9.7);
para('İlk üç özniteliğin Jaccard benzerliği 276 model çiftinde küresel olarak 0,532 idi. Her hastanın model çiftleri ortalamasını özetleyince ortalama 0,507, P5–P95 aralığı 0,359–0,631 oldu. Örnek hastada benzerlik 0,433’tü. thal bu hastada 24 kez ilk üçe girdi. Küreselde ikinci sıradaki thalach için kişisel katkı aralığı sıfırın iki tarafına uzandı. SHAP katkıları tedavi etkisini ölçmez.');
section('Sonuç');para('Ekranda sınıfa göre eşikli LAC kümesini “hastalık bulgusu yok”, “hastalık bulgusu var” veya “iki sonuç da olası” biçiminde sunar, boş kümede “model sonuç veremedi, klinik inceleme gerekli” mesajı gösteririm. %90 kapsama, kalibrasyon kayıtlarıyla yeni kayıtların değiştirilebilir olduğu popülasyon için marjinaldir ve bu koşulu bozan veri kaymasında garanti geçerliliğini yitirir.');
section('Kod deposu');if(url)link(url,url);else para('Odev9-Kod.zip içindeki analysis.mjs • Çalıştırma komutu: node analysis.mjs',9.3);
section('Kaynaklar');
for(const [name,url] of [['Janosi ve ark. (1989). Heart Disease. UCI Machine Learning Repository.','https://doi.org/10.24432/C52P4X'],['Guo ve ark. (2017). On Calibration of Modern Neural Networks. ICML.','https://proceedings.mlr.press/v70/guo17a.html'],['Romano, Sesia ve Candès (2020). Classification with Valid and Adaptive Coverage.','https://arxiv.org/abs/2006.02544'],['Angelopoulos ve Bates (2021). A Gentle Introduction to Conformal Prediction.','https://arxiv.org/abs/2107.07511'],['Tibshirani ve ark. (2019). Conformal Prediction Under Covariate Shift.','https://arxiv.org/abs/1904.06019'],['Lundberg ve ark. (2020). From local explanations to global understanding with explainable AI for trees.','https://doi.org/10.1038/s42256-019-0138-9']])link(name,url);end();
objs[root-1]='<< /Type /Catalog /Pages '+pages+' 0 R >>';objs[pages-1]='<< /Type /Pages /Count 5 /Kids ['+ids.map(i=>i+' 0 R').join(' ')+'] >>';
let out='%PDF-1.4\n',off=[0];objs.forEach((o,i)=>{off.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});let start=out.length;out+='xref\n0 '+off.length+'\n0000000000 65535 f \n'+off.slice(1).map(i=>String(i).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+off.length+' /Root '+root+' 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return out;
}

import { readFileSync, writeFileSync } from "node:fs";
const data = JSON.parse(readFileSync(new URL("results.json", import.meta.url), "utf8"));
const pdf = makePDF(data, "https://github.com/Hsevinc95/xai-odev8-adalet-denetimi/tree/odev-9");
writeFileSync(new URL("Odev9-Konformal-Tahmin.pdf", import.meta.url), pdf, "ascii");
