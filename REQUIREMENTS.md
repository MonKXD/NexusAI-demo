# Requirements

## Platforms
- Android (installable APK for testing on other phones)
- iOS (added later; needs a Mac or a paid cloud build route)
- Windows laptop (installable desktop app) and web browser
- Layouts that suit both phone and laptop screens

## Online and offline
- Full features online, with data synced across devices
- Core features work offline, data survives restart, syncs on reconnect
- Internet-only features say so clearly

## Users and roles
Super admin, society admin, resident, security guard, facility manager,
accountant, maintenance staff, visitor. Each sees only what it is allowed to.
New accounts need admin approval.

## Features
All features below belong to the first release (Android and Windows).

### Core (build first)
- Sign up, sign in, roles
- Resident dashboard
- Live sensor readings
- Fire alarm with sound
- Complaints
- Notifications

### Community
- Society management, multiple societies, flats and residents explorer
- Floor plan quick access
- Visitor QR passes and visitor logs
- Amenity booking
- Smart parking
- Maintenance payments, invoices, UPI QR, payment trends and forecast

### Utilities and IoT
- IoT device management (ESP32)
- Water management and leak alerts
- Electricity management
- Solar energy dashboard
- Garden irrigation
- Hardware prototype view

### Security
- AI security and gate control
- Camera feeds and pairing a phone as a remote camera
- Face sign-in

### Intelligence and extras
- 3D digital twin
- AI assistant and utility forecasts
- Voice commands
- Analytics and PDF report export
- Google Workspace (Gmail and Calendar)

## Live sensors
Electricity (voltage, current, power, energy), water flow and total, pressure,
tank level, turbidity, flame detection. Sources: local ESP32 over Wi-Fi,
cloud, and a clearly labelled demo mode.
