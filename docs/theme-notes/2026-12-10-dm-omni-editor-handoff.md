# dm-omni: davetiye editörü için temadan silinecek kodlar

Tarih: 2026-12-10 · İlgili eklenti sürümü: Altegena Invitation Editor 1.5.0

## Ne değişti

Altegena 1.5.0 ile müşteri editörü baştan yazıldı. Editörün ve ürün sayfasındaki "Davetiyeni Özelleştir" düğmesinin bütün görünümü artık eklentinin kendi CSS'inde. Kâğıt dokusu da buna dahil.

Eklenti, temanın hedef aldığı sınıf ve kimlikleri artık kullanmıyor:

| Eski ad | Yeni durum |
|---|---|
| `#open-card-designer` | `#altegena-open-editor` |
| `.altegena-modal`, `.altegena-modal-header` | Kullanılmıyor (editör kökü `#card-designer.altegena-ed`) |
| `#altegena-add-to-cart-btn`, `.altegena-add-to-cart-btn` | Kullanılmıyor |
| `#close-card-designer`, `.altegena-close-btn` | Kullanılmıyor |

Bu yüzden temadaki ilgili kurallar artık hiçbir öğeye uymuyor: ölü kod. Silinmeleri görünümü değiştirmez. Temizlik eklenti yayınından bağımsızdır; 1.5.0'dan önce de sonra da yapılabilir.

## Silinecekler

### `assets/css/main.css`

1. **Özelleştir düğmesi bloğu** (bugün yaklaşık 844–922. satırlar): "DM CTA — Altın Mürekkep" yorumuyla başlayan blok.
   - `#open-card-designer` kuralının tamamı: gövde, `:hover`, `:active`, `::before`, `::after`, `:not(:disabled)…`, `.dm-cta-flash` varyantları.
   - `@keyframes dm-cta-sweep`, `dm-cta-sweep-once`, `dm-cta-flash`, `dm-cta-shockwave`. Bu dört keyframe yalnızca bu düğmede ve aşağıdaki eski "Sepete Ekle" düğmesinde kullanılıyor; ikisi de silindiği için keyframe'ler de silinmeli. Silmeden önce tema içinde başka kullanımları olmadığını bir aramayla doğrula.
2. **Editör penceresi bloğu** (bugün yaklaşık 2110–2217. satırlar): "SIMPLE-INVITATION-EDITOR — Crumpled paper texture" yorumuyla başlar, "Adres formu" yorumundan hemen önce biter.
   - `.altegena-modal .altegena-canvas` gölgesi ile `::before` / `::after` kâğıt dokusu. Eklentiye birebir taşındı.
   - `.altegena-modal #altegena-add-to-cart-btn` / `.altegena-add-to-cart-btn` kurallarının hepsi: gövde, `:hover`, `:active`, `::before` parıltı, `::after` halka, `:hover::after`.
   - `.altegena-modal .altegena-modal-header h2 { display: none !important }`.
   - `.altegena-modal #close-card-designer` / `.altegena-close-btn` ve `:hover`.

### `assets/js/main.js`

- `found_variation` dinleyicisindeki "Davetiyeni Özelleştir CTA flash" bloğu (bugün yaklaşık 827–834. satırlar): `document.getElementById('open-card-designer')` ile başlayıp `dm-cta-flash` sınıfını ekleyen/kaldıran kod. Yeni kimlikle hiçbir şey bulamaz. Hareket artık yalnızca kullanıcı eylemine yanıt olarak var.
- Aynı dinleyicideki diğer işler (pill seçimi, `.now-variation` fiyat yazımı) **kalır**.

## Kalacaklar

- `.single_variation_wrap`, `.product-wrap .woocommerce-variation-add-to-cart` gibi ürün sayfası düzen kuralları. Bunlar temanın işi.
- `main.css` ~829. satırdaki yorumda `#open-card-designer` geçiyor. Yorumu `#altegena-open-editor` olarak güncellemek yeterli.
- `inc/woocommerce.php` içindeki `altegena_seo_suppress_actions` filtresi (paylaşım sayfası SEO çıktısı). Değişmedi.

## Yapılmaması gerekenler

- Yeni `#altegena-open-editor` düğmesine ya da `#card-designer` içindeki herhangi bir öğeye temadan stil verme.
- Renk ayarlamak için tema CSS'i yerine eklenti ayarlarını kullan: **Ayarlar → Altegena Davetiye**.
  - **Ana buton rengi**: özelleştir, Sonraki ve Sepete ekle düğmeleri. Varsayılanı `#1F1B16`, temanın mürekkep rengi; yazı rengi otomatik seçilir.
  - **Vurgu rengi**.
  - **WhatsApp buton rengi**.
- Gerekirse `altegena_colors` filtresi de kullanılabilir.
- Eklentinin arayüz yazı tipi `--altegena-ui-font` değişkeniyle değiştirilebilir. Varsayılanı sistem yazı tipi.

## Kontrol

Silme işleminden sonra bir davetiye ürününde:
- Özelleştir düğmesi koyu zeminli, tam genişlikte görünmeli ve varyasyon seçilmeden soluk olmalı.
- Editör açılınca kartta kâğıt dokusu görünmeli.

Görünüm silmeden öncekiyle aynı olmalı.
