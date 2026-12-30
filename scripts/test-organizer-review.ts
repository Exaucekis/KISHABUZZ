import assert from "node:assert/strict";
import { matchesEventListView, parseEventEditTab } from "../src/lib/event-admin-views";
import { eventFormInitial } from "../src/lib/event-form-value";
import { describeEventChanges, reviewFieldsToJson, reviewJsonToFormData } from "../src/lib/event-review";
import { parseEventForm } from "../src/lib/event-save";
import { checkEmailCode, codeResendWait, hashEmailCode, newEmailCode } from "../src/lib/organizer-profile";

const sentAt = new Date("2027-01-01T10:00:00Z");
const stored = { userId: "u1", codeHash: hashEmailCode("012345", "u1"), codeSentAt: sentAt, codeAttempts: 0 };
const soon = new Date("2027-01-01T10:10:00Z");
assert.match(newEmailCode(), /^\d{6}$/);
assert.equal(checkEmailCode("012 345", stored, soon), "OK");
assert.equal(checkEmailCode("999999", stored, soon), "WRONG");
assert.equal(checkEmailCode("012345", { ...stored, userId: "u2" }, soon), "WRONG");
assert.equal(checkEmailCode("012345", { ...stored, codeAttempts: 5 }, soon), "TOO_MANY");
assert.equal(checkEmailCode("012345", stored, new Date("2027-01-01T10:31:00Z")), "EXPIRED");
assert.equal(codeResendWait(sentAt, new Date("2027-01-01T10:00:20Z")), 40);
assert.equal(codeResendWait(sentAt, soon), 0);

const event = {
  id: "e1", title: "Gala", summary: "Court", description: "Long", poster: "", startsAt: new Date("2027-03-06T21:00:00"),
  venueName: "Halle", address: "", city: "Lubumbashi", categoryId: null, organizerId: "u1", capacity: 100,
  status: "PUBLISHED", currency: "CDF", salesOpensAt: null, salesClosesAt: new Date("2027-03-05T23:59:00"), featured: false,
  sessions: [{ id: "s1", startsAt: new Date("2027-03-06T21:00:00"), access: "PAID" }],
  ticketTypes: [{
    id: "t1", name: "VIP", description: "", benefits: "", price: 0, quantity: 50, maxPerOrder: 4, visible: true,
    soldCount: 3, reservedCount: 0, sessions: [{ sessionId: "s1" }],
  }],
};
function formFor(patch: Partial<ReturnType<typeof eventFormInitial>> = {}) {
  const values = { ...eventFormInitial(event), ...patch };
  const formData = new FormData();
  for (const name of ["title", "summary", "description", "poster", "venueName", "address", "city", "currency"] as const) {
    formData.set(name, String(values[name]));
  }
  formData.set("capacity", String(values.capacity));
  formData.set("salesClosesAtDate", values.salesClosesAt.slice(0, 10));
  formData.set("salesClosesAtTime", values.salesClosesAt.slice(11));
  formData.set("sessions", JSON.stringify(values.sessions.map((day) => ({ ...day, endsAt: `${day.startsAt.slice(0, 10)}T23:59` }))));
  formData.set("ticketTypes", JSON.stringify(values.ticketTypes));
  return formData;
}
function read(formData: FormData) {
  const parsed = parseEventForm(formData, "PUBLISHED");
  assert.ok(parsed.ok);
  return parsed.form;
}

// Enregistrer sans rien toucher ne change rien, heures comprises.
assert.deepEqual(describeEventChanges(event, read(formFor())), []);
assert.deepEqual(describeEventChanges(event, read(formFor({ summary: "Autre", description: "Autre" }))), []);
const moved = formFor({ venueName: "Stade", sessions: [{ id: "s1", key: "s1", startsAt: "2027-03-07T20:00", access: "PAID" }] });
assert.deepEqual(describeEventChanges(event, read(moved)).map((row) => row.label), ["Journées", "Lieu"]);
const dearer = formFor({ ticketTypes: eventFormInitial(event).ticketTypes.map((type) => ({ ...type, price: 5000 })) });
assert.deepEqual(describeEventChanges(event, read(dearer)).map((row) => row.label), ["Billets"]);

// Le changement gardé en attente redonne exactement le même formulaire, avec les textes en ligne.
const back = reviewJsonToFormData(reviewFieldsToJson(moved), { summary: "En ligne", description: "D", featured: true });
assert.ok(back);
const restored = read(back);
assert.equal(restored.data.summary, "En ligne");
assert.equal(restored.data.featured, true);
assert.deepEqual(describeEventChanges(event, restored).map((row) => row.label), ["Journées", "Lieu"]);
assert.equal(reviewJsonToFormData("{", { summary: "", description: "", featured: false }), null);

assert.equal(matchesEventListView({ status: "PENDING_REVIEW" }, "a-valider"), true);
assert.equal(matchesEventListView({ status: "PUBLISHED", pendingJson: "{}" }, "a-valider"), true);
assert.equal(matchesEventListView({ status: "PUBLISHED" }, "a-valider"), false);
assert.equal(matchesEventListView({ status: "PENDING_REVIEW" }, "passes"), false);
assert.equal(parseEventEditTab(undefined, "PENDING_REVIEW"), "validation");

console.log("organizer review tests: ok");
