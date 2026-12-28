// Rewrites the "Latest releases" list in README.md.
// Uses the release GitHub marks as Latest. A project that has only published
// pre-releases has none, so its newest release is used instead.
import { readFile, writeFile } from 'node:fs/promises'

const projects = [
  { name: 'TablePro', repo: 'TableProApp/TablePro' },
  { name: 'OSMates', repo: 'osmates/osmates' },
  { name: 'Pitboard', repo: 'datlechin/pitboard' },
  { name: 'Halogen', repo: 'halogenhq/halogen' },
  { name: 'Filament Menu Builder', repo: 'datlechin/filament-menu-builder' },
]

const fields = 'tagName url publishedAt isDraft'
const query = `{${projects
  .map(({ repo }, i) => {
    const [owner, name] = repo.split('/')
    return `p${i}: repository(owner: "${owner}", name: "${name}") {
      latestRelease { ${fields} }
      releases(first: 10, orderBy: { field: CREATED_AT, direction: DESC }) { nodes { ${fields} } }
    }`
  })
  .join('\n')}}`

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
  body: JSON.stringify({ query }),
})
if (!response.ok) throw new Error(`GitHub API returned ${response.status}`)

const { data, errors } = await response.json()
if (errors) throw new Error(JSON.stringify(errors))

const formatDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

const list = projects
  .map(({ name, repo }, i) => {
    const { latestRelease, releases } = data[`p${i}`]
    const release = latestRelease ?? releases.nodes.find((r) => !r.isDraft)
    if (!release) throw new Error(`${repo} has no published release`)
    return { name, ...release }
  })
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  .map(
    ({ name, tagName, url, publishedAt }) =>
      `- [${name} ${tagName}](${url}), ${formatDate.format(new Date(publishedAt))}`,
  )
  .join('\n')

const file = new URL('../../README.md', import.meta.url)
const readme = await readFile(file, 'utf8')
const section = /(<!-- releases:start -->\n)[\s\S]*?(<!-- releases:end -->)/
if (!section.test(readme)) throw new Error('README.md has no releases markers')

await writeFile(
  file,
  readme.replace(section, (_, start, end) => `${start}${list}\n${end}`),
)
