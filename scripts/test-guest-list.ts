import assert from "node:assert/strict";
import { decodeCsv, parseCsv, toCsv } from "../src/lib/csv";
import { csvPhone, guestKey, readGuestCsv, sortTables } from "../src/lib/guest-list";

assert.deepEqual(parseCsv('Nom;Note\r\n"Kabila; Jean";"dit ""JK"""\r\n\r\n'), [
  ["Nom", "Note"],
  ["Kabila; Jean", 'dit "JK"'],
]);
assert.deepEqual(parseCsv("a,b\n1,2"), [["a", "b"], ["1", "2"]]);
assert.deepEqual(parseCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);

// Une cellule ne devient jamais une formule dans Excel.
assert.ok(toCsv([["=1+1", "+243", "-2", "@x"]]).includes("'=1+1;'+243;'-2;'@x"));
assert.ok(toCsv([[12, "a;b"]]).includes('12;"a;b"'));
assert.deepEqual(parseCsv(toCsv([["Élodie", "ligne\nsuivante"]])), [["Élodie", "ligne\nsuivante"]]);

const latin = Uint8Array.from([0xc9, 0x6c, 0x6f, 0x64, 0x69, 0x65]);
assert.equal(decodeCsv(latin.buffer), "Élodie");
assert.equal(decodeCsv(new TextEncoder().encode("Élodie").buffer as ArrayBuffer), "Élodie");

const read = readGuestCsv(
  "Prénom;Nom;Téléphone;Type d’accès;Table;Note d’accueil\nMarie;Ilunga;0974 105 940;VIP;5;Accompagner\nMARIE;ILUNGA;+243974105940;;;\n;;0999;;;\nPaul;Mwamba;;;;"
);
assert.equal(read.error, "");
assert.equal(read.skipped, 2);
assert.deepEqual(read.guests[0], {
  fullName: "Marie Ilunga",
  phone: "0974 105 940",
  accessType: "VIP",
  note: "Accompagner",
  table: "5",
});
assert.equal(read.guests.length, 2);
assert.ok(readGuestCsv("Marie;Ilunga").error.includes("Nom"));
assert.ok(readGuestCsv("").error);
assert.ok(readGuestCsv(`Nom\n${"x\n".repeat(2001)}`).error.includes("2000"));

assert.equal(guestKey({ fullName: "Élodie  K", phone: "0974105940" }), guestKey({ fullName: "elodie k", phone: "+243 974 105 940" }));
assert.equal(csvPhone("0974105940"), "(+243) 974 105 940");
assert.equal(csvPhone(""), "");
assert.deepEqual(
  sortTables([{ name: "Table 10", sortOrder: 0 }, { name: "Table 2", sortOrder: 0 }]).map((table) => table.name),
  ["Table 2", "Table 10"]
);

console.log("guest list tests: ok");
