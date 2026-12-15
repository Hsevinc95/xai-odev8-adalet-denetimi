# Bir modelin adalet denetimi

Açıklanabilir Yapay Zekâ dersi, Ödev 8. Bu depo önceki ödevlerde kullanılan UCI Cleveland kalp hastalığı modelinde, kayıtlı cinsiyete göre karar ve hata oranlarını inceler. PDF raporundaki tablolar ve şekiller aynı test tahminlerinden üretilmiştir.

## Çalıştırma

Python 3.12 ile bir sanal ortamda depo kökünden çalıştırın.

```sh
python -m pip install -r requirements.txt
python audit.py
python figures.py
```

Girdi ve hesaplanmış sonuçlar depoya dahildir. Paketler kurulduktan sonra iki komut çevrimdışı çalışır. İlk komut `results/` altındaki CSV ve JSON dosyalarını, ikincisi iki PNG şekli üretir. CSV dosyalarındaki oranlar 0–1 ölçeğindedir. PDF bunları yüzdeye veya yüzde puana çevirir. `row` ham dosyada sıfırdan başlayan satır sırasıdır.

## Veri ve model

Janosi, A., Steinbrunn, W., Pfisterer, M. ve Detrano, R. (1989). *Heart Disease* [veri kümesi]. UCI Machine Learning Repository. [Veri kartı ve sözlük](https://archive.ics.uci.edu/dataset/45/heart+disease) · [DOI](https://doi.org/10.24432/C52P4X) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Cleveland kaynak dosyası](https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.cleveland.data).

`data/processed.cleveland.data` 303 satırlık kaynak veriyi içerir. Satır sonları LF olarak saklanmıştır. SHA-256 değeri `a74b7efa387bc9d108d7d0115d831fe9b414b29ae7124f331b622b4efa0427c8`. Kod bunu denetler. Etiket `num > 0` olarak ikilileştirilir. `sex` veri sözlüğünde 0 kadın (K), 1 erkek (E) olarak kayıtlıdır. Çıktılardaki işaretli fark E − K yönündedir.

Önceki ödevin 242/61 eğitim/test ayrımı, tohum 42 ve Gradient Boosting ayarları korunur. Ortanca değerle doldurma her eğitim katında öğrenilir. Eşik seçiminde eğitimdeki beş katın dışarıda kalan satırları için hesaplanan puanlar kullanılır. Katlar etiket × grup bileşimine göre tabakalanır. Raporun test puanları, önceki ödevde kaydedilen modelle satır bazında karşılaştırılmıştır. Test hastaları geçmiş ödevlerde de kullanıldığı için bu çalışma dış doğrulama içermez.

## Politikalar

| Politika | Eğitimde kullanılan kural | Kadın eşiği | Erkek eşiği |
|---|---|---:|---:|
| P0 | Sabit referans | 0,50 | 0,50 |
| P1 | TPR ve FPR farkları için ayrışma | 0,50 | 0,58 |
| P2 | PPV ve NPV farkları için ikili yeterlilik | 0,50 | 0,32 |
| P3 | 3 × FN + FP maliyetini küçülten ortak eşik | 0,39 | 0,39 |

0,10–0,90 arasında 0,01 aralıklı eşikler denenir. P1 ve P2 için her grupta TPR en az %65 olmalı ve en az sekiz kişi her bir karar sınıfına düşmelidir. İki mutlak hedef farkının en büyüğünün 5 puanı aşan kısmı önce küçültülür. Eşitlikte genel doğruluk, gerçekleşen en büyük fark, 0,50’ye yakınlık ve eşik sırası kullanılır. P3’te eşit maliyet durumunda doğruluk, 0,50’ye yakınlık ve son olarak küçük eşik tercih edilir. Puan ≥ eşik ise dosya incelemeye alınır.

## Sonuç dosyaları

| Dosya | İçerik |
|---|---|
| `prevalence.csv` | Tüm veri, eğitim ve test gruplarının sayıları, taban oranları ve farkları |
| `scores.csv` | Eğitim kat-dışı ve test puanları, cinsiyet çıkarılarak eğitilen karşılaştırma modelinin puanları |
| `training.csv` | Eşik seçiminin kat-dışı ölçütleri |
| `metrics.csv`, `counts.csv` | Tüm politikaların grup, fark ve genel ölçütleri ile ham karışıklık matrisi sayımları |
| `calibration.csv` | Üç sabit puan diliminde ortalama puan, gözlenen oran ve kalibrasyon sapması |
| `identity.csv` | Chouldechova özdeşliği, tek referanslı karşılaştırmalar ve altı sıralama üzerinden Shapley ayrıştırması |
| `probes.csv`, `group_scores.csv` | Cinsiyet yoklayıcılarının AUC’leri, eşlenik farkları ve cinsiyet çıkarıldığında kalan karar/puan farkları |
| `contributions.csv` | Puan ve 0,50 eşiğindeki karar farkına 13 özniteliğin toplamsal katkısı |
| `run.json` | Eşikler, model AUC’leri, bölme tohumları, eksik sayıları |
| `ozdeslik.png`, `oznitelik.png` | Rapordaki iki şekil |

`value` nokta tahmini, `lo` ve `hi` yüzdelik %95 güven aralığı, `valid` 10.000 önyüklemenin ilgili ölçüt için tanımlı kalan sayısıdır. Aynı grup içi hasta örneklemeleri bütün politikalar ve yoklayıcılar için kullanılır. ECE üç sabit aralıktaki ağırlıklı mutlak hatadır. `bias` ortalama puan eksi ortalama etikettir. Belirsizlik modelin yeniden eğitilmesini veya eşik seçiminin tekrarlanmasını kapsamaz. Özellikle sıfır gözlenen hata için yüzdelik önyükleme aralığı çökebilir.

`identity.csv` içindeki `sh_base`, `sh_tpr` ve `sh_ppv` terimleri üç faktörün altı değiştirme sırasındaki ortalama marjinal katkılarıdır. Toplamları gözlenen FPR farkıdır. `base` kadın, `base_reverse` erkek PPV ve TPR’si sabitken prevalans bileşenidir. `sh_fraction` toplam fark sıfırdan farklı ve özdeşlik tanımlı olduğunda hesaplanır.

Öznitelik katkılarında 16 ortak eğitim referansı ve 24 rastgele sıra ile bunların tersleri kullanılır. Bu, puan ve karar ölçeklerinde permütasyonla yaklaşık Shapley paylaştırmasıdır. Her hastada katkıların toplamı model çıktısı ile ortalama arka plan çıktısı arasındaki farkı tam olarak verir. Özniteliklerin tekil payları arka plana ve sıralara bağlıdır. Klinik nedensellik yorumu yapılamaz.

## Yöntem kaynakları

- Chouldechova, A. (2017). *Fair Prediction with Disparate Impact: A Study of Bias in Recidivism Prediction Instruments*. Big Data, 5(2), 153–163. [Makale ve Şekil 5](https://arxiv.org/pdf/1703.00056)
- Hardt, M., Price, E. ve Srebro, N. (2016). *Equality of Opportunity in Supervised Learning*. [NeurIPS makalesi](https://arxiv.org/abs/1610.02413)
