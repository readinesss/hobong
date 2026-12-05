> **보류(2026-12-05, 소유자 결정 D3).** 이 시제품은 웹앱의 CI·검토 범위 밖이다. 빌드는 손으로만 돌린다(`.github/workflows/widget-build.yml`, workflow_dispatch). 다시 개발하기로 하면 별도 저장소로 옮기는 것을 먼저 검토한다. 배포·배포 준비를 하지 않는다.

# Hobong native appearance widget prototype

Standalone Windows Forms (.NET 8 Windows), no packages or embedded webview. Build with `dotnet build desktop/Hobong.Widget/Hobong.Widget.csproj -c Release`. Windows .NET 8 Desktop Runtime required to run. Export the explicitly chosen appearance-only JSON in the web life dialog and open it manually in this program. 48x48 RGBA, max 20KB, no user/HR fields, no automatic browser storage access or network. Right-click/tray controls: always on top, opacity, click-through (tray unlock, restart defaults safe), close hides, tray exit quits. No installer, autostart, live IPC, panel widgets, user data migration or full-screen/lock handling yet. Windows build is not proof of interactive window behavior; run #86 actual GUI/DPI/CPU/RAM/installer/signing gates before distribution. Separate from single HTML build; do not deploy or distribute prototype as finished application.

The tray menu also opens a separate read-only local clock. Its timer runs only while visible. The Windows CI publishes a framework-dependent win-x64 prototype artifact for testing; .NET 8 Desktop Runtime is required. This is not a signed installer or an operating deployment.
