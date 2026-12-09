import AppKit
import WebKit
import UniformTypeIdentifiers

final class BikeApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    private var window: NSWindow!
    private var webView: WKWebView!
    private let storageKey = "BikeWorkspace"
    private let smokeTest = CommandLine.arguments.contains("--smoke-test")

    private var workspaceURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("bikeAnything", isDirectory: true)
            .appendingPathComponent("workspace.json")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Workspace") else {
            NSAlert(error: CocoaError(.fileNoSuchFile)).runModal()
            NSApp.terminate(nil)
            return
        }

        let config = WKWebViewConfiguration()
        let controller = config.userContentController
        let stored = smokeTest ? nil : ((try? String(contentsOf: workspaceURL, encoding: .utf8))
            ?? UserDefaults.standard.string(forKey: storageKey))
        let encoded = (try? JSONEncoder().encode(stored)).flatMap { String(data: $0, encoding: .utf8) } ?? "null"
        controller.addUserScript(WKUserScript(
            source: "window.bikeMacState = \(encoded);",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        controller.add(self, name: "saveWorkspace")
        controller.add(self, name: "saveAttachment")
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "readPasteboard")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1150, height: 800),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "bikeAnything"
        window.minSize = NSSize(width: 560, height: 460)
        window.contentView = webView
        if !smokeTest {
            installMenu()
            window.setFrameAutosaveName("BikeWorkspaceWindow")
            if !window.setFrameUsingName("BikeWorkspaceWindow") { window.center() }
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }
        webView.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    private func installMenu() {
        let main = NSMenu()
        let app = NSMenuItem()
        main.addItem(app)
        app.submenu = NSMenu()
        app.submenu?.addItem(withTitle: "Quit bikeAnything", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenuItem()
        main.addItem(edit)
        edit.submenu = NSMenu(title: "Edit")
        for (title, selector, key) in [
            ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")
        ] {
            edit.submenu?.addItem(withTitle: title, action: NSSelectorFromString(selector), keyEquivalent: key)
        }
        NSApp.mainMenu = main
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !smokeTest, message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true else { return }
        if message.name == "saveAttachment" {
            if let attachment = message.body as? [String: String] { exportAttachment(attachment) }
            return
        }
        guard message.name == "saveWorkspace", let value = message.body as? String else { return }
        do {
            try FileManager.default.createDirectory(at: workspaceURL.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(value.utf8).write(to: workspaceURL, options: .atomic)
        } catch {
            NSAlert(error: error).beginSheetModal(for: window)
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard !smokeTest, message.name == "readPasteboard", message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.isFileURL == true else {
            replyHandler(nil, "Pasteboard access is unavailable.")
            return
        }
        let pasteboard = NSPasteboard.general
        let imagesOnly = message.body as? String == "photos"
        let urls = pasteboard.readObjects(forClasses: [NSURL.self],
                                         options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        var files: [[String: String]] = []
        var skipped = 0
        for url in urls {
            let type = UTType(filenameExtension: url.pathExtension)
            if imagesOnly && type?.conforms(to: .image) != true { skipped += 1; continue }
            guard let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
                  values.isRegularFile == true, let size = values.fileSize, size <= 10 * 1024 * 1024,
                  let bytes = try? Data(contentsOf: url), bytes.count <= 10 * 1024 * 1024 else {
                skipped += 1
                continue
            }
            files.append(["name": url.lastPathComponent, "type": type?.preferredMIMEType ?? "",
                          "base64": bytes.base64EncodedString()])
        }
        if urls.isEmpty, let image = NSImage(pasteboard: pasteboard),
           let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
           let png = bitmap.representation(using: .png, properties: [:]) {
            if png.count <= 10 * 1024 * 1024 {
                files.append(["name": "Pasted image.png", "type": "image/png", "base64": png.base64EncodedString()])
            } else { skipped += 1 }
        }
        replyHandler(["files": files, "skipped": skipped], nil)
    }

    private func exportAttachment(_ attachment: [String: String]) {
        guard let name = attachment["name"], let encoded = attachment["base64"],
              let data = Data(base64Encoded: encoded), data.count <= 10 * 1024 * 1024 else { return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let destination = panel.url else { return }
            do {
                try data.write(to: destination, options: .atomic)
            } catch {
                NSAlert(error: error).beginSheetModal(for: self.window)
            }
        }
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.isFileURL {
            if action.targetFrame == nil { NSWorkspace.shared.open(url); decisionHandler(.cancel) }
            else { decisionHandler(.allow) }
            return
        }
        if action.navigationType == .linkActivated, ["http", "https"].contains(url.scheme ?? "") {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ view: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        guard smokeTest else { return }
        view.evaluateJavaScript("[document.querySelector('#view h1').textContent, document.querySelectorAll('.bike-card').length, window.BIKE_DATA.rides.length].join('|')") { value, error in
            guard error == nil, value as? String == "Garage|2|13" else {
                fputs("Workspace did not render correctly: \(String(describing: error))\n", stderr)
                exit(1)
            }
            print("macOS WebKit loaded the bundled workspace and 13 rides.")
            exit(0)
        }
    }
}

let app = NSApplication.shared
let delegate = BikeApp()
app.delegate = delegate
app.setActivationPolicy(CommandLine.arguments.contains("--smoke-test") ? .accessory : .regular)
app.run()
