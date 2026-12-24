# FindME Football — Günün Futbolcusu ve Lig Bulmacası

UEFA kulüp turnuvalarındaki futbolcuları ipuçlarından tahmin etmeye dayalı, tamamen tarayıcıda çalışan statik web oyunu. Üç mod vardır:

- **Günün Futbolcusu** (`gunun-futbolcusu.html`): Her gün herkese aynı futbolcuyu soran, ipuçları sırayla açılan günlük bulmaca. Az ipucuyla bilen daha çok puan kazanır ve sonucunu cevabı söylemeden paylaşabilir.
- **Lig modu** (`ucl.html`): Şu an aktif olan UEFA Champions League 2026/27 modu. Çoktan seçmeli, 10 soruluk turlar, zorluk seviyeleri, seri ve başarımlar.
- **Takım Kur** (`takim-kur.html`): Ana sayfa kartlarından açılan, kendi 11 oyuncusunu kurma modu. Diziliş ve stil seçilir, sonra her mevkiye yalnızca orada oynayabilen oyuncular seçilir.

Ana sayfa (`index.html`) günlük modu öne çıkarır; lig kartları da buradan açılır. Kurulum veya derleme adımı yoktur; `index.html` dosyasını tarayıcıda açmak yeterlidir (GitHub Pages gibi statik bir ortamda da doğrudan çalışır).

## Günün Futbolcusu

- **Her gün herkese aynı futbolcu:** Gün, Türkiye saatine (UTC+3) göre hesaplanır ve gece 00:00'da (TSİ) yenilenir. Futbolcu, tarihe ve oyuncu listesine göre deterministik olarak seçilir (`id` sırasına göre dizilmiş 969 oyuncu arasından gün numarasıyla ilerleyen sabit adım); sunucu veya API gerekmez. Gün numarası 1 Ocak 2026'dan itibaren geçen gün sayısı + 1'dir.
- **İpuçları sırayla açılır:** `Ayak → Mevki → Ülke → Takım → Fotoğraf`. İlk açılışta yalnızca ayak ipucu görünür; istersen **Sonraki ipucu** ile tek tek açarsın. Fotoğraf beşinci ve son ipucudur.
- **Arama ve tahmin:** Çoktan seçmeli değildir; futbolcu adını yazıp öneri listesinden seçersin ya da tam adını yazıp gönderirsin. Arama Türkçe karakter ve aksanlardan bağımsızdır (`Enzo Fernandez` → `Enzo Fernández`). Aynı adı taşıyan futbolcular (ör. iki `Alisson`) öneri listesinde ülke, mevki ve takım bilgisiyle ayrılır; bu durumda listeden seçim yapman istenir.
- **Yanlış tahmin:** Her yeni yanlış futbolcu sıradaki ipucunu otomatik açar ve kalan puanı bir azaltır. Daha önce denenen bir isim tekrar denenemez (önerilerde `denendi` olarak görünür) ve ek ipucu tüketmez. Tüm ipuçları açıldıktan sonra da yeni tahminler 1 puanlık tabanı korur.
- **Puanlama:** Futbolcuyu kaçıncı ipucunda bildiğine göre:

| İpucu | Açılan bilgi | Puan |
| --- | --- | --- |
| 1 | Ayak | 5 |
| 2 | Mevki | 4 |
| 3 | Ülke | 3 |
| 4 | Takım | 2 |
| 5 | Fotoğraf | 1 |

- **Cevabı göster:** İki adımlı onay ister (`Cevabı göster` → `Emin misin? Tekrar tıkla`). Onaylanırsa doğru cevap, tüm ipuçları ve fotoğraf açılır; günlük puan 0 olur.
- **Vikipedi bağlantısı:** Cevap açıklanınca fotoğrafın üzerindeki cevap kartında oyuncunun adı, ülke · mevki · takım bilgisi ve **Vikipedi ↗** butonu yer alır. Buton oyuncunun Türkçe Wikipedia madde sayfasını yeni sekmede açar (ör. `https://tr.wikipedia.org/wiki/Cody_Gakpo`); Türkçe maddesi bulunmayan oyuncular için Türkçe Wikipedia arama sonuçlarına gider.
- **Sonuç ve paylaşım:** Oyun bitince sonuç paneli açılır; cevap ve tüm ipuçları görünür kalır. Paylaşım metni cevabı veya başka bir ipucu vermez:
  - Bilinen: `FindME #358: 3. ipucunda bildim`
  - Bilinemeyen: `FindME #358: bilemedim`
  - **Kopyala** butonu panoya kopyalar (pano izni yoksa metni seçer); **WhatsApp'ta paylaş** butonu WhatsApp paylaşım bağlantısını açar.
- **Aynı gün kilitli:** İlerleme, açılan ipuçları, yanlış denemeler ve sonuç tarayıcının `localStorage`'ında `findme_daily_state_v1` anahtarında saklanır. Sayfa yenilense de aynı gün kaldığın yerden devam eder; çözülen veya pes edilen gün tekrar oynanmaz. Gece yarısı geçince (geri sayım sıfırlanınca) sayfa yenilenir ve yeni futbolcu gelir.
- **Klavye:** Yazarken öneriler arasında `↑` / `↓`, seçmek için `Enter`, listeyi kapatmak için `Esc`; seçtikten sonra tekrar `Enter` tahmini gönderir.

### Günlük mod ekranı

Üstte gün numarası, açılan ipucu sayısı ve kalan puan; altında tarih ve yeni futbolcuya kalan süre bulunur. Bulmaca kartında kilitli fotoğraf alanı ve dört ipucu kutusu (fotoğraf beşinci ipucu olarak fotoğraf alanında açılır) yer alır. Mobilde ipucu kutuları 2×2 düzene geçer.

## Lig modu (UCL)

- Oyun ekranının üstündeki **Zorluk** çubuğundan seviyeni seç: **Kolay**, **Orta** veya **Zor**. Seviye değiştirilince yeni tur başlar ve seri sıfırlanır; seçim `localStorage`'da hatırlanır.
- Her tur **10 sorudan** oluşur. Her soruda doğru cevabın yanında 3 çeldirici olmak üzere **4 seçenek** (A–D) sunulur; klavyeyle **1–4** tuşları, **Tab** ve **Enter** da kullanılabilir.
- Yanlış seçilen seçenek elenir, `×` ile işaretlenir ve seri sıfırlanır. Aynı soruda sonradan doğru seçeneği bulsan bile o soru skora ve seriye eklenmez. Kalan seçeneklerden birini deneyebilirsin.
- **Cevabı göster** doğru cevabı açar ve seriyi sıfırlar; sonraki soruya okla ya da butonla geçilir. Cevap açıklandığında cevap kartındaki **Vikipedi ↗** butonu oyuncunun Türkçe Wikipedia sayfasına gider.
- Doğru tahmin (yanlış denemeden sonra olmadan) skoru ve seriyi bir artırır; en iyi seri her zorluk seviyesi için ayrı saklanır.
- Üst bardaki **Başarılar** butonundan başarı panosu açılır. Seviyene göre hedef seriye ulaşınca **Başarı Tamamlandı!** penceresi açılır.
- 10 soru tamamlanınca tur özeti ve yeni tur başlatma ekranı gelir.
- Mobilde ipuçları 2×2 düzene geçer; fotoğraf tamamı görünecek şekilde sığdırılır ve yanları bulanık arka planla doldurulur.
- Soru sırası takımlara göre gruplanıp sırayla dağıtılarak oluşturulur; arka arkaya aynı takımdan soru gelmez.

### Zorluk seviyeleri

Zorluk, takım popülerliğine değil oyuncunun piyasa değerine (`valueM`) göre belirlenir. Seviye değiştirilince yeni tur başlar; en iyi seri her seviye için ayrı tutulur.

| Seviye | Piyasa değeri | Oyuncu havuzu |
| --- | --- | --- |
| Kolay | 40M € ve üzeri + veteran yıldız istisnaları | 168 oyuncu |
| Orta | 15M € (dahil) – 40M € (hariç) | 239 oyuncu |
| Zor | 15M € altı | 562 oyuncu |

Veteran yıldız istisnası (`Lionel Messi`, `Cristiano Ronaldo`, `Robert Lewandowski`, `Luka Modric`, `Kevin De Bruyne`, `Mohamed Salah`, `Virgil van Dijk`, `Thibaut Courtois`, `Manuel Neuer`, `Toni Kroos`, `Thomas Müller`, `Neymar`) kariyer sonunda değeri düşse bile Kolay havuzunda yer alır. Piyasa değeri bulunmayan oyuncular 0 kabul edilir ve Zor havuzuna girer.

### Başarılar

| Başarı | Seviye | Koşul |
| --- | --- | --- |
| Kolay Ustası | Kolay | Üst üste 30 doğru cevap |
| Orta Ustası | Orta | Üst üste 10 doğru cevap |
| Zor Ustası | Zor | Üst üste 5 doğru cevap |

Başarı ilerlemesi seviyedeki en iyi seri üzerinden hesaplanır ve `findme_football_achievements` anahtarında saklanır. Başarılar kalıcıdır: hedefe ulaşan seviye bir daha kilitlenmez; daha önce hedef seriye ulaşmış kayıtlar tamamlanmış sayılır. Başarı panosu ve kazanma penceresi klavyeyle (`Tab`, `Enter`, `Esc`) da kullanılabilir.

## Takım Kur (kadro kurucu)

- Ana sayfadaki lig kartlarından **Takım Kur** kartına tıklayarak `takim-kur.html` açılır; UCL kartı ve **Takım Kur** kartı kalır, Avrupa Ligi ve Konferans Ligi kartları kaldırıldı.
- İki aşamalı akış:
  1. **Diziliş** seç (8'li: `4-3-3`, `4-4-2`, `4-2-3-1`, `4-2-4`, `3-5-2`, `5-3-2`, `4-5-1`, `3-4-3`) ve **Stil** seç (`Defansif`, `Dengeli`, `Hücumcu`).
  2. **Kadroyu Kur** ile sahada mevki slotları belirlenir; slot tıklanınca o mevkide oynayabilen oyuncular listelenir/araştırılır.
- **Mevki uygunluğu:** Oyuncu yalnızca kendi `pos` veya `altPos` koduna uyan mevkiye seçilebilir. Örn. Alisson (`pos=GK`, `altPos=[]`) yalnızca `GK` slotuna; kanat oyuncusu (`ST`, `LW`, `RW`) stoperde (`GK`) oynayamaz. Aynı oyuncu birden fazla mevkiye seçilemez; dolu bir slota tıklayarak oyuncuyu değiştir veya kaldırabilirsin.
- Slot isimleri İngilizce kısaltmalar (`GK`, `LB`, `CB`, `RB`, `CM`, `CAM`, `LM`, `RM`, `DM`, `LW`, `RW`, `ST`); aday listesinde Türkçe mevki adları (`Kaleci`, `Stoper`, ...) kullanılır.
- Kadro özeti: seçilen oyuncu sayısı, toplam/kalansal piyasa değeri, formasyon, stil ve grup bazlı (Hücum / Orta Saha / Savunma / Kale) değerleri gösterilir.
- Seçimler `localStorage` içinde `findme_squad_state_v1` anahtarında saklanır; sayfa yenilse aynı kadro geri gelir.

### Dosya

- `takim-kur.html` — sayfa iskeleti (üst bar, kurulum, saha, yan panel, oyuncu seçim penceresi)
- `takim-kur.js` — formasyon/stil tanımları, mevki uygunluk kontrolü, kadro kurma ve kaydetme mantığı

## Veri

- **Kaynak:** [Transfermarkt](https://www.transfermarkt.com) (kadro, piyasa değeri, mevki, kullandığı ayak, uyruk, fotoğraf)
- **Kapsam:** 2026/27 UEFA Champions League lig fazındaki 36 takımın kadrosunda yer alan, Transfermarkt'ta fotoğraf, uyruk, mevki ve ayak bilgisi bulunan **aktif oyuncular** (kiralık olarak başka kulüpte olanlar ve eksik bilgisi olanlar hariç)
- **Kural:** Her oyuncu için kulüp bilgisi, oynadığı tüm takımlar yerine **aktif olarak oynadığı takım** olarak gösterilir.
- **Dosya:** `data/players.js` script tarafından otomatik üretilir, elle düzenlenmemelidir. Günlük mod da aynı veriyi kullanır.
- **Vikipedi eşlemesi:** `wiki-links.js`, oyuncuların Türkçe Wikipedia madde başlıklarını Wikidata'daki Transfermarkt oyuncu ID'si (P2446) üzerinden eşleştirir; 969 oyuncunun 595'inin Türkçe maddesi vardır. Listede olmayan oyuncular için cevap kartındaki buton Türkçe Wikipedia arama sayfasına yönlendirir. Bu dosya `data/players.js` içeriğini değiştirmez.
- **Görseller:** Oyuncu fotoğrafları `img_players/`, ülke bayrakları `img_countries/`, takım logoları `uclTeams_img/` altında tutulur.

### Veriyi güncelleme

Transfermarkt doğrudan isteklere bot koruması (AWS WAF) uyguladığı için script sayfaları `r.jina.ai` proxy'si üzerinden okur ve `tools/cache/` altında önbellekler (bu klasör `.gitignore` içindedir). Script tekrar çalıştırıldığında önbellekteki sayfaları kullanır; yarıda kalan çalışmalar kaldığı yerden devam eder.

```powershell
# Varsayılan: 36 takımın tüm uygun kadro oyuncuları
powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-data.ps1

# İstersen takım başına en değerli N oyuncuyla sınırlayabilirsin
powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-data.ps1 -PerClub 8

# Sadece tek takımı denemek için
powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-data.ps1 -OnlyClub galatasaray -PerClub 5

# Önbelleği yok sayıp sıfırdan çekmek için tools/cache klasörünü silin
```

Script; oyuncunun aktif kulübünü Transfermarkt profilindeki "Current club" bilgisiyle doğrular, başka kulübe kiralık olanları ve portresi/ayak bilgisi bulunmayanları eler. Çekim uzun sürdüğü için her takım tamamlandığında `data/players.js` o ana kadar toplanan oyuncularla güncellenir; yarıda kesilse bile biriken veri korunur ve tekrar çalıştırıldığında önbellekten devam eder. Sonuçları doğrulamak için `powershell -NoProfile -ExecutionPolicy Bypass -File tools\verify-data.ps1` çalıştırılabilir.

## Dosya yapısı

```
index.html              Ana sayfa (Günün Futbolcusu girişi, lig kartları, oyuncu/takım sayacı)
gunun-futbolcusu.html   Günün Futbolcusu oyun arayüzü
daily.js                Günlük mod mantığı (tarih/gün seçimi, ipuçları, arama, puan, paylaşım, geri sayım)
ucl.html                UCL 2026/27 oyun arayüzü
takim-kur.html          Takım Kur sayfası (diziliş, stil, mevki slotları, oyuncu seçimi)
home.js                 Ana sayfa mantığı (sayaçlar)
takim-kur.js            Takım Kur mantığı (formasyonlar, stiller, mevki uygunluk kuralları, kadro kaydetme)
style.css               Tema, ana sayfa, günlük mod ve lig modu düzeni, mobil uyum, animasyonlar
main.js                 Lig modu mantığı (çoktan seçmeli soru akışı, değer bazlı zorluk, skor, başarılar, konfeti)
wiki-links.js           Oyuncuların Türkçe Wikipedia madde başlıkları (Transfermarkt ID → başlık)
data/players.js         Otomatik üretilen oyuncu verisi (window.FOOTBALL_DATA)
img_players/            Transfermarkt oyuncu fotoğrafları (script indirir)
img_countries/          Ülke bayrakları (ISO 3166-1 alpha-2 dosya adları)
img_leagues/            UEFA turnuva logoları (UCL, Avrupa Ligi, Konferans Ligi)
uclTeams_img/           2026/27 UCL takım logoları
tools/fetch-data.ps1    Transfermarkt veri toplama scripti
tools/cache/            Geçici sayfa önbelleği (git'e gönderilmez)
```

## Notlar

- Oyun tamamen istemci tarafında çalışır; harici bir API veya sunucu gerektirmez. Günlük modda sunucu olmadığından ilerleme yalnızca o tarayıcıda saklanır; farklı cihazlar arasında senkronize edilmez.
- Günlük modda herkes aynı futbolcuyu görür; ancak gün dönümü Türkiye saatine göre hesaplanır, bu yüzden farklı saat dilimlerindeki oyuncular için yerel saat farklı görünebilir.
- Fotoğraf, logo ve veriler ilgili hak sahiplerine (Transfermarkt, kulüpler, ligler) aittir; yalnızca bilgilendirme/eğlence amaçlı kullanılmıştır.
- Lig modunda seçenekler doğru cevap + 3 çeldiriciden oluşur; çeldiriciler önce aynı takım ve mevkiden, sonra aynı mevkiden, aynı takımdan, aynı ülkeden ve son olarak seviyenin oyuncu havuzundan seçilir. Aynı isimli iki oyuncu aynı soruda seçenek olarak yan yana gelmez; dört seçenek her soruda karıştırılarak gösterilir.
