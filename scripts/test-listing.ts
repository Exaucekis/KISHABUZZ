import assert from "node:assert/strict";
import { isFutureShowDate, resolveShowStatus, showDateRange, showNeighbors, showPhotoIssue, showPhotos } from "../src/lib/arena-show";
import { firstParam, intParam, listHref, pageParam } from "../src/lib/listing";
import { missingCategories, SUGGESTED_CATEGORIES } from "../src/lib/suggested-categories";

assert.equal(firstParam(["  a ", "b"]), "a");
assert.equal(firstParam(undefined), "");
assert.equal(pageParam("3"), 3);
for (const bad of ["0", "-1", "abc", "1e3", "99999999", undefined]) assert.equal(pageParam(bad), 1, String(bad));
assert.equal(intParam("13", 1, 12), null);
assert.equal(listHref("/publications", { q: "", categorie: null, page: 1 }), "/publications");
assert.equal(listHref("/publications", { q: "été & fête", page: 2 }), "/publications?q=%C3%A9t%C3%A9+%26+f%C3%AAte&page=2");

// Les 4 images sont obligatoires et toutes différentes.
assert.equal(showPhotoIssue("/affiche.jpg", ["/1.jpg", "/2.jpg", "/3.jpg"]), "");
assert.match(showPhotoIssue("", ["/1.jpg", "/2.jpg", "/3.jpg"]), /affiche/);
assert.match(showPhotoIssue("/affiche.jpg", ["/1.jpg", "/2.jpg", ""]), /2 sur 3/);
assert.match(showPhotoIssue("/affiche.jpg", ["/1.jpg", "/1.jpg", "/affiche.jpg"]), /1 sur 3/);
assert.deepEqual(
  showPhotos("/a.jpg", [{ kind: "VIDEO", url: "/v.mp4" }, { kind: "IMAGE", url: "/a.jpg" }, { kind: "IMAGE", url: "/1.jpg" }]).map((item) => item.url),
  ["/1.jpg"]
);

const day = (value: string) => new Date(`${value}T00:00:00Z`);
assert.equal(isFutureShowDate(day("2026-12-30"), new Date("2026-12-29T10:00:00Z")), true);
assert.equal(isFutureShowDate(day("2026-12-29"), new Date("2026-12-29T10:00:00Z")), false);

const status = (over: Partial<Parameters<typeof resolveShowStatus>[0]>) =>
  resolveShowStatus({ archived: false, isHeadline: false, airDate: day("2026-05-01"), headlineAirDate: day("2026-06-01"), ...over });
assert.equal(status({}), "ARCHIVED");
assert.equal(status({ headlineAirDate: null }), "PUBLISHED");
assert.equal(status({ airDate: day("2026-06-01"), headlineAirDate: new Date("2026-06-01T18:00:00Z") }), "PUBLISHED");
assert.equal(status({ isHeadline: true }), "PUBLISHED");
assert.equal(status({ archived: true, headlineAirDate: null }), "ARCHIVED");

const list = [{ id: "c" }, { id: "b" }, { id: "a" }];
assert.deepEqual(showNeighbors(list, "b"), { newer: { id: "c" }, older: { id: "a" } });
assert.deepEqual(showNeighbors(list, "c"), { newer: null, older: { id: "b" } });
assert.deepEqual(showNeighbors(list, "x"), { newer: null, older: null });

assert.equal(showDateRange(null, 5), null);
assert.equal(showDateRange(2026, 12)?.lt.toISOString(), "2027-01-01T00:00:00.000Z");
assert.equal(showDateRange(2026, null)?.gte.toISOString(), "2026-01-01T00:00:00.000Z");

assert.equal(missingCategories([]).length, SUGGESTED_CATEGORIES.length);
assert.deepEqual(
  missingCategories([
    { name: "Culture", slug: "culture" },
    { name: "Société", slug: "societe-abc" },
    { name: "Actualités", slug: "actualites" },
  ]),
  ["Santé", "Éducation", "Technologie", "Économie", "Divertissement"]
);

console.log("listing ok");
