# Changelog

All notable changes to NetArchitect are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Copy, paste and duplicate devices and locations (Ctrl+C, Ctrl+V, Ctrl+D and a Duplicate
  button), with their links and client devices, free names and no duplicate IPs or serials.
- Undo / redo (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z and toolbar buttons) for every change to a project,
  up to 100 steps; drags and typing are grouped into single steps.
- Screenshots of a fictional demo project in the README.

### Changed

- Code comments translated from Turkish to English.
- Seven generic catalog products renamed to English (e.g. "Ağ yazıcısı" → "Network printer");
  existing installations are renamed in place when the catalog seeder runs.

## [0.1.0] - 2026-12-03

First public release.

### Topology editor

- Canvas with switches, routers, firewalls, modems, WAN lines, access points and end devices.
- Port-level links with link types (primary, secondary, reserve, WAN), VLAN colors, editable
  paths that route around devices, label dragging and a data-flow animation.
- Ports with access / trunk mode, VLANs, speed, PoE and notes; switch SFP numbering after the
  copper ports.
- VLANs with IP networks, shown on routers and firewalls.
- Locations (frames) that grow with their devices and can be locked.
- Per-device colors: white, powder, 20 pastels and 48 more shades.
- Change a device's model to another catalog product while keeping matching ports and links.

### End devices and catalog

- End devices (clients) with VLAN, IP, credentials and bulk editing; automatic switch planning.
- Excel / CSV import and export of the client table (Turkish and English headers).
- Product catalog with a shared main list, user products, sections, search and brand logos
  (including MikroTik and Ruijie products).

### Documentation output

- PNG, SVG, print / PDF and project backup export.
- Sheet-based PDF with the diagram, VLAN structure, port plans and client table, with company
  logo and title block.

### Accounts and security

- JWT login with automatic token refresh; English and Turkish interface; light and dark themes.
- Profile and company information.
- User management for administrators, "forgot password" email links and the
  `netarchitect:user` command.
- Failed-login limits per email + IP, per IP and per account, so strangers cannot lock owners out.
- Project data, including device credentials, encrypted in the database.

### Project

- MIT license, README (with known security limitations), contributing guide, security policy,
  code of conduct.
- GitHub Actions CI (PHP tests and code style, front-end tests, lint, build, Docker image).
- Docker image and `docker-compose.yml` with MySQL.

[Unreleased]: https://github.com/cemalmetan/NetArchitect/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/cemalmetan/NetArchitect/releases/tag/v0.1.0
