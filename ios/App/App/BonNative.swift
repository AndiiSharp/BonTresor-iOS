import UIKit
import Capacitor
import Vision
import VisionKit
import LocalAuthentication
import CryptoKit
import CommonCrypto

/// Alles, was die Web-Oberflaeche nicht selbst kann: Dokumentscanner, Texterkennung,
/// Codes lesen, Face ID, Verschluesselung und Sichtschutz. Nichts davon nutzt das Netz.
@objc(BonNative)
public class BonNative: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate, DataScannerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
    public let identifier = "BonNative"
    public let jsName = "BonNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "features", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDocument", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanCode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pbkdf2", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrivacy", returnType: CAPPluginReturnPromise),
    ]
    static let privacyKey = "bontresor.privacy"
    private var pending: CAPPluginCall?

    @objc func features(_ call: CAPPluginCall) {
        // canEvaluatePolicy fragt einen Systemdienst ab und kann warten, deshalb nicht auf dem Hauptthread
        DispatchQueue.global(qos: .userInitiated).async {
            let ctx = LAContext()
            let bio = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
            let name = bio ? (ctx.biometryType == .faceID ? "Face ID" : "Touch ID") : ""
            DispatchQueue.main.async {
                call.resolve([
                    "documents": VNDocumentCameraViewController.isSupported,
                    "codes": DataScannerViewController.isSupported,
                    "biometry": name,
                ])
            }
        }
    }

    // MARK: Dokumentscanner

    @objc func scanDocument(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard VNDocumentCameraViewController.isSupported, self.pending == nil else { call.reject("unavailable"); return }
            self.pending = call
            let vc = VNDocumentCameraViewController()
            vc.delegate = self
            self.bridge?.viewController?.present(vc, animated: true)
        }
    }

    private func finish(_ data: [String: Any]?, _ error: String? = nil) {
        let call = pending
        pending = nil
        if let data { call?.resolve(data) } else { call?.reject(error ?? "cancelled") }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        controller.dismiss(animated: true)
        let images = (0..<min(scan.pageCount, 12)).map { scan.imageOfPage(at: $0) }
        DispatchQueue.global(qos: .userInitiated).async {
            let pages = images.compactMap { $0.jpegData(compressionQuality: 0.85)?.base64EncodedString() }
            DispatchQueue.main.async { self.finish(["pages": pages]) }
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true)
        finish(nil)
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        controller.dismiss(animated: true)
        finish(nil, "camera")
    }

    // MARK: Codes

    @objc func scanCode(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable, self.pending == nil else { call.reject("unavailable"); return }
            self.pending = call
            let vc = DataScannerViewController(recognizedDataTypes: [.barcode()], qualityLevel: .balanced, isHighlightingEnabled: true)
            vc.delegate = self
            vc.navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target: self, action: #selector(self.cancelCode))
            vc.title = call.getString("title") ?? ""
            let nav = UINavigationController(rootViewController: vc)
            nav.presentationController?.delegate = self
            self.bridge?.viewController?.present(nav, animated: true) { try? vc.startScanning() }
        }
    }

    @objc private func cancelCode() {
        bridge?.viewController?.dismiss(animated: true)
        finish(nil)
    }

    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { finish(nil) }

    public func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        for item in addedItems {
            if case .barcode(let code) = item, let value = code.payloadStringValue {
                dataScanner.stopScanning()
                bridge?.viewController?.dismiss(animated: true)
                finish(["value": value, "format": Self.format(code.observation.symbology)])
                return
            }
        }
    }

    nonisolated private static func format(_ s: VNBarcodeSymbology) -> String {
        switch s {
        case .ean13: return "EAN_13"
        case .ean8: return "EAN_8"
        case .upce: return "UPC_E"
        case .code128: return "CODE_128"
        case .code39: return "CODE_39"
        case .code93: return "CODE_93"
        case .qr: return "QR_CODE"
        case .dataMatrix: return "DATA_MATRIX"
        case .aztec: return "AZTEC"
        case .pdf417: return "PDF_417"
        default: return "OTHER"
        }
    }

    // MARK: Texterkennung

    @objc func recognize(_ call: CAPPluginCall) {
        guard let b64 = call.getString("data"), let data = Data(base64Encoded: b64), let image = UIImage(data: data)?.cgImage else { call.reject("image"); return }
        let english = call.getString("lang") == "en"
        DispatchQueue.global(qos: .userInitiated).async {
            let text = VNRecognizeTextRequest()
            text.recognitionLevel = .accurate
            text.usesLanguageCorrection = false
            text.recognitionLanguages = english ? ["en-US", "de-DE"] : ["de-DE", "en-US"]
            let codes = VNDetectBarcodesRequest()
            let handler = VNImageRequestHandler(cgImage: image, options: [:])
            do { try handler.perform([text]) } catch { call.reject("ocr"); return }
            try? handler.perform([codes])
            let boxes: [[String: Any]] = (text.results ?? []).compactMap { o in
                guard let c = o.topCandidates(1).first else { return nil }
                let b = o.boundingBox
                return ["text": c.string, "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height]
            }
            let found: [[String: Any]] = (codes.results ?? []).compactMap { o in
                o.payloadStringValue.map { ["value": $0, "format": Self.format(o.symbology)] }
            }
            call.resolve(["boxes": boxes, "codes": found])
        }
    }

    // MARK: Entsperren und Sichtschutz

    @objc func authenticate(_ call: CAPPluginCall) {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = ""
        ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: call.getString("reason") ?? "BonTresor") { ok, _ in
            call.resolve(["ok": ok])
        }
    }

    @objc func setPrivacy(_ call: CAPPluginCall) {
        UserDefaults.standard.set(call.getBool("on") ?? false, forKey: Self.privacyKey)
        call.resolve()
    }

    // MARK: Verschluesselung (PBKDF2-HMAC-SHA256 und AES-256-GCM, Format BNTR1 der Android-Version)

    private static func derive(_ password: String, _ salt: Data) -> Data? {
        var out = [UInt8](repeating: 0, count: 32)
        let bytes = [UInt8](salt)
        let status = CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, password.utf8.count, bytes, bytes.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 120_000, &out, out.count)
        return status == kCCSuccess ? Data(out) : nil
    }

    private static func random(_ count: Int) -> Data {
        SymmetricKey(size: SymmetricKeySize(bitCount: count * 8)).withUnsafeBytes { Data($0) }
    }

    @objc func pbkdf2(_ call: CAPPluginCall) {
        guard let pw = call.getString("password") else { call.reject("password"); return }
        let salt = call.getString("salt").flatMap { Data(base64Encoded: $0) } ?? Self.random(16)
        guard let key = Self.derive(pw, salt) else { call.reject("kdf"); return }
        call.resolve(["hash": key.base64EncodedString(), "salt": salt.base64EncodedString()])
    }

    @objc func seal(_ call: CAPPluginCall) {
        guard let pw = call.getString("password"), !pw.isEmpty, let b64 = call.getString("data"), let plain = Data(base64Encoded: b64) else { call.reject("input"); return }
        let salt = Self.random(16)
        guard let key = Self.derive(pw, salt), let box = try? AES.GCM.seal(plain, using: SymmetricKey(data: key)) else { call.reject("crypto"); return }
        call.resolve(["data": (Data("BNTR1".utf8) + salt + Data(box.nonce) + box.ciphertext + box.tag).base64EncodedString()])
    }

    @objc func open(_ call: CAPPluginCall) {
        guard let pw = call.getString("password"), let b64 = call.getString("data"), let raw = Data(base64Encoded: b64), raw.count >= 49, raw.prefix(5) == Data("BNTR1".utf8) else { call.reject("format"); return }
        let salt = raw.subdata(in: 5..<21)
        guard let key = Self.derive(pw, salt),
              let box = try? AES.GCM.SealedBox(combined: raw.subdata(in: 21..<raw.count)),
              let plain = try? AES.GCM.open(box, using: SymmetricKey(data: key)) else { call.reject("password"); return }
        call.resolve(["data": plain.base64EncodedString()])
    }
}

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BonNative())
    }
}
