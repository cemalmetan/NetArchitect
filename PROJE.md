# NetArchitect — Proje Tanımı

> Durum: **Kurulum tamamlandı.** Giriş, tema, dil ve boş tuval çalışıyor; cihaz/port/VLAN özellikleri sırada.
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
7. Açık kaynak lisansı (MIT, GPL, Apache 2.0).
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

## 8. Sonraki Adımlar

1. Veri modeli: projeler, VLAN'lar, cihaz modelleri (port şablonu), cihazlar, portlar, bağlantılar, bölgeler.
2. Port ızgaralı özel switch düğümü ve porttan porta bağlantı.
3. VLAN tanımlama ve portlara atama (sağ panel).
4. Router/firewall WAN port açıklamaları.
5. Bölgeler, lejant, notlar; PNG/SVG/JSON dışa aktarma.
6. Cihaz kataloğu içe aktarımı.
