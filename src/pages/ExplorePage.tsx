import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { FormEvent } from 'react'
import { catalogApi } from '@/lib/api/catalog'
import { libraryApi } from '@/lib/api/library'
import { ApiError } from '@/lib/api/client'
import type { AddToLibraryInput, Book } from '@/lib/api/types'
import { Button, Card, FeedbackState, Input } from '@/components/ui'

const categoryTranslations: Record<string, string> = {
  Fiction: 'Ficção',
  Romance: 'Romance',
  Fantasy: 'Fantasia',
  General: 'Geral',
  Poetry: 'Poesia',
  History: 'História',
  Classics: 'Clássicos',
  'Young Adult Fiction': 'Ficção juvenil',
  'Juvenile Fiction': 'Ficção infantojuvenil',
  "Children's stories": 'Histórias infantis',
  'Social Science': 'Ciências sociais',
  'Biography & Autobiography': 'Biografia e autobiografia',
  'Language Arts & Disciplines': 'Linguagem e disciplinas',
  'Performing Arts': 'Artes cênicas',
  Law: 'Direito',
  Computers: 'Computação',
  'Business & Economics': 'Negócios e economia',
  'Literary Criticism': 'Crítica literária',
  'Self-Help': 'Autoajuda',
  Psychology: 'Psicologia',
  Philosophy: 'Filosofia',
  Education: 'Educação',
  Religion: 'Religião',
  Science: 'Ciência',
  Travel: 'Viagem',
  Cooking: 'Culinária',
}

const metadataChipClass =
  'flex min-h-8 items-center justify-center rounded-md border border-border bg-surface-elevated px-3 text-[11px] font-semibold text-content'

function getPrimaryCategory(categories: string[]) {
  const category = categories[0]?.split('/')[0]?.trim()
  return category ? (categoryTranslations[category] ?? category) : null
}

function htmlToPlainText(value: string) {
  if (typeof DOMParser === 'undefined') {
    return value
      .replace(/<[^>]*>/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim()
  }

  const document = new DOMParser().parseFromString(value, 'text/html')
  return document.body.textContent?.replace(/\\s+/g, ' ').trim() ?? ''
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 fill-none stroke-current stroke-[2]"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" strokeLinecap="round" />
    </svg>
  )
}

function BackIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 fill-none stroke-current stroke-[2]"
    >
      <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function BookmarkIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 fill-none stroke-current stroke-[1.8]"
    >
      <path
        d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21l-5.5-3-5.5 3V4.5Z"
        fill={filled ? 'currentColor' : 'none'}
        strokeLinejoin="round"
      />
    </svg>
  )
}

function BookCover({
  book,
  className = '',
  alt,
}: {
  book: Book
  className?: string
  alt?: string
}) {
  return (
    <div className={`shrink-0 overflow-hidden bg-surface-muted ${className}`}>
      {book.coverUrl ? (
        <img
          src={book.coverUrl}
          alt={alt ?? `Capa de ${book.title}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-2 text-center text-[10px] text-content-muted">
          Sem capa
        </div>
      )}
    </div>
  )
}

function BookResultCard({ book, onOpen }: { book: Book; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="focus-ring block w-full text-left">
      <Card className="h-full rounded-lg p-2.5 transition-opacity hover:opacity-90">
        <BookCover book={book} className="aspect-[2/3] w-full rounded-md" />

        <div className="px-0.5 pb-1 pt-3">
          <h3 className="line-clamp-2 font-display text-[17px] font-semibold leading-[1.05] text-content">
            {book.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-content-muted">
            {book.authors.length ? book.authors.join(', ') : 'Autor desconhecido'}
          </p>
        </div>
      </Card>
    </button>
  )
}

type SearchStatus = 'idle' | 'loading' | 'success' | 'empty' | 'error'

export function ExplorePage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [results, setResults] = useState<Book[]>([])
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState<SearchStatus>(searchParams.get('q') ? 'loading' : 'idle')
  const [error, setError] = useState<string | null>(null)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const requestId = useRef(0)

  const search = async (value: string) => {
    const normalizedQuery = value.trim()
    const currentRequest = ++requestId.current
    setQuery(value)
    setSearchParams(normalizedQuery ? { q: normalizedQuery } : {})
    setError(null)
    setLoadMoreError(null)
    setIsLoadingMore(false)

    if (!normalizedQuery) {
      setResults([])
      setTotal(0)
      setHasMore(false)
      setStatus('idle')
      return
    }

    setResults([])
    setTotal(0)
    setHasMore(false)
    setStatus('loading')

    try {
      const response = await catalogApi.search(normalizedQuery, { startIndex: 0, maxResults: 20 })
      if (currentRequest !== requestId.current) return

      setResults(response.items)
      setTotal(response.total)
      setHasMore(response.items.length > 0 && response.items.length < response.total)
      setStatus(response.items.length ? 'success' : 'empty')
    } catch (cause) {
      if (currentRequest !== requestId.current) return
      setStatus('error')
      setError(
        cause instanceof ApiError ? cause.message : 'Não foi possível buscar os livros agora.',
      )
    }
  }

  const loadMore = async () => {
    const normalizedQuery = query.trim()
    if (!normalizedQuery || isLoadingMore || !hasMore) return

    const currentRequest = requestId.current
    const startIndex = results.length
    setIsLoadingMore(true)
    setLoadMoreError(null)

    try {
      const response = await catalogApi.search(normalizedQuery, {
        startIndex,
        maxResults: 20,
      })
      if (currentRequest !== requestId.current) return

      const existingIds = new Set(results.map((book) => book.id))
      const nextItems = response.items.filter((book) => !existingIds.has(book.id))
      setResults((current) => [...current, ...nextItems])
      setTotal(response.total)
      setHasMore(
        response.items.length > 0 &&
          startIndex + response.items.length < response.total &&
          nextItems.length > 0,
      )
    } catch (cause) {
      if (currentRequest !== requestId.current) return
      setLoadMoreError(
        cause instanceof ApiError
          ? cause.message
          : 'Não foi possível carregar mais livros agora.',
      )
    } finally {
      if (currentRequest === requestId.current) setIsLoadingMore(false)
    }
  }

  useEffect(() => {
    const initialQuery = searchParams.get('q')
    if (!initialQuery) return

    let active = true
    const currentRequest = ++requestId.current

    catalogApi
      .search(initialQuery, { startIndex: 0, maxResults: 20 })
      .then((response) => {
        if (!active || currentRequest !== requestId.current) return
        setResults(response.items)
        setTotal(response.total)
        setHasMore(response.items.length > 0 && response.items.length < response.total)
        setStatus(response.items.length ? 'success' : 'empty')
      })
      .catch((cause) => {
        if (!active || currentRequest !== requestId.current) return
        setStatus('error')
        setError(
          cause instanceof ApiError ? cause.message : 'Não foi possível buscar os livros agora.',
        )
      })

    return () => {
      active = false
      requestId.current += 1
    }
    // A URL é a fonte inicial da busca; novas buscas são disparadas pelo formulário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void search(query)
  }

  return (
    <div className="pb-8">
      <div className="sticky top-0 z-10 bg-surface px-6 pb-1 pt-6">
        <header>
          <h1 className="font-display text-[28px] font-semibold leading-none text-content">
            Explorar Mundo
          </h1>
        </header>

        <form onSubmit={submit} role="search" className="mt-5">
          <label className="sr-only" htmlFor="book-search">
            Buscar livros ou autores
          </label>

          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-accent">
              <SearchIcon />
            </span>

            <Input
              id="book-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar livros, autores..."
              className="pl-11 pr-4"
              autoComplete="off"
            />
          </div>
        </form>

        <div className="my-5 border-b border-dashed border-content-accent-muted/70" />
      </div>

      <div className="screen-padding">
        {status === 'idle' ? (
          <FeedbackState
            title="Descubra sua próxima leitura"
            description="Pesquise por título ou autor para encontrar novos livros."
          />
        ) : null}

        {status === 'loading' ? (
          <div className="grid grid-cols-2 gap-3" aria-live="polite" aria-busy="true">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-64 animate-pulse rounded-lg border border-border bg-surface-elevated"
              />
            ))}
          </div>
        ) : null}

        {status === 'empty' ? (
          <FeedbackState
            title="Nenhum livro encontrado"
            description={`Não encontramos resultados para “${query.trim()}”. Tente outro título ou autor.`}
          />
        ) : null}

        {status === 'error' ? (
          <FeedbackState
            title="Não foi possível buscar"
            description={error ?? 'Tente novamente em alguns instantes.'}
            action={
              <Button variant="secondary" onClick={() => void search(query)}>
                Tentar novamente
              </Button>
            }
          />
        ) : null}

        {status === 'success' ? (
          <section aria-label="Resultados da busca">
            <div className="mb-4 flex items-end justify-between">
              <h2 className="font-display text-[22px] font-semibold text-content">Resultados</h2>
              <span className="text-xs text-content-muted">
                {results.length.toLocaleString('pt-BR')} de {total.toLocaleString('pt-BR')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {results.map((book) => (
                <BookResultCard
                  key={book.id}
                  book={book}
                  onOpen={() => navigate(`/explorar/livro/${encodeURIComponent(book.id)}`)}
                />
              ))}
            </div>

            {loadMoreError ? (
              <p role="alert" className="mt-4 text-center text-xs text-content-muted">
                {loadMoreError}
              </p>
            ) : null}

            {hasMore ? (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="secondary"
                  disabled={isLoadingMore}
                  onClick={() => void loadMore()}
                >
                  {isLoadingMore ? 'Carregando livros...' : 'Carregar mais livros'}
                </Button>
              </div>
            ) : null}

            {!hasMore && results.length > 0 ? (
              <p className="mt-6 text-center text-xs text-content-muted">
                Você chegou ao fim dos resultados.
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  )
}

export function BookDetailsPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const [book, setBook] = useState<Book | null>(null)
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'empty'>(() =>
    id ? 'loading' : 'empty',
  )
  const [isInLibrary, setIsInLibrary] = useState(false)
  const [libraryStatus, setLibraryStatus] = useState<'idle' | 'adding' | 'added' | 'error'>('idle')
  const [synopsisExpanded, setSynopsisExpanded] = useState(false)

  useEffect(() => {
    if (!id) return

    let active = true

    catalogApi
      .getById(id)
      .then((result) => {
        if (active) {
          setBook(result)
          setStatus('success')
        }
      })
      .catch(() => {
        if (active) setStatus('error')
      })

    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (!book) return

    let active = true

    libraryApi
      .list()
      .then((items) => {
        if (active && items.some((item) => item.book.id === book.id)) {
          setIsInLibrary(true)
          setLibraryStatus('added')
        }
      })
      .catch(() => {
        // Library state is secondary to the book details experience.
      })

    return () => {
      active = false
    }
  }, [book])

  const addToLibrary = async () => {
    if (!book) return false

    setLibraryStatus('adding')

    const payload: AddToLibraryInput = {
      externalId: book.id,
      title: book.title,
      authors: book.authors,
      synopsis: book.synopsis,
      coverUrl: book.coverUrl,
      publicationYear: book.publicationYear,
      categories: book.categories,
      language: book.language,
      isbn10: book.isbn10,
      isbn13: book.isbn13,
    }

    try {
      await libraryApi.add(payload)
      setIsInLibrary(true)
      setLibraryStatus('added')
      return true
    } catch {
      setLibraryStatus('error')
      return false
    }
  }

  const startReading = async () => {
    if (!book) return

    if (!isInLibrary) {
      const added = await addToLibrary()
      if (!added) return
    }

    navigate(`/leitura/iniciar/${book.id}`)
  }


  if (status === 'loading') {
    return (
      <div className="screen-padding py-8">
        <div className="mx-auto h-64 w-44 animate-pulse rounded-lg bg-surface-elevated" />
      </div>
    )
  }

  if (status !== 'success' || !book) {
    return (
      <div className="screen-padding py-8">
        <FeedbackState
          title={status === 'empty' ? 'Livro não encontrado' : 'Não foi possível carregar o livro'}
          description="Volte para a busca e tente novamente."
          action={
            <Button variant="secondary" onClick={() => navigate('/explorar')}>
              Voltar para explorar
            </Button>
          }
        />
      </div>
    )
  }

  const category = getPrimaryCategory(book.categories)
  const synopsis = book.synopsis ? htmlToPlainText(book.synopsis) : ''
  const synopsisLimit = 520
  const synopsisIsLong = synopsis.length > synopsisLimit
  const visibleSynopsis =
    synopsisExpanded || !synopsisIsLong
      ? synopsis
      : `${synopsis.slice(0, synopsisLimit).trimEnd()}…`

  return (
    <div className="screen-padding pb-8 pt-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="focus-ring inline-flex items-center gap-1 rounded-md py-2 text-sm font-semibold text-accent"
        >
          <BackIcon />
          Voltar
        </button>

        <div className="flex items-center gap-1">
          <span
            aria-label={isInLibrary ? 'Livro na biblioteca' : 'Livro não adicionado à biblioteca'}
            title={isInLibrary ? 'Na biblioteca' : 'Adicionar à biblioteca'}
            className={`rounded-md p-2 transition-colors ${
              isInLibrary ? 'text-accent' : 'text-content-muted'
            }`}
          >
            <BookmarkIcon filled={isInLibrary} />
          </span>
        </div>
      </header>

      <article className="mt-7">
        <div className="flex flex-col items-center text-center">
          <BookCover book={book} className="h-[140px] w-[100px] rounded-lg" />

          <h1 className="mt-5 max-w-[330px] font-display text-[28px] font-semibold leading-[1.02] text-content">
            {book.title}
          </h1>

          <p className="mt-2 text-[15px] text-content-muted">
            {book.authors.length ? book.authors.join(', ') : 'Autor desconhecido'}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-2">
          {book.publicationYear ? (
            <div className={metadataChipClass}>{book.publicationYear}</div>
          ) : null}

          {category ? <div className={metadataChipClass}>{category}</div> : null}
        </div>

        {synopsis ? (
          <section className="mt-7">
            <h2 className="font-display text-[20px] font-semibold text-content">Sinopse</h2>
            <p className="mt-3 whitespace-pre-line text-[13px] leading-[1.65] text-content">
              {visibleSynopsis}
            </p>

            {synopsisIsLong ? (
              <button
                type="button"
                onClick={() => setSynopsisExpanded((current) => !current)}
                className="focus-ring mt-2 rounded-md py-1 text-xs font-semibold text-accent"
              >
                {synopsisExpanded ? 'Ler menos' : 'Leia mais'}
              </button>
            ) : null}
          </section>
        ) : null}

        <div className="my-5 border-b border-dashed border-content-accent-muted/70" />

        <div className="space-y-3">
          <Button
            fullWidth
            disabled={libraryStatus === 'adding'}
            onClick={() => void addToLibrary()}
          >
            {libraryStatus === 'adding'
              ? 'Adicionando...'
              : isInLibrary
                ? 'Na biblioteca'
                : 'Quero ler'}
          </Button>

          <Button
            fullWidth
            variant="secondary"
            disabled={libraryStatus === 'adding'}
            onClick={() => void startReading()}
          >
            Iniciar leitura
          </Button>


        </div>
      </article>
    </div>
  )
}
