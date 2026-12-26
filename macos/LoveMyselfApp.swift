import AppKit
import Foundation
import UserNotifications
import WebKit

private let localURLString = "http://127.0.0.1:3434"
private let hostedURLString = "https://love-thyself.vercel.app"

@main
final class LoveMyselfApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate,
    WKScriptMessageHandler, UNUserNotificationCenterDelegate, WKDownloadDelegate
{
    private var window: NSWindow!
    private var webView: WKWebView!
    private var statusItem: NSStatusItem!
    private var baseURLString: String = hostedURLString
    private var localServerProcess: Process?

    static func main() {
        let app = NSApplication.shared
        let delegate = LoveMyselfApp()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMainMenu()
        setupStatusBar()
        setupNotifications()
        setupWindow()
        resolveTargetAndLoad()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showMainWindow()
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let proc = localServerProcess, proc.isRunning {
            proc.terminate()
        }
    }

    // MARK: - Window & WebView

    private func setupWindow() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "lovemyselfReminders")
        config.userContentController.add(self, name: "lovemyselfServer")
        config.mediaTypesRequiringUserActionForPlayback = []

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        let rect = NSRect(x: 0, y: 0, width: 1240, height: 820)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "LoveMyself"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(red: 0.094, green: 0.086, blue: 0.078, alpha: 1.0)
        window.minSize = NSSize(width: 820, height: 600)
        window.contentView = webView
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func showMainWindow(path: String? = nil) {
        if let p = path, let url = URL(string: baseURLString + p) {
            webView.load(URLRequest(url: url))
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: - Local Server Discovery or Hosted Web Fallback

    private func isLocalServerReachable(completion: @escaping (Bool) -> Void) {
        guard let url = URL(string: localURLString) else {
            completion(false)
            return
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = 0.6
        URLSession.shared.dataTask(with: req) { _, resp, _ in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async { completion(ok) }
        }.resume()
    }

    private func findLocalRepoDir() -> String? {
        let envDir = ProcessInfo.processInfo.environment["LOVEMYSELF_DIR"]
        let home = NSHomeDirectory()
        let candidates = [
            envDir,
            "\(home)/lovemyself",
            "\(home)/projects/lovemyself",
            "\(home)/projects/personal/tehjawn/mirror",
        ].compactMap { $0 }

        let fm = FileManager.default
        for dir in candidates {
            if fm.fileExists(atPath: "\(dir)/package.json") && fm.fileExists(atPath: "\(dir)/.next") {
                return dir
            }
        }
        return nil
    }

    private func resolveTargetAndLoad() {
        isLocalServerReachable { [weak self] reachable in
            guard let self else { return }
            if reachable {
                self.baseURLString = localURLString
                self.loadPath("/")
                return
            }

            if let repoDir = self.findLocalRepoDir() {
                self.launchLocalServer(in: repoDir)
                self.waitForLocalServer(attemptsRemaining: 12) { nowReady in
                    self.baseURLString = nowReady ? localURLString : hostedURLString
                    self.loadPath("/")
                }
            } else {
                self.baseURLString = hostedURLString
                self.loadPath("/")
            }
        }
    }

    private func waitForLocalServer(attemptsRemaining: Int, completion: @escaping (Bool) -> Void) {
        isLocalServerReachable { [weak self] ready in
            if ready || attemptsRemaining <= 0 {
                completion(ready)
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                self?.waitForLocalServer(attemptsRemaining: attemptsRemaining - 1, completion: completion)
            }
        }
    }

    @objc private func restartLocalServer() {
        if let proc = localServerProcess, proc.isRunning {
            proc.terminate()
            localServerProcess = nil
        }
        guard let repoDir = findLocalRepoDir() else {
            showMainWindow(path: "/")
            return
        }
        launchLocalServer(in: repoDir)
        waitForLocalServer(attemptsRemaining: 14) { [weak self] ready in
            guard let self else { return }
            if ready {
                self.baseURLString = localURLString
                self.loadPath("/")
            }
        }
    }

    private func launchLocalServer(in dir: String) {
        let proc = Process()
        proc.currentDirectoryURL = URL(fileURLWithPath: dir)
        proc.executableURL = URL(fileURLWithPath: "/bin/zsh")
        proc.arguments = ["-lc", "export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH; pnpm start"]
        proc.standardOutput = Pipe()
        proc.standardError = Pipe()
        do {
            try proc.run()
            localServerProcess = proc
        } catch {
            localServerProcess = nil
        }
    }

    private func loadPath(_ path: String) {
        if let url = URL(string: baseURLString + path) {
            webView.load(URLRequest(url: url))
        }
    }

    // MARK: - Native Menu Bar Item

    private func setupStatusBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let btn = statusItem.button {
            btn.image = NSImage(systemSymbolName: "circle.circle", accessibilityDescription: "LoveMyself")
            btn.image?.isTemplate = true
        }

        let menu = NSMenu()
        menu.addItem(withTitle: "Open LoveMyself", action: #selector(menuOpenHome), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "20s Daily Pulse", action: #selector(menuOpenDaily), keyEquivalent: "")
        menu.addItem(withTitle: "Weekly Quiz", action: #selector(menuOpenQuiz), keyEquivalent: "")
        menu.addItem(withTitle: "Practice", action: #selector(menuOpenPractice), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Check for Updates...", action: #selector(menuOpenUpdates), keyEquivalent: "")
        menu.addItem(withTitle: "Restart Local Server", action: #selector(restartLocalServer), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit LoveMyself", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem.menu = menu
    }

    @objc private func menuOpenHome() { showMainWindow(path: "/") }
    @objc private func menuOpenDaily() { showMainWindow(path: "/check-in") }
    @objc private func menuOpenQuiz() { showMainWindow(path: "/assessment") }
    @objc private func menuOpenPractice() { showMainWindow(path: "/practice") }
    @objc private func menuOpenUpdates() { showMainWindow(path: "/vault#updates") }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // App menu
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Hide LoveMyself", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit LoveMyself", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        // Edit menu (enables Cmd+C/V/X/A/Z inside WKWebView inputs)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        // View menu (Cmd+R reload)
        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Reload", action: #selector(reloadWebView), keyEquivalent: "r")
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        NSApp.mainMenu = mainMenu
    }

    @objc private func reloadWebView() {
        webView.reload()
    }

    private func relaunchApplication() {
        let appURL = Bundle.main.bundleURL
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        NSWorkspace.shared.openApplication(at: appURL, configuration: config) { _, _ in
            DispatchQueue.main.async {
                NSApp.terminate(nil)
            }
        }
    }

    // MARK: - Native macOS Notification Center (Daily & Weekly Reminders)

    private func setupNotifications() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        if message.name == "lovemyselfServer" {
            let body = message.body as? [String: Any]
            let action = (body?["action"] as? String) ?? "restart"
            DispatchQueue.main.async { [weak self] in
                if action == "relaunchApp" {
                    self?.relaunchApplication()
                } else {
                    self?.restartLocalServer()
                }
            }
            return
        }

        guard message.name == "lovemyselfReminders",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String
        else { return }

        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { return }

            if action == "test" {
                let content = UNMutableNotificationContent()
                content.title = "LoveMyself"
                content.body = "Take a quiet breath - your gentle reminders are active."
                content.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
                let req = UNNotificationRequest(identifier: "lovemyself.test", content: content, trigger: trigger)
                center.add(req)
                return
            }

            if action == "sync" {
                center.removePendingNotificationRequests(withIdentifiers: [
                    "lovemyself.daily",
                    "lovemyself.weekly",
                ])

                let dailyEnabled = (body["dailyEnabled"] as? Bool) ?? false
                let dailyTime = (body["dailyTime"] as? String) ?? "20:30"
                if dailyEnabled {
                    let parts = dailyTime.split(separator: ":").compactMap { Int($0) }
                    if parts.count == 2 {
                        var comps = DateComponents()
                        comps.hour = parts[0]
                        comps.minute = parts[1]
                        let content = UNMutableNotificationContent()
                        content.title = "LoveMyself · Daily Pulse"
                        content.body = "Take 20 seconds to check in with how you feel today."
                        content.sound = .default
                        content.userInfo = ["path": "/check-in"]
                        let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
                        center.add(UNNotificationRequest(identifier: "lovemyself.daily", content: content, trigger: trigger))
                    }
                }

                let weeklyEnabled = (body["weeklyEnabled"] as? Bool) ?? false
                let weeklyDay = (body["weeklyDay"] as? Int) ?? 0 // JS 0=Sun..6=Sat -> Apple 1=Sun..7=Sat
                let weeklyTime = (body["weeklyTime"] as? String) ?? "10:00"
                if weeklyEnabled {
                    let parts = weeklyTime.split(separator: ":").compactMap { Int($0) }
                    if parts.count == 2 {
                        var comps = DateComponents()
                        comps.weekday = min(7, max(1, weeklyDay + 1))
                        comps.hour = parts[0]
                        comps.minute = parts[1]
                        let content = UNMutableNotificationContent()
                        content.title = "LoveMyself · Weekly Quiz"
                        content.body = "Ready for your 4-minute reflection to update your scorecard?"
                        content.sound = .default
                        content.userInfo = ["path": "/assessment"]
                        let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
                        center.add(UNNotificationRequest(identifier: "lovemyself.weekly", content: content, trigger: trigger))
                    }
                }
            }
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let path = (response.notification.request.content.userInfo["path"] as? String) ?? "/"
        DispatchQueue.main.async {
            self.showMainWindow(path: path)
        }
        completionHandler()
    }

    // MARK: - WebKit Delegates (External Links, Camera/Mic, Downloads)

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        if let url = navigationAction.request.url,
           let host = url.host,
           host != "127.0.0.1" && host != "localhost" && !host.hasSuffix("vercel.app") && host != "lovemyself.app"
        {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(
        _ webView: WKWebView,
        navigationAction: WKNavigationAction,
        didBecome download: WKDownload
    ) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let downloadsDir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first!
        let dest = downloadsDir.appendingPathComponent(suggestedFilename)
        try? FileManager.default.removeItem(at: dest)
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        // Reveal saved export/ICS quietly in Finder if helpful
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        let nsErr = error as NSError
        if nsErr.code == NSURLErrorCancelled { return }
        let html = """
        <!doctype html><html><head><meta charset="utf-8"><style>
        body{margin:0;background:#181614;color:#e7e0d5;font-family:-apple-system,system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px;}
        .card{max-width:420px;background:#221f1c;border:1px solid rgba(235,228,218,0.12);border-radius:24px;padding:28px;text-align:center;}
        h1{font-family:Georgia,serif;font-weight:500;font-size:24px;margin:0 0 10px;}
        p{font-size:14px;line-height:1.6;color:#b2a799;margin:0 0 18px;}
        button{background:#e5ddd2;color:#181614;border:0;border-radius:999px;padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;margin:4px;}
        </style></head><body><div class="card">
        <h1>Starting your local server...</h1>
        <p>LoveMyself couldn't reach port 3434 yet. You can restart the local server right here or retry.</p>
        <button onclick="window.webkit.messageHandlers.lovemyselfServer.postMessage({action:'restart'})">Restart Local Server</button>
        <button onclick="location.reload()" style="background:transparent;color:#e5ddd2;border:1px solid rgba(235,228,218,0.2);">Retry</button>
        </div></body></html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        if origin.host == "127.0.0.1" || origin.host == "localhost" || origin.host.hasSuffix("vercel.app") || origin.host == "lovemyself.app" {
            decisionHandler(.grant)
        } else {
            decisionHandler(.deny)
        }
    }
}
