# Müşteri editörü: mobil öncelikli, adım adım düzen

Tarih: 2026-12-10 · Sürüm hedefi: 1.5.0

## Amaç ve neden

Müşterinin ürün sayfasında açtığı tam ekran editör (`#card-designer`) kullanışsız:

- metin kutuları içindeki yazıdan bağımsız olarak hep 3 satır yüksekliğinde;
- "Sepete Ekle" sağ üstte, kapatma düğmesinin yanında kayboluyor;
- "WhatsApp'ta Paylaş" ekranın sağ alt köşesinde hiçbir şeye bağlı olmadan duruyor;
- mobilde ekran ikiye bölünüyor, kart küçük kalıyor, klavye açılınca neredeyse hiçbir şey görünmüyor.

**Müşterilerin çoğu mobilden geliyor.** Düzen telefona göre kurulur, masaüstü ona uyar.

Kullanıcının seçtiği düzen **adım adım**: her adımda tek bir metin, kart o yazıya yakınlaşır, en sonda kartın tamamıyla bir son kontrol. Müşteri davetiyede neredeyse her metni değiştirir (isimler, tarih, salon), dolayısıyla adımların tek tek gezilmesi bir yük değil. Ek olarak örnek isimlerle sipariş verilmesini zorlaştırır.

Onaylanan taslaklar (brainstorm oturumu): bir adım, adımlar listesi, son kontrol, masaüstü.

## Hedefler

- Telefonda tek elle, klavye açıkken bile yazının kartta nasıl durduğunu net görerek düzenleme.
- Her metin kutusu yazı kadar uzar.
- "Sepete ekle" ana eylem olarak son kontrol ekranında, altta, başparmağın altında; "Paylaş" hemen yanında ikincil düğme.
- Müşteri istediği metne tek dokunuşla atlayabilir (adımlar listesi, karttaki yazıya dokunma).
- Son kontrolde örnek metinde kalan alanlar işaretlenir.
- Editörün bütün görünümü eklentinin kendi kodudur. Tema bu pencereye hiçbir şey eklemez.

## Hedef dışı

- Arka uç: sepet, sipariş, baskı snapshot'ı, baskı PDF'leri, paylaşım AJAX'ı, paylaşım sayfası değişmez.
- Şablon etiketleri ("TEXT LAYER 2" gibi): kullanıcı ürün ekranında kendisi düzeltir.
- Ürün düzenleme ekranındaki yönetici görsel editörü (`admin-editor.js`) değişmez.
- Yeni yazı stilleri, renk seçimi, katman taşıma gibi müşteriye yeni yetenekler eklenmez.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Müşterinin gördüğü ile basılan arasında fark: katman yerleşimi, yazı tipi, satır yüksekliği aynen korunmalı (baskı motoru tarayıcı yerleşimini birebir taklit ediyor).
- `#altegena-custom-data` veya otomatik kayıt biçiminin değişip eski sepet/kayıtları bozması.
- Telefonda metin kutusuna dokununca sayfanın yakınlaşması (iOS, 16 px altındaki yazı boyutlarında yapar).
- Klavye açıkken "Sonraki" düğmesinin klavyenin arkasında kalması.
- Temanın stilleriyle `!important` yarışı; eklentinin görünümü tema olmadan da tam olmalı.

## Kısıtlar

- Derleme adımı yok, jQuery tabanlı düz JS, PHP 7.4–8.4 (CLAUDE.md).
- Paylaşımlı hosting (LiteSpeed). Yeni üçüncü parti kütüphane eklenmez.
- `editor.js` `defer` ile footer'da yüklenir; html2canvas yalnızca gerekince yüklenir (1.4.8). Bu korunur.
- `sameOriginUrl()` (1.4.9) korunur.
- Kanvas iç ölçüsü config px'tir, görünüm `transform: scale()` ile ölçeklenir; satır yüksekliği `var(--altegena-line-height)` ile sabitlenir. Katman konumlama kuralları (`left + width/2` merkez, `translateX(-50%)`, `rotate`, `white-space: pre`) değişmez.

## Yaklaşımlar

1. **Seçilen: müşteri arayüzünü eklentinin içinde baştan yazmak.** `editor.js` içinde adım akışı yeniden kurulur, `editor.css` mobil öncelikli sıfırdan yazılır, pencere HTML'i `class-cart-handler.php`'de yenilenir. Veri sözleşmeleri aynen kalır.
2. *Elendi:* mevcut kenar çubuğunun üstüne adımları eklemek. Mevcut CSS masaüstü öncelikli ve temayla `!important` çekişmesi içinde; iki düzen birbirine dolanır.
3. *Elendi:* yeni bir arayüz kütüphanesi (React, Preact, web component + derleme). Derleme adımı gerektirir, projenin kuralına aykırı.

Düzen olarak üç seçenek gösterildi (kart üstte/metinler altta, karttaki yazıya dokun/alttan panel, adım adım); kullanıcı adım adımı seçti.

## Tasarım

### Adımlar

- Adımlar, şablondaki katman sırasıyla, `type: "text"` ve `hidden_on_frontend` olmayan katmanlardır. Sırayı yönetici ürün ekranındaki listeden verir.
- Sonda her zaman bir **Son kontrol** adımı vardır. Sayaç yalnızca metin adımlarını sayar ("3 / 7").
- Gizli (sabit) katmanlar kartta görünür ama adım olmaz, dokunulamaz.
- Bir adım, müşteri ondan "Sonraki", liste ya da karta dokunarak ayrıldığında **geçildi** (✓) sayılır.
- Bir metin, değeri şablondaki `default_text` (gerçek satır sonlarıyla) ile birebir aynıysa **örnekte kalmış** sayılır.

### Telefon (< 900 px genişlik)

```
┌─────────────────────────────┐
│ ×      [Salon adı 3 / 7 ▾]  │  üst çubuk
│▔▔▔▔▔▔▔▔▔▔▔▔─────────────────│  ilerleme çizgisi (vurgu rengi)
│ ┌─────────────────────────┐ │
│ │  kart, yazıya yakınlaşmış│ │  sahne
│ │  [ altın çerçeve ]       │ │
│ └─────────────────────────┘ │
│ Salon adı                   │
│ ┌─────────────────────────┐ │
│ │Kadıköy Evlendirme Dairesi│ │  yazı kadar uzayan kutu
│ └─────────────────────────┘ │
│ [‹]  [   Sonraki: Salon   ] │
│░░░░░░░░ klavye ░░░░░░░░░░░░░│
└─────────────────────────────┘
```

**Bir adım:**
- Üst çubuk: solda ×, ortada adımın adı ve sayaç ("Salon adı 3 / 7 ▾"), dokununca adımlar listesi açılır.
- İlerleme çizgisi: tamamlanan adım oranı.
- Sahne: kart, düzenlenen katmanın çevresine yakınlaşır (aşağıda "Yakınlaştırma"). Katman vurgu rengiyle çerçevelenir. Müşteri yazdıkça kart canlı değişir.
- Altında katmanın etiketi (büyük) ve metin kutusu. Kutu en az bir satır, yazı kadar uzar; çok uzarsa (yaklaşık ekranın üçte biri) kendi içinde kayar. Enter yeni satır açar.
- Altında gezinme: "‹" (önceki; ilk adımda gizli) ve ana düğme "Sonraki: {sonraki etiket}". Son metin adımında ana düğme "Kontrol et".
- Kartta başka bir düzenlenebilir yazıya dokunmak o adıma götürür.

**Adımlar listesi (alttan açılan panel):**
- Başlık "Metinler". Her satırda durum işareti (✓ geçildi, boş halka geçilmedi, vurgulu halka şu anki), **etiket üstte kalın, değer altında** (en çok 2 satır, sonrası "…").
- En altta ayrı bir satır: "Son kontrol / Kartın tamamı".
- Satıra dokununca o adıma gider ve panel kapanır. Panelin dışına dokunmak, aşağı kaydırmak ya da Escape kapatır.

**Son kontrol:**
- Üst çubukta "Son kontrol ▾" (liste yine açılabilir), ilerleme çizgisi dolu.
- Sahnede kartın tamamı, yakınlaştırma yok.
- Örnekte kalan metinler kartta kesik çizgili uyarı rengiyle çerçevelenir. Altında bir not: "2 metin hâlâ örnekteki gibi: Kız ailesi, Erkek ailesi. Bilerek bıraktıysan sorun yok." Etiketler bağlantıdır, o adıma götürür. Hiçbiri örnekte kalmadıysa not görünmez.
- "Düzeltmek istediğin yazıya kartta dokun." yardım satırı.
- Alt çubuk: solda ikincil "Paylaş" (WhatsApp simgesiyle), sağda geniş ana düğme "Sepete ekle". **Bu iki düğme yalnızca son kontrolde görünür.**
- Uyarı siparişi engellemez.

### Masaüstü (≥ 900 px)

```
┌──────────────────────────────────────────────────────────┐
│ ×                Davetiyeni düzenle                       │
│▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔───────────────────────────────────────── │
│                                   │ Adım 3 / 7            │
│      ┌──────────────────────┐     │ Salon adı             │
│      │  kartın tamamı,       │     │ [metin kutusu      ]  │
│      │  [düzenlenen yazı     │     │ [‹] [Sonraki: Salon]  │
│      │   çerçeveli]          │     ├───────────────────────│
│      └──────────────────────┘     │ ✓ Tarih               │
│                                   │   25 Ekim 2024 Pazar  │
│                                   │ ◯ Salon adı  (şu an)  │
│                                   │   …  (kendi içinde kayar)
└──────────────────────────────────────────────────────────┘
```

- Solda sahne: kart sığacak kadar büyük, yakınlaşmaz; düzenlenen yazı çerçevelenir; karttaki yazıya tıklamak o adıma gider.
- Sağda yaklaşık 360–400 px panel: üstte o anki adım (aynı bileşenler), altında adımlar listesi her zaman açık ve kendi içinde kayar.
- Son kontrolde sağ panelin üst kısmı uyarı notu + "Paylaş" + "Sepete ekle" olur; liste altta kalır.
- Üst çubukta ortada başlık (ayar: `modal_title`).

### Editörün açılışı ve geri dönüş

- İlk açılışta 1. adım. Klavye kendiliğinden açılmaz (müşteri önce kartı görür).
- Müşteri "Sonraki" ile ilerlerken klavye açıksa sonraki kutuya odaklanılır, klavye açık kalır.
- Tarayıcıda kayıtlı ilerleme varsa (tüm metin adımları geçilmişse) editör **son kontrolden** açılır; kısmen geçilmişse ilk geçilmemiş adımdan.
- Ürün sayfasındaki tetik düğmesi, müşteri en az bir adımı geçmişse "Düzenlemeye devam et" yazar (yeni ayar: `label_continue`).
- × pencereyi kapatır; hiçbir şey silinmez.
- **Sepete ekledikten sonra** (kullanıcının kararı): metinler tarayıcıda kalır, ilerleme (`altegena_progress_*`) silinir. Müşteri aynı ürüne dönünce tetik düğmesi yine "Davetiyeni Özelleştir" yazar, editör 1. adımdan açılır ama kutular önceki metinleriyle dolu gelir.
- **Telefonun geri tuşu / geri hareketi** (yapıcının kararı): editör açılınca `history.pushState` ile bir geçmiş kaydı eklenir. Geri, adımlar listesi ya da paylaşım penceresi açıksa önce onu kapatır, değilse editörü kapatır; müşteri ürün sayfasında kalır. Adımlar arasında geri gitmek için "‹" düğmesi kullanılır. × ile kapatınca eklenen geçmiş kaydı da geri alınır.

### Ürün sayfasındaki tetik düğmesi

Kullanıcının kararı: `#open-card-designer` de eklentinindir, görünüşü tema değil eklenti verir.
- Görünüş, editördeki ana düğmeyle aynı değişkenlerden (`--altegena-button`, `--altegena-button-text`, arayüz yazı tipi) gelir; tam genişlik, en az 48 px yükseklik. Stil, ürün sayfasında yüklenen `editor.css` içinde; tema kuralları eşleşmesin diye düğmenin kimliği değişir (yeni kimlik ve sınıf, ör. `altegena-open-editor`) ve `class-cart-handler.php`/`editor.js` buna göre güncellenir.
- Varyasyon seçilmeden pasif: `disabled` özniteliği + soluk görünüş, eklentinin CSS'inde. Inline `style` ile opaklık/imleç verilmez.
- Sürekli dönen parıltı animasyonu yok (hareket yalnızca kullanıcı eylemine yanıt).
- Etiket: `label_customize`, ilerleme varsa `label_continue`.

### Metinler (arayüz dili)

Cümle düzeni (yalnızca ilk harf büyük), büyük harfli etiket yok. Mevcut ayarlanabilir metinler korunur, bazı varsayılanlar değişir:

| Ayar | Eski varsayılan | Yeni varsayılan |
|---|---|---|
| `modal_title` | Tasarımcı | Davetiyeni düzenle |
| `label_add_to_cart` | Sepete Ekle | Sepete ekle |
| `label_share` | WhatsApp'ta Paylaş | Paylaş (paylaşım sayfasındaki WhatsApp düğmesinde de görünür; yanında WhatsApp simgesi olduğu için anlam kaybı yok — yapıcının kararı) |
| `label_continue` (yeni) | — | Düzenlemeye devam et |

Sabit metinler (JS içinde): "Sonraki: {etiket}", "Kontrol et", "Son kontrol", "Kartın tamamı", "Metinler", "Adım {n} / {toplam}", örnek uyarısı, yardım satırı, "Ekleniyor…", "Eklendi", hata metinleri. Hatalar `alert()` yerine alt çubuğun üstünde satır içi bir mesajla gösterilir; ne olduğunu ve ne yapılacağını söyler ("Sepete eklenemedi. Bağlantını kontrol edip tekrar dene.").

### Görsel dil

- Editörün görünümünü bütünüyle `editor.css` belirler. Seçiciler `#card-designer` altında kapsamlanır; temanın genel `button`, `textarea`, `h2` stilleri sıfırlanır ki tema olmadan da, temayla da aynı görünsün.
- **Temanın hedef aldığı sınıf ve kimlikler editörde artık kullanılmaz** (yapıcının kararı, aşağıda "Tema devri"). Temanın bu pencere için yazdığı kurallar `!important` taşıdığı için özgüllükle ezilemez; yeni adlarla tema kuralları hemen hiçbir şeye uymaz hale gelir ve eklenti, tema temizliğini beklemeden yayınlanabilir. Kök kimlik `#card-designer` kalır (tema onu hedeflemiyor).
- Renkler CSS değişkenleri: `--altegena-accent` (vurgu, çerçeve, ilerleme; mevcut ayar), `--altegena-share` (WhatsApp simgesi; mevcut ayar), yeni `--altegena-button` / `--altegena-button-text` (ana düğme; yeni ayar `button_color`, varsayılan koyu mürekkep `#1F1B16`, yazı rengi açık altın tonu), `--altegena-warn` (örnek uyarısı, varsayılan `#C2410C`).
- Sahne zemini editörde ayrı bir değişkenle, yalnızca `editor.css` içinde yedek değer olarak verilir (sıcak açık gri `#E9E6E0`). `css_vars()`'a eklenmez: `--altegena-stage-bg` paylaşım sayfasında koyu zemin olarak kullanılıyor ve o sayfa değişmemeli.
- Arayüz yazı tipi: `--altegena-ui-font`, varsayılan sistem yazı tipi yığını. Kart katmanları her zaman kendi şablon yazı tipleriyle.
- Kartta kâğıt dokusu ve gölge: bugün temada duran iki katmanlı buruşuk kâğıt dokusu (`::before` makro buruşma, `::after` ince tane, `mix-blend-mode: multiply`, `pointer-events: none`) ve gölge, aynen eklentiye taşınır. Yalnızca editör penceresinde uygulanır; paylaşım yakalamasındaki klon pencerenin dışında olduğu için bugünkü gibi dokusuz yakalanır, paylaşım sayfası da değişmez.
- Dokunma hedefleri en az 44 px; ana düğmeler 46–48 px.
- Hareket yalnızca kullanıcının eylemine yanıt: yakınlaşma geçişi, panelin açılması. `prefers-reduced-motion` açıksa geçişler kapanır.

### Erişilebilirlik

- Pencere `role="dialog"`, `aria-modal="true"`, başlığa bağlı `aria-labelledby`; açılınca odak pencereye, kapanınca tetik düğmesine döner; odak pencere içinde kalır.
- Adım değişince gizli bir `aria-live` alanı "Adım 3 / 7, Salon adı" der.
- Metin kutusu görünür etiketle `label for` bağlı.
- Görünür klavye odağı; Escape önce paneli/paylaşım penceresini, sonra editörü kapatır.

## Teknik

### Dosyalar

- `includes/class-cart-handler.php`: pencere iskeleti yeniden (başlık, kapatma, uygulama kabı). Satır içi açma/kapama betiği `editor.js`'e taşınır. Tetik düğmesi `#open-card-designer` kimliği ve varyasyon davranışı korunur; inline `style` ile opaklık vermek yerine `disabled` özniteliği ve bir CSS sınıfı.
- `assets/js/editor.js`: adım akışı, yakınlaştırma, liste paneli, son kontrol, klavye/görünür alan yönetimi, otomatik boy. Korunanlar: `init` (config, `sameOriginUrl`), katman oluşturma ve konumlama, `waitForFonts`, `loadHtml2canvas`, `captureCard`, `shareHandler`, `showShareDialog` (yeni görünümle), sepete ekleme isteği.
- `assets/css/editor.css`: sıfırdan, mobil öncelikli.
- `includes/class-settings.php`: `label_continue`, `button_color` ayarları ("Adding a setting" adımları); varsayılan metin değişiklikleri; `css_vars()` yeni değişkenler.
- `altegena-invitation-editor.php`: `is_admin_mode` kaldırılır; yeni metinler `altegena_config` ile JS'e gider.
- CLAUDE.md, `readme.txt` (değişiklik günlüğü), sürüm 1.5.0 (`Version:`, `ALTEGENA_VERSION`, `Stable tag`).
- `.gitattributes`: `/docs/ export-ignore` (bu belge canlıya giden zip'e girmez).
- `docs/theme-notes/2026-12-10-dm-omni-editor-handoff.md`: tema ekibi için silinecek kurallar (aşağıda).

### Korunan veri sözleşmeleri

- `#altegena-custom-data` gizli alanı: `{id: {label, text, fontFamily}}`, tüm katmanlar (gizliler dahil), değişmez.
- Otomatik kayıt: `localStorage['altegena_autosave_{productId}']`, aynı biçim. Adım ilerlemesi ayrı bir anahtarda: `altegena_progress_{productId}` = `{visited: [layerId…]}`; okunamazsa yok sayılır.
- Anahtar düzeltmesi (yapıcının kararı): bugün varyasyonlu ürünlerde `button[name="add-to-cart"]` bulunamadığı için anahtar sayfa yolu oluyor. Yeni anahtar `altegena_config.product_id` ile kurulur; okurken eski anahtar (sayfa yolu) da denenir ve bulunursa yeni anahtara taşınır.
- Sepete ekleme: `form.cart` serialize + `add-to-cart`, aynı URL'ye POST, başarıda sepete yönlendirme.
- Paylaşım: `buildTextMap`, `altegena_save_share` isteği ve paylaşım penceresinin eylemleri aynı.

### Kaldırılanlar

- **Kartın üstüne doğrudan yazma** (`contenteditable` katmanlar ve kart→kutu senkronu). Yazı yalnızca adım kutusuna yazılır; karttaki yazıya dokunmak o adıma götürür.
- **`?mode=admin` sürükleme modu** (`is_admin_mode`, `makeDraggable`, `selectLayer`, ok tuşlarıyla taşıma, "Copy Updated JSON"). Ürün ekranındaki görsel editör bu işi yapıyor.

### Yakınlaştırma

- Sahne, kanvası bugünkü gibi `transform` ile ölçekler; adım değişince ölçek ve öteleme, düzenlenen katmanın sınır kutusunu (döndürülmüş katmanlarda dönmüş kutunun dış sınırı) sahneye pay bırakarak sığdıracak şekilde hesaplanır.
- Çok küçük yazılarda aşırı yakınlaşmayı önlemek için görünür bölgenin genişliği kanvasın belli bir oranının altına inmez; kart sahnenin dışına taşacak şekilde ötelenmez (kenarlarda kırpılmış görünüm).
- Yazı uzayıp kutu büyüdükçe yakınlık yeniden hesaplanır, sarsıntısız.
- Masaüstünde ve son kontrolde yakınlaştırma yok, tam sığdırma.
- `captureCard()` canlı kanvası değil dönüşümsüz bir klonu yakalar; yakınlaştırma paylaşımı etkilemez (klonda `transform: none` zaten var).

### Klavye ve görünür alan (telefon)

- Pencere yüksekliği ve üst konumu `visualViewport` ile görünür alana eşitlenir (iOS klavyesi düzen alanını küçültmez); `resize`/`scroll` dinlenir. Böylece gezinme düğmeleri klavyenin hemen üstünde kalır.
- Metin kutularında yazı boyutu en az 16 px (iOS'un odakta sayfayı büyütmesini önler).
- Arka plan kaydırması kilitlenir (`html` ve `body`), kapanınca eski konuma dönülür.
- WordPress yönetici çubuğu ofseti (32/46 px) korunur.

### Otomatik boy

- `field-sizing: content` destekleyen tarayıcılarda CSS ile; desteklemeyenlerde `input`'ta `scrollHeight` ile. Üst sınır yaklaşık görünür alanın üçte biri, sonra iç kaydırma.

### Tema devri

Editör, temanın hedef aldığı şu adları artık kullanmaz: `.altegena-modal`, `.altegena-modal-header`, `.altegena-canvas` (pencere içindeki kullanımı `.altegena-modal` ile birlikte hedefleniyor, sınıf adı yeni kök sınıfla birlikte artık eşleşmez), `#altegena-add-to-cart-btn`, `.altegena-add-to-cart-btn`, `#close-card-designer`, `.altegena-close-btn`. CLAUDE.md'deki "tema, pencereyi kararlı `altegena-*` sınıflarıyla süsler" notu kaldırılır: editörün görünümü artık yalnızca eklentinindir.

Tema kendi geliştirici ajanına iletilecek bir notla temizlenir. Notta silinecekler (yeni adlarla artık hiçbir şeye uymayan ölü kurallar):
- `main.css`: `.altegena-modal .altegena-canvas` gölge ve `::before`/`::after` kâğıt dokusu (eklentiye taşındı), `.altegena-modal #altegena-add-to-cart-btn` / `.altegena-add-to-cart-btn` kuralları (ana gövde, hover, `::before` parıltı, `::after` halka), `.altegena-modal .altegena-modal-header h2` gizleme, `.altegena-modal #close-card-designer` / `.altegena-close-btn` kuralları.
- Yeni adlar sayesinde temizlik eklenti yayınına bağlı değildir; 1.5.0'dan önce ya da sonra yapılabilir.
- `main.css`: `#open-card-designer` kuralları (gövde, hover/active, `::before` parıltı ve `dm-cta-sweep`, `::after` halka, `dm-cta-flash` ve ilgili keyframe'ler — başka bir yerde kullanılmıyorsa).
- `main.js` (~828. satır): varyasyon seçilince `#open-card-designer`'a `dm-cta-flash` ekleyen kod. Yeni kimlikle zaten bir şey bulamaz; silinmeli.
- `.single_variation_wrap`, `.woocommerce-variation-add-to-cart` gizleme gibi ürün sayfası düzen kuralları temanındır, kalır.

## Doğrulama

- Telefon boyutlarında (360×740, 390×844, 430×932) ve masaüstünde (1280×800, 1920×1080) Chrome ile ekran görüntüleri; klavye davranışı kullanıcının kendi telefonunda (iOS Safari, Android Chrome) denenir.
- Bir şablonla uçtan uca: tüm adımlar → son kontrol → sepete ekle → siparişte `_altegena_design_data` ve baskı PDF'i önceki sürümle aynı metinleri taşır.
- Paylaşım: görsel arka planla ve dokusuz yakalanır, paylaşım sayfası açılır.
- Eski otomatik kayıt (1.4.9'da yazılmış) yeni editörde metinleri doğru yükler.
- Döndürülmüş katmanlı, çok satırlı ve gizli katmanlı şablonlarda yakınlaştırma ve çerçeve doğru.
- Tema kuralları dururken ve silinmiş haldeyken görünüm aynı.

## Yapıcıya bırakılanlar

- Yakınlaştırma payı, en küçük görünür bölge oranı, geçiş süreleri.
- Alttan açılan panelin uygulanışı (sürükleyerek kapatma dahil ya da yalnızca dokunma).
- Sahnenin telefondaki yüksekliği (taslaklarda ekranın yaklaşık üçte biri).
- Ara kırılım noktaları (ör. tablet yatay) ve küçük boşluk/tipografi ayarları.
- WhatsApp simgesi (satır içi SVG).
