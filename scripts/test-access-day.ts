import assert from "node:assert/strict";
import { entryDayKey, entryDayStart, eventAtTheDoor, eventNow, ticketTypeCoversDay } from "../src/lib/event-schedule";

// Heures saisies pour l'événement (Lubumbashi, UTC+2), telles qu'enregistrées.
const at = (text: string) => new Date(`${text}:00`);
const gala = [{ id: "a", startsAt: at("2027-03-06T21:00") }];

assert.equal(eventNow(new Date("2027-03-06T19:30:00Z")).getHours(), 21);
assert.equal(eventNow(new Date("2027-03-06T22:30:00Z")).getDate(), 7);

assert.equal(entryDayKey(gala, at("2027-03-06T20:00")), "2027-03-06");
assert.equal(entryDayKey(gala, at("2027-03-06T23:59")), "2027-03-06");
assert.equal(entryDayKey(gala, at("2027-03-07T01:30")), "2027-03-06", "après minuit, c'est encore la même soirée");
assert.equal(entryDayKey(gala, at("2027-03-07T09:00")), "2027-03-07");

const midnight = [{ id: "m", startsAt: at("2027-03-07T00:30") }];
assert.equal(entryDayKey(midnight, at("2027-03-06T22:00")), "2027-03-07", "portes ouvertes avant minuit");
assert.equal(entryDayKey(midnight, at("2027-03-07T00:45")), "2027-03-07");

const weekend = [
  { id: "ven", startsAt: at("2027-03-05T18:00") },
  { id: "sam", startsAt: at("2027-03-06T18:00") },
];
assert.equal(entryDayKey(weekend, at("2027-03-06T02:00")), "2027-03-05");
assert.equal(entryDayKey(weekend, at("2027-03-06T17:00")), "2027-03-06");
assert.equal(ticketTypeCoversDay(weekend, ["ven"], "2027-03-05"), true);
assert.equal(ticketTypeCoversDay(weekend, ["ven"], "2027-03-06"), false);

// Une entrée du vendredi, même à 2 h du matin, ne compte pas pour le samedi.
const real = new Date("2027-03-06T16:00:00Z");
const saturday = entryDayStart(weekend, "2027-03-06", real);
assert.ok(saturday && saturday > new Date("2027-03-06T00:00:00Z"));
assert.ok(saturday && saturday <= new Date("2027-03-06T04:00:00Z"));
assert.equal(entryDayStart(weekend, "2027-03-20", real), null);

// À l'accueil, la soirée du jour s'ouvre avant les événements à venir ou passés.
const door = (id: string, ...starts: string[]) => ({
  id,
  startsAt: at(starts[0]),
  sessions: starts.map((start) => ({ startsAt: at(start) })),
});
const agenda = [
  door("mars", "2027-03-06T21:00"),
  door("tournee", "2026-12-20T18:00", "2027-01-10T18:00"),
  door("soir", "2026-12-29T16:00"),
  door("passe", "2026-11-01T18:00"),
];
assert.equal(eventAtTheDoor(agenda, at("2026-12-29T18:00"))?.id, "soir");
assert.equal(eventAtTheDoor(agenda, at("2026-12-30T02:00"))?.id, "soir", "après minuit, toujours la même soirée");
assert.equal(eventAtTheDoor(agenda, at("2026-12-31T12:00"))?.id, "tournee", "prochaine journée d'un événement commencé");
assert.equal(eventAtTheDoor(agenda, at("2027-04-01T12:00"))?.id, "mars");
assert.equal(eventAtTheDoor([], at("2027-04-01T12:00")), undefined);

console.log("access day tests: ok");
