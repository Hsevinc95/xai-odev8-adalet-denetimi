# Cleveland modelinde belirsizlik ve konformal tahmin

Açıklanabilir Yapay Zekâ • Ödev 9 • Harun Sevinç

[Beş sayfalık rapor](./Odev9-Konformal-Tahmin.pdf) · [Özet sonuçlar](./results.json)

## Yeniden çalıştırma

Node.js 18 veya üstüyle depo dalının kök dizininde çalıştırın. Paket kurulumu ve ağ erişimi gerekmez.

```sh
node analysis.mjs
node report.mjs
```

İlk komut `results.json` ve `splits.json` üretir. İkinci dosya her tekrardaki hasta indislerini, alt grup ve kayma sonuçlarını içerir. İndisler 0, rapordaki hasta satır numarası 1 tabanlıdır. İkinci komut rapor PDF’sini yeniden üretir. Rapor metni ve tablolar sabit deney protokolü için hazırlanmıştır.

## Veri ve model

Janosi, Steinbrunn, Pfisterer ve Detrano (1989). [Heart Disease, UCI](https://doi.org/10.24432/C52P4X). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `cleveland.csv`, özgün [processed.cleveland.data](https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.cleveland.data) dosyasının başlıksız 303 kaydını içerir. Hedef, son sütundaki num > 0 koşuludur. Eksik değerler eğitim medyanıyla tamamlanır.

Ödev 8’de kullanılan stokastik gradyan artırmalı ağaçların hiperparametreleri korunmuştur. Uygulama JavaScript’tir. Farklı rastgele sayı üreteci ve bölme uygulaması nedeniyle tahminler scikit-learn ile bit düzeyinde aynı olmayabilir. 102 ağaç, en çok 2 seviye, yaprakta en az 3 kayıt, min_samples_split=3 ve düğüm başına başlangıçta 3 öznitelik adayı kullanılır. Her aşamada eğitim kayıtlarının 0,795781 oranı örneklenir. Öğrenme hızı 0,0195847’dir. Kayıp ikili log-kayıptır, yapraklar Newton adımıyla güncellenir.

## Deney

- 150 bölme. Her tekrarda 128 model eğitim, 30 sıcaklık kalibrasyon, 45 konformal kalibrasyon ve 100 test kaydı.
- Pozitif sınıf kalibrasyonu. Beş eşit olasılık dilimi, ECE, NLL ve test tahminlerinden güvenilirlik diyagramı.
- Hedef %90. LAC ve rastgeleleştirilmiş APS için ortak, kayıtlı cinsiyete göre ve sınıfa göre eşikler. Sınıfa göre tahminde her aday kendi kalibrasyon eşiğiyle karşılaştırılır. Sıra istatistiği tam sayı hesabıyla belirlenir. Kalibrasyon sayısı çok azsa eşik sonsuza gider.
- Yaşa dayalı kabul örneklemesiyle kovaryat kayması. 20 hedef kalibrasyon etiketi, ayrık hedef testi ve eşit büyüklükte kaynak kontrolü.
- İlk bölmede 24 önyükleme modeli ve aynı 100 test hastasında ağaç yoluna bağlı kesin Shapley katkıları. Üç öznitelik kümesinin 276 çiftte Jaccard benzerliği. Katkıların toplamsallığı her açıklamada denetlenir.

Özet oranlar dosyada 0–1 ölçeğindedir. `avg/lo/hi` ortalama ile bölmelerin %5 ve %95 yüzdeliklerini gösterir. Kişi düzeyi SHAP aralıkları modeller üzerinden hesaplanır. Küçük ve tek merkezli bir örneklem kullanılmıştır.
