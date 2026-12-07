// Sürüm notları. Her sürüm EN ÜSTE bir kayıt ekler (tr + en, aynı satır sayısı) ve APP_VERSION ile
// package.json'daki sürüm aynı olmalıdır (testle denetlenir). Bütün geçmiş uygulamada gösterilir:
// Menü › Hakkında › Sürüm notları.

export const APP_VERSION = '2.26.1';

export interface ChangelogEntry {
  version: string;
  /** yayın günü (YYYY-AA-GG); bilinmiyorsa boş */
  date: string;
  tr: string[];
  en: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.26.1',
    date: '2026-12-08',
    tr: [
      'Aramada (Ctrl+K) her komutun menülerdekiyle aynı simgesi var; eğitimler ve ayarlar da kendi simgesiyle görünür.',
      'Düzeltme: aramadaki “Dışa aktar” ve “Ekrana gönder” komutlarının açıklaması ham anahtar olarak (menu.out…) görünüyordu.',
      'Milyon Parçacık modülünün listede ve aramada küçük görseli var; varsayılan parlaklık biraz yükseltildi.',
    ],
    en: [
      'In search (Ctrl+K) every command has the same icon as in the menus; tutorials and settings show their own icons too.',
      'Fix: the descriptions of the “Export” and “Send to display” commands in search showed raw keys (menu.out…).',
      'Million Particles has a thumbnail in the module list and search; default brightness is a little higher.',
    ],
  },
  {
    version: '2.26.0',
    date: '2026-12-08',
    tr: [
      'DMX Al (yeni modül): ışık masasından (grandMA, ETC, Chamsys, QLC+, Avolites…) Art-Net ya da sACN (E1.31) ile gelen bir DMX kanalını 0–1 sayıya çevirir; çıkışı herhangi bir ayara bağlanır. Evren ve kanal seçilir, 16 bit (ince) kanallar ve yumuşatma var; sACN’de aynı evreni iki masa yollarsa yüksek öncelikli kazanır. Paket çözücüler belirtimlerden yazılmış kendi kodumuz.',
      'Köprü sACN çoklu yayın gruplarına kendisi katılır (köprüyü yeniden indirmek gerekir; eski köprüde ilmek uyarır). Köprü düğmesi masadan veri gelince “Veri geliyor ✓” olur.',
      'Yeni örnek sahne “Işık Masasıyla Sahne” ve yeni eğitim “Işık masasından kontrol (sACN / Art-Net)” (35. eğitim). Eğitimler 2.26 için gözden geçirildi.',
      'Milyon Parçacık (yeni modül, WebGPU): ekran kartında 256 bin – 4 milyon parçacık; akan girdap, galaksi, nabız atan küre ya da gezen çekim noktaları, ışık izi ve hıza göre renk. Çıkışı her efekte bağlanır. WebGPU olmayan tarayıcıda ne yapılacağını söyler. Yeni örnek: “Milyon Parçacık Galaksi”.',
    ],
    en: [
      'DMX In (new module): turns one DMX channel from a lighting desk (grandMA, ETC, Chamsys, QLC+, Avolites…) sent over Art-Net or sACN (E1.31) into a 0–1 number; wire its output to any setting. Pick universe and channel; 16-bit (fine) channels and smoothing included; with sACN the higher priority wins when two desks send the same universe. The packet decoders are our own code written from the specifications.',
      'The bridge joins sACN multicast groups by itself (download the bridge again; ilmek warns with an old one). The Bridge button turns into “Data coming in ✓” once the desk sends data.',
      'New example “Lighting Desk Scene” and new tutorial “Control from a lighting desk (sACN / Art-Net)” (35th tutorial). Tutorials were reviewed for 2.26.',
      'Million Particles (new module, WebGPU): 256 thousand to 4 million particles on the graphics card; flowing curl, galaxy, pulsing sphere or roaming attractors, light trails and speed colour. Wire its output into any effect. In a browser without WebGPU it says what to do. New example: “Million Particle Galaxy”.',
    ],
  },
  {
    version: '2.25.0',
    date: '2026-12-08',
    tr: [
      'Ekran kartı durumu: proje ayarlarında kullanılan kart artık çerçeveli bir kartta. Harici kart (NVIDIA, AMD Radeon RX …) yeşil tik ve “Harici ekran kartı · etkin” ile gösterilir; tümleşik kart sarı, yazılımla çizim kırmızı uyarıyla ve ne yapılacağıyla.',
      'Simgeli menüler: üç çizgili menüdeki ve bağlam menülerindeki her seçeneğin kendi simgesi var (yeni, aç, indir, paylaş, ayarlar, sahne kipi, sahne hafızası, görüntü gönder, ipuçları, hakkında; ayarlar, önizle, sonrasına ekle, çoğalt, bileşen yap, yardım, sil). Sil ve bağlantıyı kopar kırmızı; menüler buzlu cam görünümünde, yumuşak açılır.',
      'Daha modern yazı ve yüzeyler: Windows 11’de değişken Segoe UI, daha keskin yazı çizimi, değişen sayılarda sabit genişlikli rakamlar (yanındakiler kaymaz), ince kaydırma çubukları, düğmelerde basma ve üzerine gelme geçişleri.',
    ],
    en: [
      'Graphics card status: the card in use now sits in a framed card in project settings. A dedicated card (NVIDIA, AMD Radeon RX …) shows a green tick and “Dedicated graphics card · active”; integrated graphics is shown in amber and software drawing in red, each with what to do.',
      'Menus with icons: every option in the three-line menu and the context menus has its own icon (new, open, download, share, settings, stage mode, cues, send video, tips, about; settings, preview, add after, duplicate, make component, help, delete). Delete and unlink are red; menus have a frosted-glass look and open smoothly.',
      'More modern text and surfaces: variable Segoe UI on Windows 11, crisper text rendering, fixed-width digits for changing numbers (nothing shifts beside them), thin scrollbars, press and hover transitions on buttons.',
    ],
  },
  {
    version: '2.24.0',
    date: '2026-12-08',
    tr: [
      'Telefondan ağa çıkış: köprü node ilmek-kopru.mjs --lan ile başlatılınca yerel ağda şifreli (wss) bir kapı da açar. Bilgisayardaki ilmek’te OSC ya da Art-Net modülünün Köprü düğmesi bir QR gösterir; telefonla okut, sertifikayı bir kez onayla, “ilmek’e dön”e dokun. Telefondaki OSC ve Art-Net modülleri bundan sonra o bilgisayar üzerinden ağa çıkar.',
      'Köprü sertifikasını ve eşleme anahtarını ilk çalıştırmada kendisi üretir (kendinden imzalı ECDSA P-256; dış kütüphane yok). Yerel ağ kapısına yalnız anahtarı bilen ilmek sayfaları bağlanır; telefondaki Köprü düğmesi durumu, sertifika onay sayfasını ve “Bu köprüyü unut”u gösterir.',
    ],
    en: [
      'Network output from phones: started with node ilmek-kopru.mjs --lan, the bridge also opens an encrypted (wss) port on the local network. The Bridge button of an OSC or Art-Net module in ilmek on the computer shows a QR; scan it with the phone, accept the certificate once and tap “Go back to ilmek”. OSC and Art-Net modules on the phone then reach the network through that computer.',
      'The bridge makes its certificate and pairing key on first run (self-signed ECDSA P-256; no outside library). Only ilmek pages that know the key can use the network port; the Bridge button on the phone shows the status, the certificate page and “Forget this bridge”.',
    ],
  },
  {
    version: '2.23.0',
    date: '2026-12-08',
    tr: [
      'Sahne kipi: önizlemedeki kaydırıcı düğmesi (ya da Menü › Canlı › Sahne kipi) grafiği gizler; büyük önizleme, sahne hafızası yuvaları ve yalnız seçtiğin ayarların büyük kaydırıcıları kalır. “Önerilenleri ekle” her modülün ilk iki ayarını hazırlar, “Düzenle” ile ayar eklenir / çıkarılır; liste projeyle saklanır. Telefonda önizleme üstte, kaydırıcılar altta.',
      'Her şeyi ara (Ctrl+K ya da üst çubuktaki büyüteç): modül ekle, hazır sahne aç, eğitim başlat, komut çalıştır ya da projedeki bir ayara git. Türkçe harfler yok sayılır (isik = ışık), kelime başına öncelik verilir.',
      'Görünümler: modül panelinin başında o modülün hazır ayar takımları küçük görselleriyle durur (örnek sahnelerden çıkarılır; yazın ve dosyan korunur). “Şans” temel ayarları makul aralıkta karıştırır; masaüstünde üzerine gelince önizlenir, hepsi geri alınabilir.',
      'Düzenle ve araya ekle: alttaki düzenle düğmesi modülleri akış sırasına göre soldan sağa dizer (bileşenler birlikte taşınır, geri alınabilir). Bağlantısız bir modülü bir kablonun üstüne bırakınca kablo vurgulanır ve modül araya girer.',
      'Modül seçicide her modülün kendi küçük görseli ve ne yaptığını anlatan satırı; uygun modül yoksa yönlendiren kart. Modüle, bileşene, kabloya ve boş alana uzun basınca (farede sağ tık) aynı düzende bağlam menüsü: ayarlar, önizlemede göster, sonrasına modül ekle, çoğalt, bileşen yap, yardım, sil; kabloda araya modül ekle ve bağlantıyı kopar.',
      'Boş durum kartları: boş proje, boş zaman çizelgesi, boş geçmiş, boş arama, boş sahne hafızası ve boş kütüphane artık ne yapılacağını söyler ve tek dokunuşla ilgili eğitime ya da işe götürür.',
    ],
    en: [
      'Stage mode: the sliders button on the preview (or Menu › Live › Stage mode) hides the graph and keeps a big preview, the cue slots and big sliders for only the settings you choose. “Add suggested” prepares the first two settings of each module, “Edit” adds / removes settings; the list is saved with the project. On phones the preview sits on top and the sliders below.',
      'Search everything (Ctrl+K or the magnifier in the top bar): add a module, open an example, start a tutorial, run a command or jump to a setting in the project. Turkish letters are folded (isik = ışık) and word starts rank first.',
      'Looks: the top of a module’s panel shows that module’s preset sets with small pictures (taken from the example scenes; your text and files are kept). “Luck” shuffles the basic settings within a sensible range; on desktop hovering previews, and everything can be undone.',
      'Tidy and insert: the tidy button at the bottom lays modules out left to right in flow order (components move together, undoable). Dropping an unconnected module onto a wire highlights the wire and inserts the module.',
      'The module picker shows each module’s own small picture and a line about what it does; when nothing fits, a card points the way. Long-press (right-click with a mouse) on a module, component, wire or empty space opens a context menu in the same order: settings, show in preview, add module after, duplicate, make component, help, delete; on a wire, insert a module and unlink.',
      'Empty-state cards: an empty project, timeline, history, search, cue list or library now says what to do and takes you to the matching tutorial or action in one tap.',
    ],
  },
  {
    version: '2.22.0',
    date: '2026-12-07',
    tr: [
      'Sade menü: üç çizgili menü üç başlıkta toplandı (Proje, Canlı, Yardım). Ekranda kendi düğmesi olan “Görüntü kaydet” (önizlemedeki fotoğraf makinesi) ve “Bileşen yap” (modül paneli) menüden çıktı.',
      'Sade panel: modül panelinde önce temel ayarlar görünür (gruplu modülde ilk üç grup, grupsuz modülde ilk altı ayar). Kalanlar “Daha fazla ayar” altında; başlık oradaki değiştirilmiş ayarları sayar, açık / kapalı durumu modül türüne göre hatırlanır. Eğitim oradaki bir ayarı gösterirken bölüm kendiliğinden açılır.',
      'Boş proje kartı: “Yeni boş proje” artık “Ne yapmak istiyorsun?” sorusuyla açılır: altı başlangıç (hareketli yazı, parçacık, görüntü efekti, ritimle VJ, 3B mapping, soyut desen), bütün örnekler ya da boş başla. Modül eklenince kart kendiliğinden kalkar.',
    ],
    en: [
      'Simpler menu: the three-line menu is grouped under three headings (Project, Live, Help). “Save image” (the camera on the preview) and “Make component” (module panel) have their own buttons, so they left the menu.',
      'Simpler panel: a module’s panel shows the basic settings first (the first three groups in grouped modules, the first six settings otherwise). The rest sit under “More settings”; its header counts the changed settings inside, and its open / closed state is remembered per module type. When a tutorial points at a setting there, the section opens by itself.',
      'Blank project card: “New blank project” now opens with “What do you want to make?”: six starting points (moving text, particles, image effect, beat VJ, 3D mapping, abstract pattern), all examples, or start empty. The card goes away once a module is added.',
    ],
  },
  {
    version: '2.21.0',
    date: '2026-12-07',
    tr: [
      'Uzak Görüntü: telefonun (ya da başka bir cihazın) kamerası aynı yerel ağdan doğrudan ilmek’e gelir. Modülde “Telefonla eşle” bir QR gösterir; telefonla okut, kaynağı seç (arka / ön kamera ya da o cihazdaki ilmek çıkışı), cevap QR’ını bilgisayarın kamerasına göster ya da kodu yapıştır. Telefondan Menü › “Görüntü gönder” de aynı işi yapar.',
      'Bağlantı tarayıcının kendi WebRTC’siyle kurulur: sunucu, STUN ya da TURN yok; görüntü iki cihaz arasında şifreli gider, hiçbir yere kaydedilmez. QR kodlayıcı ve çözücü (Reed–Solomon hata düzeltmeli) kendi kodumuzdur; yeni örnek sahne “Telefon Kamerasıyla Neon”, yeni eğitim “Telefonu kamera yap” (34. eğitim).',
      'Canlı 4K: proje ayarlarında 1440p ve 4K artık canlıda da seçilebilir (bilgisayarda, ekran kartı izin verdikçe); ikinci ekran / projektör çıkışı 4K televizyonu tam çözünürlükte sürer. Telefon ve tablette canlı kalite 1080p’de kalır; 4K proje orada 1080p açılır, dosyadaki değer korunur.',
      'Sade menü: final dışa aktar (üst çubuktaki düğme), ekrana gönder (önizlemedeki ekran düğmesi ve Çıkış modülü) ve zaman çizelgesi (alt çubuk) kendi düğmelerinden açıldığı için üç çizgili menüden çıkarıldı.',
    ],
    en: [
      'Remote Video: a phone’s (or another device’s) camera comes straight into ilmek over the same local network. “Pair a phone” in the module shows a QR code; scan it with the phone, pick the source (back / front camera or that device’s ilmek output) and show the answer QR to the computer’s camera, or paste the code. Menu › “Send video” on the phone does the same.',
      'The connection uses the browser’s own WebRTC: no server, STUN or TURN; video goes encrypted between the two devices and is never stored. The QR encoder and decoder (with Reed–Solomon error correction) are our own code; new example scene “Neon from a Phone Camera”, new tutorial “Phone as a camera” (34th tutorial).',
      'Live 4K: 1440p and 4K can now be chosen live in project settings (on computers, as far as the graphics card allows); the second screen / projector output drives a 4K TV at full resolution. Phones and tablets stay at 1080p live; a 4K project opens at 1080p there and the saved value is kept.',
      'Simpler menu: final export (the button in the top bar), send to display (the screen button on the preview and the Output module) and the timeline (bottom bar) have their own buttons, so they were removed from the three-line menu.',
    ],
  },
  {
    version: '2.20.0',
    date: '2026-12-07',
    tr: [
      'Bileşenler: birlikte çalışan modülleri tek kutuda topla. Menü › “Bileşen yap” ya da modül panelindeki “Bileşen yap”: seçili modül ve onu besleyen zincir hazır seçili gelir, dokunarak düzeltip çubuktan onaylarsın. Kutunun girişleri, çıkışları ve dışarıdan gelen ayar kabloları içerideki bağlantılardan kendiliğinden çıkar; kutuda ana çıkışın canlı önizlemesi görünür.',
      'Bileşen paneli: ad, “Ayar seç” listesinden seçilen ayarlar tek yerde (kaydırıcı, bağlama, anahtar kare aynen çalışır), içini aç / kapat, grubu çöz, çoğalt, sil (geri alınabilir). Açık bileşen bir çerçeveyle sarılır, çerçeve başlığından hepsi birlikte taşınır. Kabloyu kutuya bırakınca türü uyan giriş ya da yayımlanan sayı ayarları listelenir.',
      'Bileşen kütüphanesi: “Kütüphaneye kaydet” ile bu cihazda saklanır, Modül ekle › Bileşenler sekmesinden her projeye eklenir. Dört hazır bileşen: VHS bant, Neon çizgi, Kaleydo izi, Yumuşak ritim. Bileşenler projeyle, paylaşım bağlantısıyla ve geri al geçmişiyle birlikte saklanır.',
      'Yeni örnek sahne “Bileşenli VJ Zinciri”, yeni eğitim “Bileşen” (33. eğitim) ve bileşen yardımı. Telefonda seçme çubuğu alttaki düğmelerin yerine geçer; düğüm alanı odakla kendiliğinden kaymaz.',
    ],
    en: [
      'Components: pack modules that work together into one box. Menu › “Make component”, or “Make component” in a module’s panel: the selected module and the chain feeding it come pre-picked; tap to adjust and confirm in the bar. The box’s inputs, outputs and incoming setting wires come from the connections automatically; the box shows a live preview of its main output.',
      'Component panel: name, the settings picked in “Pick settings” in one place (sliders, linking and keyframes work as usual), open / close inside, ungroup, duplicate, delete (undoable). An open component is wrapped in a frame; drag its header to move everything together. Dropping a wire on the box lists the matching inputs or published number settings.',
      'Component library: “Save to library” keeps it on this device; add it to any project from Add module › Components. Four built-ins: VHS tape, Neon lines, Kaleido trail, Smooth beat. Components are saved with the project, share links and undo history.',
      'New example scene “Component VJ Chain”, new tutorial “Components” (33rd tutorial) and component help. On phones the picking bar replaces the bottom buttons; the node area no longer scrolls by itself on focus.',
    ],
  },
  {
    version: '2.19.0',
    date: '2026-12-07',
    tr: [
      'Zaman çizelgesi şeridine oynatma denetimi: başa sar, bir kare geri, oynat / duraklat, bir kare ileri ve hız (0,1× – 2×). Kısayollar: Boşluk, virgül / nokta (kare adımı), < > (hız).',
      'Yavaş çekim gerçek: zaman, anahtar kareler, LFO’lar ve parçacık, geri besleme, tepkime, zaman tüneli, optik akış gibi simülasyonlar aynı oranda yavaşlar. Kare adımı simülasyonu tam bir kare ilerletir.',
      'Ses ve video dosyaları artık projeyle birlikte duraklar, yavaşlar (perde korunur) ve kare kare ilerler. Duran video her karede yeniden yüklenmez (daha az pil).',
      'Bir Klavye modülüne atanmış tuş (Boşluk dahil) uygulama kısayolu olarak çalışmaz; canlı gösteride oynatma yanlışlıkla durmaz. Zaman çizelgesi eğitimine yavaş çekim ve kare kare adımları eklendi.',
    ],
    en: [
      'Playback controls on the timeline strip: rewind, one frame back, play / pause, one frame forward and speed (0.1× – 2×). Shortcuts: Space, comma / period (frame step), < > (speed).',
      'Real slow motion: time, keyframes, LFOs and simulations such as particles, feedback, reaction, time tunnel and optical flow all slow down together. A frame step advances simulations by exactly one frame.',
      'Audio and video files now pause, slow down (pitch kept) and step frame by frame with the project. A paused video is no longer re-uploaded every frame (less battery).',
      'A key assigned to a Keyboard module (Space included) no longer works as an app shortcut, so playback cannot stop by accident during a live show. The timeline tutorial gains slow-motion and frame-step steps.',
    ],
  },
  {
    version: '2.18.0',
    date: '2026-12-07',
    tr: [
      'Her modülde “?” yardım düğmesi: modülün ne yaptığı, adım adım nasıl kullanıldığı, ipuçları, girişleri ve çıkışı, bütün ayarları (aralık, seçenekler, açıklama), onu kullanan örnek sahneler ve öğreten eğitimler. Ayar panelinin başlığında, açıklamanın altında ve modül ekleme listesinde (eklemeden önce okumak için).',
      'Hız Bulanıklığı’na “Gerçek hareket”: her pikselin bir önceki kareden bu yana nereye gittiği ölçülür ve yalnız o yönde, o kadar bulandırılır. Hızlı nesne uzun, yavaş nesne kısa iz bırakır; duran yerler keskin kalır; iz nesnenin kenarından taşar. Miktar sinema kamerası gibi deklanşör açısıdır (180° doğal); görünüm kare hızından bağımsızdır.',
      'Zaman Tüneli’nin “Zaman haritası” modu yardımda açıklandı: ikinci girişin parlaklığı her pikselin kaç kare geçmişten gösterileceğini seçer.',
      'Yeni örnek sahne: Doğal Hareket Bulanıklığı. Telefonda ayar panelinin başlığı dar ekrana sığar.',
    ],
    en: [
      'A “?” help button on every module: what it does, step-by-step how to use it, tips, its inputs and output, every setting (range, options, description), example scenes using it and tutorials teaching it. In the settings panel header, under the description and in the add-module list (to read before adding).',
      'Motion Blur gets “Real motion”: where each pixel moved since the previous frame is measured and it is blurred only in that direction, by that much. Fast objects leave long streaks, slow ones short; still areas stay sharp; the streak extends past the object’s edge. The amount is a shutter angle like a film camera (180° natural); the look does not depend on frame rate.',
      'The Time Tunnel “Time map” mode is explained in help: the second input’s brightness picks how many frames back each pixel shows.',
      'New example scene: Natural Motion Blur. On phones the settings panel header fits narrow screens.',
    ],
  },
  {
    version: '2.17.0',
    date: '2026-12-07',
    tr: [
      'Menüye Hakkında bölümü eklendi: sürüm, ışığa duyarlılık, ısınma ve donanım güvenliği uyarıları, kullanılan açık standartlar ve markalar.',
      'Sürüm notları: ilk sürümden bugüne bütün değişiklikler uygulamanın içinde. Güncellemeden sonraki ilk açılışta “Yenilikler” bildirimi çıkar.',
      'Gizlilik Politikası, KVKK Aydınlatma Metni, Kullanım Koşulları ve iletişim adresi eklendi; sitede ayrı sayfa olarak da yayımlandı (privacy.html, terms.html). Kısaca: ilmek hiçbir kişisel veri toplamaz, her şey tarayıcınızda kalır.',
    ],
    en: [
      'New About section in the menu: version, photosensitivity, heat and hardware safety warnings, the open standards used and trademarks.',
      'Release notes: every change since the first version, inside the app. The first launch after an update shows a “What’s new” notice.',
      'Added the Privacy Policy, the KVKK information notice, the Terms of Use and a contact address, also published as pages on the site (privacy.html, terms.html). In short: ilmek collects no personal data; everything stays in your browser.',
    ],
  },
  {
    version: '2.16.0',
    date: '2026-12-07',
    tr: [
      'OSC modülü: ağdaki programlarla (Resolume, QLab, TouchOSC, ışık masaları, Max, Pure Data) sayı alıp verir. Adres öğrenme, sonda * ile önek eşleme, alt–üst aralığı, tam sayı gönderme.',
      'Art-Net (LED) modülü: görüntüyü LED şeride, panele, LED duvara ya da DMX ışıklara eşler. Yılan döşeme, alttan başlama, renk sırası (RGB, GRB / WS2812, BGR, RGBW), evrenler, parlaklık, gönderme hızı; çıkışı LED önizlemesidir.',
      'ilmek köprüsü (ilmek-kopru.mjs): tarayıcının gönderemediği UDP paketlerini aktaran, bağımlılıksız küçük program. Yalnız bu bilgisayardan ve ilmek’in adreslerinden bağlantı kabul eder. Chrome’un yerel ağ izni reddedildiyse nasıl açılacağı söylenir.',
      'Adres ve IP alanları tek satır. 5 hazır sahne ve “OSC ve Art-Net” eğitimi.',
    ],
    en: [
      'OSC module: sends and receives numbers with programs on the network (Resolume, QLab, TouchOSC, lighting desks, Max, Pure Data). Address learning, trailing * prefix matching, low–high range, whole-number sending.',
      'Art-Net (LED) module: maps the image onto an LED strip, panel, LED wall or DMX lights. Snake layout, start at bottom, color order (RGB, GRB / WS2812, BGR, RGBW), universes, brightness, send rate; its output previews the LEDs.',
      'ilmek bridge (ilmek-kopru.mjs): a small program with no dependencies that relays the UDP packets browsers cannot send. It accepts connections only from this computer and from ilmek’s addresses. If Chrome’s local network permission was denied, you are told how to turn it on.',
      'Address and IP fields are single-line. 5 ready-made scenes and the “OSC and Art-Net” tutorial.',
    ],
  },
  {
    version: '2.15.0',
    date: '2026-12-07',
    tr: [
      'Seri (Arduino) modülü: USB’deki Arduino, ESP32, micro:bit gibi kartlardan satır satır gelen sayıları okur (sütun, alt–üst aralığı, yumuşatma) ya da karta değer gönderir (LED, servo, röle). İzin verilen kart sonraki açılışta sormadan bağlanır.',
      'Galeride “Arduino (USB)” etiketi, 4 hazır sahne ve “Arduino ile görüntü” eğitimi.',
    ],
    en: [
      'Serial (Arduino) module: reads numbers sent line by line from boards on USB such as Arduino, ESP32 or micro:bit (column, low–high range, smoothing), or sends values to the board (LED, servo, relay). A board you allowed reconnects without asking next time.',
      '“Arduino (USB)” tag in the gallery, 4 ready-made scenes and the “Visuals with Arduino” tutorial.',
    ],
  },
  {
    version: '2.14.0',
    date: '2026-12-07',
    tr: [
      'MIDI Çıkış modülü: herhangi bir sayıyı CC ya da eşikle tetiklenen nota olarak başka programa veya aygıta gönderir.',
      'MIDI saati: ilmek dörtlük başına 24 vuruşluk saat gönderebilir (zaman damgalı, kare hızı düşse de düzgün; oynat / duraklat başla / dur olur). Ritim modülü DAW’dan gelen MIDI saatine eşitlenebilir.',
      '4 hazır sahne ve “MIDI ile başka programları sür” eğitimi.',
    ],
    en: [
      'MIDI Out module: sends any number to another program or device as a CC or a threshold-triggered note.',
      'MIDI clock: ilmek can send a 24-pulses-per-quarter clock (timestamped, steady even when the frame rate drops; play / pause become start / stop). The Beat module can follow MIDI clock from a DAW.',
      '4 ready-made scenes and the “Drive other programs with MIDI” tutorial.',
    ],
  },
  {
    version: '2.13.0',
    date: '2026-12-07',
    tr: [
      'glTF 2.0 içe aktarma: .glb ve gömülü .gltf modeller Geometri modülüyle açılır (kendi okuyucumuz; düğüm dönüşümleri, aynalı modeller).',
      'Sıkıştırılmış ya da dış dosyalı modellerde ne yapılacağını söyleyen açık hata mesajları.',
    ],
    en: [
      'glTF 2.0 import: .glb and embedded .gltf models open in the Geometry module (our own reader; node transforms, mirrored models).',
      'Clear error messages that say what to do with compressed models or models with external files.',
    ],
  },
  {
    version: '2.12.0',
    date: '2026-12-07',
    tr: [
      'Bükücü modülü: 3B biçimi gürültüyle dalgalandırır, şişirir, burar, eğer, yüzlerine ayırıp patlatır. GPU’da çalışır, gölgelerle uyumludur.',
      'Yerleşik şekiller bükülünce pürüzsüz kalsın diye sık bölünmüş ağlar. 4 hazır sahne ve “Biçim bükme” eğitimi.',
    ],
    en: [
      'Deformer module: ripples a 3D shape with noise, inflates, twists, bends, and explodes it into its faces. Runs on the GPU and works with shadows.',
      'Densely subdivided built-in shapes so they stay smooth when bent. 4 ready-made scenes and the “Bending shapes” tutorial.',
    ],
  },
  {
    version: '2.11.0',
    date: '2026-12-07',
    tr: [
      'Render ışıkları ve gölgeleri: dolgu ışığı, düşüşlü nokta ışık, yumuşak gölge, ışıklı zemin ve görüntünün üstüne bindirilecek gölge yakalayıcı.',
      'Geometri’de “Zemin ızgarası” dizilimi. 4 hazır sahne ve “Işık ve gölge” eğitimi.',
      'Düzeltme: zaman çizelgesi açıkken tam ekranda bildirim uzuyordu.',
    ],
    en: [
      'Render lights and shadows: fill light, point light with falloff, soft shadows, a lit floor and a shadow catcher to lay over footage.',
      '“Floor grid” layout in Geometry. 4 ready-made scenes and the “Light and shadow” tutorial.',
      'Fixed: notices stretched in fullscreen while the timeline was open.',
    ],
  },
  {
    version: '2.10.0',
    date: '2026-12-07',
    tr: [
      'Zaman çizelgesi: herhangi bir ayarı anahtar karelerle zamana bağla (yumuşak geçişler, döngü ya da tek sefer). Panelde ◆ düğmesi ve küçük zaman kaydırıcısı.',
      '4 hazır sahne ve “Zaman çizelgesi” eğitimi.',
    ],
    en: [
      'Timeline: tie any setting to time with keyframes (eased transitions, loop or once). ◆ button and a small time slider in the panel.',
      '4 ready-made scenes and the “Timeline” tutorial.',
    ],
  },
  {
    version: '2.9.0',
    date: '2026-12-07',
    tr: [
      'Çoklu çıkış: birden çok Çıkış modülü, her biri ayrı pencereye / ekrana / projektöre. “Her çıkışı ayrı ekrana yerleştir” ve “Ekranları tanıt”.',
      'Projektör Bölme modülü: geniş görüntüyü projektörlere paylaştırır, örtüşen bölgede kenar harmanlama yapar. 32:9 ve 48:9 en-boy oranları.',
      '4 hazır sahne ve “Çoklu projektör” eğitimi.',
    ],
    en: [
      'Multiple outputs: several Output modules, each to its own window / screen / projector. “Place each output on its own screen” and “Identify screens”.',
      'Projector Split module: shares a wide image across projectors with edge blending in the overlap. 32:9 and 48:9 aspect ratios.',
      '4 ready-made scenes and the “Multiple projectors” tutorial.',
    ],
  },
  {
    version: '2.8.0',
    date: '2026-12-07',
    tr: [
      '3B mapping: projektör kalibrasyonu (modelin köşelerini gerçek nesneye eşle), 8 mapping efekti, kaplama ve veri haritaları, Test Deseni.',
      'Izgara Bükme (kenar harmanlamalı) ve Çokgen Maske; noktalar önizlemede sürüklenerek düzenlenir.',
      'Yüklenen dosyalar (model, görsel, video, ses, LUT) cihazda saklanır, proje açılınca geri gelir.',
      '13 mapping ve 5 takip sahnesi; 3B mapping, hareket takibi ve kavisli yüzey eğitimleri. Hazır sahneler proje ayarlarından Başla ekranına taşındı.',
    ],
    en: [
      '3D mapping: projector calibration (match the model’s corners to the real object), 8 mapping effects, texture and data maps, Test Pattern.',
      'Mesh Warp (with edge blending) and Polygon Mask; points are edited by dragging in the preview.',
      'Loaded files (models, images, videos, audio, LUTs) are kept on the device and come back when the project opens.',
      '13 mapping and 5 tracking scenes; 3D mapping, motion tracking and curved surface tutorials. Ready-made scenes moved from project settings to the Start screen.',
    ],
  },
  {
    version: '2.7.0',
    date: '2026-12-07',
    tr: [
      'Takip modülleri: hareket, kişi, el / ten rengi, renk ve seçilen nesne takibi (klasik görüntü işleme, yapay zekâ modeli yok). Takip Verisi modülü konumu, boyu ve doluluğu sayıya çevirir.',
      'Proje ayarlarında ekran kartının adı; MP4’te donanım kodlayıcı öncelikli.',
    ],
    en: [
      'Tracking modules: motion, person, hand / skin tone, color and picked-object tracking (classical image processing, no AI model). The Track Data module turns position, size and coverage into numbers.',
      'The graphics card’s name in project settings; MP4 export tries the hardware encoder first.',
    ],
  },
  {
    version: '2.6.0',
    date: '2026-12-07',
    tr: [
      'Kare kare MP4 dışa aktarma: H.264 video ve AAC ses, kendi MP4 paketleyicimizle; takılma olmadan.',
      'Video ve ses bit hızı seçimi (canlı kayda da uygulanır).',
    ],
    en: [
      'Frame-by-frame MP4 export: H.264 video and AAC audio with our own MP4 muxer, without stutter.',
      'Video and audio bitrate choice (also applies to live recording).',
    ],
  },
  {
    version: '2.5.0',
    date: '2026-12-07',
    tr: [
      'Başla ekranı: Geçmiş, Hazır sahneler ve Eğitimler sekmeleri.',
      'Proje geçmişi: projeler küçük görselleriyle bu cihazda otomatik saklanır; aç, yeniden adlandır, indir, sil (silme geri alınabilir).',
    ],
    en: [
      'Start screen: History, Ready-made scenes and Tutorials tabs.',
      'Project history: projects are saved automatically on this device with thumbnails; open, rename, download, delete (deleting can be undone).',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-07',
    tr: [
      'OBJ model içe aktarma (kendi okuyucumuz).',
      'Optik Akış modülü: görüntüdeki hareketin yönünü ve hızını çıkarır.',
      '7 yeni hazır sahne.',
    ],
    en: [
      'OBJ model import (our own reader).',
      'Optical Flow module: extracts the direction and speed of motion in the image.',
      '7 new ready-made scenes.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-07',
    tr: [
      'Özel Shader (GLSL) modülü ve Köşe Sabitle (projeksiyonu yüzeye oturtma).',
      'Sahne hafızası: 8 yuva, yumuşak geçişle çağırma.',
      'Bağlantıyla paylaşma (sunucusuz), oyun kumandası, ekran yakalama, çevrimdışı çalışma ve ana ekrana ekleme (PWA).',
      '“Projeksiyon ve sahne hafızası” eğitimi.',
    ],
    en: [
      'Custom Shader (GLSL) module and Corner Pin (fit the projection to a surface).',
      'Scene memory: 8 slots, recalled with smooth transitions.',
      'Sharing by link (no server), gamepad, screen capture, offline use and add to home screen (PWA).',
      '“Projection and scene memory” tutorial.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-07',
    tr: [
      'Particular düzeyinde parçacıklar: hazır ayarlar, yeni yayıcılar (ızgara, küre yüzeyi, disk, 3B model), dönme, küresel alan ve duvarlar.',
      'Ömür eğrileri (boyut, opaklık), üç renkli ömür geçişi, kaldırma, akışkanlık, sürü davranışı, parçacık gölgesi, sis ve yakın / uzak solma.',
      '“Akışkan 3B model” eğitimi; telefonda Öğren ekranı sekmeli ve kırpılmıyor.',
    ],
    en: [
      'Particular-level particles: presets, new emitters (grid, sphere surface, disc, 3D model), spin, spherical field and walls.',
      'Over-life curves (size, opacity), a three-color life gradient, buoyancy, fluid flow, flocking, particle shadows, fog and near / far fading.',
      '“Fluid 3D model” tutorial; on phones the Learn screen has tabs and is no longer clipped.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-06',
    tr: [
      'Renk modülleri: Seviyeler, Renk Tekerleri, Seçici Renk, Gradyan Haritası, Pozlama, LUT (.cube dosyası da).',
      'Materyal modülleri: Normal Harita, Işık, Malzeme, Yanardöner, Prizma, Cam; Render’da PBR ve materyal seçimi. Anahtar ve Biriktir modülleri.',
      'Eğitim düzeltmeleri, otomatik oynat, temel ve proje seviyeleri; 20 eğitim.',
    ],
    en: [
      'Color modules: Levels, Color Wheels, Selective Color, Gradient Map, Exposure, LUT (including .cube files).',
      'Material modules: Normal Map, Light, Material, Iridescent, Prism, Glass; PBR and material choice in Render. Switch and Accumulate modules.',
      'Tutorial fixes, autoplay, basic and project levels; 20 tutorials.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-06',
    tr: [
      'Baştan yazıldı (TypeScript + WebGL2): 57 modül, düğüm alanı, telefonda ve bilgisayarda aynı uygulama.',
      'İkinci ekrana / projeksiyona canlı çıkış; sesli final video dışa aktarma (1–60 sn, 360p–1080p).',
      'Parçacık izleri ve alt yayıcılar; kare kare kayıpsız PNG + WAV dışa aktarma (1440p ve 4K dahil); Frekans modülü.',
      'Öğren ekranı ve kodla yazılmış adım adım eğitimler; bağlantı türlerine göre şekiller ve akış animasyonu; 54 örnekli galeri.',
    ],
    en: [
      'Rewritten from scratch (TypeScript + WebGL2): 57 modules, a node canvas, the same app on phones and computers.',
      'Live output to a second screen / projector; final video export with sound (1–60 s, 360p–1080p).',
      'Particle trails and sub-emitters; frame-by-frame lossless PNG + WAV export (including 1440p and 4K); Frequency module.',
      'Learn screen with step-by-step tutorials written as code; port shapes by connection type and flow animation; a gallery of 54 examples.',
    ],
  },
  {
    version: '1.0.0',
    date: '',
    tr: [
      'İlk sürüm: tek HTML dosyasında, düğüm tabanlı gerçek zamanlı görsel araç; temel kaynaklar, efektler, 3B ve sessiz video kaydı. 1.0 projeleri sonraki sürümlerde aynen açılır.',
    ],
    en: [
      'First version: a node-based real-time visual tool in a single HTML file; basic sources, effects, 3D and silent video recording. 1.0 projects open unchanged in later versions.',
    ],
  },
];
