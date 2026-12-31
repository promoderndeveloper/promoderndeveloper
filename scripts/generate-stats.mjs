import { mkdirSync, writeFileSync } from "node:fs";

const username = "promoderndeveloper";
const token = process.env.GITHUB_TOKEN;

if (!token) {
  throw new Error("GITHUB_TOKEN is required to fetch profile statistics");
}

const to = new Date();
const from = new Date(to.getTime() - 365 * 24 * 60 * 60 * 1000);
const updatedDate = to.toISOString().slice(0, 10);
const query = `
  query($login: String!, $from: DateTime!, $to: DateTime!, $after: String) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
      }
      repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, after: $after) {
        nodes { stargazerCount }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

let after = null;
let totalStars = 0;
let contributions;
let hasNextPage = true;

while (hasNextPage) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      query,
      variables: {
        login: username,
        from: from.toISOString(),
        to: to.toISOString(),
        after,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed with status ${response.status}`);
  }

  const result = await response.json();
  if (result.errors?.length) {
    throw new Error(`GitHub API query failed: ${result.errors.map((error) => error.message).join("; ")}`);
  }

  const user = result.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" was not found`);
  }

  contributions ??= user.contributionsCollection;
  totalStars += user.repositories.nodes.reduce((sum, repo) => sum + repo.stargazerCount, 0);
  ({ hasNextPage, endCursor: after } = user.repositories.pageInfo);
}

const metrics = [
  ["Total Stars Earned", totalStars],
  ["Total Commits", contributions.totalCommitContributions],
  ["Total PRs", contributions.totalPullRequestContributions],
  ["Total Issues", contributions.totalIssueContributions],
  ["Contributed to (last year)", contributions.totalRepositoryContributions],
];

const rows = metrics.map(([label, value], index) => {
  const y = 93 + index * 34;
  return `
    <circle cx="42" cy="${y - 5}" r="8" fill="none" stroke="${index === 0 ? "#c792ea" : "#58a6ff"}" stroke-width="2"/>
    <text x="64" y="${y}" class="label">${label}</text>
    <text x="366" y="${y}" class="value">${value}</text>`;
}).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="250" viewBox="0 0 640 250" role="img" aria-labelledby="title description">
  <title id="title">${username}'s GitHub Stats</title>
  <desc id="description">Public stars and GitHub contributions over the last year. Updated ${updatedDate} UTC.</desc>
  <style>
    .title { fill: #79aaff; font: 600 21px system-ui, sans-serif; }
    .updated { fill: #8b949e; font: 12px system-ui, sans-serif; }
    .label { fill: #2dd4bf; font: 600 15px system-ui, sans-serif; }
    .value { fill: #2dd4bf; font: 700 15px system-ui, sans-serif; }
  </style>
  <rect x="1" y="1" width="638" height="248" rx="8" fill="#191a27"/>
  <text x="32" y="46" class="title">${username}'s GitHub Stats</text>
  <text x="608" y="46" text-anchor="end" class="updated">Updated ${updatedDate} UTC</text>
  ${rows}
  <circle cx="526" cy="135" r="52" fill="#202c43"/>
  <circle cx="526" cy="135" r="42" fill="#2dd4bf"/>
  <text x="526" y="143" text-anchor="middle" fill="#10151f" font-family="system-ui, sans-serif" font-size="24" font-weight="700">GH</text>
</svg>
`;

mkdirSync("assets", { recursive: true });
writeFileSync("assets/github-stats.svg", svg);
