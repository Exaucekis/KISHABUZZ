import assert from "node:assert/strict";
import { pickHomeFeature } from "../src/lib/home-feature";

const article = {
  id: "a", slug: "article", title: "Article", excerpt: "Texte", coverImage: "/a.jpg",
  contentType: "CHRONIQUE", publishedAt: new Date("2026-12-10"), category: null,
};
const show = {
  slug: "emission", title: "Émission", theme: "Musique", poster: "/p.jpg", videoThumbnail: "",
  airDate: new Date("2026-12-20"), createdAt: new Date("2026-12-01"),
  guests: [{ guest: { name: "Invité", visible: true } }],
};

assert.equal(pickHomeFeature(null, null), null);

const latestShow = pickHomeFeature(show, article);
assert.equal(latestShow?.kind, "show");
assert.equal(latestShow?.href, "/arena-culture/emissions/emission");
assert.equal(latestShow?.text, "Invité · Musique");
assert.equal(latestShow?.image, "/p.jpg");

const latestArticle = pickHomeFeature({ ...show, airDate: new Date("2026-12-05") }, article);
assert.equal(latestArticle?.kind, "article");
assert.equal(latestArticle?.href, "/chroniques/article");

// Sans date de diffusion, la date de création de l'émission compte.
assert.equal(pickHomeFeature({ ...show, airDate: null }, article)?.kind, "article");
assert.equal(pickHomeFeature(show, null)?.kind, "show");
assert.equal(pickHomeFeature(null, article)?.label, "Chronique");

console.log("home feature tests: ok");
