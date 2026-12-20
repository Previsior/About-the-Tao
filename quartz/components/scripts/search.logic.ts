import { FullSlug } from "../../util/path"

interface SearchableContent {
  title?: string
  content?: string
}

export function preferExactMatches(
  ids: number[],
  term: string,
  idDataMap: readonly FullSlug[],
  data: Record<string, SearchableContent>,
): number[] {
  const query = term.trim().toLocaleLowerCase()
  if (query === "") return ids

  const flexRank = new Map(ids.map((id, rank) => [id, rank]))
  const exactMatches = idDataMap.flatMap((slug, id) => {
    const item = slug ? data[slug] : undefined
    if (!item) return []

    const titleMatches = (item.title ?? "").toLocaleLowerCase().includes(query)
    const contentMatches = (item.content ?? "").toLocaleLowerCase().includes(query)
    return titleMatches || contentMatches ? [{ id, titleMatches }] : []
  })

  if (exactMatches.length === 0) return ids

  return exactMatches
    .sort((a, b) => {
      if (a.titleMatches !== b.titleMatches) return a.titleMatches ? -1 : 1
      return (
        (flexRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (flexRank.get(b.id) ?? Number.MAX_SAFE_INTEGER) || a.id - b.id
      )
    })
    .map(({ id }) => id)
}

export function createTextFragment(term: string): string | undefined {
  const query = term.trim()
  if (query === "") return undefined

  // A hyphen has structural meaning in text fragments, so encode it explicitly.
  const encodedQuery = encodeURIComponent(query).replace(/-/g, "%2D")
  return `:~:text=${encodedQuery}`
}
