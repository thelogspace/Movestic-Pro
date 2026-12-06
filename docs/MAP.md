# ilmek — kod haritası

Hangi iş nerede. Yeni dosya eklerken bu haritayı güncelle.

## Bağımlılık yönü

```
main.ts → editor/, viewer/, app/, templates/ → graph/ → core/
nodes/* → graph/evaluate, graph/params, graph/local-state, core/, shared/
```

- `core/` arayüzü içe aktarmaz; arayüze `core/bus.ts` içindeki `ui` kancalarıyla seslenir (main.ts doldurur).
- `graph/defs.ts` bağımlılıksız tanım tablosudur; `graph/registry.ts` modülleri içe aktarıp tabloyu doldurur. Bu ayrım `evaluate ↔ nodes` içe aktarma döngüsünü önler. main.ts `registry`'yi ilk satırlarda yükler.
- Modüller birbirini içe aktarmaz; ortak kod `shared/` ya da `core/` içindedir.

## Dosyalar

| Yer                                                                             | İş                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.ts`                                                                       | Açılış sırası: i18n → WebGL bağlamı → kancalar → modül başlatma → proje yükleme → döngü. Test kancası `window.__ilmek` yalnızca dev / e2e derlemesinde.                                                                                                  |
| `app/loop.ts`                                                                   | Tek rAF döngüsü. Sekme gizlenince durur, dt ≤ 0.1 sn, duraklatıldığında yalnızca `S.dirty` iken çizer.                                                                                                                                                   |
| `core/state.ts`                                                                 | Paylaşılan durum `S`, grafik `G`, dizinler `IDX`, çalışma durumu `RT`, `invalidate()`.                                                                                                                                                                   |
| `core/i18n.ts`                                                                  | `t()`, `tl()`, `translateDom()`, dil seçimi (`ilmek.lang`). Metinler `i18n/*.json`.                                                                                                                                                                      |
| `core/gl/`                                                                      | Bağlam ve yetenekler, program derleme ve önbellek, ortak GLSL (gürültü, curl, pcg), hedef dokular, mat4.                                                                                                                                                 |
| `core/easing.ts`, `math.ts`, `palettes.ts`, `format.ts`, `storage.ts`, `dom.ts` | Saf yardımcılar.                                                                                                                                                                                                                                         |
| `graph/model.ts`                                                                | Bağlama, döngü denetimi, modül ekleme / silme, topolojik sıra.                                                                                                                                                                                           |
| `graph/evaluate.ts`                                                             | Görünür + önizlenen modüllerin kaynaklarını bulur, topolojik sırayla çalıştırır; `P()` sayı bağlantısını aralığa eşler.                                                                                                                                  |
| `graph/project.ts`                                                              | `serialize`, `normalize` (dış veriyi doğrular), `restore`, `applyRes`.                                                                                                                                                                                   |
| `graph/history.ts`                                                              | Geri al / yinele, gecikmeli otomatik kayıt.                                                                                                                                                                                                              |
| `nodes/text/`                                                                   | SDF glif rasterleştirici ve atlas, metin düzeni, animatör (saf), örnekli çizici, Yazı modülü.                                                                                                                                                            |
| `nodes/particles/`                                                              | MRT ping-pong GPU simülasyonu, Parçacık modülü; iz halka tamponu (2D doku dizisi, doğum zamanıyla ayrılan hayatlar), alt yayıcı (ana parçacık başına k×k yuva).                                                                                          |
| `nodes/point-cloud/`                                                            | Durumsuz nokta bulutu (biçim + alanlar shader'da), Nokta Bulutu modülü.                                                                                                                                                                                  |
| `shared/sprites/`                                                               | Parçacık ve nokta bulutunun ortak sprite / çizgi çizimi, kamera ayarları.                                                                                                                                                                                |
| `nodes/source`, `effects`, `three-d`, `numbers`, `output`                       | Kaynak, efekt, 3D, sayı ve çıkış modülleri. Çok geçişli olanlar ek shader'larını `progs` ile kaydeder (Tepkime-Yayılım); Zaman Tüneli doku dizisi kullanır.                                                                                              |
| `core/midi.ts`, `core/keys.ts`                                                  | Web MIDI girişi (öğrenme modu, değer tablosu) ve klavye durumu; MIDI ve Klavye modülleri okur.                                                                                                                                                           |
| `core/audio-bus.ts`                                                             | Ortak AudioContext: hoparlöre ve kayıt izine giden tek karışım, canlı ses takibi, baştan sarma kancaları.                                                                                                                                                |
| `core/media-clock.ts`, `core/fft.ts`                                            | Kare kare çizimde video / müziğin zamana sarılması; tarayıcı çözümleyicisinin bayt çıktısını çözülmüş sesten üreten FFT.                                                                                                                                 |
| `export/`                                                                       | `export-plan.ts` saf sınırlar / bit hızı / biçim seçimi / dosya adı; `recorder.ts` MediaRecorder; `export-dialog.ts` final dışa aktarma (video / kare kare) ve hızlı kayıt; `frames.ts` sabit adımlı kare kare çizici; `zip.ts`, `wav.ts` saf yazıcılar. |
| `editor/`                                                                       | Düğüm görünümü, etkileşim (dokunma, sürükleme, pinch), panel, seçici, açılır menü, bildirim, üst çubuk ve kısayollar.                                                                                                                                    |
| `viewer/`                                                                       | Önizleme, küçük önizleme atlası, sayı grafikleri, PNG, tam ekran (video kaydı `export/` içinde).                                                                                                                                                         |
| `templates/`                                                                    | `build.ts` kurucu + kategori / etiket türleri; `templates.ts` ve `more.ts` örnekler (son kayıt "Boş proje"); `gallery.ts` galeri; `thumbs.ts` üretilmiş küçük görseller (`scripts/thumbs.mjs`).                                                          |
| `viewer/out-window.ts`, `fit-rect.ts`                                           | Çıkış penceresi (ikinci ekran / projeksiyon): ekran seçimi, sığdır / doldur / uzat, döngüyü gizli sekmede o pencerenin rAF'iyle sürdürme.                                                                                                                |
| `tests/`                                                                        | Animatör, düzen, SDF, yumuşatma, sayı modülleri, normalize, topolojik sıra, çeviri bütünlüğü, dışa aktarma sınırları, tetik ve yumuşatma.                                                                                                                |

## Performans kuralları

- Sıcak yolda (kare başına) dizi / nesne ayırma yok; modül durumu `local(rt, init)` ile bir kez kurulur.
- Yalnızca ekranda görünen modüller ve önizlenen modülün kaynakları hesaplanır.
- Küçük önizlemeler 4×4 atlasta tek geçişte çizilir, iki karede bir güncellenir.
- Mobilde (`COARSE`) parçacık ve nokta sınırları düşüktür.
- GPU kaynakları modül silinince `dispose` ile bırakılır.
- Dışa aktarma sırasında (`S.exporting`) küçük önizlemeler, grafikler ve canlı panel güncellenmez.
