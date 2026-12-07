# ilmek 2.0 — düğüm tabanlı görsel üretim

Tarayıcıda çalışan, TouchDesigner tarzı düğüm tabanlı görsel üretim aracı. WebGL2 + TypeScript, harici çalışma zamanı bağımlılığı yok (yazı tipi, kütüphane, API indirmez). Masaüstü ve mobilde çalışır; arayüz Türkçe ve İngilizce.

**Canlı sürüm:** https://thelogspace.github.io/Movestic-Pro/ — `main` dalına her yüklemede otomatik denetlenip yayınlanır (`.github/workflows/pages.yml`).

## Öne çıkanlar

- **Yazı modülü:** kendi SDF glif atlası; harf / kelime / satır bazında 15 giriş animasyonu (daktilo, maskeden çıkış, 3D çevirme, şifre çözme, dağınıktan toplama…), sıra (baştan, sondan, ortadan, rastgele), örtüşme, 6 yumuşatma eğrisi, döngü / bir kez / elle zamanlama; dalga, titreme, nabız; yay ve dalga yolu, kayan yazı; kontur, ışıma, gölge, geçişli dolgu.
- **Parçacık modülü:** **13 hazır ayar** (havai fişek, kar, yağmur, ateş, duman, sihir tozu, galaksi girdabı, kabarcıklar, konfeti, yıldız alanı, kıvılcım çağlayanı, sürü, mürekkep akışı; seçince bütün ayarlar kurulur, geri alınabilir); GPU simülasyonu (262 bine kadar parçacık); nokta, küre, küre yüzeyi, kutu, **ızgara**, halka, yatay disk, çizgi, **görüntü** ve **3B model** (bağlı Geometri'nin yüzeyinden, alana göre eşit dağılımlı; dışa doğru yön yüzey normalini izler) yayıcılar; **elle çizilen ömür eğrileri** (boyut ve opaklık, parmakla ya da fareyle) ve **3 renkli ömür gradyanı**; **sürü davranışı** (her karede 24³ hücrelik hız ızgarası: hizalanma, bütünlük, ayrılma); **kaldırma** (sıcak gaz) ve **akışkan görünüm** (parçacıklar kıvrımlı akış alanına uyar); **parçacık gölgesi** (ışık yönünden 4 katmanlı yoğunluk haritası: parçacıklar birbirine gölge düşürür); **dönme** (rastgele açı ve yön); **küresel kuvvet alanı** ve **duvarlardan sekme**; **yakın / uzak solma, sis ve ışıkla gölgeleme**; 11 parçacık şekli (bulutçuk, kabarcık, kıvılcım dizisi dahil); sürekli ya da patlama doğum; yerçekimi, rüzgâr, hava direnci, kıvrımlı türbülans, girdap, çekim, zemin sekmesi; ömür boyunca boyut, opaklık ve renk; 8 parçacık şekli, hareket bulanıklığı, alan derinliği, 3B yörünge kamera; ön ısıtma; **iz bırakma** (her parçacık son konumlarından geçen, kalınlığı / solması / sivrilmesi ayarlı şerit); **alt yayıcı** (her parçacık yol boyunca kıvılcım bırakır, ölünce patlar ya da doğunca saçılır; parçacık başına 1–144 alt parçacık, hız mirası, ayrı ömür, boyut ve renk); **şekle toplanma** (Hedef şekil girişi: parçacıklar bir yazı ya da görüntünün parlak bölgesine yay kuvvetiyle çekilir, girdap ve sertlik ayarlı).
- **Milyon Parçacık (WebGPU):** Parçacık kategorisinde. Tarayıcının kendi **WebGPU** API'siyle (W3C standardı) ekran kartında compute gölgelendiricisi: **256 bin – 4 milyon parçacık** (telefon ve tablette en çok 1 milyon). Dört biçim: akan girdap (ıraksamasız kıvrımlı akış alanı), galaksi (sarmal kollu, içi hızlı dönen disk), nabız atan küre, gezen üç çekim noktası. Işık toplanarak 16 bit kayan noktalı dokuya çizilir, rengi koruyan ton eşlemeyle görüntüye çevrilir; parlaklık parçacık sayısına göre dengelenir (sayıyı artırınca görüntü beyazlamaz, incelir). İz (önceki kareler yavaşça söner), hız rengi (yavaş / hızlı), nokta boyu, kamera dönüşü ve uzaklığı. Çıkış her karede normal bir görüntüdür (WebGPU tuvalinden WebGL'e ekran kartı içinde geçer): Parlama, Renk Haritası, Geri Besleme gibi her efekte bağlanır. WebGPU olmayan tarayıcıda modül ne yapılacağını söyler; diğer her şey WebGL 2 ile çalışmayı sürdürür. WGSL gölgelendiricileri ve WebGPU tipleri (`src/core/gpu/webgpu.ts`) kendi kodumuz; dış tip paketi yok.
- **Nokta Bulutu modülü:** ızgara, küre, simit, silindir, galaksi, sarmal (DNA), küp yüzeyi, rastgele; katman haritası (renk, boyut, yükseklik, kesme), fraktal alan, dağılma, bükülme, küresel alan, dalga; nokta ya da çizgi çizimi.
- **Zaman modülü:** geçen süreyi 0–1 rampaya çevirir (döngü, gidip gel, bir kez) ve herhangi bir ayarı sürer.
- **Kaynaklar:** gradyan, gürültü, şekil, desen, görsel / video, kamera; **Hücre** (Voronoi: kenar, çatlak, ışıyan çekirdek), **Fraktal** (Julia / Mandelbrot, üstel yakınlaşma), **Işın Sahnesi** (uzaklık alanıyla 3B tünel, küre alanı, gyroid, simitler, kutu şehri), **Spektrum** (sesi çubuk, ayna, daire ya da dalga çizgisi olarak çizer), **Tepkime-Yayılım** (mercan, labirent, hücre bölünmesi simülasyonu; yazıdan büyür, önizlemede fırçayla çizilir).
- **Efektler:** renk ayarı, renk haritası, bulanıklık, dönüştür, kaleydoskop, dalgalandır, geri besleme, karıştır, piksel, kenar, RGB bozulma, parlama, luma anahtarı, hareket bulanıklığı, raster, polar, sinema; **Yer Değiştir** (haritayla / gürültüyle kaydırma), **Zaman Tüneli** (kare belleği: gecikme, yankı izi, yarık tarama, zaman haritası), **Mercek** (fıçı bozulması, renk sapması), **Dither** (Bayer / gürültü / çizgi, 1-bit), **Karakter** (ASCII), **Analog TV** (tarama, eğrilik, iz kayması), **Işık Hüzmesi**, **Maskele** (A/B/maske), **Kabartma** (ışıklı yüzey), **Ayna / Döşe**. **Anahtar** (üç görüntü arasında yumuşak geçiş; seçimi Ritim / Biriktir sürer), **Renk Anahtarı** (yeşil perde, taşma temizliği).
- **Renk (sinema renk düzeltmesi):** **Seviyeler** (giriş / çıkış siyah-beyaz, gama, S eğrisi, kanal başına), **Renk Tekerleri** (gölge / orta ton / parlak alan rengi), **Seçici Renk** (tek ton aralığını değiştir ya da yalnız onu bırak), **Gradyan Harita** (2–4 renk, akan), **Pozlama** (durak, sıcaklık, renk tonu, canlılık; Reinhard / filmik / sinema ton eşleme), **LUT / Film Görünümü** (8 hazır görünüm ya da kendi `.cube` dosyan; okuyucu kendi kodumuz).
- **Materyal ve ışık:** **Materyal** (yazı ve logoları krom, altın, bakır, seramik, plastik, yeşim, yanardöner, çizgi film, kadife ya da kil yüzeye çevirir; pah, dönen ışık, yordamsal stüdyo ortamından yansıma), **Işık** (yön / nokta ışığı, parlama, kenar ışığı, öz-gölge), **Normal Harita** (parlaklık ya da saydamlıktan normal / yükseklik), **Yanardöner** (ince film renkleri), **Prizma** (gökkuşağı ayrışması), **Cam** (kırılma, pah, buzlu cam, renk ayrışması). 3B **Render** da **Fiziksel (PBR)** (metalik, pürüzlülük, çevre yansıması) ve aynı 10 **Materyal** ile gölgeler. Seçicide Renk ve Materyal kendi sekmelerinde.
- **Sayı modülleri (CHOP benzeri):** LFO, kaydırıcı, dokunma, matematik, zaman, ses, tetik, yumuşat; **Ritim** (BPM saati, vuruşa dokunarak tempo ya da dışarıdan gelen **MIDI saatine** eşitlenme: tempo, vuruş ve başla / dur DAW'dan gelir), **MIDI** (Web MIDI, "Öğren" ile eşleme), **MIDI Çıkış** (herhangi bir sayıyı CC ya da eşikle tetiklenen nota olarak başka programa / aygıta gönderir; istenirse dörtlük başına 24 vuruşluk **MIDI saati** gönderir; saat vuruşları tarayıcının zaman damgalı gönderimiyle önceden planlanır, kare hızı düşse de düzgün akar; oynat / duraklat başla / dur olur), **Seri (Arduino)** (tarayıcının Web Serial'i ile USB'deki Arduino / ESP32 / micro:bit: satır satır gelen sayıların seçilen sütunu alt–üst aralığından 0–1'e, yumuşatmalı; ya da bir sayıyı ölçekleyip satır satır karta gönderir: LED, servo, röle; kapı bütün Seri modüllerince paylaşılır, izin verilen kart sonraki açılışta sormadan bağlanır), **OSC** (ağdaki programlarla sayı alıp verir: Resolume, QLab, TouchOSC, ışık masaları, Max, Pure Data; Al kipinde seçilen kapıya gelen, adresi eşleşen mesajın istenen sayısı 0–1'e çevrilir, "Adresi öğren" ilk gelen adresi yazar, sonda `*` önek eşler; Gönder kipinde değer alt–üst aralığına yayılıp adrese gider, değiştikçe ve saniyede en az bir kez), **Klavye** (basılıyken / aç-kapa / vuruş), **Rastgele** (gürültü, tut-bırak, yürüyüş), **Adımlayıcı** (8 adımlı dizi, saate bağlanır), **Biriktir** (gelen sayıyı zamanla toplar: döngü, sınırla, gidip gel), **Frekans** (bağlı Ses modülünün bas / orta / tiz ya da Hz cinsinden özel bandını seviye veya vuruş darbesi olarak 0–1 sayıya çevirir; yükselme, bırakma, eşik, hassasiyet). Her sayı modülünün çıkışı, herhangi bir ayarın yanındaki bağlantı simgesiyle o ayara alt–üst aralığıyla bağlanır (ör. bas vuruşu → parçacık boyutu, tiz → konum). Spektrum ve Frekans, girişlerine bağlanan Ses modülünü dinler; birden çok ses kaynağı ayrı ayrı kullanılabilir.
- **Art-Net (LED):** Çıkış kategorisinde. Görüntüyü sütun × satır LED ızgarasına indirger (her LED kendi hücresinin ortalama rengini alır) ve Art-Net 4 ArtDmx paketleriyle ağa yollar: LED şerit, panel, LED duvar, DMX ışıklar. Yılan (zikzak) döşeme, alttan başlama, renk sırası (RGB, GRB / WS2812, BGR, RGBW), başlangıç evreni ve kanalı, parlaklık, gönderme hızı (1–44 Hz). Evrenler sırayla dolar (RGB'de evren başına 170 LED; bir LED iki evrene bölünmez), en çok 4080 LED. Çıkış görüntüsü LED'lerin önizlemesidir; okuma kareyi bekletmez (PBO + çit).
- **DMX Al (ışık masası girişi):** Sayı kategorisinde. Işık masasından (grandMA, ETC, Chamsys, QLC+, Avolites…) ya da bir DMX→ağ düğümünden **Art-Net 4** (ArtDmx, kapı 6454) veya **sACN / ANSI E1.31** (kapı 5568, evrenin çoklu yayın grubu 239.255.x.y) ile gelen bir kanalı 0–1 sayıya çevirir; çıkışı herhangi bir ayara bağlanır. Evren (Art-Net 0'dan, sACN 1'den), kanal (1–512), **ince** (16 bit: kanal + sonraki kanal), yumuşatma. sACN'de aynı evreni birden çok masa yollarsa yüksek öncelikli kazanır, o susarsa 2,5 sn sonra diğeri devralır. Bütün DMX Al modülleri gelen evrenleri paylaşır; Köprü düğmesi veri gelince **Veri geliyor ✓** olur. Paket çözücüler (`src/live/dmx-in.ts`) belirtimlerden yazılmış kendi kodumuz, testlerde elle kurulmuş paketlerle bayt bayt denetlenir.
- **Başla:** üst çubuktaki **Başla** üç sekme açar: **Geçmiş** (projeler bu cihazda, tarayıcının kendi IndexedDB'sinde küçük görselleriyle otomatik saklanır; kaydettiklerin kalıcıdır, kaydedilmeyenlerden son 24 tanesi tutulur; aç, yeniden adlandır, indir, sil — silme geri alınabilir; hazır sahneye yalnız göz atmak listeyi doldurmaz, eğitim sahneleri kaydedilmez), **Hazır sahneler** (öne çıkan 4 sahne, kategoriler, bütün galeri) ve **Eğitimler** (35 adım adım eğitim: 13 temel, 22 proje — telefonu kamera yapma, havai fişek, hareketli yazı, galaksi, yazıdan parçacık, müziğe tepki, canlı VJ seti, krom logo, ritimle sahne değiştirme, akışkan 3B model, projeksiyon ve sahne hafızası, 3B mapping kalibrasyonu, hareket takibi, kavisli yüzey ve maske, çoklu projektör, zaman çizelgesi, ışık ve gölge, biçim bükme, MIDI ile başka programları sürme, Arduino ile görüntü, OSC ve Art-Net ile ağa çıkma, ışık masasından kontrol (sACN / Art-Net), bileşenler). Eğitimler video değil koddur: uygulamanın içinde bir yeri parlatır, senin işlemini bekler, istenirse "Bana göster" ile kendisi yapar; ilerleme kaydedilir, eğitim sahne kurarsa önceki proje geri yüklenebilir. İlk eğitim eğitim sisteminin kendisini öğretir. **Otomatik oynat** düğmesi adımları okuma süresine göre kendisi yapar ve bir sonraki eğitime geçer.
- **Sade arayüz:** üç çizgili menü üç başlıkta toplanır (**Proje**: yeni, aç, indir, paylaş, ayarlar · **Canlı**: sahne kipi, sahne hafızası, görüntü gönder · **Yardım**). Ekranda kendi düğmesi olan işler menüde tekrar edilmez: final dışa aktar üst çubukta, ekrana gönder ve görüntü kaydet önizlemede, zaman çizelgesi alt çubukta, bileşen yap modül panelinde. Modül panelinde önce temel ayarlar görünür (gruplu modülde ilk üç grup, grupsuz modülde ilk altı ayar); kalanlar **Daha fazla ayar** altındadır ve başlık oradaki değiştirilmiş ayarları sayar. **Yeni boş proje** "Ne yapmak istiyorsun?" kartıyla açılır: altı başlangıç (hareketli yazı, parçacık, görüntü efekti, ritimle VJ, 3B mapping, soyut desen), bütün örnekler ya da boş başla.
- **Sahne kipi:** önizlemedeki kaydırıcı düğmesi (Menü › Canlı › Sahne kipi) grafiği gizler: büyük önizleme, sahne hafızası yuvaları ve yalnız seçilen ayarların büyük kaydırıcıları (sayı, aç / kapa, seçim, renk). **Önerilenleri ekle** her modülün ilk iki sayı ayarını (en çok 12) hazırlar, **Düzenle** aranabilir listeden ayar ekler / çıkarır; bağlı ya da anahtar kareli ayarlar işaretlenir. Liste projeyle (`stage`) saklanır. Telefonda dikeyde önizleme üstte, kaydırıcılar altta; yatayda yan yana.
- **Her şeyi ara:** Ctrl+K ya da üst çubuktaki büyüteç. Modül ekle (seçili modülün sonrasına), hazır sahne aç, eğitim başlat, uygulama komutu çalıştır ya da projedeki bir ayara git (gerekirse "Daha fazla ayar" açılır, satır vurgulanır). Türkçe harfler yok sayılır (isik = ışık); ad başı > kelime başı > içinde > açıklama sırasıyla, her kelime eşleşmeli.
- **Görünümler ve Şans:** modül panelinin başında o modülün hazır ayar takımları (örnek sahnelerde ince ayarlanmış değerlerden çıkarılır, sahnenin adı ve görseliyle; en çok 6). Yazı ve dosya gibi içerik ayarları korunur. **Şans** temel sayı ayarlarını aralığın ±%35'i içinde, adımına yuvarlayarak karıştırır (bağlı / anahtar kareli ayarlara dokunmaz). Masaüstünde üzerine gelince önizlenir; hepsi geri alınabilir.
- **Düzenle ve araya ekle:** alt çubuktaki düzenle düğmesi grafiği katmanlı yerleşimle soldan sağa dizer (katman = kaynaktan en uzun yol, yalnız bir modülü besleyen kaynaklar onun hemen soluna çekilir, katman içi sıra komşulara göre düzeltilir; bileşenler tek birim). Bağlantısız bir modül türü uyan bir kablonun üstüne bırakılınca kablo vurgulanır ve modül araya girer; kablonun bağlam menüsündeki **Araya modül ekle** de aynı işi seçiciyle yapar.
- **Modül görselleri ve bağlam menüleri:** seçicide ve aramada her modülün gerçek çıktısından alınmış küçük görseli (`scripts/node-thumbs.mjs` üretir) ve ne yaptığı. Modül, bileşen, kablo ve boş alan için aynı düzende bağlam menüsü: dokunmatikte uzun bas (titreşimle), farede sağ tık.
- **Boş durum kartları:** boş proje, zaman çizelgesi, geçmiş, arama, sahne hafızası, seçici ve kütüphane ne yapılacağını söyler ve tek dokunuşla ilgili eğitime ya da işe götürür.
- **Özel Shader (GLSL):** kendi fragment shader kodunu yaz; 3 giriş, 4 kaydırıcı ve bir renk koda bağlı (canlandırılabilir). Yazmayı bırakınca derlenir, hata satırı senin koduna göre gösterilir, hata varken son çalışan sürüm görünmeye devam eder.
- **Köşe Sabitle (projeksiyon eşleme):** görüntünün dört köşesini önizlemede parmakla ya da fareyle sürükle; arası perspektif doğru (homografi) gerilir. Hizalama ızgarası ve kenar yumuşaklığı.
- **3B mapping (projektör kalibrasyonu):** Render'da kamera **Projektör (kalibre)** olur; **Kalibre et** ile önizleme tam ekrana geçer, modelin köşe noktaları görünür. Noktaları gerçek nesnede göründükleri yere sürüklersin; sanal kamera (konum, yön, görüş açısı, mercek kaydırma) her harekette Levenberg–Marquardt ile yeniden çözülür, model parmağı izler. Az noktada da kararlıdır (tek nokta kamerayı çevirir, 4–6 nokta konumu da oturtur); ortalama hata piksel olarak gösterilir, kalibrasyon projeyle saklanır. Matematik kendi kodumuz.
- **3B mapping efektleri:** modelin gerçek boyutuna göre gezen tarama çizgisi, dolma (müzikle sürülebilir), dünya ızgarası, yüz yüz parlama, halkalar, akan gürültü, keskin kenar çizgileri (komşu yüzlerin açısından bulunur) ve dönen ışık; "gölgelemeyi karart" ile beyaz nesneye yalnız efekt ışığı yansır. Doku kaplama: modelin UV'si, üç düzlemli (UV'siz modeller) ya da ekrandan (içerik yalnız nesnenin üstüne düşer). Derinlik, konum ve UV haritası çıktıları başka efektlere maske / bükme haritası olur.
- **Izgara Bükme ve kenar harmanlama:** görüntü 3×3 … 6×6 noktalı ızgaraya gerilir (yumuşak bükmede noktalardan geçen eğriler); kavisli duvar, kolon, kubbe için. Nokta sayısı değişince biçim korunur. Dört kenarda gama düzeltmeli harmanlama ile iki projektör yan yana dikişsiz birleşir.
- **Çokgen Maske:** önizlemede 32 noktaya kadar maske çiz (kenar ortasına dokun → nokta ekle, çift dokun → sil), kenar yumuşaklığı, ters çevirme. **Test Deseni:** hizalama ızgarası, dama, numaralı hücreler, renk çubukları, gri basamaklar.
- **Dosyalar cihazda saklanır:** modüllere yüklenen 3B model, görsel, video, ses ve LUT dosyaları tarayıcının IndexedDB'sinde içerik özetiyle (SHA-256) tutulur; proje yeniden açılınca kendiliğinden geri yüklenir.
- **Zaman çizelgesi (anahtar kareler):** her sayısal ayarın yanındaki ◆ o anki değeri o anki zamana anahtar kare olarak yazar; zaman ilerletilip ayar değiştirilince yeni anahtar eklenir, arada değer kendiliğinden değişir. Grafiğin altındaki şeritte her animasyonlu ayar bir izdir (değer eğrisiyle); cetvel ya da boş iz sürüklenince zaman taşınır, anahtarlar sürüklenerek kaydırılır (oynatma çizgisine ve 0.1 sn'ye yapışır), dokununca yumuşatma seçilir (doğrusal, yumuşak, hızlanarak, yavaşlayarak, basamak), çift dokunuş siler. Süre ve kip (döngü, bir kez, gidip gel) şeridin üstünde. Telefonda ayar sayfasında da zaman kaydırıcısı çıkar. Anahtar kareler projeyle saklanır, geri alınabilir; dışa aktarma zamanı baştan başlatır.
- **Oynatma denetimi:** şeridin solunda başa sar, **bir kare geri**, oynat / duraklat, **bir kare ileri** (1/30 sn; `,` `.`) ve **hız** (0,1× · 0,25× · 0,5× · 1× · 2×; `<` `>`). Yavaş çekimde proje zamanı, anahtar kareler, LFO'lar ve simülasyonlar (parçacık, geri besleme, tepkime, zaman tüneli, optik akış) aynı oranda yavaşlar; ses ve video dosyaları da duraklar, yavaşlar (perde korunur) ve kare adımında bir kare ilerler. Kare adımı duraklatılmışken simülasyonu tam bir kare ilerletir; geri adımda yalnız zaman geri gider. Hız ≠ 1× iken üst çubuktaki zaman göstergesinde de görünür. Dışa aktarma hep normal hızda çalışır. Bir Klavye modülüne atanmış tuş uygulama kısayolu olarak çalışmaz (canlı gösteride oynatmayı bozmasın).
- **Bileşenler (alt grafik):** birlikte çalışan modüller tek kutuda toplanır. Modül panelindeki **Bileşen yap** seçme kipini açar (seçili modül ve onu besleyen zincir hazır seçili gelir); modüllere dokunarak seçim düzeltilir, çubuktan onaylanır. Kutunun girişleri (içeriden beslenmeyen üye girişleri), çıkışları (dışarı bağlanan ya da içeride tüketilmeyen) ve ayar uçları (dışarıdan üye ayarına gelen sayı kabloları) bağlantılardan kendiliğinden çıkar; kutuda ana çıkışın canlı önizlemesi görünür. Bileşen yalnız bir gruptur: üyeler aynen hesaplanır. Panelde ad, **Ayar seç** ile yayımlanan ayarlar (en çok 24; kaydırıcı, bağlama, anahtar kare aynen), içini aç / kapat (açıkken çerçeve başlığından hep birlikte taşınır), grubu çöz, çoğalt, sil. Kablo kutuya bırakılınca türü uyan giriş ya da yayımlanan sayı ayarları listelenir. **Kütüphaneye kaydet** konumdan bağımsız bir tarifi bu cihazda saklar (localStorage); Modül ekle › **Bileşenler** sekmesi kaydedilenleri ve 4 hazır bileşeni (VHS bant, Neon çizgi, Kaleydo izi, Yumuşak ritim) ekler. Bileşenler proje dosyasında (`comps`), paylaşım bağlantısında ve geri al geçmişinde saklanır; dosyadan gelen bozuk kayıt ayıklanır.
- **Uzak Görüntü (telefon kamerası):** başka bir cihazın kamerası ya da ilmek çıkışı aynı yerel ağdan doğrudan gelir. **Uzak Görüntü** modülünde **Telefonla eşle** bir QR gösterir; telefon kamerasıyla okutunca ilmek telefonda açılır, kaynak seçilir (arka / ön kamera, o cihazdaki ilmek çıkışı) ve cevap QR'ı bilgisayarın kamerasına gösterilir (ya da kod kopyalanıp yapıştırılır). Telefondan Menü › **Görüntü gönder** aynı işi yapar. Bağlantı tarayıcının kendi WebRTC'siyle kurulur; sunucu, STUN ya da TURN yoktur, görüntü iki cihaz arasında şifreli gider ve hiçbir yere kaydedilmez. QR kodlayıcı ve çözücü (Reed–Solomon hata düzeltmesiyle) ISO/IEC 18004'ten yazılmış kendi kodumuzdur; tarayıcıda yerleşik BarcodeDetector varsa o kullanılır.
- **Sahne hafızası:** Menü → Sahne hafızası: 8 yuva; boş yuvaya dokun kaydet, dolu yuvaya dokun sahne seçilen sürede (anında … 4 sn) yumuşakça gelsin. Klavyede 1–8 çağır, Shift + 1–8 kaydet. Sahneler projeyle saklanır.
- **Bağlantıyla paylaş:** Menü → Bağlantıyla paylaş: proje tarayıcının kendi sıkıştırmasıyla adresin içine yazılır; sunucu yok, bağlantıyı açan projeyi doğrudan görür (önceki proje geri al ile döner).
- **3B ışık ve gölge:** Render'da ana ışık (yön, yükseklik, güç, renk), karşıdan **dolgu ışığı**, uzaklıkla sönen **nokta ışık** (konumu LFO ya da zaman çizelgesiyle sürülebilir), ortam ve kenar ışığı. **Gölge:** ışık yönünden derinlik haritası (masaüstünde 2048², telefonda 1024²), her pikselde döndürülen 12 örnekli Poisson diski ile **yumuşak gölge** ve ayarlı koyuluk; nesneler kendine ve birbirine gölge düşürür. **Zemin:** kenarı solan, gölgeyi alan yer ya da **yalnız gölge** (gölge yakalayıcı): Saydam arka planla nesneler gölgeleriyle birlikte kameranın, videonun ya da başka bir görüntünün üstüne oturur. Geometri'de yere yayılan **Zemin ızgarası** dizilişi.
- **Bükücü (geometri deformasyonu):** Geometri ile Render arasına girer; köşe gölgelendiricisinde (GPU) çalışır: akan gürültüyle dalgalandırma, normal boyunca şişirme, seçilen eksen boyunca **burma** ve **eğme** (düzlem sayfa gibi kıvrılır), **patlatma** (her üçgen kendi normali boyunca uçar, parçalar merkezlerine doğru küçülür). Normaller her karede yeniden hesaplanır; gölgeler bozulmuş biçime uyar. Yerleşik şekiller için sık bölünmüş ağ kullanılır (kayıtlı kalibrasyonlar etkilenmez), OBJ / glTF modeller de bükülür. Zincirlenen bükücülerin etkisi toplanır; her ayar LFO, ses ya da zaman çizelgesiyle sürülebilir.
- **3B model içe aktarma:** Geometri → Şekil: Model (OBJ / glTF). Wavefront .obj ve **glTF 2.0** (.glb ikili ya da tamponları gömülü .gltf) okuyucuları kendi kodumuz; glTF açık, telifsiz Khronos standardıdır. OBJ: çokgen yüzler, negatif indisler. glTF: sahne ağacındaki bütün parçalar dönüşümleriyle (matris ya da konum / dönüş / ölçek, ayna ölçekte sarım düzeltmesi) tek ağda birleşir; üçgen, şerit ve yelpaze ilkelleri, normaller ve doku koordinatları; sıkıştırılmış (Draco / meshopt) ya da ayrı .bin dosyalı modellerde ne yapılacağını söyleyen hata. Eksik normaller hesaplanır; 1,5 milyon üçgene kadar. Model dosyası cihazda projeyle saklanır; Render'da çizilir, Bükücü'yle bükülür, Parçacık'ın 3B model yayıcısında da kullanılır.
- **Optik Akış:** kameradaki / videodaki hareketin yönünü ve hızını ölçer (1/4 çözünürlükte Lucas–Kanade, zamanla yumuşatma). Akış rengi, Yer Değiştir'e bağlanan vektör haritası, hareket maskesi, hareketle duman gibi akan iz ya da girişi akışla bükme.
- **Takip:** kamerada ya da videoda hareket edeni, insanı (önce boş sahneyi öğrenir; baş ve ellerin ucu da bulunur), eli / ten rengini, seçilen bir rengi ya da önizlemede kutuyla seçilen nesneyi izler (en çok 4 nesne). Yapay zekâ modeli ya da dış kütüphane yok: maske ekran kartında çıkarılır, küçük bir ızgara (160 piksel genişlik) bekletmeden okunup bağlı bölge, renk histogramı ve ortalama kaydırma (mean-shift) ile çözümlenir. **Takip Verisi** konumu, boyutu, var/yok bilgisini ve uç noktaları 0–1 sayı olarak herhangi bir ayara bağlar.
- **Ekran kartı (GPU):** tüm çizim, efektler, parçacıklar, nokta bulutu ve takip maskesi ekran kartında çalışır; WebGL yüksek performans kartını ister. Proje ayarlarında kullanılan kart çerçeveli bir durum kartında görünür: harici kart yeşil tikle ("Harici ekran kartı · etkin"), tümleşik kart sarı, yazılımla çizim kırmızı uyarıyla ve güçlü karta geçme ipucuyla. MP4 kodlamada önce kartın donanım kodlayıcısı denenir.
- **Oyun Kumandası** (Gamepad API: çubuklar, tetikler, düğmeler → 0–1 sayı) ve **ekran yakalama** (Kamera → Kaynak: ekran / pencere / sekme).
- **Çevrimdışı ve uygulama olarak kurulum:** ilk açılıştan sonra internet olmadan çalışır (kendi service worker'ımız); telefonda "Ana ekrana ekle" ile uygulama gibi açılır.
- **Bağlantı türleri şekille de ayrılır:** ● görüntü (krem), ■ 3B / nokta (turkuaz), ▶ sayı (pembe; akış yönünü gösterir), ▲ bağlı ayar. Kablo sürüklerken yalnızca uyumlu noktalar büyür; seçili modülün kabloları akış yönünde hareket eder.
- **Hazır sahne galerisi:** 116 örnek, 10 kategori (3B Mapping, Yazı, Parçacık, Nokta bulutu, Generatif, Efekt, Ses ve müzik, Canlı / VJ, Takip, 3D), arama, küçük görseller ve gereksinim etiketleri (ses dosyası, kamera, MIDI, Arduino, OSC / Art-Net köprüsü, klavye…).

## Ekrana gönder (canlı çıkış)

Önizlemedeki ekran simgesi (ya da Çıkış modülündeki **Ekrana gönder**): Çıkış modülünün görüntüsü ayrı bir pencerede açılır; projeksiyona, ikinci ekrana ya da LED duvara taşınır, çift tıkla (ya da F) tam ekran olur. Düzenleyici kendi ekranında kalır, ayarlar canlı değişir; başka bir modülü önizlerken bile çıkış penceresi Çıkış'ı göstermeye devam eder.

**Çoklu çıkış (çoklu projektör):** projeye birden çok Çıkış konabilir; her biri kendi penceresine / ekranına gider (Çıkış 1, Çıkış 2 … grafikteki sırayla). Ekran menüsünde her çıkış ayrı açılır, kapanır ve sığdırılır; **Her çıkışı ayrı ekrana yerleştir** hepsini sırayla ek ekranlara açar, **Ekranları tanıt** her pencerede çıkış numarasını büyük gösterir. Çıkış modülündeki **Ekrana gönder** düğmesi o çıkışın menüsünü açar. **Projektör Bölme** modülü geniş bir görüntüyü yan yana, üst üste ya da ızgara düzeninde projektörlere paylaştırır; örtüşen bölgede gama düzeltmeli kenar harmanlama dikişi gizler, kurulumda örtüşme bölgeleri işaretlenebilir; serbest kipte istenen dikdörtgen kırpılır. Bölünmüş parça hem önizlemede hem çıkış penceresinde kendi gerçek oranıyla gösterilir. Geniş perde için proje en-boy oranında 32:9 ve 48:9 da var.

- Chrome / Edge'de ekranlar otomatik listelenir (Window Management API; tarayıcı bir kez izin sorar). Diğer tarayıcılarda pencere elle sürüklenir.
- Sığdır / Doldur / Uzat seçenekleri; imleç 2,5 sn sonra gizlenir.
- Ana sekme arka plana geçse de çıkış penceresi akmaya devam eder.
- En iyi görüntü için proje ayarlarında çözünürlüğü ekrana yakın seç (ör. 1080p; 4K televizyon ya da projektör için 4K). Canlı 1440p ve 4K bilgisayarda, ekran kartı izin verdikçe seçilir; telefon ve tablette canlı kalite 1080p'de durur (4K proje orada 1080p açılır, dosyadaki değer korunur).

## Ağ: OSC, Art-Net ve sACN köprüsü

Tarayıcılar ağa UDP paketi gönderemez ve dinleyemez; OSC, Art-Net ve sACN ise UDP kullanır. Bu yüzden aynı bilgisayarda küçük bir **köprü** çalışır: `public/ilmek-kopru.mjs` (sitede `ilmek-kopru.mjs`; OSC / Art-Net modülündeki **Köprüyü indir** düğmesi indirir). Node.js 18 ya da üstüyle, başka bir şey kurmadan:

```
node ilmek-kopru.mjs
node ilmek-kopru.mjs --port 8090 --origin http://192.168.1.20:5180
```

ilmek, OSC, Art-Net ya da DMX Al modülü kullanılınca `ws://127.0.0.1:8090` adresine kendiliğinden bağlanır (bağlanamazsa 2–10 sn arayla yeniden dener; düğme **Köprü bağlı ✓** olur). Köprü WebSocket'ten gelen paketleri UDP'ye aktarır, modüllerin dinlediği kapılara (sACN için evrenin çoklu yayın grubuna bütün ağ kartlarından katılarak) gelen paketleri ilmek'e geri yollar. Köprü sürümü selamda bildirilir; sACN 3. sürüm ister, eski köprüde ilmek yeniden indirmeyi söyler.

**Telefon ve tabletten ağa çıkış (`--lan`):** telefon Node çalıştıramaz, ama bilgisayardaki köprüyü kullanabilir. `node ilmek-kopru.mjs --lan` köprüye yerel ağda şifreli bir kapı daha açar (`wss`, varsayılan 8091, `--lan-port` ile değişir). İlk çalıştırmada köprü bu bilgisayarda kendinden imzalı bir sertifika (ECDSA P-256, 397 gün, adları `localhost` ve bilgisayarın yerel IP'leri) ve 128 bitlik bir eşleme anahtarı üretir; ikisi betiğin yanındaki `ilmek-kopru-lan.json` dosyasında durur (IP değişince ya da süre dolmaya yaklaşınca sertifika yenilenir, anahtar korunur). Sertifika üretimi (DER / X.509) Node'un kendi `crypto` modülüyle yazılmış kendi kodumuzdur.

1. Bilgisayardaki ilmek'te OSC ya da Art-Net modülünün **Köprü** düğmesi bir QR gösterir.
2. Telefonla okutunca köprünün sayfası açılır; tarayıcı sertifika uyarısı verirse "Gelişmiş › Devam et" (bir kez).
3. **ilmek'e dön** telefonu `#kopru=ip:kapı~anahtar` bağlantısıyla ilmek'e götürür; adres telefonda saklanır, OSC ve Art-Net modülleri bundan sonra `wss://` ile bu köprü üzerinden ağa çıkar. Telefondaki **Köprü** düğmesi durumu, sertifika onay sayfasını ve **Bu köprüyü unut**'u gösterir.

Yerel ağ kapısı yalnız ilmek'in adreslerinden gelen ve anahtarı bilen bağlantıları kabul eder; anahtarsız sayfa ve el sıkışması 403 döner. `--app` telefonun döneceği ilmek adresini değiştirir (varsayılan canlı site).

- **Tarayıcı izni:** Chrome / Edge, https bir sitenin bu bilgisayardaki bir uygulamaya bağlanmasından önce bir kez **"bu cihazdaki uygulamalara erişim"** (yerel ağ erişimi) izni sorar; **İzin ver** gerekir. Reddedildiyse Köprü düğmesi bunu söyler; izin adres çubuğundaki site ayarlarından açılır. İlmek yerelden açıldıysa (`baslat.cmd`, `localhost:5180`) izin sorulmaz.
- **Güvenlik:** köprü yalnız bu bilgisayardan (127.0.0.1) bağlantı kabul eder ve yalnız ilmek'in adreslerinden (yayımlanmış site, `localhost:5180`, `localhost:4173`, `--origin` ile eklenenler) gelen sayfalara izin verir. Kaynağı belirsiz (`null`, ör. başka bir sitenin korumalı iframe'i) ya da kaynak başlığı olmayan bağlantılar reddedilir. Bağımlılığı yok: yalnız Node'un kendi `http`, `crypto` ve `dgram` modülleri; WebSocket el sıkışması ve çerçeveleri betiğin içinde yazılıdır (RFC 6455).
- **Telefon / tablet:** köprü yalnız bilgisayarda çalışır. Telefondaki tarayıcı ne UDP yollayabilir ne de güvenli (https) sayfadan ağdaki bir bilgisayara şifresiz WebSocket açabilir; OSC / Art-Net için ilmek köprünün çalıştığı bilgisayarda açılmalı. Telefon yine de TouchOSC gibi bir uygulamayla bu bilgisayardaki ilmek'e OSC gönderebilir.
- OSC 1.0 kodlayıcı / çözücü (`src/live/osc.ts`: f, i, s, d, h, T, F, N, b; iç içe bundle) ve ArtDmx paketleyici (`src/live/artnet.ts`) açık belirtimlerden yazılmış kendi kodumuzdur, birim testleriyle doğrulanır.

## Final dışa aktarma

Üst çubuktaki vurgulu **Dışa aktar** düğmesi (ya da Ctrl+E) üç kip sunar.

### MP4 · takılmasız (varsayılan)

Her kare sabit zaman adımıyla çizilir ve tarayıcının kendi **H.264** kodlayıcısıyla (WebCodecs) kodlanır; Ses modülünde çalan müzik **AAC** olarak eklenir (tarayıcıda AAC yoksa Opus). MP4 paketleyici kendi kodumuzdur (`src/export/mp4-mux.ts`; moov başta, B kareleri için ctts + düzenleme listesi). Yavaş cihazda da sonuç takılmasızdır; sekme arka planda da çalışmaya devam eder.

| Ayar           | Seçenekler                                         |
| -------------- | -------------------------------------------------- |
| Süre           | 5 / 10 / 15 / 30 / 60 sn                           |
| Çözünürlük     | 360p … 4K (cihazın kodlayıcısı izin verdiği kadar) |
| Kare hızı      | 24 / 25 / 30 / 50 / 60 fps                         |
| Video bit hızı | Otomatik ya da 2 / 5 / 8 / 12 / 20 / 35 / 50 Mbps  |
| Müzik bit hızı | 96 / 128 / 160 / 192 / 256 / 320 kbps (AAC)        |

H.264 düzeyi çözünürlük ve kare hızına göre seçilir (High → Main → Baseline). MP3 ses kullanılmaz: tarayıcılarda MP3 kodlayıcı yok; kendi MP3 kodlayıcımız için standardın Huffman tablolarını üçüncü taraf kaynaklardan almak gerekirdi. AAC, MP4'ün standart sesidir ve aynı bit hızında daha kalitelidir.

### Canlı kayıt (gerçek zamanlı)

| Ayar       | Seçenekler                                                  |
| ---------- | ----------------------------------------------------------- |
| Süre       | 5 / 10 / 15 / 30 / 60 sn (sınır: 1–60 sn)                   |
| Çözünürlük | 360p, 540p, 720p, 1080p (kısa kenar; proje en-boy oranıyla) |
| Kare hızı  | 30 / 60 fps                                                 |
| Bit hızı   | Video: Otomatik ya da 2–50 Mbps · Ses: 96–320 kbps          |
| Ses        | Ses modülü ve videonun sesi kayda girer                     |
| Baştan     | Zamanı ve sesi 0'a sarar                                    |

Kayıt gerçek zamanlıdır; süre dolunca dosya (örn. `ilmek-20261206-153012-1280x720-10s.mp4`, desteklenmiyorsa `.webm`) doğrudan indirilir, mobilde paylaşım da sunulur. Kayıt sırasında sekme önde kalmalı; arka plana alınırsa kayıt iptal edilir. Önizlemedeki kırmızı düğme hızlı kayıttır (en çok 60 sn, sesli).

### PNG dizisi · kayıpsız

Zaman sabit adımlarla ilerler; her kare tek tek çizilip **kayıpsız PNG** olarak yazılır. Cihaz yavaş olsa da sonuç takılmasızdır; parçacıklar ve geri besleme her seferinde aynı adımla çalışır.

| Ayar       | Seçenekler                                                                         |
| ---------- | ---------------------------------------------------------------------------------- |
| Süre       | 5 / 10 / 15 / 30 / 60 sn                                                           |
| Çözünürlük | 360p … 1080p, masaüstünde ekran kartı izin verirse 1440p ve 4K                     |
| Kare hızı  | 24 / 25 / 30 / 50 / 60 fps                                                         |
| Ses        | Ses modülündeki müzik ayrı `ses.wav` olarak yazılır (görüntüyle aynı süre)         |
| Hedef      | Chrome / Edge masaüstünde seçilen klasöre doğrudan; diğerlerinde ZIP (en çok 4 GB) |

Çıktı: `kare_00000.png …`, `ses.wav`, `bilgi.txt`. Kurgu programlarına "görüntü dizisi" olarak alınır. Videolar her karede proje zamanına sarılır; Ses ve Spektrum modülleri müziği o karenin anından çözümler (tarayıcı çözümleyicisiyle aynı ölçek), yani sese tepki kayıtla birebir aynıdır. Mikrofon ve kamera canlı kaynaklardır, kare kare sarılamaz.

## Çalıştırma

En kolayı: proje klasöründeki **`baslat.cmd`** dosyasına çift tıkla. Gerekirse bağımlılıkları kurar, sunucuyu başlatır ve tarayıcıda `http://localhost:5180` adresini açar. Node.js PATH'te yoksa Pinokio içindeki Node'u (`C:\pinokio\bin\miniconda`) kullanır.

Elle çalıştırmak için Node.js 18+ gerekir.

```bash
npm install
npm run dev        # geliştirme sunucusu: http://localhost:5180 (aynı ağdaki telefondan da açılır)
npm run build      # dist/index.html — tek dosya, çift tıklayarak açılır
npm run check      # biçim + lint + tip + birim testleri
```

Diğer komutlar: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run format`, `npm run build:e2e` (test kancalı derleme, `dist-e2e/`).

Örnek galerisinin küçük görselleri uygulamanın kendi çıktısıdır: `npm run build:e2e && node scripts/thumbs.mjs` (Chrome ve puppeteer-core gerekir; yalnızca geliştirmede, çıktıya girmez) `src/templates/thumbs.ts` dosyasını yeniden üretir. Modül seçicinin görselleri için aynı şekilde `node scripts/node-thumbs.mjs` `src/editor/node-thumbs.ts` dosyasını üretir (her modül örnek bir grafikte çizilir; çıktısı boş ya da kaynakla aynı kalan atlanır).

Kamera ve mikrofon tarayıcıda yalnızca `localhost` ya da HTTPS üzerinden açılır.

## Yapı

Ayrıntılı harita: [docs/MAP.md](docs/MAP.md).

```
src/
  main.ts            açılış: i18n, WebGL, modülleri başlatma
  app/               çizim döngüsü
  core/              durum, i18n, matematik, depolama, WebGL çekirdeği (core arayüzü içe aktarmaz)
  graph/             grafik modeli, değerlendirme, proje dosyası, geri al
  nodes/             modüller (özellik başına klasör: text, particles, point-cloud, source, effects, three-d, mapping, tracking, numbers, output)
  shared/sprites/    parçacık ve nokta bulutunun ortak sprite çizicisi
  editor/            düğüm alanı, panel, seçici, menüler, kısayollar
  viewer/            önizleme, PNG, tam ekran, çıkış penceresi (ikinci ekran)
  templates/         örnek projeler (templates.ts, more.ts), galeri, küçük görseller
  live/              canlı araçlar: zaman çizelgesi, sahne hafızası, OSC, Art-Net, köprü istemcisi
  net/               cihazlar arası WebRTC bağlantısı (eşleme kodu, kendi QR kodlayıcı / çözücü)
  learn/             Başla ekranı (Geçmiş, Hazır sahneler, Eğitimler), eğitim motoru, eğitim güncelleme kuralı
  library/           proje geçmişi (IndexedDB deposu, otomatik kayıt, küçük görseller)
  export/            final dışa aktarma ve hızlı kayıt
  i18n/              tr.json, en.json
  styles/            CSS
tests/               birim testleri (Vitest)
legacy/              1.0 sürümünün tek dosyası (yalnızca başvuru için)
```

## Yeni modül eklemek

1. `src/nodes/<özellik>/<ad>.ts` içinde bir `NodeDef` dışa aktar:

```ts
import type { NodeDef } from '../../core/types';
import { C, N, S } from '../../graph/params';

export const myEffect: NodeDef = {
  key: 'benimefekt', // küçük harf ASCII; kayıtlı projelerde kimlik olarak kalır
  cat: 'fx',
  ab: 'Be',
  ins: [{ t: 'img' }],
  out: 'img',
  ps: [N('mik', 0, 1, 0.5), S('mod', 2), C('renk', '#ffffff')],
  fs: `uniform float u_mik,u_mod;uniform vec3 u_renk;
void main(){vec4 c=texture(t0,vUv);o=c*u_mik;}`,
};
```

2. `src/graph/registry.ts` içindeki `ALL` listesine ekle.
3. Adı, açıklamayı, ayar adlarını ve seçenekleri `src/i18n/tr.json` ve `en.json` içine `nodes.benimefekt` altında yaz. `npm run test` eksik çeviriyi ve seçenek sayısı uyumsuzluğunu yakalar.
4. Yardımı (“?” düğmesi) iki dilde `help.benimefekt` altına yaz: `what` (ne yapar, ayrıntılı), `how` (en az iki adım: nasıl kullanılır) ve istersen `tips`. Girişler, ayarlar, seçenekler, örnek sahneler ve eğitimler yardım penceresinde tanımdan kendiliğinden listelenir. `tests/help.test.ts` yardımı eksik modülü yakalar.

Kurallar: `k` anahtarlı ayar shader'a `u_k` olarak otomatik gider. Girişler `t0, t1, t2`, bağlı mı bilgisi `h0, h1, h2`. Çıkış premultiplied alpha. Çok geçişli işler için `fs` yerine `run(n, rt)`; sayı modülleri `num(n, rt)` döndürür; GPU kaynakları `dispose` içinde bırakılır.

## Eğitim güncelleme kuralı

Eğitimler `src/learn/tutorials.ts` içinde koddur; metinleri `i18n/*.json` → `learn.tut.<anahtar>`. Kural `src/learn/policy.ts` içinde, `tests/learn.test.ts` ile zorlanır:

- Ana sürüm değişince, aynı ana sürümde 10 küçük sürüm geçince ya da modül sayısı son gözden geçirmeden bu yana 10 değişince test kırılır: eğitimler gözden geçirilir, `TUTORIAL_REVIEW` yeni sürüme ve modül sayısına çekilir.
- Eğitim sayısı uygulamayla büyür: her 60 modül için 10 eğitim (10 → 20 → 30).
- Her eğitimin kullandığı modüller kayıt defterinde, seçicileri sayfada, adım metinleri iki dilde de adım sayısı kadar olmalı.

## Kayıt

Proje localStorage'da otomatik saklanır (`ilmek.v1`). 1.0 projeleri aynen açılır; yeni ayarlar varsayılan değerini alır. Menü → "Projeyi indir" / "Proje aç" ile `.json` dosyası.

## Hakkında, sürüm notları ve yasal metinler

Menü → **Hakkında** üç sekme açar: **Hakkında** (sürüm, ışığa duyarlılık / ısınma / donanım güvenliği uyarıları, gizlilik özeti, açık standartlar ve markalar, sorumluluk reddi), **Sürüm notları** (1.0'dan bugüne bütün sürümler) ve **Yasal** (Gizlilik Politikası, KVKK Aydınlatma Metni, Kullanım Koşulları, iletişim). Güncellemeden sonraki ilk açılışta "Yenilikler" bildirimi çıkar.

- Sürüm notları `src/about/changelog.ts`: her sürüm en üste Türkçe + İngilizce (aynı satır sayısı) bir kayıt ekler; `APP_VERSION`, `package.json` sürümü ve en üstteki kayıt aynı olmalı (testle denetlenir).
- Yasal metinler `src/about/legal.ts`; değişince `node scripts/legal-html.mjs` sitedeki `privacy.html` ve `terms.html` sayfalarını yeniden üretir.
- Metinler şu gerçeklere dayanır, doğru kalmalı: ilmek hiçbir sunucuya veri göndermez (hesap, analiz, reklam, çerez, üçüncü taraf kod yok); her şey tarayıcıda (localStorage, IndexedDB, çevrimdışı önbellek) kalır; kamera / mikrofon / aygıtlar yalnız cihazda işlenir; takip kişileri tanımaz; OSC / Art-Net yalnız kullanıcının köprüsüyle ve yazdığı adreslere gider. Veri gönderen, analiz ekleyen ya da rıza gerektiren bir özellik metinlerin, `LEGAL_UPDATED`'in ve sürüm notunun güncellenmesini gerektirir.

## Lisans ve bağımlılıklar

Çalışma zamanında üçüncü taraf kod, yazı tipi ya da uzak API yok. Gürültü, SDF, matris ve rastgele sayı fonksiyonları projenin kendi uygulamasıdır (yayımlanmış algoritmalara dayanır). Geliştirme araçları (Vite, TypeScript, ESLint, Prettier, Vitest) yalnızca derlemede kullanılır, çıktıya girmez.
