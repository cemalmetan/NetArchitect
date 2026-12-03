# NetArchitect

[![CI](https://github.com/cemalmetan/NetArchitect/actions/workflows/ci.yml/badge.svg)](https://github.com/cemalmetan/NetArchitect/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**NetArchitect** is an open-source web application for designing and documenting network
topologies. Drag switches, routers, firewalls, modems, access points and end devices onto a canvas,
connect them port to port, assign VLANs, and get a clear, printable diagram that shows which
port goes where and which VLANs travel over every link.

It is built for network installers and IT teams who need to plan a site (a hotel, a campus, an
office) and hand over accurate documentation: topology drawings, VLAN and IP plans, port plans
and a list of every end device.

![NetArchitect editor: a hotel network with server room, lobby and restaurant, VLAN-colored links and port plans](docs/screenshots/editor.png)

<table>
  <tr>
    <td><img src="docs/screenshots/editor-dark.png" alt="Dark theme"></td>
    <td><img src="docs/screenshots/clients.png" alt="Client devices table with switch ports, IPs and VLANs"></td>
    <td><img src="docs/screenshots/catalog.png" alt="Product catalog with brands and port summaries"></td>
  </tr>
  <tr>
    <td align="center">Dark theme</td>
    <td align="center">Client devices table</td>
    <td align="center">Product catalog</td>
  </tr>
</table>

<sub>The screenshots show a fictional demo project ("Demo Hotel").</sub>

- **Stack:** Laravel 12 (JSON API, JWT) + React 19, TypeScript, React Flow, Tailwind / shadcn/ui
- **Languages:** English and Turkish (switchable at any time)
- **Themes:** light and dark
- **Devices:** works on desktop and mobile (drawer panels on small screens)
- **License:** [MIT](LICENSE)

---

## Contents

- [Features](#features)
  - [Projects](#projects)
  - [Canvas and devices](#canvas-and-devices)
  - [Ports](#ports)
  - [Links (cables)](#links-cables)
  - [VLANs and IP networks](#vlans-and-ip-networks)
  - [Locations](#locations)
  - [End devices (clients)](#end-devices-clients)
  - [Client table, Excel / CSV import and export](#client-table-excel--csv-import-and-export)
  - [Product catalog and brands](#product-catalog-and-brands)
  - [Workflow: steps and rules](#workflow-steps-and-rules)
  - [Export and printing](#export-and-printing)
  - [Profile and company information](#profile-and-company-information)
  - [Users and accounts](#users-and-accounts)
  - [Security](#security)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Docker](#docker)
- [Running](#running)
- [Development](#development)
- [Tests](#tests)
- [Adding products to the catalog](#adding-products-to-the-catalog)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Projects

- Each user has **multiple projects**; switch between them from the top bar, create new ones or
  delete them. The last opened project is remembered.
- Everything (devices, links, VLANs, locations, end devices, workflow) belongs to a project and is
  **saved automatically** a moment after every change.
- **Undo / redo:** Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z; Cmd on macOS), or the arrow buttons next to
  the project name. Covers every change to the drawing and lists — deleting, moving, editing,
  importing — up to 100 steps per project; a whole drag or a typed word is one step. Inside a text
  field Ctrl+Z still undoes typing.
- **Copy, paste and duplicate:** select devices or locations and press Ctrl+C / Ctrl+V, or Ctrl+D
  (also the **Duplicate** button in the right panel). A copied location brings its devices and
  client devices; links between copied devices come along. Copies get free names (SW-01 → SW-02,
  Lobby → Lobby 2); serial numbers and MAC addresses are cleared and an IP is kept only if it is not
  used yet. Copied location frames are placed beside the original. Works between projects too.
- **New project dialog:** project name and an initial VLAN list. Start from a suggested list
  (1 Management, 10 Server, 20 Camera, 30 IP Phone, 40 Wi-Fi, 50 Guest), copy the VLANs of the open
  project, or start empty.
- **Project backup (JSON):** download the whole project as one file and open it later as a new
  project.

### Canvas and devices

- Three-part layout: **left panel** (locations and catalog), **canvas** in the middle,
  **right panel** with the properties of whatever is selected.
- Add devices by **dragging them from the catalog** or by clicking. Device types: switch, router,
  firewall, modem, fiber WAN, Wi-Fi AP, camera, NVR, IP phone, IP PBX, server, PC, IoT and other.
- Each device is drawn as a box with:
  - a coloured header (by device type, or a **custom header colour** — white, powder and
    20 pastel colours, plus 48 more pastel tones),
  - the **brand logo** (a default logo for generic devices), name, model and management IP,
  - the **port row**, with every port coloured by its VLAN,
  - sections below listing **incoming and outgoing links**, attached **end devices**
    (e.g. "Camera ×10 · VLAN 20 · ports 1–10") and VLAN-only ports,
  - on routers and firewalls, a **VLANs and IP networks** section listing every VLAN that passes
    through the device with its subnet.
- Router boxes are slightly wider, and router / firewall ports are always laid out side by side
  on a single row.
- **Change model:** switch an existing device to another catalog product. Before applying, a
  preview shows the old and new port counts, which links are kept and which are removed. Ports are
  matched by name, then by order (copper with copper, SFP with SFP), so existing links and VLAN
  settings are preserved wherever possible. You can also change only the brand and model and keep
  the ports as they are.
- **Device details:** brand, model, serial number, management username / password, notes and
  photos.

### Ports

- Port types: RJ45 (LAN), WAN and SFP / SFP+ (including QSFP), with speeds from 100M to 400G and
  PoE marking.
- Devices with up to 8 ports show full port names (WAN1, LAN2…); larger devices show compact
  numbered squares in two rows. Hovering shows the full name, speed, attached device and VLAN.
- Click a port (Shift-click for several) to set its **mode** (access / trunk), **VLANs**, speed
  and note.
- **"Where does it go":** choose the far end of a port from a list
  (location › device · port) instead of dragging a cable.
- Add LAN, WAN or SFP ports later from the right panel; remove unused ports.
- On switches, SFP ports continue the copper numbering (24 copper ports → SFP25, SFP26…).

### Links (cables)

- Draw a link by dragging from one port to another. One cable per port; a device cannot connect
  to itself. If a connection is refused, a short notice explains why (port taken, already linked…).
- **Link types:** main, secondary (dashed orange), reserve (dotted) and WAN.
- **Colours follow the VLAN:** a single-VLAN link is drawn in that VLAN's colour; a trunk link is
  striped with the colours of all VLANs it carries.
- **Labels** show both ends and the speed, e.g. `SW-01 · SFP25 → SW-03 · SFP25 · 10G`, plus the
  VLANs carried. The label has a thick border in the cable's colour. A warning appears if the two
  ends have different VLAN settings.
- **Automatic routing:** links leave and enter boxes from the sides or the bottom (never the top),
  avoid crossing the boxes they connect, and run in separate lanes so they don't overlap.
- **Editable paths:** add, drag and delete bend points; drag a label to slide its segment;
  "Reset path" returns to the automatic route. Bend points follow when devices are moved.
- **Flow animation:** dots travel along each link from source to target, faster on faster links.
  Can be switched off from the canvas controls and respects the "reduce motion" system setting.

### VLANs and IP networks

- Define VLANs per project: number, name, IP network (subnet) and colour.
- The VLAN dialog shows how many ports and devices use each VLAN and asks before deleting one that
  is in use.
- A **legend** on the canvas lists the VLANs and the link types.

### Locations

- **Locations** (e.g. "Restaurant", "Server room", "Building B") are dashed frames on the canvas
  with a name, description and photos. Devices placed inside move with the frame.
- Frames grow automatically to fit their devices. A **lock** keeps the frame from being moved or
  resized; devices inside can still be arranged but cannot be dragged out.
- Add devices to a location in bulk: choose a type or a catalog product, a name and a quantity
  (numbered automatically: CAM-01, CAM-02…).
- **Automatic port assignment:** "Assign N devices to ports" fills free copper ports of the
  location's switches and, if needed, adds 8/16/24/48-port switches, reserving the last port of each
  new switch as a trunk uplink.

### End devices (clients)

- Cameras, APs, phones, PCs, IoT devices and similar can be kept as **lightweight records** instead
  of boxes: each one is assigned to a switch port, which takes the device's VLAN colour, and the
  switch shows a counter such as "Camera ×14 · VLAN 20".
- Fields: name, group, port, IP, VLAN, brand, model, MAC, serial number, location description,
  username / password and photos.
- Any client type can also be added as a full box with its own ports.
- **Reserved ports:** if a port holds a client record and a real client box is later connected
  to it, the record is replaced by the box and its data (IP, VLAN, serial…) is carried over.

### Client table, Excel / CSV import and export

- A spreadsheet-like **client table** for all end devices: filter by location, group or text, sort,
  and edit cells in place (Tab / Enter navigation).
- **Bulk fill** brand, model, credentials, VLAN or location description for the selected rows.
- **Sequential IPs** from a start address (skipping .0 and .255), with warnings for duplicates and
  addresses outside the VLAN's network.
- **Export to Excel (CSV)** — semicolon separated, UTF-8 with BOM, protected against formula
  injection; passwords only if explicitly included.
- **Import from Excel / CSV** with a preview before anything changes. English or Turkish headers
  are recognised; existing records are updated by name, new ones are added and can be attached to a
  given switch port. Errors are listed with row numbers. A blank template can be downloaded.

### Product catalog and brands

- A shared catalog of **285 products** ready to use:

  | Brand | Products |
  |---|---|
  | Ruijie | 113 |
  | MikroTik | 110 |
  | Ubiquiti | 8 |
  | TP-Link | 6 |
  | Cisco | 4 |
  | Hikvision | 4 |
  | HPE Aruba | 3 |
  | Fortinet, Dahua, Yealink, Grandstream | 2 each |
  | Netgate, Synology | 1 each |
  | Generic models | 27 |

  By type: 162 switches, 56 routers, 35 Wi-Fi APs, plus firewalls, cameras, NVRs, IP phones,
  PBXs, modems, servers, PCs and IoT devices.
- Each product has its port layout (count, type, speed, PoE, naming), PoE budget, description,
  datasheet link and an optional image. Adding a product to the canvas creates a box with exactly
  those ports.
- Search by any words ("cisco 24"), filter by section, brand and source (shared list / mine).
- **Your own products:** every user can add, edit and delete private products. The shared list is
  edited only by administrators.
- **Brands:** a brands page with logos and websites. Administrators can upload or remove logos,
  edit websites and add or delete brands. Logos appear in the catalog and on the device boxes.

### Workflow: steps and rules

- **Steps:** an ordered checklist of work to do on the project.
- **Rules:** standing rules for the installation (e.g. "Uplinks are always SFP"); they are also
  shown on the canvas.

### Export and printing

- **PNG** of the whole diagram (not just the visible part), with an optional title and legend
  (project name, date, company logo, VLANs and IP networks, link types, rules), light theme
  rendering, transparent background and 1x / 2x / 3x resolution.
- **SVG** vector export.
- **Multi-page PDF** (via the browser's print dialog, A3 or A4 landscape) in a technical drawing
  style with sheet numbers and a title block (company, prepared by, date, revision):
  - network diagram with VLAN / IP legend, link types, location counts and rules,
  - VLAN structure, device / IP table and a port plan for every network device,
  - client devices per location,
  - optional work steps.
  Long tables flow onto the next column or sheet automatically. Passwords are never printed.
- **Project backup (JSON)** and restore as a new project.

### Profile and company information

- Edit your name, email, phone and title; change your password.
- Company details (name, address, phone, email, website, tax office / number and logo) are used on
  printouts and exports. Until a company uploads its own logo, the NetArchitect logo is used.

### Users and accounts

- **User management** for administrators (Profile → Users): add users, set a new password, unlock
  an account locked by failed logins, grant or remove administrator rights, and disable or
  re-enable accounts. Users are never deleted, so their projects are kept; a disabled user cannot
  sign in and any open session ends immediately.
- An administrator cannot remove their own rights or disable themselves, and there is always at
  least one active administrator.
- **Forgot password:** users request a reset link by email from the sign-in page. The link is
  valid for 60 minutes and works once. The form gives the same answer for unknown addresses, so it
  cannot be used to find accounts.
- **Command line:** `php artisan netarchitect:user` creates users and resets passwords — for the
  first administrator of a new installation, or when nobody can sign in.

### Security

- Login with **JWT** access tokens that refresh automatically while you work.
- **Failed-login limits that strangers cannot use to lock you out:**
  - 3 failures for an account **from the same IP** lock that account on that IP for 3 hours — the
    owner can still sign in from elsewhere;
  - 20 failures from one IP (any accounts) block that IP for 1 hour;
  - 10 failures for one account from any IPs lock it for 15 minutes.

  Unknown addresses are counted the same way, so the answers never reveal which accounts exist.
  Administrators can unlock an account early; a password reset also unlocks it.
- Project data — including device credentials — is **encrypted in the database** with the
  application key (`APP_KEY`).
- Uploaded images are stored under random names, limited to JPG / PNG / WebP / GIF up to 5 MB,
  and scripts cannot run in the upload folder.
- Users only see their own projects and private products.

**Known limitations**

- **Uploaded photos and logos are public by link.** They are served as static files from
  `public/uploads/` under long random names, so they cannot be guessed or listed — but anyone who
  has the exact link can open them without signing in. Do not upload images that must stay secret.
- **The access token is kept in the browser's `localStorage`.** This keeps the app simple and
  works without cookies, but if malicious script ever ran on the page it could read the token.
  The app sets no third-party scripts; keep it that way, serve it over HTTPS, and sign out on
  shared computers. Tokens expire after an hour unless refreshed.

---

## Project structure

NetArchitect is a single Laravel 12 project; the user interface is a React app inside it.

| Path | Contents |
|---|---|
| `app/`, `routes/api.php`, `database/` | JSON API, JWT authentication (`php-open-source-saver/jwt-auth`), MySQL migrations and seeders |
| `resources/js/` | Front end: React + TypeScript, React Flow (`@xyflow/react`), Tailwind CSS + shadcn/ui, Zustand, react-i18next |
| `resources/js/pages`, `resources/js/components` | Screens and components |
| `resources/js/topology/` | Topology logic: types, link routing, model change, CSV, exports and print layout |
| `resources/js/stores/` | Application state (topology, UI, authentication) |
| `resources/js/locales/` | English and Turkish texts |
| `resources/views/app.blade.php` | The single Blade page that loads the React app |
| `database/data/device-models.json` | The shared product catalog |
| `public/images/brands/` | Brand logos shipped with the app (sources in the folder's README) |
| `public/uploads/` | Uploaded photos and logos (not in the repository) |

## Requirements

- PHP 8.4+ and Composer
- Node.js 20.19+ or 22.12+
- MySQL 8 (InnoDB)

## Installation

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
# set the DB_* values in .env and create the "netarchitect" database
php artisan migrate --seed
npm run build
```

> **Back up your `APP_KEY`.** Project data (including device username / password notes) is stored
> encrypted with the `APP_KEY` in `.env`. If the key is lost or changed, existing projects can no
> longer be read.

`migrate --seed` loads the product catalog and brands. When `APP_ENV=local` it also creates a
**development-only** administrator `test@example.com` / `password`; on any other environment no
user is created.

### First administrator

Create the first user from the command line (the password is asked for securely):

```bash
php artisan netarchitect:user admin@example.com --name="Your Name" --admin
```

After that, administrators add and manage everyone else in the app (Profile → Users). The same
command resets a password and unlocks the account if nobody can sign in:

```bash
php artisan netarchitect:user admin@example.com
```

### Email (password reset)

"Forgot password" sends a reset link by email. Set the `MAIL_*` values in `.env` to your SMTP
server and `APP_URL` to the address users open, for example:

```dotenv
APP_URL=https://netarchitect.example.com
MAIL_MAILER=smtp
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USERNAME=netarchitect@example.com
MAIL_PASSWORD=your-smtp-password
MAIL_FROM_ADDRESS=netarchitect@example.com
```

With the default `MAIL_MAILER=log`, emails are written to `storage/logs/laravel.log` instead of
being sent — handy for development.

### Behind a reverse proxy

Failed-login limits are counted per client IP. If NetArchitect runs behind a reverse proxy or load
balancer, list its address(es) in `.env` so the real client IP is used:

```env
TRUSTED_PROXIES=10.0.0.5,10.0.0.6   # or * to trust any proxy
```

## Docker

The repository includes a `Dockerfile` and a `docker-compose.yml` that run NetArchitect with
MySQL — no PHP, Node or MySQL needed on the host:

```bash
docker compose up -d
docker compose exec app php artisan netarchitect:user you@example.com --name="Your Name" --admin
```

Then open http://localhost:8080. On every start the container applies database migrations and
updates the product catalog.

- `APP_KEY` and `JWT_SECRET` are generated on first start and kept in the `storage` volume
  (`storage/docker-keys.env`). **Back this file up** — project data is encrypted with `APP_KEY`.
  You can also set both yourself as environment variables.
- Data lives in three volumes: `database` (MySQL), `storage` and `uploads` (images).
- Settings can be changed in a `.env` file next to `docker-compose.yml`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `NETARCHITECT_PORT` | `8080` | Port on the host |
| `NETARCHITECT_URL` | `http://localhost:8080` | Public address (used in password reset links) |
| `DB_PASSWORD` | `netarchitect` | MySQL password — change it |
| `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS` | `log` | SMTP for password reset emails |
| `TRUSTED_PROXIES` | — | Reverse proxy address(es), see [Behind a reverse proxy](#behind-a-reverse-proxy) |

Put the container behind a reverse proxy with HTTPS for anything other than local use.

## Running

**Apache (e.g. WAMP / XAMPP):** point the virtual host's `DocumentRoot` to the project's `public`
folder and enable `mod_rewrite`.

```apache
<VirtualHost *:80>
    ServerName netarchitect.localhost
    DocumentRoot "/path/to/NetArchitect/public"
    <Directory "/path/to/NetArchitect/public/">
        Options +FollowSymLinks
        AllowOverride All
        Require local
    </Directory>
</VirtualHost>
```

**Without Apache:** `php artisan serve` starts the app at http://localhost:8000.

## Development

- While `npm run dev` is running, changes under `resources/js` appear in the browser immediately
  (open the app through Apache or `php artisan serve`).
- Without `npm run dev`, the app uses the last build; run `npm run build` after changes.

## Tests

```bash
php artisan test            # back-end feature tests (SQLite in memory)
vendor/bin/pint --test      # PHP code style
npm test                    # front-end unit tests (Vitest, tests/js)
npx tsc -b                  # type check
npm run lint                # oxlint
npm run build               # production build
```

GitHub Actions runs all of these on every push and pull request, and also builds and starts the
Docker image.

## Adding products to the catalog

Products can be added from the app (Catalog → Add product). To add products to the shared list
for everyone, edit `database/data/device-models.json` and reload it:

```bash
php artisan db:seed --class=DeviceModelSeeder
php artisan db:seed --class=BrandSeeder
```

Each product describes its ports as groups, for example 24 copper ports and 4 SFP+ ports:

```json
{
  "kind": "switch",
  "vendor": "Example",
  "model": "SW-24G-4X",
  "ports": [
    { "prefix": "", "count": 24, "kind": "rj45", "speed": "1G", "poe": true },
    { "prefix": "SFP", "count": 4, "kind": "sfp+", "start": 25, "speed": "10G" }
  ],
  "poe_budget": 370
}
```

Brand names and logos are trademarks of their respective owners; see
`public/images/brands/README.md`.

## Contributing

Contributions are welcome — please read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Questions and ideas are welcome in
[Discussions](https://github.com/cemalmetan/NetArchitect/discussions). Report security problems privately as described in
[SECURITY.md](SECURITY.md). Changes are listed in the [CHANGELOG](CHANGELOG.md).

## License

[MIT](LICENSE)
