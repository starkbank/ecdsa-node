const assert = require("assert");

const der = require("../ellipticcurve/utils/der");


describe("DerLongFormLengthTest", function () {

    describe("#testLongFormLengthRoundTrip()", function () {
        it("should encode and decode lengths of 128 bytes or more", function () {
            [128, 164, 255, 256, 1000].forEach(function (size) {
                let payload = "a".repeat(size);
                let encoded = der.encodeOctetString(payload);
                let lengthLen = size < 256 ? 1 : 2;

                assert.equal(encoded.length, 1 + 1 + lengthLen + size);
                assert.equal(encoded.charCodeAt(1), 0x80 | lengthLen);

                let sequence = der.encodeSequence(encoded);
                let result = der.removeSequence(sequence);

                assert.equal(result[0], encoded);
                assert.equal(result[1], "");
                assert.equal(der.removeOctetString(result[0])[0], payload);
            });
        });
    });
});
