// Local stand-in for the Bitbucket Cloud API: `node bitbucket-stand-in.mjs`, listens on 127.0.0.1:4666.
// Like the real API it keeps voters in `reviewers`, and lists `reviewers` and `participants`
// only when `fields` asks for them. The signed-in account is "chef".
import http from "node:http";

const REPO = "/repositories/acme/recipes";
const user = (name) => ({
  type: "user",
  nickname: name,
  display_name: name,
  uuid: `{${name}}`,
  account_id: name,
});
const pullRequest = (id, title, branch, vote) => ({
  type: "pullrequest",
  id,
  title,
  description: "",
  state: "OPEN",
  draft: false,
  author: user("baker"),
  created_on: "2026-12-20T09:00:00.000000+00:00",
  updated_on: `2026-12-22T09:0${id}:00.000000+00:00`,
  source: { branch: { name: branch }, commit: { hash: "a1b2c3d4e5f6" } },
  destination: { branch: { name: "main" }, commit: { hash: "b1b2c3d4e5f6" } },
  links: { html: { href: `https://bitbucket.org/acme/recipes/pull-requests/${id}` } },
  comment_count: 0,
  reviewers: [user("chef")],
  participants: [
    {
      type: "participant",
      user: user("chef"),
      role: "REVIEWER",
      approved: vote === "approved",
      state: vote,
      participated_on: vote === null ? null : "2026-12-22T09:00:00.000000+00:00",
    },
  ],
});
const pullRequests = [
  pullRequest(3, "Waiting: add oven temperatures", "oven", null),
  pullRequest(2, "Changes requested: rename the bread page", "bread", "changes_requested"),
  pullRequest(1, "Approved: add the soup recipe", "soup", "approved"),
];

http
  .createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const path = url.pathname.replace(/^\/2\.0/, "");
    const send = (body, status = 200) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    console.log(request.method, decodeURIComponent(request.url));
    if (path === "/user") return send(user("chef"));
    if (path === REPO)
      return send({
        full_name: "acme/recipes",
        name: "recipes",
        mainbranch: { name: "main" },
        links: { html: { href: "https://bitbucket.org/acme/recipes" }, clone: [] },
      });
    if (path === `${REPO}/pullrequests`) {
      const fields = (url.searchParams.get("fields") ?? "").split(",");
      const [, role, key, id] =
        /(author|reviewers)\.(uuid|account_id) = "([^"]+)"/.exec(url.searchParams.get("q") ?? "") ??
        [];
      const values = pullRequests
        .filter((row) => role === undefined || [row[role]].flat().some((one) => one[key] === id))
        .map(({ reviewers, participants, ...row }) => ({
          ...row,
          ...(fields.includes("+values.reviewers") ? { reviewers } : {}),
          ...(fields.includes("+values.participants") ? { participants } : {}),
        }));
      return send({ pagelen: 50, size: values.length, page: 1, values });
    }
    const one = pullRequests.find((row) => path === `${REPO}/pullrequests/${row.id}`);
    if (one) return send(one);
    if (/\/(statuses|comments|commits|diffstat|members|conflicts|repositories)$/.test(path))
      return send({ values: [] });
    return send({ type: "error", error: { message: "not found" } }, 404);
  })
  .listen(4666, "127.0.0.1");
