import { describe, expect, it } from "vitest";
import { checkGtin, compressToUpcE, expandUpcE, gtinCheckDigit, gtinForms, isCustomBarcode, sameGtin, upcEReading } from "./gtin";

describe("V2.6.1 GTIN validation (scenario 8: an invalid check digit)", () => {
  it("computes GS1 check digits", () => {
    expect(gtinCheckDigit("400638133393")).toBe(1); // EAN-13 4006381333931
    expect(gtinCheckDigit("03600029145")).toBe(2); // UPC-A 036000291452
    expect(gtinCheckDigit("9638507")).toBe(4); // GTIN-8 96385074
  });
  it("accepts real codes of every length", () => {
    expect(checkGtin("4006381333931")).toMatchObject({ valid: true, kind: "EAN-13" });
    expect(checkGtin("036000291452")).toMatchObject({ valid: true, kind: "UPC-A", gtin14: "00036000291452" });
    expect(checkGtin("96385074")).toMatchObject({ valid: true, kind: "GTIN-8" });
    expect(checkGtin("10036000291459")).toMatchObject({ valid: true, kind: "GTIN-14" });
    expect(checkGtin("3017 6204-22003")).toMatchObject({ valid: true, code: "3017620422003" }); // Nutella, spaces and hyphens ignored
  });
  it("refuses a wrong check digit, a wrong length, and anything not digits", () => {
    expect(checkGtin("4006381333932")).toEqual({ valid: false, reason: "check_digit", code: "4006381333932" });
    expect(checkGtin("036000291453")).toMatchObject({ valid: false, reason: "check_digit" });
    expect(checkGtin("1234567")).toMatchObject({ valid: false, reason: "length" });
    expect(checkGtin("40063813339X1")).toMatchObject({ valid: false, reason: "format" });
    expect(checkGtin("")).toMatchObject({ valid: false });
  });
  it("lists the forms one product is stored under, and none for an invalid code", () => {
    expect(gtinForms("036000291452").sort()).toEqual(["00036000291452", "0036000291452", "036000291452"].sort());
    expect(gtinForms("0036000291452")).toContain("036000291452");
    expect(gtinForms("4006381333931").sort()).toEqual(["04006381333931", "4006381333931"].sort());
    expect(gtinForms("96385074")).toEqual(["96385074"]);
    expect(gtinForms("4006381333932")).toEqual([]);
  });
  it("UPC-A and its EAN-13 form are the same product; a GTIN-8 is never the same as a longer code", () => {
    expect(sameGtin("036000291452", "0036000291452")).toBe(true);
    expect(sameGtin("96385074", "000096385074")).toBe(false);
    expect(sameGtin("4006381333931", "4006381333932")).toBe(false);
  });
  it("a custom food's own code keeps the existing rule: 6 to 14 digits, no check digit", () => {
    expect(isCustomBarcode("123456")).toBe(true);
    expect(isCustomBarcode("4006381333932")).toBe(true);
    expect(isCustomBarcode("12345")).toBe(false);
    expect(isCustomBarcode("12345a")).toBe(false);
  });
});

describe("UPC-E (product review of V2.6.1: an EAN-8 check alone refused real UPC-E codes)", () => {
  it("expands UPC-E to UPC-A by the standard rules", () => {
    expect(expandUpcE("04252614")).toBe("042100005264");
    expect(expandUpcE("01234505")).toBe("012000003455"); // last digit 0-2: N d1 d2 d6 0000 d3 d4 d5 C
    expect(expandUpcE("01234565")).toBe("012345000065"); // last digit 5-9: N d1..d5 0000 d6 C
    expect(expandUpcE("21234565")).toBeNull(); // number system 2 isn't UPC-E
  });
  it("a UPC-E code is valid by its UPC-A check digit, and is the same product as its UPC-A", () => {
    expect(checkGtin("04252614")).toMatchObject({ valid: true, kind: "UPC-E", gtin14: "00042100005264" });
    expect(gtinForms("04252614").sort()).toEqual(["00042100005264", "0042100005264", "04252614", "042100005264"].sort());
    expect(sameGtin("04252614", "042100005264")).toBe(true);
    expect(checkGtin("04252615")).toMatchObject({ valid: false, reason: "check_digit" });
  });
  it("a code valid both as EAN-8 and as UPC-E is looked up under both readings", () => {
    expect(checkGtin("01234565")).toMatchObject({ valid: true, kind: "GTIN-8" });
    expect(upcEReading("01234565")).toBe("00012345000065");
    expect(gtinForms("01234565").sort()).toEqual(["00012345000065", "0012345000065", "01234565", "012345000065"].sort());
    expect(sameGtin("01234565", "012345000065")).toBe(true);
    expect(sameGtin("012345000065", "0012345000065")).toBe(true);
    expect(sameGtin("01234565", "01234565")).toBe(true);
    expect(sameGtin("96385074", "00000096385074")).toBe(false); // an EAN-8 never matches a padded longer code
  });
  it("an EAN-8 stays its own numbering space", () => {
    expect(checkGtin("96385074")).toMatchObject({ valid: true, kind: "GTIN-8" });
    expect(gtinForms("96385074")).toEqual(["96385074"]);
  });
});

describe("BH-1219: the UPC-E a UPC-A is printed as", () => {
  it.each(["04252614", "01234565", "01234133", "01234143"])("%s comes back from its UPC-A", (code) => {
    expect(compressToUpcE(expandUpcE(code)!)).toContain(code);
  });
  it("none for a code that can't be compressed", () => {
    for (const code of ["036000291452", "3017620425035", "12345", ""]) expect(compressToUpcE(code)).toEqual([]);
  });
});
