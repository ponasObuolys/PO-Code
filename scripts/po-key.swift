// macOS only. Never print or write the private key. Sign only a PO-Code update manifest.
import CryptoKit
import Foundation
import Security

let action = CommandLine.arguments.dropFirst().first
let query: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "lt.ponasobuolys.pocode.updates",
    kSecAttrAccount as String: "Ed25519-v1",
    kSecAttrSynchronizable as String: false
]

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

func loadKey() throws -> Curve25519.Signing.PrivateKey {
    var search = query
    search[kSecReturnData as String] = true
    var item: CFTypeRef?
    let status = SecItemCopyMatching(search as CFDictionary, &item)
    if status == errSecSuccess, let bytes = item as? Data {
        return try Curve25519.Signing.PrivateKey(rawRepresentation: bytes)
    }
    guard status == errSecItemNotFound && action == "init" else {
        fail("Nepavyko pasiekti „PO-Code“ pasirašymo rakto. Kodas \(status).")
    }
    let key = Curve25519.Signing.PrivateKey()
    var record = query
    record[kSecAttrLabel as String] = "PO-Code – naujinimų parašas (Ed25519)"
    record[kSecValueData as String] = key.rawRepresentation
    let saved = SecItemAdd(record as CFDictionary, nil)
    guard saved == errSecSuccess else { fail("Nepavyko išsaugoti rakto. Kodas \(saved).") }
    return key
}

do {
    let key = try loadKey()
    switch action {
    case "init", "public":
        // RFC 8410 SubjectPublicKeyInfo prefix for a 32-byte Ed25519 public key.
        let der = Data([0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00]) + key.publicKey.rawRepresentation
        print("-----BEGIN PUBLIC KEY-----\n" + der.base64EncodedString() + "\n-----END PUBLIC KEY-----")
    case "sign":
        let input = FileHandle.standardInput.readDataToEndOfFile()
        guard input.count <= 32768,
              let info = try JSONSerialization.jsonObject(with: input) as? [String: Any],
              info["product"] as? String == "PO-Code",
              info["format"] as? Int == 1,
              info["repository"] as? String == "ponasObuolys/PO-Code",
              let packages = info["packages"] as? [String:Any], !packages.isEmpty else {
            fail("Netinkamas naujinimo aprašas.")
        }
        print(try key.signature(for: input).base64EncodedString())
    default: fail("Pasirink init, public arba sign.")
    }
} catch { fail("Nepavyko perskaityti rakto arba pasirašyti leidimo.") }
