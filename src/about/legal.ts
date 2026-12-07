// Yasal metinler: Gizlilik Politikası, KVKK Aydınlatma Metni ve Kullanım Koşulları.
// Menü › Hakkında › Yasal altında gösterilir (Türkçede Türkçe, öbür dillerde İngilizce) ve
// scripts/legal-html.mjs ile public/privacy.html + public/terms.html olarak yayımlanır (bu dosya değişince çalıştır).
//
// Metinlerin dayandığı gerçekler (uygulama değişince doğru kalmalı; değişirse metni, LEGAL_UPDATED'i ve sürüm notunu güncelle):
// - ilmek hiçbir sunucuya veri göndermez: hesap, analiz (istatistik), reklam, çerez, çökme raporu, üçüncü taraf kod yok;
// - projeler, ayarlar, eğitim ilerlemesi localStorage'da; proje geçmişi ve yüklenen dosyalar IndexedDB'de; uygulama
//   dosyaları çevrimdışı çalışmak için service worker önbelleğinde; hepsi yalnız kullanıcının tarayıcısında;
// - kamera, mikrofon ve ekran yakalama yalnız kullanıcı başlatınca açılır, görüntü / ses cihaz belleğinde kare kare
//   işlenir; takip modülleri hareket / renk / ten rengi algılar, kimlik tanımaz (biyometrik eşleme yok);
// - MIDI, USB seri kapı, oyun kumandası, klavye ve dokunma yalnız cihazda okunur;
// - OSC / Art-Net yalnız kullanıcının kendi bilgisayarında çalışan köprü üzerinden, kullanıcının yazdığı adreslere gider;
// - paylaşım bağlantısı projeyi adresin # kısmında taşır (sunucuya gitmez); yüklenen dosyaları içermez;
// - cihaz eşleme (Uzak Görüntü): WebRTC, iceServers boş (STUN/TURN yok), yalnız yerel ağ, eşleme kodu kullanıcı elinde
//   (QR / kopyala); görüntü iki cihaz arasında DTLS-SRTP ile şifreli gider, kaydedilmez;
// - site GitHub Pages'te barınır: sayfa açılınca GitHub, IP adresi gibi teknik kayıtları kendi sorumluluğunda işler.
// Açık rızaya dayanan işleme yoktur; bu yüzden rıza formu gösterilmez.

export const LEGAL_CONTACT = 'info@logspace.xyz';
export const LEGAL_UPDATED = '2026-12-07';
export const SITE_URL = 'https://thelogspace.github.io/Movestic-Pro/';

export interface LegalSection {
  h: string;
  p: string[];
}
export interface LegalDoc {
  id: 'privacy' | 'kvkk' | 'terms';
  title: string;
  sub: string;
  sections: LegalSection[];
}

const TR: LegalDoc[] = [
  {
    id: 'privacy',
    title: 'Gizlilik Politikası',
    sub: 'Hangi bilgilerin nerede kaldığı',
    sections: [
      {
        h: 'Kısaca',
        p: [
          'ilmek hiçbir kişisel veri toplamaz, bize ya da başka birine göndermez. Hesap, üyelik, reklam, analiz (istatistik), çerez, çökme raporu veya üçüncü taraf yazılım yoktur. ilmek tarayıcınızda çalışır; bir kez açıldıktan sonra internet bağlantısı olmadan da kullanılabilir.',
        ],
      },
      {
        h: 'Tarayıcınızda kalan bilgiler',
        p: [
          'Açık projeniz, kütüphaneye kaydettiğiniz bileşenler, dil ve dışa aktarma tercihleriniz, ipuçlarının görülüp görülmediği ve eğitim ilerlemeniz tarayıcınızın yerel depolamasında (localStorage) saklanır.',
          'Proje geçmişiniz (kaydettiğiniz ve kaydetmediğiniz son projeler, küçük görselleriyle) ve projelere yüklediğiniz dosyalar (görsel, video, ses, 3B model, LUT) tarayıcınızın kendi veritabanında (IndexedDB) tutulur.',
          'Uygulamanın kendi dosyaları çevrimdışı çalışabilmesi için tarayıcı önbelleğine alınır.',
          'Bu bilgilerin hiçbiri cihazınızdan çıkmaz. Başla › Geçmiş ekranından projeleri tek tek silebilir ya da tarayıcınızın site verilerini temizleyerek hepsini kaldırabilirsiniz.',
        ],
      },
      {
        h: 'Kamera, mikrofon ve ekran',
        p: [
          'Kamera, mikrofon ve ekran yakalama yalnızca ilgili modülü siz başlattığınızda ve tarayıcınız izin istedikten sonra açılır. Görüntü ve ses cihazınızın belleğinde kare kare işlenir; siz dışa aktarmadıkça kaydedilmez ve hiçbir yere gönderilmez.',
          'Takip modülleri hareketi, rengi, ten rengini ve seçtiğiniz nesneyi klasik görüntü işlemeyle algılar. Kişileri tanımaz, yüz ya da başka biyometrik eşleme yapmaz.',
        ],
      },
      {
        h: 'Bağlı aygıtlar ve ağ',
        p: [
          'MIDI aygıtları, USB ile bağlanan kartlar (Arduino gibi), oyun kumandası, klavye ve dokunma yalnızca cihazınızda okunur. Tarayıcı bir aygıta erişmeden önce izin ister.',
          'OSC ve Art-Net modülleri, verileri yalnızca kendi bilgisayarınızda çalıştırdığınız ilmek köprüsü üzerinden ve yalnızca sizin yazdığınız ağ adreslerine gönderir. Bu veriler bize ulaşmaz.',
          'Uzak Görüntü ve “Görüntü gönder” ile iki cihazınızı eşlediğinizde görüntü, tarayıcının WebRTC özelliğiyle yalnızca bu iki cihaz arasında, aynı yerel ağ üzerinden ve şifreli olarak gider. Eşleme kodu QR kod ya da kopyala / yapıştır ile sizin elinizle aktarılır; arada sunucu yoktur, görüntü kaydedilmez ve bize ulaşmaz. Bağlantıyı istediğiniz an kesebilirsiniz.',
          'Dışa aktardığınız video, görüntü ve proje dosyaları yalnızca sizin seçtiğiniz yere kaydedilir.',
        ],
      },
      {
        h: 'Bağlantıyla paylaşma',
        p: [
          'Bağlantıyla paylaştığınızda proje, bağlantının # işaretinden sonraki kısmına yazılır; bu kısım sunucuya gönderilmez, bağlantıyı açan kişinin tarayıcısında çözülür. Yüklediğiniz dosyalar bağlantıya girmez. Bağlantıyı kime vereceğinize siz karar verirsiniz; projeye yazdığınız metinler bağlantıyı açan herkes tarafından görülebilir.',
        ],
      },
      {
        h: 'Barındırma (GitHub Pages)',
        p: [
          'ilmek’in sitesi GitHub Pages üzerinde barınır. Sayfayı açtığınızda tarayıcınızın IP adresi ve teknik bilgileri, sayfayı size iletmek ve güvenliği sağlamak amacıyla GitHub tarafından kendi gizlilik bildirimine göre ve kendi sorumluluğunda işlenir. Bu kayıtlara erişimimiz yoktur.',
        ],
      },
      {
        h: 'Çocuklar',
        p: [
          'ilmek, çocuklar dahil hiçbir kullanıcıdan kişisel veri toplamaz. Işığa duyarlılık uyarısı ve kamera / mikrofon kullanımı nedeniyle çocukların ebeveyn gözetiminde kullanması önerilir.',
        ],
      },
      {
        h: 'Açık rıza',
        p: [
          'ilmek’te açık rızanıza dayanan bir veri işleme yoktur; bu yüzden sizden açık rıza istenmez. İleride rızaya dayanan bir özellik eklenirse ayrı bir metinle ve isteğe bağlı olarak sorulur.',
        ],
      },
      {
        h: 'Değişiklikler ve iletişim',
        p: [
          'Bu politika değişirse güncel hali uygulamada yayımlanır; önemli değişiklikler sürüm notlarında belirtilir.',
          `Sorularınız için: ${LEGAL_CONTACT}`,
        ],
      },
    ],
  },
  {
    id: 'kvkk',
    title: 'KVKK Aydınlatma Metni',
    sub: '6698 sayılı Kanun m. 10 uyarınca',
    sections: [
      {
        h: 'Veri sorumlusu',
        p: [
          `Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) m. 10 uyarınca veri sorumlusu sıfatıyla LogSpace tarafından hazırlanmıştır. İletişim: ${LEGAL_CONTACT}`,
        ],
      },
      {
        h: 'İşlenen kişisel veriler',
        p: [
          'ilmek uygulaması kişisel veri toplamaz ve sizin başlattığınız bağlantılar (köprü, cihaz eşleme) dışında cihazınızdan dışarı hiçbir veri göndermez. Projeleriniz, ayarlarınız, yüklediğiniz dosyalar ile kamera, mikrofon ve bağlı aygıtlardan gelen veriler yalnızca kendi cihazınızda işlenir ve tarafımıza ulaşmaz.',
          'Bize e-posta ile başvurursanız yalnızca e-posta adresiniz ve mesajınızın içeriği işlenir.',
        ],
      },
      {
        h: 'İşleme amacı ve hukuki sebep',
        p: [
          'E-posta yazışmaları, başvurunuzun yanıtlanması amacıyla KVKK m. 5/2-c (bir sözleşmenin kurulması veya ifası) ve m. 5/2-f (meşru menfaat) hukuki sebeplerine dayanılarak işlenir.',
          'Açık rızaya dayanan bir işleme faaliyeti yoktur; bu nedenle açık rıza metni sunulmamaktadır.',
        ],
      },
      {
        h: 'Toplama yöntemi',
        p: ['E-posta verileri, bize yazdığınızda tarafınızdan elektronik ortamda iletilerek toplanır.'],
      },
      {
        h: 'Aktarım',
        p: [
          'Kişisel verileriniz yalnızca kanunen yetkili kamu kurum ve kuruluşlarının talebi halinde ve hukuki yükümlülük kapsamında bu mercilere aktarılabilir. Başka hiçbir üçüncü kişiye aktarılmaz, satılmaz ve reklam amacıyla kullanılmaz.',
          'Sitenin barındığı GitHub Pages hizmetini sunan GitHub, sayfayı açtığınızda işlediği IP adresi gibi teknik veriler bakımından kendi gizlilik bildirimine tabi, ayrı bir veri sorumlusudur.',
        ],
      },
      {
        h: 'Saklama süresi',
        p: [
          'E-posta yazışmaları, başvurunun sonuçlanmasından sonra olası uyuşmazlıklar için zamanaşımı süresi boyunca saklanır, ardından silinir.',
        ],
      },
      {
        h: 'KVKK m. 11 kapsamındaki haklarınız',
        p: [
          'Kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme, yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini, KVKK m. 7 çerçevesinde silinmesini veya yok edilmesini ve bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhinize bir sonuç çıkmasına itiraz etme ve kanuna aykırı işleme nedeniyle zarara uğramanız halinde zararın giderilmesini talep etme haklarına sahipsiniz.',
          `Başvurularınızı, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ’e uygun olarak ${LEGAL_CONTACT} adresine e-posta ile iletebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz olarak sonuçlandırılır.`,
        ],
      },
    ],
  },
  {
    id: 'terms',
    title: 'Kullanım Koşulları',
    sub: 'Uygulamayı kullanırken geçerli kurallar',
    sections: [
      {
        h: 'Hizmet',
        p: [
          'ilmek, LogSpace tarafından ücretsiz sunulan, düğüm tabanlı, gerçek zamanlı bir görsel üretim, canlı performans ve projeksiyon eşleme aracıdır. Uygulamayı kullanarak bu koşulları kabul etmiş olursunuz.',
        ],
      },
      {
        h: 'Sağlık ve güvenlik',
        p: [
          'Uygulamada ve onunla ürettiğiniz görüntülerde parlak, hızla değişen ve flaş benzeri ışıklar bulunabilir. Epilepsi ya da ışığa duyarlılık durumunda kullanmadan önce bir doktora danışın ve Hakkında bölümündeki uyarılara uyun. Uzun kullanımda cihaz ısınabilir ve pil daha hızlı tükenebilir.',
          'Projektör, LED, DMX ışık, Arduino gibi kartlar ve bunlara bağlı motor, röle gibi donanımları kullanırken üreticilerinin güvenlik talimatlarına uymak, uygun güç kaynağı ve kablolama kullanmak ve seyircileri parlak ışığa ve hareketli parçalara karşı korumak sizin sorumluluğunuzdadır.',
        ],
      },
      {
        h: 'Fikri haklar',
        p: [
          'Uygulamanın yazılımı, görünümü, logosu, adı, hazır sahneleri ve eğitimleri LogSpace’e aittir.',
          'ilmek ile ürettiğiniz görüntüler, videolar ve projeler sizindir; hazır sahnelerden başlasanız bile bunları kişisel ve ticari işlerinizde serbestçe kullanabilir ve paylaşabilirsiniz. Kullandığınız kamera görüntüsü, müzik, görsel, video ve modeller üzerindeki hakları sağlamak sizin sorumluluğunuzdadır.',
          'Anılan Art-Net, OSC, MIDI, Arduino, glTF ve diğer marka ve ürün adları sahiplerine aittir; ilmek bu kuruluşlarla bağlantılı değildir ve onlar tarafından desteklenmez. Art-Net™ Designed by and Copyright Artistic Licence Engineering Ltd.',
        ],
      },
      {
        h: 'Kullanım kuralları',
        p: [
          'Uygulamayı kanuna aykırı amaçlarla, başkalarının kişilik haklarını ihlal edecek biçimde (ör. habersiz kamera kaydı) ya da başkalarının ağlarına ve cihazlarına izinsiz veri göndermek için kullanamaz; uygulamayı kopyalayıp başka bir ad altında yayımlayamaz ve güvenliğini veya çalışmasını bozacak girişimlerde bulunamazsınız.',
        ],
      },
      {
        h: 'Garanti ve sorumluluk',
        p: [
          'Uygulama “olduğu gibi” ve herhangi bir garanti verilmeksizin sunulur. Kanunen sınırlandırılamayan haller (kast ve ağır kusur dahil) ile tüketici olarak sahip olduğunuz yasal haklar saklı kalmak üzere LogSpace; cihaz ısınması, pil yıpranması, veri kaybı, canlı gösteri sırasındaki kesinti, bağlı donanımlarda oluşan hasar ve benzeri doğrudan veya dolaylı zararlardan sorumlu değildir. Projeleriniz yalnızca tarayıcınızda saklandığından önemli projeleri dosya olarak indirip yedeklemenizi öneririz.',
        ],
      },
      {
        h: 'Değişiklikler, uygulanacak hukuk ve iletişim',
        p: [
          'Bu koşullar güncellenebilir; güncel hali her zaman uygulamada yer alır. Bu koşullara Türkiye Cumhuriyeti hukuku uygulanır; tüketici olarak yerleşim yerinizdeki tüketici hakem heyetlerine ve mahkemelere başvurma hakkınız saklıdır.',
          `İletişim: ${LEGAL_CONTACT}`,
        ],
      },
    ],
  },
];

const EN: LegalDoc[] = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    sub: 'What information there is and where it stays',
    sections: [
      {
        h: 'In short',
        p: [
          'ilmek does not collect any personal data and sends nothing to us or anyone else. There are no accounts, sign-ups, ads, analytics, cookies, crash reports or third-party code. ilmek runs in your browser; once opened, it also works without an internet connection.',
        ],
      },
      {
        h: 'What stays in your browser',
        p: [
          'Your open project, the components you save to the library, language and export preferences, whether you have seen the tips, and your tutorial progress are stored in your browser’s local storage (localStorage).',
          'Your project history (recent saved and unsaved projects with thumbnails) and the files you load into projects (images, videos, audio, 3D models, LUTs) are kept in your browser’s own database (IndexedDB).',
          'The app’s own files are cached by the browser so that it can work offline.',
          'None of this leaves your device. You can delete projects one by one under Start › History, or remove everything by clearing the site data in your browser.',
        ],
      },
      {
        h: 'Camera, microphone and screen',
        p: [
          'The camera, microphone and screen capture turn on only when you start the module and after your browser asks for permission. Images and sound are processed frame by frame in your device’s memory; nothing is recorded unless you export it, and nothing is sent anywhere.',
          'The tracking modules detect motion, color, skin tone and an object you pick with classical image processing. They do not recognize people and perform no face or other biometric matching.',
        ],
      },
      {
        h: 'Connected devices and network',
        p: [
          'MIDI devices, boards connected over USB (such as Arduino), gamepads, the keyboard and touch are read only on your device. The browser asks for permission before reaching a device.',
          'The OSC and Art-Net modules send data only through the ilmek bridge you run on your own computer, and only to network addresses you enter. This data never reaches us.',
          'When you pair two of your devices with Remote Video and “Send video”, the picture travels only between those two devices, over the same local network and encrypted, using the browser’s WebRTC feature. The pairing code is carried by you, as a QR code or by copy / paste; there is no server in between, the picture is not recorded and never reaches us. You can disconnect at any time.',
          'Videos, images and project files you export are saved only where you choose.',
        ],
      },
      {
        h: 'Sharing by link',
        p: [
          'When you share by link, the project is written into the part of the link after the # sign; that part is not sent to the server and is decoded in the browser of whoever opens the link. Files you loaded are not included. You decide who gets the link; text you typed into the project can be seen by anyone who opens it.',
        ],
      },
      {
        h: 'Hosting (GitHub Pages)',
        p: [
          'ilmek’s website is hosted on GitHub Pages. When you open the page, your browser’s IP address and technical details are processed by GitHub under its own privacy statement and responsibility, to deliver the page and keep it secure. We have no access to these logs.',
        ],
      },
      {
        h: 'Your rights',
        p: [
          'Because the app collects no personal data, we hold nothing about you from your use of it. If you email us, we process your address and message only to answer you (GDPR Art. 6(1)(b) and (f); KVKK Art. 5). You may ask for access, rectification, erasure, restriction or objection, and you may lodge a complaint with your data protection authority. Users in Türkiye: see the KVKK information notice.',
        ],
      },
      {
        h: 'Children',
        p: [
          'ilmek collects no personal data from any user, including children. Because of the photosensitivity warning and the use of camera and microphone, children should use it under parental supervision.',
        ],
      },
      {
        h: 'Consent',
        p: [
          'No processing in ilmek is based on your consent, so you are not asked for any. If a consent-based feature is ever added, it will be optional and asked for separately.',
        ],
      },
      {
        h: 'Changes and contact',
        p: [
          'If this policy changes, the current version is published in the app; important changes are mentioned in the release notes.',
          `Questions: ${LEGAL_CONTACT} · Controller: LogSpace`,
        ],
      },
    ],
  },
  {
    id: 'kvkk',
    title: 'KVKK information notice',
    sub: 'Turkish Personal Data Protection Law No. 6698, Art. 10',
    sections: [
      {
        h: 'Data controller',
        p: [
          `This notice is given by LogSpace as data controller under Art. 10 of the Turkish Personal Data Protection Law No. 6698 (“KVKK”). Contact: ${LEGAL_CONTACT}`,
        ],
      },
      {
        h: 'Personal data processed',
        p: [
          'The ilmek app collects no personal data and sends nothing off your device apart from the connections you start yourself (the bridge, device pairing). Your projects, settings, loaded files and the data coming from the camera, microphone and connected devices are processed only on your own device and never reach us.',
          'If you contact us by email, only your email address and the content of your message are processed.',
        ],
      },
      {
        h: 'Purpose and legal ground',
        p: [
          'Email correspondence is processed to answer your request, based on KVKK Art. 5/2-c (establishing or performing a contract) and Art. 5/2-f (legitimate interest).',
          'No processing relies on explicit consent, so no consent form is presented.',
        ],
      },
      { h: 'How data is collected', p: ['Email data is provided by you electronically when you write to us.'] },
      {
        h: 'Transfers',
        p: [
          'Personal data may be disclosed to authorized public bodies only where the law requires it. It is not passed to any other third party, sold or used for advertising.',
          'GitHub, which provides the GitHub Pages hosting for the site, is a separate controller for the technical data such as the IP address it processes when you open the page, under its own privacy statement.',
        ],
      },
      {
        h: 'Retention',
        p: ['Email correspondence is kept for the limitation period after the request is closed, then deleted.'],
      },
      {
        h: 'Your rights under KVKK Art. 11',
        p: [
          'You may learn whether your personal data is processed, request information about it, learn the purpose and whether it is used accordingly, know the third parties it is transferred to in Türkiye or abroad, request correction, erasure or destruction (KVKK Art. 7) and notification of these to third parties, object to a result against you arising solely from automated analysis, and claim compensation for damage caused by unlawful processing.',
          `Send requests by email to ${LEGAL_CONTACT}, as set out in the Communiqué on the Procedures and Principles of Application to the Data Controller. Requests are answered free of charge within 30 days.`,
        ],
      },
    ],
  },
  {
    id: 'terms',
    title: 'Terms of Use',
    sub: 'The rules for using the app',
    sections: [
      {
        h: 'The service',
        p: [
          'ilmek is a node-based, real-time tool for visual creation, live performance and projection mapping, offered free of charge by LogSpace. By using the app you accept these terms.',
        ],
      },
      {
        h: 'Health and safety',
        p: [
          'The app and the images you make with it can contain bright, fast-changing and flash-like light. If you have epilepsy or are sensitive to light, consult a doctor before use and follow the warnings under About. During long sessions the device may get warm and the battery may drain faster.',
          'When you use projectors, LEDs, DMX lights, boards such as Arduino and hardware connected to them such as motors or relays, it is your responsibility to follow the manufacturers’ safety instructions, use suitable power supplies and wiring, and protect the audience from bright light and moving parts.',
        ],
      },
      {
        h: 'Intellectual property',
        p: [
          'The app’s software, look, logo, name, ready-made scenes and tutorials belong to LogSpace.',
          'The images, videos and projects you make with ilmek are yours; even if you start from a ready-made scene, you may use and share them freely in personal and commercial work. You are responsible for holding the rights to the camera footage, music, images, videos and models you use.',
          'Art-Net, OSC, MIDI, Arduino, glTF and other brand and product names mentioned belong to their owners; ilmek is not affiliated with or endorsed by them. Art-Net™ Designed by and Copyright Artistic Licence Engineering Ltd.',
        ],
      },
      {
        h: 'Acceptable use',
        p: [
          'Do not use the app for unlawful purposes, in ways that violate other people’s personal rights (for example recording them on camera without their knowledge), or to send data to other people’s networks and devices without permission; do not copy the app and publish it under another name, or attempt to compromise its security or operation.',
        ],
      },
      {
        h: 'Warranty and liability',
        p: [
          'The app is provided “as is”, without any warranty. Except where liability cannot be limited by law (including intent and gross negligence) and without affecting your statutory consumer rights, LogSpace is not liable for direct or indirect damage such as device heating, battery wear, data loss, interruptions during a live show or damage to connected hardware. Because your projects are stored only in your browser, we recommend downloading important projects as files to back them up.',
        ],
      },
      {
        h: 'Changes, governing law and contact',
        p: [
          'These terms may be updated; the current version is always in the app. The laws of the Republic of Türkiye apply; as a consumer you keep the protection of the mandatory laws of your country of residence and the right to turn to its courts and consumer bodies.',
          `Contact: ${LEGAL_CONTACT}`,
        ],
      },
    ],
  },
];

/** Uygulama dilindeki yasal metinler: Türkçede Türkçe, öbür dillerde İngilizce. */
export function legalDocs(lang: string): LegalDoc[] {
  return lang === 'tr' ? TR : EN;
}
export const LEGAL = { TR, EN };
