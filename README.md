# bikeAnything

A local macOS app for managing a bike collection, builds, ride logs, and reference material.

## Build on macOS

Install the Xcode Command Line Tools and use the original Bike workbook to generate the local seed data.

```sh
python3 scripts/import-bike.py /path/to/Bike.xlsx
bash scripts/build-mac.sh
```

The build script creates `build/bikeAnything.app` and launches it after closing any instance running from that location. The generated workbook data and diagrams stay local. App edits are saved in `~/Library/Application Support/bikeAnything/workspace.json`.
