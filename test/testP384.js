const assert = require("assert");
const BigInt = require("big-integer");

const Ecdsa = require("../ellipticcurve/ecdsa");
const PrivateKey = require("../ellipticcurve/privateKey").PrivateKey;
const PublicKey = require("../ellipticcurve/publicKey").PublicKey;
const Signature = require("../ellipticcurve/signature").Signature;
const Point = require("../ellipticcurve/point").Point;
const EcdsaMath = require("../ellipticcurve/math");
const EcdsaCurve = require("../ellipticcurve/curve");
const BinaryAscii = require("../ellipticcurve/utils/binary");
const File = require("../ellipticcurve/utils/file");
const der = require("../ellipticcurve/utils/der");
const crypto = require("crypto");

const secp256k1 = EcdsaCurve.secp256k1;
const prime256v1 = EcdsaCurve.prime256v1;
const secp384r1 = EcdsaCurve.secp384r1;

const RFC_X = BigInt("6B9D3DAD2E1B8C1C05B19875B6659F4DE23C3B667BF297BA9AA47740787137D896D5724E4C70A825F872C9EA60D2EDF5", 16);
const RFC_UX = BigInt("EC3A4E415B4E19A4568618029F427FA5DA9A8BC4AE92E02E06AAE5286B300C64DEF8F0EA9055866064A254515480BC13", 16);
const RFC_UY = BigInt("8015D9B72D7D57244EA8EF9AC0C621896708A59367F9DFB9F54CA84B3F1C9DB1288B231C3AE0D4FE7344FD2533264720", 16);
const RFC_SIGNATURES = {
    sample: [
        BigInt("94EDBB92A5ECB8AAD4736E56C691916B3F88140666CE9FA73D64C4EA95AD133C81A648152E44ACF96E36DD1E80FABE46", 16),
        BigInt("99EF4AEB15F178CEA1FE40DB2603138F130E740A19624526203B6351D0A3A94FA329C145786E679E7B82C71A38628AC8", 16),
    ],
    test: [
        BigInt("8203B63D3C853E8D77227FB377BCF7B7B772E97892A80F36AB775D509D7A5FEB0542A7F0812998DA8F1DD3CA3CF023DB", 16),
        BigInt("DDD0760448D42D8A43AF45AF836FCE4DE8BE06B485E9B61B827C2F13173923E06A739F040649A667BF3B828246BAA5A5", 16),
    ],
};

const message = File.read("test/message.txt");
const privateKey = PrivateKey.fromPem(File.read("test/p384PrivateKey.pem"));
const publicKey = PublicKey.fromPem(File.read("test/p384PublicKey.pem"));


function readDer(name) {
    return File.read("test/" + name, "binary");
}


describe("Secp384r1Test", function () {

    describe("#testOpenSSLSignatureDefaultHash() S1", function () {
        it("should verify an OpenSSL SHA-384 signature with no hash argument", function () {
            let signature = Signature.fromDer(readDer("p384SignatureDer.txt"));

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey), true);
        });
    });

    describe("#testOpenSSLSha512Signature() S2", function () {
        it("should verify an OpenSSL SHA-512 signature with explicit sha512", function () {
            let signature = Signature.fromDer(readDer("p384Sha512SignatureDer.txt"));

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey, "sha512"), true);
        });
    });

    describe("#testPrivateKeyPem() S3", function () {
        it("should parse the OpenSSL PEM and serialize it back", function () {
            let der = privateKey.toDer();

            assert.strictEqual(privateKey.curve, secp384r1);
            assert.strictEqual(der.length, 167);
            assert.strictEqual(der.charCodeAt(0), 0x30);
            assert.strictEqual(der.charCodeAt(1), 0x81);
            assert.ok(PrivateKey.fromPem(privateKey.toPem()).secret.eq(privateKey.secret));
        });
    });

    describe("#testDerivedPublicKey() S4", function () {
        it("should derive the point in the public key PEM", function () {
            let point = privateKey.publicKey().point;

            assert.ok(point.x.eq(publicKey.point.x));
            assert.ok(point.y.eq(publicKey.point.y));
        });
    });

    describe("#testRoundTrip() S5", function () {
        it("should verify its own signature and reject another message", function () {
            let signature = Ecdsa.sign(message, privateKey);

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey), true);
            assert.strictEqual(Ecdsa.verify(message.slice(0, -1) + "x", signature, publicKey), false);
            assert.ok(signature.s.lesserOrEquals(secp384r1.N.over(2)));
        });
    });

    describe("#testDefaultIsSha384() S6", function () {
        it("should verify with explicit sha384 and fail with explicit sha256", function () {
            let signature = Ecdsa.sign(message, privateKey);

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey, "sha384"), true);
            assert.strictEqual(Ecdsa.verify(message, signature, publicKey, "sha256"), false);
        });
    });

    describe("#testExplicitSha256() S7", function () {
        it("should sign and verify with explicit sha256", function () {
            let signature = Ecdsa.sign(message, privateKey, "sha256");

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey, "sha256"), true);
        });
    });

    describe("#testRfc6979() S8", function () {
        it("should match the RFC 6979 A.2.6 key and signatures", function () {
            let point = new PrivateKey(secp384r1, RFC_X).publicKey();
            let rfcKey = new PublicKey(new Point(RFC_UX, RFC_UY), secp384r1);

            assert.ok(point.point.x.eq(RFC_UX));
            assert.ok(point.point.y.eq(RFC_UY));
            Object.keys(RFC_SIGNATURES).forEach(function (text) {
                let [r, s] = RFC_SIGNATURES[text];

                assert.strictEqual(Ecdsa.verify(text, new Signature(r, s), rfcKey, "sha384"), true);
                assert.strictEqual(Ecdsa.verify(text, new Signature(r, s.add(1)), rfcKey, "sha384"), false);
            });
        });
    });

    describe("#testCompressed() S9", function () {
        it("should round trip a compressed key", function () {
            let restored = PublicKey.fromCompressed(publicKey.toCompressed(), secp384r1);

            assert.ok(restored.point.x.eq(publicKey.point.x));
            assert.ok(restored.point.y.eq(publicKey.point.y));
        });
    });

    describe("#testCrossCurveVerify() S10", function () {
        it("should return false for a secp256k1 key with a P-384 signature", function () {
            let signature = Signature.fromDer(readDer("p384SignatureDer.txt"));
            let k1Key = new PrivateKey().publicKey();

            assert.strictEqual(Ecdsa.verify(message, signature, k1Key), false);
        });

        it("should return false for a secp256k1 signature with the P-384 key", function () {
            let signature = Signature.fromDer(readDer("signatureDer.txt"));

            assert.ok(signature.r.lesser(secp384r1.N) && signature.s.lesser(secp384r1.N));
            assert.strictEqual(Ecdsa.verify(message, signature, publicKey), false);
        });

        it("should return false for a prime256v1 signature with the P-384 key", function () {
            let signature = Signature.fromDer(readDer("p256SignatureDer.txt"));

            assert.strictEqual(Ecdsa.verify(message, signature, publicKey), false);
        });
    });

    describe("#testOutOfRange() S11", function () {
        it("should return false for r or s equal to 0 or N", function () {
            let N = secp384r1.N;
            let valid = Ecdsa.sign(message, privateKey);

            [
                new Signature(BigInt(0), valid.s),
                new Signature(valid.r, BigInt(0)),
                new Signature(N, valid.s),
                new Signature(valid.r, N),
            ].forEach(function (signature) {
                assert.strictEqual(Ecdsa.verify(message, signature, publicKey), false);
            });
        });
    });

    describe("#testInvalidPoints() S12", function () {
        it("should reject a point off the curve", function () {
            let G = secp384r1.G;
            let bytes = new PublicKey(new Point(G.x, G.y.add(1)), secp384r1).toString();

            assert.throws(function () {
                PublicKey.fromString(bytes, secp384r1);
            }, /is not valid for curve/);
        });

        it("should reject the P-384 point declared as secp256k1", function () {
            let wrongDer = der.encodeSequence(
                der.encodeSequence(der.encodeOid([1, 2, 840, 10045, 2, 1]), der.encodeOid(secp256k1.oid)),
                der.encodeBitstring(publicKey.toString(true)),
            );

            assert.throws(function () {
                PublicKey.fromDer(wrongDer);
            }, /is not valid for curve/);
        });
    });

    describe("#testDerLengthClasses() S13", function () {
        ["p384SignatureDer.txt", "p384SignatureDer101.txt", "p384SignatureDer102.txt", "p384SignatureDer103.txt"].forEach(function (name) {
            it("should verify and re-serialize " + name, function () {
                let der = readDer(name);
                let signature = Signature.fromDer(der);

                assert.strictEqual(Ecdsa.verify(message, signature, publicKey), true);
                assert.strictEqual(signature.toDer(), der);
            });
        });
    });

    describe("#testNonceWidth() S16", function () {
        it("should use nonces of at least 320 bits", function () {
            let N = secp384r1.N;
            let z = BinaryAscii.numberFromHex(crypto.createHash("sha384").update(message).digest("hex"), 384);

            for (let i = 0; i < 16; i++) {
                let signature = Ecdsa.sign(message, privateKey);
                let k = signature.r.multiply(privateKey.secret).add(z).multiply(EcdsaMath.inv(signature.s, N)).mod(N);
                let bits = Math.min(k.bitLength().toJSNumber(), N.minus(k).bitLength().toJSNumber());

                assert.ok(bits >= 320, "nonce has only " + bits + " bits");
            }
        });

        it("should generate secrets wider than 256 bits", function () {
            let widest = 0;

            for (let i = 0; i < 16; i++) {
                widest = Math.max(widest, new PrivateKey(secp384r1).secret.bitLength().toJSNumber());
            }

            assert.ok(widest > 256);
        });
    });

    describe("#testHedged() S17", function () {
        it("should differ between two signatures of the same message", function () {
            let first = Ecdsa.sign(message, privateKey);
            let second = Ecdsa.sign(message, privateKey);

            assert.ok(!first.r.eq(second.r));
        });
    });

    describe("#testUnregisteredCurveDefaultHash() S20a", function () {
        it("should use sha384 for a fresh curve with the secp384r1 OID that was never added", function () {
            let c = secp384r1;
            let fresh = new EcdsaCurve.CurveFp(c.A, c.B, c.P, c.N, c.G.x, c.G.y, "fresh", [1, 3, 132, 0, 34]);
            let key = new PrivateKey(fresh);
            let signature = Ecdsa.sign(message, key);

            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey()), true);
            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey(), "sha384"), true);
            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey(), "sha256"), false);
        });
    });

    describe("#testCurveWithoutOid() S20b", function () {
        it("should sign and verify with sha256 when the curve has no OID", function () {
            let k = secp256k1;
            let custom = new EcdsaCurve.CurveFp(k.A, k.B, k.P, k.N, k.G.x, k.G.y, "custom");
            let key = new PrivateKey(custom);
            let signature = Ecdsa.sign(message, key);

            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey()), true);
            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey(), "sha256"), true);
        });
    });

    describe("#testLookup() S18", function () {
        it("should find secp384r1 by OID and expose the p384 alias", function () {
            assert.strictEqual(EcdsaCurve.getByOid([1, 3, 132, 0, 34]), secp384r1);
            assert.strictEqual(EcdsaCurve.p384, secp384r1);
            assert.strictEqual(secp384r1.name, "secp384r1");
            assert.strictEqual(secp384r1.nistName, "P-384");
        });
    });
});


describe("Existing curves default hash S15", function () {
    it("should keep SHA-256 for secp256k1 and prime256v1", function () {
        [secp256k1, prime256v1].forEach(function (curve) {
            let key = new PrivateKey(curve);
            let signature = Ecdsa.sign(message, key);

            assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey(), "sha256"), true);
        });
    });
});


describe("Prime256v1OpenSSLTest S19", function () {
    let p256Key = PrivateKey.fromPem(File.read("test/p256PrivateKey.pem"));
    let p256Public = PublicKey.fromPem(File.read("test/p256PublicKey.pem"));

    it("should parse the key and derive the public point", function () {
        let point = p256Key.publicKey().point;

        assert.strictEqual(p256Key.curve, prime256v1);
        assert.ok(point.x.eq(p256Public.point.x) && point.y.eq(p256Public.point.y));
    });

    it("should verify an OpenSSL signature with no hash argument", function () {
        let signature = Signature.fromDer(readDer("p256SignatureDer.txt"));

        assert.strictEqual(Ecdsa.verify(message, signature, p256Public), true);
    });

    it("should keep the secret through PEM and sign a new key's message", function () {
        let key = new PrivateKey(prime256v1);
        let signature = Ecdsa.sign(message, key);

        assert.ok(PrivateKey.fromPem(p256Key.toPem()).secret.eq(p256Key.secret));
        assert.strictEqual(Ecdsa.verify(message, signature, key.publicKey()), true);
    });
});
