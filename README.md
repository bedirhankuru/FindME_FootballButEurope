# FindME Football — Futbolcu Tahmin Oyunu

UEFA kulüp turnuvalarındaki futbolcuları; fotoğraf, ülke bayrağı, oynadığı mevkiler, aktif takımı ve kullandığı ayak ipuçlarından tahmin etmeye dayalı statik web oyunu. Açılışta lig seçim ekranı (`index.html`) gelir; şu an aktif olan tek lig UEFA Champions League 2026/27 modudur (`ucl.html`).

## Çalıştırma

Kurulum veya derleme adımı yoktur. `index.html` dosyasını tarayıcıda açmak yeterlidir (GitHub Pages gibi statik bir ortamda da doğrudan çalışır). Ana sayfadaki **UCL** kartı oyunu açar; oyun ekranındaki **Ligler** bağlantısıyla ana sayfaya dönülür.

## Nasıl oynanır?

- Oyun ekranının üstündeki **Zorluk** çubuğundan seviyeni seç: **Kolay**, **Orta** veya **Zor**. Seçeneklerin üzerine gelince hangi takımların dahil olduğu bir ipucu olarak açılır; seçili seviyenin özeti çubuğun sağında yazar.
- Her soruda doğru cevabın yanında 3 çeldirici olmak üzere **4 seçenek** (A–D) sunulur. Fotoğraf ve ipuçlarına bakarak doğru olduğunu düşündüğün seçeneğe tıkla (klavyeyle **Tab** + **Enter** da kullanılabilir).
- Yanlış seçtiğin seçenek elenir ve `×` ile işaretlenir; kalan seçeneklerden birini deneyebilirsin. Doğru cevap seçilince ya da **Cevabı göster**'e basılınca doğru seçenek işaretlenir ve sağdaki ok ile sonraki soruya geçilir.
- **Cevabı göster** butonu cevabı açar ve seriyi sıfırlar.
- Doğru tahmin skoru ve seriyi artırır; en iyi seri tarayıcının `localStorage`'ında saklanır.
- Üst bardaki **Başarılar** butonundan başarı panosunu açabilirsin. Seviyene göre hedef seriye ulaşınca **Başarı Tamamlandı!** penceresi açılır; üç başarının hepsi tamamlanınca tebrik mesajı gösterilir.
- Tüm sorular bitince tur özeti ve yeni tur başlatma ekranı gelir.

### Zorluk seviyeleri

Takımlar üç popülerlik grubuna ayrılır: **en çok bilinen 12 takım**, **14 orta seviye takım** ve **10 az bilinen takım**. Soru havuzu seviyeye göre şu şekilde oluşur (seviye değiştirilince yeni tur başlar):

| Seviye | En çok bilinen | Orta seviye | Az bilinen | Toplam |
| --- | --- | --- | --- | --- |
| Kolay | 12 takım | — | — | 12 takım · 317 oyuncu |
| Orta | 6 takım | 14 takım | — | 20 takım · 537 oyuncu |
| Zor | 2 takım | 14 takım | 10 takım | 26 takım · 705 oyuncu |

Seçilen zorluk `localStorage`'da hatırlanır; en iyi seri her seviye için ayrı tutulur.

### Başarılar

| Başarı | Seviye | Koşul |
| --- | --- | --- |
| Kolay Ustası | Kolay | Üst üste 30 doğru cevap |
| Orta Ustası | Orta | Üst üste 10 doğru cevap |
| Zor Ustası | Zor | Üst üste 5 doğru cevap |

Başarı ilerlemesi seviyedeki en iyi seri üzerinden hesaplanır ve `findme_football_achievements` anahtarında saklanır. Yanlış seçenekler seriyi bozmaz; **Cevabı göster** veya seviye değiştirmek seriyi sıfırlar. Üç başarı da tamamlandığında tebrik mesajı gösterilir.

## Veri

- **Kaynak:** [Transfermarkt](https://www.transfermarkt.com) (kadro, mevki, kullandığı ayak, uyruk, fotoğraf)
- **Kapsam:** 2026/27 UEFA Champions League lig fazındaki 36 takımın kadrosunda yer alan, Transfermarkt'ta fotoğraf, uyruk, mevki ve ayak bilgisi bulunan **tüm aktif oyuncular** (kiralık olarak başka kulüpte olanlar ve eksik bilgisi olanlar hariç)
- **Kural:** Her oyuncu için kulüp bilgisi, oynadığı tüm takımlar yerine **aktif olarak oynadığı takım** olarak gösterilir.
- **Dosya:** `data/players.js` script tarafından otomatik üretilir, elle düzenlenmemelidir.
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

# Önbelleği yok sayıp sıfırdan çekmek için tools\cache klasörünü silin
```

Script; oyuncunun aktif kulübünü Transfermarkt profilindeki "Current club" bilgisiyle doğrular, başka kulübe kiralık olanları ve portresi/ayak bilgisi bulunmayanları eler. Çekim uzun sürdüğü için her takım tamamlandığında `data/players.js` o ana kadar toplanan oyuncularla güncellenir; yarıda kesilse bile biriken veri korunur ve tekrar çalıştırıldığında önbellekten devam eder. Sonuçları doğrulamak için `powershell -NoProfile -ExecutionPolicy Bypass -File tools\verify-data.ps1` çalıştırılabilir.

## Dosya yapısı

```
index.html              Ana sayfa (lig kartları, oyuncu/takım sayacı, "yakında" bildirimi)
ucl.html                UCL 2026/27 oyun arayüzü
home.js                 Ana sayfa mantığı (sayaçlar, kilitli lig bildirimi)
style.css               Tema, ana sayfa ve oyun düzeni, mobil uyum, animasyonlar
main.js                 Oyun mantığı (çoktan seçmeli soru akışı, seçenek üretimi, skor, başarılar, konfeti)
data/players.js         Otomatik üretilen oyuncu verisi (window.FOOTBALL_DATA)
img_players/            Transfermarkt oyuncu fotoğrafları (script indirir)
img_countries/          Ülke bayrakları (ISO 3166-1 alpha-2 dosya adları)
img_leagues/            UEFA turnuva logoları (UCL, Avrupa Ligi, Konferans Ligi)
uclTeams_img/           2026/27 UCL takım logoları
tools/fetch-data.ps1    Transfermarkt veri toplama scripti
tools/cache/            Geçici sayfa önbelleği (git'e gönderilmez)
```

## Notlar

- Oyun tamamen istemci tarafında çalışır; harici bir API veya sunucu gerektirmez.
- Fotoğraf, logo ve veriler ilgili hak sahiplerine (Transfermarkt, kulüpler, ligler) aittir; yalnızca bilgilendirme/eğlence amaçlı kullanılmıştır.
- Seçenekler doğru cevap + 3 çeldiriciden oluşur; çeldiriciler önce aynı takım ve mevkiden, sonra aynı mevkiden, aynı takımdan, aynı ülkeden ve son olarak seviyenin oyuncu havuzundan rastgele seçilir. Aynı isimli iki oyuncu aynı soruda seçenek olarak yan yana gelmez; dört seçenek her soruda karıştırılarak gösterilir.
- Başarılar kalıcıdır: hedefe ulaşan seviye bir daha kilitlenmez. Daha önce hedef seriye ulaşmış kayıtlar ilk açılışta tamamlanmış sayılır; başarı panosu ve kazanma penceresi klavyeyle (`Tab`, `Enter`, `Esc`) da kullanılabilir.
