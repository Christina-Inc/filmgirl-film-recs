// Minimal TMDB stand-in for local end-to-end testing without an API key.
// Usage: node scripts/mock-tmdb.mjs  (then run the app with TMDB_BASE_URL=http://localhost:4010 TMDB_API_KEY=mock)
import { createServer } from "node:http";

const T = (id, type, name, year, genres, people, recs = [], extra = {}) => ({ id, type, name, year, genres, people, recs, ...extra });
const DATA = [
  T(666277, "movie", "Past Lives", 2023, ["Drama", "Romance"], ["Celine Song"], [965150, 1011985, 76600, 843527]),
  T(965150, "movie", "Aftersun", 2022, ["Drama"], ["Charlotte Wells"], [666277, 843527, 615777]),
  T(843527, "movie", "The Worst Person in the World", 2021, ["Drama", "Romance", "Comedy"], ["Joachim Trier"], [666277, 965150, 1011985]),
  T(1011985, "movie", "Perfect Days", 2023, ["Drama"], ["Wim Wenders"], [666277, 615777]),
  T(615777, "movie", "Drive My Car", 2021, ["Drama"], ["Ryusuke Hamaguchi"], [1011985, 843527]),
  T(76600, "movie", "Avatar: The Way of Water", 2022, ["Action", "Science Fiction"], ["James Cameron"], [385687]),
  T(949, "movie", "Heat", 1995, ["Action", "Crime", "Drama"], ["Michael Mann"], [680, 2118]),
  T(680, "movie", "Pulp Fiction", 1994, ["Crime", "Thriller"], ["Quentin Tarantino"], [949]),
  T(2118, "movie", "L.A. Confidential", 1997, ["Crime", "Mystery"], ["Curtis Hanson"], [949]),
  T(385687, "movie", "Fast X", 2023, ["Action", "Crime"], ["Louis Leterrier"], [76600]),
  T(95396, "tv", "Severance", 2022, ["Drama", "Mystery", "Sci-Fi & Fantasy"], ["Dan Erickson"], [136315, 87108, 100088], { seasons: 2 }),
  T(136315, "tv", "The Bear", 2022, ["Drama", "Comedy"], ["Christopher Storer"], [95396, 100088], { seasons: 3 }),
  T(87108, "tv", "Chernobyl", 2019, ["Drama"], ["Craig Mazin"], [95396], { seasons: 1 }),
  T(100088, "tv", "The Last of Us", 2023, ["Drama", "Sci-Fi & Fantasy"], ["Craig Mazin", "Neil Druckmann"], [87108, 95396], { seasons: 2 }),
  T(127235, "tv", "Slow Horses", 2022, ["Drama", "Crime"], ["Will Smith"], [95396], { seasons: 4 }),
];
const byKey = new Map(DATA.map((d) => [`${d.type}:${d.id}`, d]));
const PROVIDERS = { movie: [{ provider_id: 8, provider_name: "Netflix", logo_path: null }], tv: [{ provider_id: 350, provider_name: "Apple TV+", logo_path: null }] };

const summary = (d) => ({
  id: d.id,
  media_type: d.type,
  [d.type === "movie" ? "title" : "name"]: d.name,
  [d.type === "movie" ? "release_date" : "first_air_date"]: `${d.year}-06-01`,
  poster_path: null,
  overview: `${d.name} is a ${d.genres[0].toLowerCase()} from ${d.year}.`,
  popularity: 50,
  vote_average: d.name === "Fast X" ? 6.1 : 7.8,
  vote_count: 2000,
});
const search = (q, type) =>
  DATA.filter((d) => (!type || d.type === type) && d.name.toLowerCase().includes(q.toLowerCase())).map(summary);

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname.replace(/^\/3/, "");
  const send = (body, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const q = url.searchParams.get("query") ?? "";
  if (p === "/search/multi") return send({ results: search(q) });
  if (p === "/search/movie") return send({ results: search(q, "movie") });
  if (p === "/search/tv") return send({ results: search(q, "tv") });
  const m = p.match(/^\/(movie|tv)\/(\d+)(?:\/(recommendations|similar))?$/);
  if (!m) return send({ status_message: "not found" }, 404);
  const d = byKey.get(`${m[1]}:${m[2]}`);
  if (!d) return send({ status_message: "not found" }, 404);
  if (m[3] === "recommendations") return send({ results: d.recs.map((id) => byKey.get(`${d.type}:${id}`)).filter(Boolean).map(summary) });
  if (m[3] === "similar") return send({ results: [] });
  return send({
    ...summary(d),
    genres: d.genres.map((name, i) => ({ id: i, name })),
    runtime: d.type === "movie" ? 120 : undefined,
    episode_run_time: d.type === "tv" ? [50] : undefined,
    number_of_seasons: d.seasons,
    created_by: d.type === "tv" ? d.people.map((name, i) => ({ id: 9000 + d.id + i, name })) : undefined,
    credits: d.type === "movie" ? { crew: d.people.map((name, i) => ({ id: 8000 + d.id + i, name, job: "Director" })) } : undefined,
    "watch/providers": { results: { US: { flatrate: PROVIDERS[d.type] } } },
  });
}).listen(4010, () => console.log("mock TMDB on http://localhost:4010"));
