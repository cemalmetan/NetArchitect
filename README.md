# NetArchitect

Ağ topolojisini sürükle-bırak ile tasarlamak için açık kaynak web uygulaması: switch, router,
firewall ve uç cihazları ekleyin, portları birbirine bağlayın, hangi hattan hangi VLAN'ın
geçtiğini görün.

*Open-source web app for designing network topologies with drag and drop: add switches, routers,
firewalls and end devices, connect ports, and see which VLANs travel over each link.*

> Durum: erken geliştirme. Giriş (JWT + 3 hatalı girişte 3 saat kilit), katalogdan cihaz ekleme,
> porttan porta hat çekme, VLAN tanımlama ve portlara atama, otomatik kayıt çalışıyor. Lokasyon
> bölgeleri, dışa aktarma ve çoklu proje henüz yok. Ayrıntılar için [PROJE.md](PROJE.md).

## Yapı

| Klasör | İçerik |
|---|---|
| `backend/` | Laravel 12 JSON API, JWT (`php-open-source-saver/jwt-auth`), MySQL |
| `frontend/` | React + TypeScript + Vite, React Flow, Tailwind + shadcn/ui, Zustand, react-i18next |

## Gereksinimler

- PHP 8.2+ ve Composer
- Node.js 20+
- MySQL 8 (InnoDB)

## Kurulum

```bash
# Backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
# .env içinde DB_* değerlerini ayarlayın, "netarchitect" veritabanını oluşturun
php artisan migrate --seed
php artisan serve            # http://localhost:8000

# Frontend (ayrı terminal)
cd frontend
npm install
npm run dev                  # http://localhost:5173  (/api istekleri 8000'e yönlenir)
```

### Apache / WAMP ile tek adresten çalıştırma

Arayüz derlenince Laravel'in `public` klasörüne yazılır ve Laravel onu `/api` ile aynı adresten
sunar; ayrı bir Node sunucusu gerekmez.

```bash
cd frontend
npm install
npm run build                # çıktı: backend/public/spa
```

Sanal sunucunun `DocumentRoot` değeri **`backend/public`** olmalıdır (proje kökü ya da kökteki
`public` değil) ve `mod_rewrite` açık olmalıdır:

```apache
<VirtualHost *:80>
    ServerName net.localhost.com
    DocumentRoot "c:/03_projeler/NetArchitect/backend/public"
    <Directory "c:/03_projeler/NetArchitect/backend/public/">
        Options +FollowSymLinks
        AllowOverride All
        Require local
    </Directory>
</VirtualHost>
```

Arayüzde değişiklik yaptıktan sonra `npm run build` komutunu yeniden çalıştırın. Canlı yenilemeli
geliştirme için `npm run dev` kullanın; API başka adresteyse `frontend/.env.local` dosyasına
`VITE_API_TARGET=http://net.localhost.com` yazın.

`migrate --seed` yalnızca geliştirme içindir; `test@example.com` / `password` kullanıcısını ekler.

## Testler

```bash
cd backend && php artisan test
cd frontend && npm run build && npm run lint
```

## Lisans

[MIT](LICENSE)
