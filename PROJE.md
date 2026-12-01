# NetArchitect — Proje Tanımı

> Durum: **Editörün çekirdeği çalışıyor.** Katalogdan cihaz ekleme, porttan porta hat çekme, VLAN tanımlama ve portlara atama, otomatik kayıt hazır. Bölgeler, dışa aktarma ve katalog içe aktarımı sırada.
> Son güncelleme: 2026-12-01

## 1. Amaç

Ağ (network) yapısını görsel olarak tasarlamak ve belgelemek için açık kaynak bir web uygulaması.
Kullanıcı switch, router, firewall ve uç cihazları tuvale ekler, portlarını sürükle-bırak ile
birbirine bağlar ve her bağlantıdan hangi VLAN'ların geçtiğini görür.

İşin sonunda çıktı: kullanıcının vereceği örnek şemaya benzeyen bir ağ topoloji diyagramı.

## 2. Genel Bilgiler

| Konu | Karar |
|---|---|
| Lisans / dağıtım | Açık kaynak, Git projesi |
| Backend | Laravel 12, yalnızca JSON API; JWT için `php-open-source-saver/jwt-auth` |
| Veritabanı | MySQL 8 (InnoDB); tuval konumları ve port şablonları JSON kolonlarda |
| Frontend | React + TypeScript + Vite; API ile `axios` üzerinden JSON haberleşmesi (jQuery yok) |
| Tuval | React Flow (`@xyflow/react`) |
| Arayüz | Tailwind CSS + shadcn/ui |
| Durum yönetimi | Zustand |
| Çoklu dil | `react-i18next` |
| Dışa aktarma | `html-to-image` ile PNG/SVG, ayrıca JSON içe/dışa aktarma |
| Cihaz kataloğu kaynağı | NetBox `devicetype-library` içe aktarımı (lisans ve marka kapsamı doğrulanacak) + kullanıcı tanımlı modeller |
| Tasarım desteği | UI/UX Pro Max skill'i kullanılabilir |
| Diller | Türkçe ve İngilizce |
| Tema | Açık (white) ve koyu (dark) |
| Cihaz uyumu | Mobil ve masaüstü (responsive) |

## 3. Arayüz Yerleşimi

- **Sol menü:** gezinme ve cihaz ekleme.
- **Orta alan:** sürükle-bırak çalışan topoloji tuvali.
- **Sağ özellik menüsü:** seçili cihazın / portun / bağlantının özellikleri; iş akışı da burada yer alır.

## 4. İşlevsel Gereksinimler

### 4.1 Cihaz kataloğu
- Dünyadaki switch'ler **model model** sisteme eklenebilmeli (marka, model, port sayısı ve port tipleri).
- Katalog genişletilebilir olmalı; kullanıcı yeni model tanımlayabilmeli.

### 4.2 Switch ve portlar
- Tasarıma switch eklenir.
- Her porta VLAN yapısı atanır.
- Hangi switch'in hangi portundan hangi switch'e bağlı olduğu ve o bağlantıdan hangi VLAN'ların gittiği görülür.

### 4.3 VLAN'lar
- VLAN'lar önceden tanımlanır.
- Bağlantılar kurulurken bu tanımlı VLAN'lar kullanılır ve şemada gösterilir.

### 4.4 Router / Firewall
- Router ve firewall eklenebilir.
- Portları tanımlanabilir.
- Her port için internetin hangi hattan / nasıl geldiği ve nasıl dağıtıldığı yazılabilir ve düzenlenebilir.

### 4.5 Uç cihazlar
- Wi-Fi erişim noktaları, kameralar ve IP telefonlar eklenir.
- Hangi switch'e / porta bağlı oldukları görülür.

### 4.6 Bağlantılar
- Cihazlar sürükle-bırak mantığıyla birbirine bağlanır.
- Bağlantı port seviyesindedir (cihaz A portu ↔ cihaz B portu).

## 5. Kimlik Doğrulama ve Güvenlik

- Kullanıcı girişi zorunlu.
- JWT token ve session yapısı.
- **3 hatalı girişte kullanıcı 3 saat bloklanır.**

## 6. Netleşmesi Gereken Noktalar

Görsel geldikten sonra birlikte karara bağlanacak:

1. ~~Veritabanı~~ → MySQL (WAMP'ta hazır olduğu için).
2. Bloklama şu an **kullanıcı hesabına** uygulanıyor; IP bazlı da istenirse eklenecek.
3. Tek kullanıcı mı, çok kullanıcılı / rol bazlı (admin, görüntüleyici) yapı mı.
4. Bir kullanıcının birden fazla proje / lokasyon şeması olacak mı.
5. Dışa aktarma formatı (PNG, PDF, SVG, JSON).
6. Cihaz kataloğunun ilk içeriği: hangi markalarla başlanacak, veriler nasıl girilecek (elle / JSON içe aktarma).
7. ~~Açık kaynak lisansı~~ → MIT.
8. Trunk / access port ayrımı, native VLAN, LACP / port-channel, PoE gibi ayrıntıların kapsamı.

## 7. Hedef Çıktı (örnek şemadan)

Kullanıcının verdiği örnek şemadaki öğeler tuvalde karşılanacak:

- Üstte WAN modemleri → firewall (WAN portları, yük dengeleme notu) → omurga switch.
- Her switch kutusunda ad, model, yönetim IP'si ve VLAN rengine boyanmış port ızgarası.
- Lokasyon bölgeleri (Restoran, Bungalow, At Çiftliği, Yeni Otel) kesikli çerçeveli gruplar olarak.
- Hat tipleri: Fiber 1 (düz), Fiber 2 (kesikli turuncu), rezerve (noktalı), WAN.
- Hat üstünde port eşleşmesi etiketi (ör. `SFP1 → SFP26`).
- Cihaz altında uç cihaz sayaçları (Kamera ×14, AP ×4 …) ve serbest notlar.
- Sağda VLAN/port renk lejantı, hat lejantı, fiber damar planı ve kurallar kutusu.

## 8. Veri Modeli

- **`projects`**: `user_id`, `name`, `data` (JSON). Topolojinin tamamı tek belgede tutulur:
  `{ vlans: [], nodes: [], edges: [], rules: [], tasks: [] }`. Editör her değişiklikten kısa süre sonra belgeyi
  `PUT /api/projects/{id}` ile kaydeder. Bu sayede JSON içe/dışa aktarma doğrudan aynı biçimi kullanır.
- **`device_models`**: `kind`, `vendor`, `model`, `ports` (JSON port grupları: `prefix`, `count`, `kind`, `start`).
  `user_id` boşsa ortak katalog kaydıdır, doluysa kullanıcının kendi modelidir.
- Ortak katalog `backend/database/data/device-models.json` dosyasından yüklenir; yeni model eklemek
  için bu dosyaya satır eklemek yeterlidir (`php artisan db:seed --class=DeviceModelSeeder`).
- Belge içinde: **VLAN** = numara, ad, ağ, renk. **Cihaz** = tür, ad, marka/model, IP, not, portlar.
  **Port** = ad, tür, mod (boş / access / trunk), VLAN listesi, not. **Hat** = iki uç port, hat tipi, etiket.

## 9. Yapılanlar

- Katalogdan sürükle-bırak (ya da tıklayarak) cihaz ekleme; katalogda arama.
- Port ızgaralı cihaz düğümü; portlar VLAN rengine boyanır, trunk portlar halkalı gösterilir.
- Porta tıklayarak, Shift ile birden fazla port seçerek mod ve VLAN atama.
- Porttan porta hat çekme. Bir porta tek hat bağlanır; cihaz kendine bağlanamaz.
- Hat tipleri: ana, ikincil, rezerve, WAN. Hat etiketinde port adları ve taşınan VLAN'lar yazar;
  iki ucun VLAN ayarı uyuşmuyorsa hat üzerinde uyarı gösterilir.
- Cihaz altında VLAN'a göre port sayaçları (ör. "Kamera ×14") ve not.
- İş akışı (sağ panel): sıralı, işaretlenebilir "yapılacak adımlar" ve kalıcı "uyulması gereken
  kurallar". Kurallar tuvalde de kutu olarak görünür. İkisi de proje belgesinde saklanır.
- Erişim token'ının süresi (60 dk) dolduğunda arayüz onu kendiliğinden yeniler; kullanıcı
  çalışırken giriş ekranına atılmaz.
- Arayüz derlenip Laravel üzerinden tek adresten sunulur (Apache/WAMP).
- Tuvalde VLAN ve hat lejantı; otomatik kayıt; açık/koyu tema; TR/EN; mobilde çekmece paneller.

## 10. Sonraki Adımlar

1. Lokasyon bölgeleri (kesikli çerçeveli gruplar) ve serbest not / kurallar kutuları.
2. PNG/SVG ve JSON dışa aktarma, JSON içe aktarma.
3. Birden fazla proje: liste, yeni proje, silme.
4. Arayüzden kullanıcı tanımlı cihaz modeli ekleme (API'si hazır).
5. NetBox `devicetype-library` içe aktarımı.
6. Katalogdaki Ruijie port dizilimlerinin üretici belgeleriyle doğrulanması.
