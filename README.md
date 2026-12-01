# NetArchitect

Ağ topolojisini sürükle-bırak ile tasarlamak için açık kaynak web uygulaması: switch, router,
firewall ve uç cihazları ekleyin, portları birbirine bağlayın, hangi hattan hangi VLAN'ın
geçtiğini görün.

*Open-source web app for designing network topologies with drag and drop: add switches, routers,
firewalls and end devices, connect ports, and see which VLANs travel over each link.*

> Durum: erken geliştirme. Giriş (JWT + 3 hatalı girişte 3 saat kilit), katalogdan cihaz ekleme,
> porttan porta hat çekme, VLAN tanımlama ve portlara atama, lokasyonlar ve cihaz envanteri,
> cihaz sayısına göre otomatik switch ve port ataması, resim ekleme, iş akışı (adımlar ve
> kurallar), birden fazla proje, otomatik kayıt çalışıyor. Dışa aktarma henüz yok.

## Yapı

Tek bir Laravel 12 projesidir; arayüz Laravel'in içinde React ile yazılmıştır.

| Yer | İçerik |
|---|---|
| `app/`, `routes/api.php`, `database/` | JSON API, JWT girişi (`php-open-source-saver/jwt-auth`), MySQL |
| `resources/js/` | Arayüz: React + TypeScript, React Flow, Tailwind + shadcn/ui, Zustand, react-i18next |
| `resources/js/pages`, `components` | Ekranlar ve bileşenler (tasarım değişiklikleri burada yapılır) |
| `resources/js/locales` | Türkçe ve İngilizce metinler |
| `resources/views/app.blade.php` | React uygulamasını yükleyen tek Blade sayfası |
| `public/uploads/` | Yüklenen cihaz ve lokasyon fotoğrafları (depoya girmez; adresi bilen görebilir) |
| `database/data/device-models.json` | Ortak cihaz kataloğu (yeni model eklemek için bu dosyayı düzenleyin) |

## Gereksinimler

- PHP 8.2+ ve Composer
- Node.js 20+
- MySQL 8 (InnoDB)

## Kurulum

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
# .env içinde DB_* değerlerini ayarlayın, "netarchitect" veritabanını oluşturun
php artisan migrate --seed
npm run build
```

> **APP_KEY'i yedekleyin.** Proje verisi (cihazların kullanıcı adı / şifre notları dahil)
> veritabanında `.env` içindeki `APP_KEY` ile şifreli saklanır. Bu anahtar kaybolur ya da
> değişirse mevcut projeler okunamaz.

`migrate --seed` yalnızca geliştirme içindir; `test@example.com` / `password` kullanıcısını ve
cihaz kataloğunu ekler.

## Çalıştırma

**Apache / WAMP:** sanal sunucunun `DocumentRoot` değeri projenin `public` klasörü olmalı ve
`mod_rewrite` açık olmalıdır.

```apache
<VirtualHost *:80>
    ServerName net.localhost.com
    DocumentRoot "c:/03_projeler/NetArchitect/public"
    <Directory "c:/03_projeler/NetArchitect/public/">
        Options +FollowSymLinks
        AllowOverride All
        Require local
    </Directory>
</VirtualHost>
```

**Apache olmadan:** `php artisan serve` komutu uygulamayı http://localhost:8000 adresinde açar.

## Arayüzü geliştirme

- `npm run dev` çalışırken `resources/js` altındaki değişiklikler tarayıcıya anında yansır
  (sayfayı Apache ya da `php artisan serve` adresinden açın).
- `npm run dev` çalışmıyorken uygulama son derlenmiş sürümü kullanır; değişikliklerden sonra
  `npm run build` çalıştırın.

## Testler

```bash
php artisan test
npm run build && npm run lint
```

## Lisans

[MIT](LICENSE)
