<script setup lang="ts">
import { Gear2, MoreH, Plus, Xmark } from 'reicon-vue'
import type { BoardAssetScope, BoardLayout, BoardViewSettings } from '@content-library/shared'
import BrandWordmark from '~/components/BrandWordmark.vue'
import FilterTuningIcon from '~/components/FilterTuningIcon.vue'
import SearchMagnifierIcon from '~/components/SearchMagnifierIcon.vue'
import ViewGridIcon from '~/components/ViewGridIcon.vue'

definePageMeta({
  middleware: 'auth',
  keepalive: true
})
const route = useRoute()
const router = useRouter()
const routedBoardId = computed(() => typeof route.query.board === 'string' ? route.query.board : '')
const localBoardId = ref<string | null>(null)
const selectedBoardId = computed(() => localBoardId.value ?? routedBoardId.value)

interface AssetCard {
  id: string; title: string; description?: string | null; previewUrl: string; preview2xUrl?: string | null; originalUrl?: string | null; mime_type?: string | null; width: number; height: number; status?: string; figma_url?: string
  uploaded_by?: string
  created_at?: string; updated_at?: string; projects?: { name: string } | null
  asset_tags?: Array<{ tags: { id?: string; name: string; slug?: string } | null }>
  allowed_users?: { figma_handle: string | null; avatar_url: string | null } | null
}
interface Submitter { id: string; figma_handle: string | null; avatar_url: string | null }
interface Project { id: string; name: string; slug: string }
interface Tag { id: string; name: string; slug: string }
interface AssetList { data: { assets: AssetCard[]; submitters: Submitter[]; total: number; page: number; pageSize: number } }
interface SessionResponse { data: { authenticated: boolean; user?: { id?: string; role: string; email?: string; figmaHandle?: string | null; avatarUrl?: string | null; hasPassword?: boolean; workspace?: { name: string } | null } } }
const { data: session } = useNuxtData<SessionResponse>('auth-session')
const isAdmin = computed(() => session.value?.data?.user?.role === 'admin')
const canManageProjects = computed(() => ['editor', 'admin'].includes(session.value?.data?.user?.role ?? ''))
interface BoardSummary {
  id: string
  slug: string
  title: string
  purpose: 'showcase' | 'review' | 'portfolio' | 'case'
  portfolio_kind?: 'main' | 'client' | null
  portfolio_client?: string | null
  publication_enabled: boolean
  itemCount: number
  assetIds: string[]
  previewAssets: AssetCard[]
  role: string
  mode: 'dynamic' | 'static'
  asset_scope: BoardAssetScope
  source_project_id?: string | null
  layout: BoardLayout
  filters: { search: string; projectId: string | null; tagId: string | null; projectIds: string[]; tagIds: string[]; uploadedBy: string | null; uploadedBys: string[]; dateFrom: string | null; dateTo: string | null }
  view_settings?: BoardViewSettings | null
}
interface BoardMember { user_id: string; role: string; allowed_users: { email: string | null; figma_handle: string | null; avatar_url: string | null } | null }
interface BoardWorkspaceMember { id: string; email: string | null; figma_handle: string | null; avatar_url: string | null; role: string }
interface BoardList { data: { collections: BoardSummary[] } }
interface BoardContent { data: { assets: AssetCard[] } }
interface BoardPopulateFilters { search: string; projectId: null; tagId: null; projectIds: string[]; tagIds: string[]; uploadedBy: null; uploadedBys: string[]; dateFrom: string | null; dateTo: string | null }

type DateRange = 'all' | 'today' | 'week' | 'two-weeks' | 'month' | 'custom'
const dateRanges: DateRange[] = ['all', 'today', 'week', 'two-weeks', 'month', 'custom']
const sortValues = ['newest', 'oldest', 'updated', 'title', 'dimensions', 'submitter']
const firstQueryValue = (value: unknown) => typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : ''
const listQueryValues = (value: unknown) => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).flatMap(item => typeof item === 'string' ? item.split(',') : []).filter(Boolean)
const readFilterQuery = () => {
  const requestedDateRange = firstQueryValue(route.query.dateRange)
  const requestedSort = firstQueryValue(route.query.sort)
  const requestedStatus = firstQueryValue(route.query.status)
  return {
    search: firstQueryValue(route.query.search),
    status: ['approved', 'draft'].includes(requestedStatus) ? requestedStatus : '',
    projectIds: listQueryValues(route.query.projectIds),
    tagIds: listQueryValues(route.query.tagIds),
    uploadedBys: listQueryValues(route.query.uploadedBys ?? route.query.uploadedBy),
    dateRange: (dateRanges.includes(requestedDateRange as DateRange) ? requestedDateRange : 'all') as DateRange,
    dateFrom: firstQueryValue(route.query.dateFrom),
    dateTo: firstQueryValue(route.query.dateTo),
    sort: sortValues.includes(requestedSort) ? requestedSort : 'newest'
  }
}
const initialFilters = readFilterQuery()
const search = ref(initialFilters.search)
const status = ref(initialFilters.status)
const projectIds = ref<string[]>(initialFilters.projectIds)
const tagIds = ref<string[]>(initialFilters.tagIds)
const uploadedBys = ref<string[]>(initialFilters.uploadedBys)
const dateRange = ref<DateRange>(initialFilters.dateRange)
const customDateFrom = ref(initialFilters.dateFrom)
const customDateTo = ref(initialFilters.dateTo)
const sort = ref(initialFilters.sort)
const filtersExpanded = ref(false)
const viewExpanded = ref(false)
const videoExpanded = ref(false)
const boardSettingsExpanded = ref(false)
const boardSettingsEditFilters = ref(false)
const boardPopulateExpanded = ref(false)
const boardPopulateBusy = ref(false)
const boardPopulateError = ref('')
const arrangeExpanded = ref(false)
const arrangeSelectedIds = ref<string[]>([])
const arrangeRemoving = ref(false)
const compactFiltersVisible = ref(true)
const searchExpanded = ref(false)
const page = ref(1)
const replaceLibraryQuery = (changes: Record<string, string | undefined>) => {
  const nextQuery = { ...route.query }
  for (const [key, value] of Object.entries(changes)) {
    if (value) nextQuery[key] = value
    else Reflect.deleteProperty(nextQuery, key)
  }
  return router.replace({ path: '/library', query: nextQuery })
}
const persistedFilterQuery = computed(() => ({
  search: search.value || undefined,
  status: status.value || undefined,
  projectIds: projectIds.value.length ? projectIds.value.join(',') : undefined,
  tagIds: tagIds.value.length ? tagIds.value.join(',') : undefined,
  uploadedBys: uploadedBys.value.length ? uploadedBys.value.join(',') : undefined,
  uploadedBy: undefined,
  dateRange: dateRange.value !== 'all' ? dateRange.value : undefined,
  dateFrom: dateRange.value === 'custom' ? customDateFrom.value || undefined : undefined,
  dateTo: dateRange.value === 'custom' ? customDateTo.value || undefined : undefined,
  sort: sort.value !== 'newest' ? sort.value : undefined
}))
const replaceSearchQueryWithoutNavigation = () => {
  if (!import.meta.client) return
  const url = new URL(window.location.href)
  if (search.value) url.searchParams.set('search', search.value)
  else url.searchParams.delete('search')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}
const dateFrom = computed(() => {
  if (dateRange.value === 'custom') return customDateFrom.value ? new Date(`${customDateFrom.value}T00:00:00`).toISOString() : ''
  const date = new Date()
  if (dateRange.value === 'today') date.setHours(0, 0, 0, 0)
  else if (dateRange.value === 'week') { date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); date.setHours(0, 0, 0, 0) }
  else if (dateRange.value === 'two-weeks') { date.setDate(date.getDate() - 13); date.setHours(0, 0, 0, 0) }
  else if (dateRange.value === 'month') { date.setDate(1); date.setHours(0, 0, 0, 0) }
  else return ''
  return date.toISOString()
})
const dateTo = computed(() => dateRange.value === 'custom' && customDateTo.value ? new Date(`${customDateTo.value}T23:59:59.999`).toISOString() : '')
const query = computed(() => ({ search: search.value, ...(status.value ? { status: status.value } : {}), ...(projectIds.value.length ? { projectIds: projectIds.value.join(',') } : {}), ...(tagIds.value.length ? { tagIds: tagIds.value.join(',') } : {}), ...(uploadedBys.value.length ? { uploadedBys: uploadedBys.value.join(',') } : {}), ...(dateFrom.value ? { dateFrom: dateFrom.value } : {}), ...(dateTo.value ? { dateTo: dateTo.value } : {}), sort: sort.value, page: page.value }))
const { data, status: loadStatus, error, refresh } = await useLazyFetch<AssetList>('/api/assets', {
  query,
  watch: [query],
  cache: false,
  server: false,
  immediate: !selectedBoardId.value
})
const { data: projectData, refresh: refreshProjects } = await useLazyFetch<{ data: { projects: Project[] } }>('/api/projects', { cache: false, server: false })
const { data: tagData, refresh: refreshTags } = await useLazyFetch<{ data: { tags: Tag[] } }>('/api/tags', { cache: false, server: false })
const { data: boardData, status: boardStatus, refresh: refreshBoards } = await useLazyFetch<BoardList>('/api/shares', { cache: false, server: false })
const portfolioCollectionsCache = useState<BoardList | null>('portfolio-collections-cache', () => null)
watch(boardData, (value) => {
  if (value) portfolioCollectionsCache.value = value
}, { immediate: true })
const boardCreator = ref<{ openCreate: () => Promise<void>; openCreateFromCurrentView: () => Promise<void>; openCreateStatic: () => Promise<void> }>()
const boardPickerAsset = ref<AssetCard | null>(null)
const boardPickerVisible = ref(false)
const pendingBoardPickerAsset = ref<AssetCard | null>(null)
const openBoardCreatorAfterPickerClose = ref(false)
const revealAssetBoardPicker = async (asset: AssetCard) => {
  boardPickerAsset.value = asset
  boardPickerVisible.value = false
  await nextTick()
  boardPickerVisible.value = true
}
const handleBoardCreated = async (boardId: string) => {
  await refreshBoards()
  if (pendingBoardPickerAsset.value) return
  await selectBoard(boardId)
}
const projects = computed(() => projectData.value?.data.projects ?? [])
const tags = computed(() => tagData.value?.data.tags ?? [])
const submitters = ref<Submitter[]>([])
const submittersLoaded = ref(false)
let submittersRequest: Promise<void> | null = null
const ensureSubmitters = () => {
  if (submittersLoaded.value || submittersRequest) return submittersRequest
  submittersRequest = $fetch<AssetList>('/api/assets', { query: { page: 1, pageSize: 1 } })
    .then((response) => {
      submitters.value = response.data.submitters ?? []
      submittersLoaded.value = true
    })
    .catch(() => {})
    .finally(() => { submittersRequest = null })
  return submittersRequest
}
const collections = computed(() => boardData.value?.data.collections ?? [])
const boards = computed(() => collections.value.filter(board => board.purpose !== 'portfolio'))
const selectedCollection = computed(() => collections.value.find(board => board.id === selectedBoardId.value))
const selectedBoard = computed(() => boards.value.find(board => board.id === selectedBoardId.value))
watch(selectedBoard, board => {
  if (board) void ensureSubmitters()
}, { immediate: true })
const selectedDynamicBoard = computed(() => selectedBoard.value?.mode === 'dynamic' ? selectedBoard.value : null)
const selectedStaticBoard = computed(() => selectedBoard.value?.mode === 'static' ? selectedBoard.value : null)
const selectedBoardHasAssets = computed(() => Boolean(
  !selectedBoard.value || selectedBoard.value.itemCount > 0 || selectedBoard.value.assetIds.length > 0
))
const canArrangeSelectedBoard = computed(() => Boolean(selectedStaticBoard.value && ['owner', 'editor', 'admin'].includes(selectedStaticBoard.value.role)))
const canRenameSelectedBoard = computed(() => Boolean(
  selectedBoard.value
  && ['owner', 'editor', 'admin'].includes(selectedBoard.value.role)
  && (!selectedBoard.value.source_project_id || canManageProjects.value)
))
const selectedBoardPublicUrl = computed(() => selectedBoard.value ? `/s/${selectedBoard.value.slug}` : '')
const canManageSelectedBoardMembers = computed(() => Boolean(selectedBoard.value && ['owner', 'admin'].includes(selectedBoard.value.role)))
const boardRenameBusy = ref(false)
const boardRenameFeedback = reactive({ text: '', error: false })
const boardSettingsBusy = ref(false)
const boardSettingsFeedback = reactive({ text: '', error: false })
const deleteBoardDialogOpen = ref(false)
const removeArrangeDialogOpen = ref(false)
const dismissBoardSettingsFeedback = () => {
  boardSettingsFeedback.text = ''
  boardSettingsFeedback.error = false
}
const boardMembers = ref<BoardMember[]>([])
const boardWorkspaceMembers = ref<BoardWorkspaceMember[]>([])
const boardMembersLoadedFor = ref('')
const boardTitleDraft = ref('')
const boardTitleWords = computed(() => boardTitleDraft.value.trim().split(/\s+/).filter(Boolean))
const boardTitleInput = ref<HTMLTextAreaElement | null>(null)
const resizeSelectedBoardTitle = async () => {
  await nextTick()
  const input = boardTitleInput.value
  if (!input) return
  input.style.height = 'auto'
  input.style.height = `${input.scrollHeight}px`
}
const renameSelectedBoard = async (event: Event) => {
  const board = selectedBoard.value
  const input = event.target as HTMLInputElement
  if (!board || !canRenameSelectedBoard.value || boardRenameBusy.value) return
  const nextTitle = input.value.trim()
  if (!nextTitle) { boardTitleDraft.value = board.title; return }
  if (nextTitle === board.title) { boardTitleDraft.value = board.title; return }
  const previousTitle = board.title
  board.title = nextTitle
  boardRenameBusy.value = true
  boardRenameFeedback.text = ''
  boardRenameFeedback.error = false
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: 'rename', title: nextTitle } })
    if (selectedBoardId.value === board.id) boardRenameFeedback.text = 'Board name saved.'
  } catch {
    board.title = previousTitle
    boardTitleDraft.value = previousTitle
    if (selectedBoardId.value === board.id) {
      boardRenameFeedback.text = 'Unable to rename this board.'
      boardRenameFeedback.error = true
    }
  } finally {
    boardRenameBusy.value = false
  }
}
const handleBoardTitleKeydown = (event: KeyboardEvent) => {
  const input = event.currentTarget as HTMLInputElement
  if (event.key === 'Enter') { event.preventDefault(); input.blur() }
  if (event.key === 'Escape') { event.preventDefault(); boardTitleDraft.value = selectedBoard.value?.title ?? ''; input.blur() }
}
const setSelectedBoardPublication = async (enabled: boolean) => {
  const board = selectedBoard.value
  if (!board || !canRenameSelectedBoard.value || boardSettingsBusy.value || board.publication_enabled === enabled) return
  boardSettingsBusy.value = true
  boardSettingsFeedback.text = ''
  boardSettingsFeedback.error = false
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: enabled ? 'publish' : 'revoke' } })
    board.publication_enabled = enabled
    boardSettingsFeedback.text = enabled ? 'Board published.' : 'Board is now private.'
  } catch {
    boardSettingsFeedback.text = 'Unable to update public access.'
    boardSettingsFeedback.error = true
  } finally {
    boardSettingsBusy.value = false
  }
}
const copySelectedBoardLink = async () => {
  if (!selectedBoard.value) return
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${selectedBoardPublicUrl.value}`)
    boardSettingsFeedback.text = 'Public link copied.'
    boardSettingsFeedback.error = false
  } catch {
    boardSettingsFeedback.text = 'Unable to copy the public link.'
    boardSettingsFeedback.error = true
  }
}
const loadSelectedBoardMembers = async () => {
  boardMembersLoadedFor.value = ''
  const board = selectedBoard.value
  if (!board) return
  boardMembers.value = []
  boardWorkspaceMembers.value = []
  try {
    const response = await $fetch<{ data: { members: BoardMember[]; workspaceMembers: BoardWorkspaceMember[] } }>(`/api/shares/${board.id}/members`)
    if (selectedBoardId.value === board.id) {
      boardMembers.value = response.data.members
      boardWorkspaceMembers.value = response.data.workspaceMembers
      boardMembersLoadedFor.value = board.id
    }
  } catch {
    boardSettingsFeedback.text = 'Unable to load board members.'
    boardSettingsFeedback.error = true
  }
}
const setSelectedBoardLayout = async (layout: BoardLayout) => {
  const board = selectedBoard.value
  if (!board || !canRenameSelectedBoard.value || boardSettingsBusy.value || board.layout === layout) return
  const previous = board.layout
  board.layout = layout
  boardSettingsBusy.value = true
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: 'layout', layout } })
    boardSettingsFeedback.text = 'Public layout saved.'
    boardSettingsFeedback.error = false
  } catch {
    board.layout = previous
    boardSettingsFeedback.text = 'Unable to save the public layout.'
    boardSettingsFeedback.error = true
  } finally { boardSettingsBusy.value = false }
}
const setSelectedBoardAssetScope = async (assetScope: BoardAssetScope) => {
  const board = selectedBoard.value
  if (!board || !canRenameSelectedBoard.value || boardSettingsBusy.value || board.asset_scope === assetScope) return
  const previous = board.asset_scope
  const replaceAssetScope = (nextScope: BoardAssetScope) => {
    if (!boardData.value) return
    boardData.value = {
      ...boardData.value,
      data: {
        ...boardData.value.data,
        collections: boardData.value.data.collections.map(collection => collection.id === board.id
          ? { ...collection, asset_scope: nextScope }
          : collection)
      }
    }
  }
  replaceAssetScope(assetScope)
  boardSettingsBusy.value = true
  boardSettingsFeedback.text = ''
  boardSettingsFeedback.error = false
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: 'asset-scope', assetScope } })
    boardAssetCache.delete(board.id)
    boardVisualReady.delete(board.id)
    await Promise.all([refreshBoards(), refreshSelectedBoard()])
    boardSettingsFeedback.text = assetScope === 'all' ? 'Board now shows liked and draft assets.' : 'Board now shows liked assets only.'
  } catch {
    replaceAssetScope(previous)
    boardSettingsFeedback.text = 'Unable to update the assets shown.'
    boardSettingsFeedback.error = true
  } finally { boardSettingsBusy.value = false }
}
const saveSelectedBoardMember = async (email: string, role: 'editor' | 'contributor' | 'viewer') => {
  const board = selectedBoard.value
  if (!board || !canManageSelectedBoardMembers.value || boardSettingsBusy.value) return
  boardSettingsBusy.value = true
  try {
    await $fetch(`/api/shares/${board.id}/members`, { method: 'POST', body: { email, role } })
    await loadSelectedBoardMembers()
    boardSettingsFeedback.text = board.purpose === 'review' ? 'Review member added.' : 'Board role assigned.'
    boardSettingsFeedback.error = false
  } catch {
    boardSettingsFeedback.text = board.purpose === 'review' ? 'Unable to add this review member.' : 'Unable to assign this board role.'
    boardSettingsFeedback.error = true
  } finally { boardSettingsBusy.value = false }
}
const removeSelectedBoardMember = async (userId: string) => {
  const board = selectedBoard.value
  if (!board || !canManageSelectedBoardMembers.value || boardSettingsBusy.value) return
  boardSettingsBusy.value = true
  try {
    await $fetch(`/api/shares/${board.id}/members/${userId}`, { method: 'DELETE' })
    await loadSelectedBoardMembers()
    boardSettingsFeedback.text = board.purpose === 'review' ? 'Review member removed.' : 'Board role removed.'
    boardSettingsFeedback.error = false
  } catch {
    boardSettingsFeedback.text = 'Unable to remove this board member.'
    boardSettingsFeedback.error = true
  } finally { boardSettingsBusy.value = false }
}
const deleteSelectedBoard = async () => {
  const board = selectedBoard.value
  if (!board || board.source_project_id || !canManageSelectedBoardMembers.value || boardSettingsBusy.value) return
  boardSettingsBusy.value = true
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'DELETE' })
    deleteBoardDialogOpen.value = false
    boardSettingsExpanded.value = false
    await replaceLibraryQuery({ board: undefined, asset: undefined })
    await refreshBoards()
  } catch {
    boardSettingsFeedback.text = 'Unable to delete this board.'
    boardSettingsFeedback.error = true
  } finally { boardSettingsBusy.value = false }
}
const dynamicBoardFilters = reactive({ search: '', projectIds: [] as string[], tagIds: [] as string[], uploadedBys: [] as string[], dateFrom: '', dateTo: '' })
const hydrateDynamicBoardFilters = (board: BoardSummary | null | undefined) => {
  const filters = board?.mode === 'dynamic' ? board.filters : null
  dynamicBoardFilters.search = filters?.search ?? ''
  dynamicBoardFilters.projectIds = [...(filters?.projectIds?.length ? filters.projectIds : filters?.projectId ? [filters.projectId] : [])]
  dynamicBoardFilters.tagIds = [...(filters?.tagIds?.length ? filters.tagIds : filters?.tagId ? [filters.tagId] : [])]
  dynamicBoardFilters.uploadedBys = [...(filters?.uploadedBys?.length ? filters.uploadedBys : filters?.uploadedBy ? [filters.uploadedBy] : [])]
  dynamicBoardFilters.dateFrom = filters?.dateFrom?.slice(0, 10) ?? ''
  dynamicBoardFilters.dateTo = filters?.dateTo?.slice(0, 10) ?? ''
}
const defaultBoardView: BoardViewSettings = { showText: false, radius: 'large', gap: 'default', columns: 'auto' }
const libraryViewStorageKey = 'content-library:view-settings'
const libraryView = ref<BoardViewSettings>({ ...defaultBoardView })
const viewToastMessage = ref('')
let viewToastTimer: ReturnType<typeof setTimeout> | undefined
const setLibraryView = (next: BoardViewSettings) => {
  if (Object.entries(next).every(([key, value]) => libraryView.value[key as keyof BoardViewSettings] === value)) return
  libraryView.value = { ...next }
  if (import.meta.client) localStorage.setItem(libraryViewStorageKey, JSON.stringify(next))
  viewToastMessage.value = 'View updated.'
  clearTimeout(viewToastTimer)
  viewToastTimer = setTimeout(() => { viewToastMessage.value = '' }, 2500)
}
const mediaResourceKey = (value: string | null | undefined) => {
  if (!value) return ''
  try {
    const url = new URL(value, 'http://local')
    return `${url.origin === 'http://local' ? '' : url.origin}${url.pathname}`
  } catch {
    return value.split(/[?#]/, 1)[0] ?? value
  }
}
const preserveMountedPreview = (previous: string | null | undefined, incoming: string | null | undefined) => (
  previous && incoming && mediaResourceKey(previous) === mediaResourceKey(incoming) ? previous : incoming
)
const boardAssetCache = shallowReactive(new Map<string, AssetCard[]>())
const boardVisualReady = shallowReactive(new Set<string>())
const { data: selectedBoardData, status: selectedBoardStatus, error: selectedBoardError, refresh: refreshSelectedBoard } = await useAsyncData('library-selected-board', async () => {
  const boardId = selectedBoardId.value
  if (!boardId) return { boardId: '', assets: [] as AssetCard[] }
  const board = boardData.value?.data.collections.find(collection => collection.id === boardId)
  if (board?.purpose === 'portfolio') return { boardId, assets: [] as AssetCard[] }
  const availableAssets = data.value?.data.assets ?? []
  const availableById = new Map(availableAssets.map(asset => [asset.id, asset]))
  const localAssets = (board?.assetIds ?? []).map(id => availableById.get(id)).filter((asset): asset is AssetCard => Boolean(asset))
  if (board?.mode !== 'dynamic' && localAssets.length === board?.assetIds.length) return { boardId, assets: localAssets }
  const response = await $fetch<BoardContent>(`/api/shares/${boardId}/content`)
  return { boardId, assets: response.data.assets }
}, { watch: [selectedBoardId], server: false, lazy: true })
watch(() => [selectedBoardData.value?.boardId, selectedBoardData.value?.assets] as const, ([boardId, boardAssets]) => {
  if (!boardId || !boardAssets) return
  const previousById = new Map((boardAssetCache.get(boardId) ?? []).map(asset => [asset.id, asset]))
  boardAssetCache.set(boardId, boardAssets.map((asset) => {
    const previous = previousById.get(asset.id)
    return previous ? {
      ...asset,
      previewUrl: preserveMountedPreview(previous.previewUrl, asset.previewUrl) ?? asset.previewUrl,
      preview2xUrl: preserveMountedPreview(previous.preview2xUrl, asset.preview2xUrl),
      originalUrl: preserveMountedPreview(previous.originalUrl, asset.originalUrl)
    } : asset
  }))
}, { immediate: true })
let forceAssetMediaReload = false
let assetMediaRefreshKey = ''
const refreshLibraryData = async () => {
  page.value = 1
  forceAssetMediaReload = true
  assetMediaRefreshKey = Date.now().toString(36)
  try {
    await nextTick()
    await Promise.all([refresh(), refreshProjects(), refreshTags(), refreshBoards()])
    if (selectedBoardId.value) await refreshSelectedBoard()
    await nextTick()
  } finally {
    forceAssetMediaReload = false
  }
}
usePullRefreshHandler(refreshLibraryData)
watch(selectedCollection, collection => {
  if (collection?.purpose === 'portfolio') void navigateTo({ path: '/portfolio', query: { portfolio: collection.id } }, { replace: true })
}, { immediate: true })
watch(selectedBoardId, boardId => {
  if (!boardId && !data.value && loadStatus.value !== 'pending') void refresh()
})
let hydratingDynamicBoard = false
watch(selectedBoard, async board => {
  hydratingDynamicBoard = true
  hydrateDynamicBoardFilters(board)
  await nextTick()
  hydratingDynamicBoard = false
}, { immediate: true })
const locallyKnownBoardAssets = computed(() => {
  const board = selectedBoard.value
  if (!board) return []
  const cachedAssets = boardAssetCache.get(board.id)
  if (board.mode === 'dynamic' && cachedAssets) return cachedAssets
  const availableById = new Map(assets.value.map(asset => [asset.id, asset]))
  const cachedById = new Map((cachedAssets ?? []).map(asset => [asset.id, asset]))
  const previewById = new Map(board.previewAssets.map(asset => [asset.id, asset]))
  return board.assetIds.map(id => availableById.get(id) ?? cachedById.get(id) ?? previewById.get(id)).filter((asset): asset is AssetCard => Boolean(asset))
})
const boardAssets = computed(() => {
  if (selectedBoardData.value?.boardId !== selectedBoardId.value) return locallyKnownBoardAssets.value
  const knownById = new Map(locallyKnownBoardAssets.value.map(asset => [asset.id, asset]))
  return selectedBoardData.value.assets.map(asset => {
    const known = knownById.get(asset.id)
    return known ? {
      ...asset,
      previewUrl: known.previewUrl,
      preview2xUrl: known.preview2xUrl ?? asset.preview2xUrl,
      originalUrl: known.originalUrl ?? asset.originalUrl
    } : asset
  })
})
const selectedBoardHasRenderableSnapshot = computed(() => {
  if (!selectedBoardId.value) return true
  if (boardAssetCache.has(selectedBoardId.value)) return boardVisualReady.has(selectedBoardId.value)
  const board = selectedBoard.value
  return Boolean(board && board.mode !== 'dynamic' && locallyKnownBoardAssets.value.length === board.assetIds.length)
})
const selectedBoardIsResolving = computed(() => Boolean(
  selectedBoardId.value
  && !selectedBoardHasRenderableSnapshot.value
  && !selectedBoardError.value
  && (selectedBoardStatus.value === 'pending' || selectedBoardData.value?.boardId !== selectedBoardId.value)
))
const selectedBoardSkeletonRatios = computed(() => {
  const source = locallyKnownBoardAssets.value.length
    ? locallyKnownBoardAssets.value
    : selectedBoard.value?.previewAssets ?? []
  return source.slice(0, 24).map(asset => `${asset.width} / ${asset.height}`)
})
const selectedBoardSkeletonCount = computed(() => Math.max(
  8,
  Math.min(selectedBoard.value?.assetIds.length ?? selectedBoardSkeletonRatios.value.length, 24)
))
const displayedAssets = computed(() => {
  const source = selectedBoardId.value ? boardAssets.value : assets.value
  const term = search.value.trim().toLocaleLowerCase()
  return !selectedBoardId.value && term
    ? source.filter(asset => `${asset.title} ${asset.description ?? ''}`.toLocaleLowerCase().includes(term))
    : source
})
let appContentReadyFrame = 0
let appContentReadySignaled = false
const initialContentSettled = computed(() => selectedBoardId.value
  ? !selectedBoardIsResolving.value && (selectedBoardStatus.value === 'success' || selectedBoardStatus.value === 'error')
  : loadStatus.value === 'success' || loadStatus.value === 'error')
const signalAppContentReady = async () => {
  if (!import.meta.client || appContentReadySignaled) return
  appContentReadySignaled = true
  await nextTick()
  appContentReadyFrame = requestAnimationFrame(() => {
    appContentReadyFrame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('app-content-ready'))
      appContentReadyFrame = 0
    })
  })
}
watch(initialContentSettled, (settled) => {
  if (settled) void signalAppContentReady()
}, { immediate: true })
// Preserve the chosen asset list while allowing replacements to reach the editor.
// The composer rebuilds media only when its resource identity changes.
const videoAssets = ref<AssetCard[]>([])
type BoardMotionPhase = 'idle' | 'dragging' | 'settling'
const boardMotionPhase = ref<BoardMotionPhase>('idle')
const boardMotionDirection = ref<'forward' | 'backward'>('forward')
const boardResults = ref<HTMLElement | null>(null)
const boardDragX = ref(0)
const boardSwipeGap = ref(0)
const BOARD_SETTLE_DURATION_MS = 50
const boardSettleDuration = ref(BOARD_SETTLE_DURATION_MS)
const boardGestureTargetId = ref<string | null>(null)
const boardGestureAssets = shallowRef<AssetCard[]>([])
const boardGestureUsesSkeleton = ref(false)
const boardGestureSkeletonRatios = ref<string[]>([])
const boardGestureSkeletonCount = ref(8)
const boardImageWarmups = new Map<string, Promise<void>>()
const warmBoardImage = (url: string) => {
  const existing = boardImageWarmups.get(url)
  if (existing) return existing
  const warmup = new Promise<void>((resolve) => {
    const image = new Image()
    let settled = false
    const settle = async () => {
      if (settled) return
      settled = true
      try { await image.decode() } catch { /* A load error must not block a board switch. */ }
      resolve()
    }
    image.addEventListener('load', () => { void settle() }, { once: true })
    image.addEventListener('error', () => { void settle() }, { once: true })
    image.decoding = 'async'
    image.loading = 'eager'
    image.src = url
    if (image.complete) void settle()
  })
  boardImageWarmups.set(url, warmup)
  return warmup
}
const warmBoardImages = (boardAssets: AssetCard[]) => {
  if (!import.meta.client) return Promise.resolve()
  const urls = boardAssets.slice(0, 24)
    .filter(asset => asset.previewUrl && !asset.mime_type?.startsWith('video/'))
    .map(asset => asset.previewUrl)
  return Promise.all(urls.map(warmBoardImage)).then(() => undefined)
}
watch(() => [selectedBoardData.value?.boardId, selectedBoardData.value?.assets] as const, ([boardId]) => {
  if (!boardId || boardVisualReady.has(boardId)) return
  const cachedAssets = boardAssetCache.get(boardId)
  if (!cachedAssets) return
  void warmBoardImages(cachedAssets).then(() => { boardVisualReady.add(boardId) })
}, { immediate: true })
let boardRouteRevision = 0
let boardRouteSync = Promise.resolve()
const syncBoardRoute = (boardId: string) => {
  const revision = ++boardRouteRevision
  boardRouteSync = boardRouteSync.catch(() => undefined).then(async () => {
    if (revision !== boardRouteRevision) return
    await replaceLibraryQuery({ board: boardId || undefined, asset: undefined })
    if (revision === boardRouteRevision && routedBoardId.value === boardId) localBoardId.value = null
  })
}
const resetMobileBoardScroll = () => {
  if (!window.matchMedia('(max-width: 520px)').matches) return
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
}
const boardSequence = computed(() => ['', ...boards.value.map(board => board.id)])
const selectBoard = async (boardId: string) => {
  if (boardId === selectedBoardId.value) return
  localBoardId.value = boardId
  void warmBoardImages(displayedAssets.value)
  syncBoardRoute(boardId)
  viewExpanded.value = false
  videoExpanded.value = false
  boardSettingsExpanded.value = false
  arrangeExpanded.value = false
  filtersExpanded.value = false
  compactFiltersVisible.value = true
  searchExpanded.value = false

  await nextTick()
  document.querySelector<HTMLElement>('.board-tabs button[aria-pressed="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  resetMobileBoardScroll()
}

let arrangeSaveTimer: ReturnType<typeof setTimeout> | undefined
let pendingArrangeSave: { boardId: string; assetIds: string[] } | undefined
let arrangeSaveQueue = Promise.resolve()
const flushArrangeSave = () => {
  clearTimeout(arrangeSaveTimer)
  arrangeSaveTimer = undefined
  const pending = pendingArrangeSave
  pendingArrangeSave = undefined
  if (!pending) return
  arrangeSaveQueue = arrangeSaveQueue.then(async () => {
    await $fetch(`/api/shares/${pending.boardId}/order`, { method: 'PATCH', body: { assetIds: pending.assetIds } })
  }).catch(async () => {
    if (selectedStaticBoard.value?.id === pending.boardId) await Promise.all([refreshSelectedBoard(), refreshBoards()])
  })
}
const reorderSelectedBoardAssets = (fromIndex: number, toIndex: number) => {
  const board = selectedStaticBoard.value
  if (!board || !canArrangeSelectedBoard.value || fromIndex === toIndex) return
  const nextAssets = [...boardAssets.value]
  const [moved] = nextAssets.splice(fromIndex, 1)
  if (!moved || toIndex < 0 || toIndex > nextAssets.length) return
  nextAssets.splice(toIndex, 0, moved)
  const nextIds = nextAssets.map(asset => asset.id)
  board.assetIds = nextIds
  if (selectedBoardData.value?.boardId === board.id) selectedBoardData.value.assets = nextAssets

  clearTimeout(arrangeSaveTimer)
  pendingArrangeSave = { boardId: board.id, assetIds: nextIds }
  arrangeSaveTimer = setTimeout(flushArrangeSave, 180)
}
const toggleArrangeSelection = (asset: AssetCard) => {
  arrangeSelectedIds.value = arrangeSelectedIds.value.includes(asset.id)
    ? arrangeSelectedIds.value.filter(id => id !== asset.id)
    : [...arrangeSelectedIds.value, asset.id]
}
const removeArrangeSelection = async () => {
  const board = selectedStaticBoard.value
  const selectedIds = arrangeSelectedIds.value.filter(id => board?.assetIds.includes(id))
  if (!board || !selectedIds.length || arrangeRemoving.value) return
  arrangeRemoving.value = true
  clearTimeout(arrangeSaveTimer)
  arrangeSaveTimer = undefined
  pendingArrangeSave = undefined
  try {
    await arrangeSaveQueue
    await Promise.all(selectedIds.map(assetId => $fetch(`/api/shares/${board.id}/assets/${assetId}`, { method: 'DELETE' })))
    const selectedSet = new Set(selectedIds)
    const nextAssets = boardAssets.value.filter(asset => !selectedSet.has(asset.id))
    board.assetIds = board.assetIds.filter(id => !selectedSet.has(id))
    if (selectedBoardData.value?.boardId === board.id) selectedBoardData.value.assets = nextAssets
    removeArrangeDialogOpen.value = false
    arrangeSelectedIds.value = []
    if (nextAssets.length) await $fetch(`/api/shares/${board.id}/order`, { method: 'PATCH', body: { assetIds: nextAssets.map(asset => asset.id) } })
    await refreshBoards()
  } catch {
    await Promise.all([refreshSelectedBoard(), refreshBoards()])
  } finally {
    arrangeRemoving.value = false
  }
}
let boardSwipeStartX = 0
let boardSwipeStartY = 0
let boardSwipeStartTime = 0
let boardSwipeLastX = 0
let boardSwipeLastTime = 0
let boardSwipeVelocityX = 0
let boardSwipeAxis: 'x' | 'y' | '' = ''
let boardSwipePointerId: number | undefined
let suppressBoardSwipeClick = false
let suppressBoardSwipeClickTimer: ReturnType<typeof setTimeout> | undefined
const boardGestureIsActive = computed(() => boardMotionPhase.value === 'dragging' || boardMotionPhase.value === 'settling')
const boardSnapshot = (boardId: string) => {
  if (!boardId) return { assets: [...assets.value], skeleton: false, ratios: [] as string[], count: 8 }
  const board = boards.value.find(item => item.id === boardId)
  const cached = boardAssetCache.get(boardId)
  if (cached) return { assets: [...cached], skeleton: false, ratios: [] as string[], count: 8 }
  if (!board) return { assets: [] as AssetCard[], skeleton: true, ratios: [] as string[], count: 8 }
  const availableById = new Map(assets.value.map(asset => [asset.id, asset]))
  const previewById = new Map(board.previewAssets.map(asset => [asset.id, asset]))
  const known = board.assetIds.map(id => availableById.get(id) ?? previewById.get(id)).filter((asset): asset is AssetCard => Boolean(asset))
  const complete = board.mode !== 'dynamic' && known.length === board.assetIds.length
  const ratioSource = known.length ? known : board.previewAssets
  return {
    assets: complete ? known : [],
    skeleton: !complete,
    ratios: ratioSource.slice(0, 24).map(asset => `${asset.width} / ${asset.height}`),
    count: Math.max(8, Math.min(board.assetIds.length || ratioSource.length, 24))
  }
}
const resetBoardGesture = () => {
  boardSwipeAxis = ''
  boardSwipeVelocityX = 0
  boardSwipePointerId = undefined
  boardDragX.value = 0
  boardGestureTargetId.value = null
  boardGestureAssets.value = []
  boardGestureUsesSkeleton.value = false
  boardGestureSkeletonRatios.value = []
  boardGestureSkeletonCount.value = 8
  boardMotionPhase.value = 'idle'
}
const beginBoardGesture = (targetId: string, direction: 'forward' | 'backward') => {
  const snapshot = boardSnapshot(targetId)
  boardMotionDirection.value = direction
  boardGestureTargetId.value = targetId
  boardGestureAssets.value = snapshot.assets
  boardGestureUsesSkeleton.value = snapshot.skeleton
  boardGestureSkeletonRatios.value = snapshot.ratios
  boardGestureSkeletonCount.value = snapshot.count
  boardMotionPhase.value = 'dragging'
}
const startBoardSwipe = (event: PointerEvent) => {
  if (!event.isPrimary || event.pointerType === 'mouse' || boardMotionPhase.value !== 'idle' || arrangeExpanded.value) return
  if ((event.target as HTMLElement | null)?.closest('button,input,textarea,select,[contenteditable="true"]')) return
  clearTimeout(suppressBoardSwipeClickTimer)
  suppressBoardSwipeClick = false
  boardSwipePointerId = event.pointerId
  boardSwipeStartX = event.clientX
  boardSwipeStartY = event.clientY
  boardSwipeLastX = event.clientX
  boardSwipeStartTime = event.timeStamp
  boardSwipeLastTime = event.timeStamp
  boardSwipeVelocityX = 0
  boardSwipeAxis = ''
  const page = boardResults.value?.closest('main')
  boardSwipeGap.value = page ? Number.parseFloat(getComputedStyle(page).paddingLeft) || 0 : 0
}
const moveBoardSwipe = (event: PointerEvent) => {
  if (event.pointerId !== boardSwipePointerId || boardMotionPhase.value === 'settling' || arrangeExpanded.value) return
  const deltaX = event.clientX - boardSwipeStartX
  const deltaY = event.clientY - boardSwipeStartY
  if (!boardSwipeAxis && Math.hypot(deltaX, deltaY) > 8) {
    boardSwipeAxis = Math.abs(deltaX) > Math.abs(deltaY) * 1.15 ? 'x' : 'y'
    if (boardSwipeAxis === 'x') {
      try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId) } catch { /* Safari may already own the gesture. */ }
    }
  }
  if (boardSwipeAxis !== 'x') return
  event.preventDefault()
  suppressBoardSwipeClick = true
  if (!boardGestureIsActive.value) {
    const currentIndex = Math.max(0, boardSequence.value.indexOf(selectedBoardId.value))
    const direction = deltaX < 0 ? 'forward' : 'backward'
    const targetId = boardSequence.value[currentIndex + (direction === 'forward' ? 1 : -1)]
    if (targetId === undefined) return
    beginBoardGesture(targetId, direction)
  }
  const width = boardResults.value?.clientWidth ?? window.innerWidth
  const travel = width + boardSwipeGap.value
  boardDragX.value = boardMotionDirection.value === 'forward'
    ? Math.max(-travel, Math.min(0, deltaX))
    : Math.min(travel, Math.max(0, deltaX))
  const elapsed = Math.max(1, event.timeStamp - boardSwipeLastTime)
  boardSwipeVelocityX = (event.clientX - boardSwipeLastX) / elapsed
  boardSwipeLastX = event.clientX
  boardSwipeLastTime = event.timeStamp
}
const waitForBoardGestureSettle = () => {
  const incoming = boardResults.value?.querySelector<HTMLElement>('.board-results-incoming')
  if (!incoming || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve()
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timeout)
      incoming.removeEventListener('transitionend', handleTransitionEnd)
      incoming.removeEventListener('transitioncancel', finish)
      resolve()
    }
    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target === incoming && event.propertyName === 'transform') finish()
    }
    incoming.addEventListener('transitionend', handleTransitionEnd)
    incoming.addEventListener('transitioncancel', finish, { once: true })
    const timeout = setTimeout(finish, boardSettleDuration.value + 100)
  })
}
const waitForCurrentBoardPaint = async () => {
  await nextTick()
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  const current = boardResults.value?.querySelector<HTMLElement>('.board-results-outgoing')
  if (!current) return
  const mediaReady = [...current.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img,video')].slice(0, 16).map((media) => {
    if (media instanceof HTMLImageElement) {
      if (media.complete && media.naturalWidth > 0) return media.decode?.().catch(() => undefined) ?? Promise.resolve()
      return new Promise<void>(resolve => {
        media.addEventListener('load', () => resolve(), { once: true })
        media.addEventListener('error', () => resolve(), { once: true })
      })
    }
    if (media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve()
    return new Promise<void>(resolve => {
      media.addEventListener('loadeddata', () => resolve(), { once: true })
      media.addEventListener('error', () => resolve(), { once: true })
    })
  })
  await Promise.race([
    Promise.allSettled(mediaReady),
    new Promise<void>(resolve => setTimeout(resolve, 180))
  ])
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}
const finishBoardSwipe = async (event: PointerEvent, cancelled = false) => {
  if (event.pointerId !== boardSwipePointerId) return
  try {
    const region = event.currentTarget as HTMLElement
    if (region.hasPointerCapture(event.pointerId)) region.releasePointerCapture(event.pointerId)
  } catch { /* Pointer cancellation can release capture before this handler. */ }
  boardSwipePointerId = undefined
  if (suppressBoardSwipeClick) {
    clearTimeout(suppressBoardSwipeClickTimer)
    suppressBoardSwipeClickTimer = setTimeout(() => { suppressBoardSwipeClick = false }, 500)
  }
  if (boardMotionPhase.value !== 'dragging' || boardGestureTargetId.value === null) return
  const width = boardResults.value?.clientWidth ?? window.innerWidth
  const travel = width + boardSwipeGap.value
  const totalElapsed = Math.max(1, event.timeStamp - boardSwipeStartTime)
  const endX = cancelled ? boardSwipeLastX : event.clientX
  const totalVelocity = (endX - boardSwipeStartX) / totalElapsed
  const velocity = Math.abs(boardSwipeVelocityX) > Math.abs(totalVelocity) ? boardSwipeVelocityX : totalVelocity
  const directionVelocity = boardMotionDirection.value === 'forward' ? -velocity : velocity
  const committed = !cancelled && (Math.abs(boardDragX.value) >= width * .2 || directionVelocity > .45)
  const targetId = boardGestureTargetId.value
  const destinationX = committed ? (boardMotionDirection.value === 'forward' ? -travel : travel) : 0
  boardSettleDuration.value = BOARD_SETTLE_DURATION_MS
  const motionFinished = waitForBoardGestureSettle()
  boardMotionPhase.value = 'settling'
  boardDragX.value = destinationX
  await motionFinished
  if (!committed) return resetBoardGesture()
  localBoardId.value = targetId
  syncBoardRoute(targetId)
  viewExpanded.value = false
  videoExpanded.value = false
  boardSettingsExpanded.value = false
  arrangeExpanded.value = false
  filtersExpanded.value = false
  compactFiltersVisible.value = true
  searchExpanded.value = false
  await waitForCurrentBoardPaint()
  resetBoardGesture()
  document.querySelector<HTMLElement>('.board-tabs button[aria-pressed="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  resetMobileBoardScroll()
}
const suppressClickAfterBoardSwipe = (event: MouseEvent) => {
  if (!suppressBoardSwipeClick) return
  event.preventDefault()
  event.stopPropagation()
  suppressBoardSwipeClick = false
  clearTimeout(suppressBoardSwipeClickTimer)
}
const selectedProjectNames = computed(() => projects.value.filter(project => projectIds.value.includes(project.id)).map(project => project.name))
const selectedTagNames = computed(() => tags.value.filter(tag => tagIds.value.includes(tag.id)).map(tag => tag.name))
const dateRangeLabel = computed(() => dateRange.value === 'today' ? 'Today' : dateRange.value === 'week' ? 'This week' : dateRange.value === 'two-weeks' ? 'Last two weeks' : dateRange.value === 'month' ? 'This month' : dateRange.value === 'custom' ? 'Custom dates' : '')
const currentBoardFilters = computed(() => ({
  search: search.value.trim(),
  projectIds: projectIds.value,
  projectNames: selectedProjectNames.value,
  tagIds: tagIds.value,
  tagNames: selectedTagNames.value,
  uploadedBy: uploadedBys.value.length === 1 ? uploadedBys.value[0] ?? null : null,
  dateFrom: dateFrom.value,
  dateTo: dateTo.value || (dateRange.value !== 'all' ? new Date().toISOString() : ''),
  dateLabel: dateRangeLabel.value,
  status: status.value
}))
const hasFilters = computed(() => Boolean(search.value || status.value || projectIds.value.length || tagIds.value.length || uploadedBys.value.length || dateRange.value !== 'all'))
const activeFilterCount = computed(() => [status.value, projectIds.value.length, tagIds.value.length, uploadedBys.value.length, dateRange.value !== 'all'].filter(Boolean).length)
const filterSelectionKey = computed(() => [status.value, projectIds.value.join(','), tagIds.value.join(','), uploadedBys.value.join(','), dateRange.value, customDateFrom.value, customDateTo.value].join('|'))
const filterToastMessage = ref('')
const filterToastError = ref(false)
let filterToastTimer: ReturnType<typeof setTimeout> | undefined
let filterConfirmationPending = false
watch(filterSelectionKey, () => {
  filterConfirmationPending = true
  filterToastMessage.value = ''
  filterToastError.value = false
  clearTimeout(filterToastTimer)
})
const clearFilters = () => {
  search.value = ''
  status.value = ''
  projectIds.value = []
  tagIds.value = []
  uploadedBys.value = []
  dateRange.value = 'all'
  customDateFrom.value = ''
  customDateTo.value = ''
}
const openFilters = () => {
  compactFiltersVisible.value = false; searchExpanded.value = false; viewExpanded.value = false; videoExpanded.value = false; boardSettingsExpanded.value = false; filtersExpanded.value = true
}
const closeFilters = () => {
  filtersExpanded.value = false
}
const openView = () => {
  if (!selectedBoardHasAssets.value) return
  compactFiltersVisible.value = false; searchExpanded.value = false; filtersExpanded.value = false; videoExpanded.value = false; boardSettingsExpanded.value = false; viewExpanded.value = true
}
const closeView = () => {
  viewExpanded.value = false
}
const openVideo = () => {
  if (!selectedBoardHasAssets.value) return
  const update = () => { videoAssets.value = [...displayedAssets.value]; compactFiltersVisible.value = false; searchExpanded.value = false; filtersExpanded.value = false; viewExpanded.value = false; boardSettingsExpanded.value = false; videoExpanded.value = true }
  update()
}
const closeVideo = () => {
  videoExpanded.value = false
}
const showBoardSettings = (editFilters: boolean) => {
  boardSettingsFeedback.text = ''
  boardSettingsFeedback.error = false
  boardSettingsEditFilters.value = editFilters
  compactFiltersVisible.value = false; searchExpanded.value = false; filtersExpanded.value = false; viewExpanded.value = false; videoExpanded.value = false; boardSettingsExpanded.value = true
  void loadSelectedBoardMembers()
}
const openBoardSettings = () => showBoardSettings(false)
const openBoardFilters = () => showBoardSettings(true)
const closeBoardSettings = () => {
  boardSettingsExpanded.value = false
  boardSettingsEditFilters.value = false
  if (route.query.panel === 'settings') void replaceLibraryQuery({ panel: undefined })
}
const openBoardPopulate = () => {
  if (!selectedStaticBoard.value || !canRenameSelectedBoard.value) return
  boardPopulateError.value = ''
  compactFiltersVisible.value = false
  searchExpanded.value = false
  filtersExpanded.value = false
  viewExpanded.value = false
  videoExpanded.value = false
  boardSettingsExpanded.value = false
  boardPopulateExpanded.value = true
}
const closeBoardPopulate = () => {
  if (boardPopulateBusy.value) return
  boardPopulateExpanded.value = false
  finishExpandedPanelClose()
}
const applyBoardPopulateFilters = async (behavior: 'add' | 'automatic', filters: BoardPopulateFilters, assetScope: BoardAssetScope) => {
  const board = selectedStaticBoard.value
  if (!board || boardPopulateBusy.value) return
  boardPopulateBusy.value = true
  boardPopulateError.value = ''
  try {
    await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: 'apply-filters', behavior, filters, assetScope } })
    boardPopulateExpanded.value = false
    await refreshBoards()
    await refreshSelectedBoard()
  } catch {
    boardPopulateError.value = behavior === 'automatic'
      ? 'Unable to keep this board updated.'
      : 'Unable to add the matching assets.'
  } finally {
    boardPopulateBusy.value = false
    if (!boardPopulateExpanded.value) finishExpandedPanelClose()
  }
}
const boardCreatorExpanded = ref(false)
const headerActionsOpen = ref(false)
const accountMenu = ref<{ openMenu: () => void }>()
const openBoardCreator = (fromCurrentView = false, staticOnly = false) => {
  compactFiltersVisible.value = false
  searchExpanded.value = false
  filtersExpanded.value = false
  viewExpanded.value = false
  videoExpanded.value = false
  boardSettingsExpanded.value = false
  boardPopulateExpanded.value = false
  boardCreatorExpanded.value = true
  if (staticOnly) void boardCreator.value?.openCreateStatic()
  else if (fromCurrentView) void boardCreator.value?.openCreateFromCurrentView()
  else void boardCreator.value?.openCreate()
}
const openAccountMenu = async () => {
  headerActionsOpen.value = false
  await nextTick()
  accountMenu.value?.openMenu()
}
watch([selectedBoard, () => route.query.panel], ([board, panel]) => {
  if (board && panel === 'settings' && !boardSettingsExpanded.value) openBoardSettings()
}, { immediate: true })
const finishExpandedPanelClose = () => {
  if (!filtersExpanded.value && !viewExpanded.value && !videoExpanded.value && !boardSettingsExpanded.value && !boardPopulateExpanded.value && !boardCreatorExpanded.value) compactFiltersVisible.value = true
}
const setBoardCreatorExpanded = (expanded: boolean) => {
  boardCreatorExpanded.value = expanded
  if (!expanded) {
    if (pendingBoardPickerAsset.value) {
      const asset = pendingBoardPickerAsset.value
      pendingBoardPickerAsset.value = null
      void revealAssetBoardPicker(asset)
    }
    finishExpandedPanelClose()
  }
}
const searchInput = ref<HTMLInputElement | null>(null)
const toggleSearch = async () => {
  searchExpanded.value = !searchExpanded.value
  if (searchExpanded.value) {
    await nextTick()
    searchInput.value?.focus({ preventScroll: true })
  }
}
const isoBoardDate = (value: string, end = false) => value ? new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}`).toISOString() : null
let dynamicBoardSaveTimer: ReturnType<typeof setTimeout> | undefined
watch(() => [dynamicBoardFilters.search, dynamicBoardFilters.projectIds.join(','), dynamicBoardFilters.tagIds.join(','), dynamicBoardFilters.uploadedBys.join(','), dynamicBoardFilters.dateFrom, dynamicBoardFilters.dateTo], () => {
  if (!selectedDynamicBoard.value || selectedDynamicBoard.value.source_project_id || hydratingDynamicBoard) return
  clearTimeout(dynamicBoardSaveTimer)
  dynamicBoardSaveTimer = setTimeout(async () => {
    const board = selectedDynamicBoard.value
    if (!board || board.source_project_id) return
    const filters = {
      search: dynamicBoardFilters.search, projectId: null, tagId: null,
      projectIds: dynamicBoardFilters.projectIds, tagIds: dynamicBoardFilters.tagIds,
      uploadedBy: null,
      uploadedBys: dynamicBoardFilters.uploadedBys,
      dateFrom: isoBoardDate(dynamicBoardFilters.dateFrom), dateTo: isoBoardDate(dynamicBoardFilters.dateTo, true)
    }
    board.filters = filters
    try {
      await $fetch(`/api/shares/${board.id}`, { method: 'PATCH', body: { action: 'settings', filters } })
      await refreshSelectedBoard()
    } catch { hydrateDynamicBoardFilters(board) }
  }, 350)
})
const assets = ref<AssetCard[]>([])
const loadMoreSentinel = ref<HTMLElement | null>(null)
const loadingNextPage = ref(false)
let loadMoreObserver: IntersectionObserver | undefined
let liveRefreshTimer: ReturnType<typeof setTimeout> | undefined
let assetEvents: EventSource | undefined
const libraryPageActive = ref(true)
const openAssetEvents = () => {
  if (assetEvents) return
  assetEvents = new EventSource('/api/live/assets')
  assetEvents.addEventListener('assets-changed', () => {
    clearTimeout(liveRefreshTimer)
    liveRefreshTimer = setTimeout(() => {
      if (selectedBoardId.value) void refreshSelectedBoard()
      else void refresh()
    }, 400)
  })
}
const closeAssetEvents = () => {
  assetEvents?.close()
  assetEvents = undefined
}
const refreshedMediaUrl = (value: string | null | undefined) => {
  if (!value || !assetMediaRefreshKey) return value
  try {
    const url = new URL(value, 'http://local')
    if (url.origin !== 'http://local' || !url.pathname.startsWith('/api/assets/')) return value
    url.searchParams.set('_refresh', assetMediaRefreshKey)
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return value
  }
}
const forceReloadAssetMedia = (asset: AssetCard): AssetCard => ({
  ...asset,
  previewUrl: refreshedMediaUrl(asset.previewUrl) ?? asset.previewUrl,
  preview2xUrl: refreshedMediaUrl(asset.preview2xUrl),
  originalUrl: refreshedMediaUrl(asset.originalUrl)
})
const reconcileAssetMedia = (incoming: AssetCard, previous?: AssetCard): AssetCard => forceAssetMediaReload ? forceReloadAssetMedia(incoming) : previous ? {
  ...incoming,
  previewUrl: preserveMountedPreview(previous.previewUrl, incoming.previewUrl) ?? incoming.previewUrl,
  preview2xUrl: preserveMountedPreview(previous.preview2xUrl, incoming.preview2xUrl)
} : incoming
watch(() => data.value?.data, (next) => {
  if (!next) return
  loadingNextPage.value = false
  if (next.page <= 1) {
    submitters.value = next.submitters ?? []
    submittersLoaded.value = true
  }
  const incoming = next.assets ?? []
  if (next.page <= 1) {
    if (!forceAssetMediaReload && incoming.map(asset => `${asset.id}:${asset.updated_at}`).join('|') === assets.value.map(asset => `${asset.id}:${asset.updated_at}`).join('|')) return
    const previous = new Map(assets.value.map(asset => [asset.id, asset]))
    assets.value = incoming.map(asset => reconcileAssetMedia(asset, previous.get(asset.id)))
    return
  }
  const merged = new Map(assets.value.map(asset => [asset.id, asset]))
  for (const asset of incoming) merged.set(asset.id, reconcileAssetMedia(asset, merged.get(asset.id)))
  assets.value = [...merged.values()]
}, { immediate: true })
// Watch sources are evaluated at registration, so assets must be initialized first.
watch(displayedAssets, latest => {
  if (!videoExpanded.value) return
  const byId = new Map(latest.map(asset => [asset.id, asset]))
  videoAssets.value = videoAssets.value.map(asset => byId.get(asset.id) ?? asset)
})
const visibleSubmitters = computed(() => submitters.value.slice(0, 5))
const submitterName = (submitter: Submitter) => submitter.figma_handle || 'Unknown submitter'
const submitterInitial = (submitter: Submitter) => submitterName(submitter).trim().charAt(0).toUpperCase() || '?'
const toggleSubmitter = (submitterId: string) => {
  uploadedBys.value = uploadedBys.value.includes(submitterId)
    ? uploadedBys.value.filter(id => id !== submitterId)
    : [...uploadedBys.value, submitterId]
}
const total = computed(() => data.value?.data.total ?? 0)
watch(loadStatus, (status) => {
  if (!filterConfirmationPending || (status !== 'success' && status !== 'error')) return
  filterConfirmationPending = false
  filterToastError.value = status === 'error'
  filterToastMessage.value = status === 'error'
    ? 'Unable to apply filters.'
    : hasFilters.value
      ? `Filters applied · ${total.value} ${total.value === 1 ? 'asset' : 'assets'}`
      : `Filters cleared · ${total.value} ${total.value === 1 ? 'asset' : 'assets'}`
  clearTimeout(filterToastTimer)
  filterToastTimer = setTimeout(() => { filterToastMessage.value = '' }, 2500)
})
const canLoadMore = computed(() => !selectedBoardId.value && loadStatus.value !== 'pending' && assets.value.length < total.value)
const loadNextPage = () => {
  if (!canLoadMore.value || loadingNextPage.value) return
  loadingNextPage.value = true
  page.value += 1
}
watch(error, () => { loadingNextPage.value = false })
watch(loadMoreSentinel, (sentinel, previous) => {
  if (previous) loadMoreObserver?.unobserve(previous)
  if (sentinel) loadMoreObserver?.observe(sentinel)
})
const resultMessage = computed(() => {
  if (selectedBoardId.value) return selectedBoardStatus.value === 'success' ? `${displayedAssets.value.length} ${displayedAssets.value.length === 1 ? 'asset' : 'assets'} in ${selectedBoard.value?.title ?? 'board'}` : ''
  return loadStatus.value === 'success' ? `${total.value} ${total.value === 1 ? 'asset' : 'assets'}` : ''
})
const canApprove = computed(() => ['editor', 'admin'].includes(session.value?.data?.user?.role ?? ''))
const canShare = computed(() => ['contributor', 'editor', 'admin'].includes(session.value?.data?.user?.role ?? ''))
const canAddAssetToBoard = (asset: AssetCard) => {
  const user = session.value?.data?.user
  if (!user) return false
  if (['editor', 'admin'].includes(user.role)) return true
  return user.role === 'contributor' && asset.uploaded_by === user.id && asset.status === 'approved'
}
const canRenameAssets = computed(() => ['editor', 'admin'].includes(session.value?.data?.user?.role ?? ''))
const assetRenameFeedback = ref('')
const setAssetTitle = (id: string, title: string) => {
  const update = (items: AssetCard[] | undefined) => {
    const asset = items?.find(item => item.id === id)
    if (asset) asset.title = title
  }
  update(assets.value)
  update(data.value?.data.assets)
  update(selectedBoardData.value?.assets)
  for (const board of boards.value) update(board.previewAssets)
}
const setAssetStatus = (id: string, status: string) => {
  const update = (items: AssetCard[] | undefined) => {
    const asset = items?.find(item => item.id === id)
    if (asset) asset.status = status
  }
  update(assets.value)
  update(data.value?.data.assets)
  update(selectedBoardData.value?.assets)
  for (const board of boards.value) update(board.previewAssets)
}
const renameAsset = async (asset: AssetCard, title: string) => {
  title = toTitleCase(title)
  if (!canRenameAssets.value || !title || title === asset.title) return
  const previousTitle = asset.title
  assetRenameFeedback.value = ''
  setAssetTitle(asset.id, title)
  try {
    await $fetch(`/api/assets/${asset.id}`, { method: 'PATCH', body: { title } })
    assetRenameFeedback.value = `${title} saved.`
  } catch {
    setAssetTitle(asset.id, previousTitle)
    assetRenameFeedback.value = `Unable to rename ${previousTitle}.`
  }
}
const handleAssetRenamed = (id: string, title: string) => {
  setAssetTitle(id, title)
  assetRenameFeedback.value = `${title} saved.`
}
const handleAssetAddedToBoard = (assetId: string, boardId: string, approved: boolean) => {
  if (approved) setAssetStatus(assetId, 'approved')
  const board = collections.value.find(collection => collection.id === boardId)
  const alreadyAdded = board?.assetIds.includes(assetId) ?? false
  const asset = assets.value.find(item => item.id === assetId)
    ?? data.value?.data.assets.find(item => item.id === assetId)
    ?? selectedBoardData.value?.assets.find(item => item.id === assetId)

  if (board && !alreadyAdded) {
    board.assetIds = [...board.assetIds, assetId]
    board.itemCount = Math.max(board.itemCount + 1, board.assetIds.length)
    if (asset && !board.previewAssets.some(item => item.id === assetId)) board.previewAssets = [asset, ...board.previewAssets]
  }
  if (asset) {
    const cached = boardAssetCache.get(boardId) ?? []
    if (!cached.some(item => item.id === assetId)) boardAssetCache.set(boardId, [...cached, asset])
    if (selectedBoardData.value?.boardId === boardId && !selectedBoardData.value.assets.some(item => item.id === assetId)) {
      selectedBoardData.value.assets = [...selectedBoardData.value.assets, asset]
    }
  }

  void Promise.all([
    refreshBoards(),
    selectedBoardId.value === boardId ? refreshSelectedBoard() : Promise.resolve()
  ])
}
const toggleAssetApproval = async (asset: AssetCard) => {
  const previousStatus = asset.status
  asset.status = asset.status === 'approved' ? 'draft' : 'approved'
  try { await $fetch(`/api/assets/${asset.id}`, { method: 'PATCH', body: { status: asset.status } }) }
  catch { asset.status = previousStatus }
}
const routedAssetId = computed(() => typeof route.query.asset === 'string' ? route.query.asset : '')
const localAssetId = ref<string | null>(null)
const selectedAssetId = computed(() => localAssetId.value ?? routedAssetId.value)
const selectedAssetPreviewUrl = computed(() => {
  const selected = displayedAssets.value.find(asset => asset.id === selectedAssetId.value)
  return selected?.previewUrl ?? ''
})
const assetPreviewUrls = computed(() => Object.fromEntries(displayedAssets.value.map(asset => [asset.id, asset.previewUrl])))
const assetMimeTypes = computed(() => Object.fromEntries(displayedAssets.value.map(asset => [asset.id, asset.mime_type])))
let assetRouteRevision = 0
let assetRouteSync = Promise.resolve()
const selectAsset = (id: string) => {
  localAssetId.value = id
  const revision = ++assetRouteRevision
  assetRouteSync = assetRouteSync.catch(() => undefined).then(async () => {
    if (revision !== assetRouteRevision) return
    await replaceLibraryQuery({ asset: id || undefined })
    if (revision === assetRouteRevision && routedAssetId.value === id) localAssetId.value = null
  })
}
const openAsset = (id: string) => selectAsset(id)
const openAssetBoardPicker = (asset: AssetCard) => { void revealAssetBoardPicker(asset) }
const closeAssetBoardPicker = () => { boardPickerVisible.value = false }
const createBoardFromAssetPicker = () => {
  pendingBoardPickerAsset.value = boardPickerAsset.value
  openBoardCreatorAfterPickerClose.value = true
  closeAssetBoardPicker()
}
const finishAssetBoardPickerClose = () => {
  boardPickerAsset.value = null
  if (openBoardCreatorAfterPickerClose.value) {
    openBoardCreatorAfterPickerClose.value = false
    openBoardCreator(false, true)
  }
}
const closeAsset = () => selectAsset('')
const navigateAsset = (id: string) => selectAsset(id)
const handleAssetDeleted = (id: string) => {
  assets.value = assets.value.filter(asset => asset.id !== id)
  if (data.value) {
    data.value.data.assets = data.value.data.assets.filter(asset => asset.id !== id)
    data.value.data.total = Math.max(0, data.value.data.total - 1)
  }
  void refresh()
}
const toolbarVisible = ref(true)
let lastScrollY = 0
let scrollFrame = 0
let toolbarScrollDirection = 0
let toolbarDirectionalTravel = 0
const updateToolbar = () => {
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(() => {
    const current = Math.max(window.scrollY, 0)
    const delta = current - lastScrollY
    lastScrollY = current
    if (current <= 2) {
      toolbarVisible.value = true
      toolbarScrollDirection = 0
      toolbarDirectionalTravel = 0
      return
    }
    if (Math.abs(delta) < .5) return
    const direction = delta > 0 ? 1 : -1
    if (direction !== toolbarScrollDirection) {
      toolbarScrollDirection = direction
      toolbarDirectionalTravel = 0
    }
    toolbarDirectionalTravel += Math.abs(delta)
    if (direction > 0 && toolbarDirectionalTravel >= 2) toolbarVisible.value = false
    else if (direction < 0 && toolbarDirectionalTravel >= 6) toolbarVisible.value = true
  })
}
const refreshWhenVisible = () => {
  if (document.visibilityState !== 'visible') return
  if (selectedBoardId.value) void refreshSelectedBoard()
  else void refresh()
}
watch(search, () => {
  loadingNextPage.value = false
  page.value = 1
  replaceSearchQueryWithoutNavigation()
})
watch([status, projectIds, tagIds, uploadedBys, dateRange, customDateFrom, customDateTo, sort], () => {
  loadingNextPage.value = false
  page.value = 1
  void replaceLibraryQuery(persistedFilterQuery.value)
}, { deep: true })
watch(() => route.query, () => {
  const next = readFilterQuery()
  search.value = next.search
  status.value = next.status
  if (projectIds.value.join(',') !== next.projectIds.join(',')) projectIds.value = next.projectIds
  if (tagIds.value.join(',') !== next.tagIds.join(',')) tagIds.value = next.tagIds
  if (uploadedBys.value.join(',') !== next.uploadedBys.join(',')) uploadedBys.value = next.uploadedBys
  dateRange.value = next.dateRange
  customDateFrom.value = next.dateFrom
  customDateTo.value = next.dateTo
  sort.value = next.sort
}, { deep: true })
watch(() => [selectedBoardId.value, selectedBoard.value?.title] as const, ([, title]) => {
  boardTitleDraft.value = title ?? ''
}, { immediate: true })
watch(boardTitleDraft, () => { void resizeSelectedBoardTitle() })
watch([selectedBoardId, arrangeExpanded], ([, arranging]) => {
  boardRenameFeedback.text = ''
  boardRenameFeedback.error = false
  if (!arranging) {
    arrangeSelectedIds.value = []
    flushArrangeSave()
  }
})
watch(selectedBoardHasAssets, hasAssets => {
  if (hasAssets) return
  viewExpanded.value = false
  videoExpanded.value = false
  arrangeExpanded.value = false
  arrangeSelectedIds.value = []
})
onMounted(() => {
  try {
    const savedView = JSON.parse(localStorage.getItem(libraryViewStorageKey) ?? 'null') as Partial<BoardViewSettings> | null
    if (savedView) libraryView.value = {
      ...defaultBoardView,
      ...savedView,
      radius: savedView.radius === 'default' ? 'small' : savedView.radius ?? defaultBoardView.radius,
      gap: savedView.gap === 'tight' ? 'default' : savedView.gap ?? defaultBoardView.gap
    }
  } catch { localStorage.removeItem(libraryViewStorageKey) }
  lastScrollY = window.scrollY
  window.addEventListener('resize', resizeSelectedBoardTitle)
  void resizeSelectedBoardTitle()
  void document.fonts.ready.then(resizeSelectedBoardTitle)
  window.addEventListener('scroll', updateToolbar, { passive: true })
  loadMoreObserver = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) loadNextPage()
  }, { rootMargin: '800px 0px' })
  if (loadMoreSentinel.value) loadMoreObserver.observe(loadMoreSentinel.value)
  openAssetEvents()
  window.addEventListener('focus', refreshWhenVisible)
  document.addEventListener('visibilitychange', refreshWhenVisible)
})
onBeforeRouteLeave(() => {
  libraryPageActive.value = false
  closeAssetEvents()
})
onActivated(() => {
  libraryPageActive.value = true
  openAssetEvents()
})
onDeactivated(closeAssetEvents)
onBeforeUnmount(() => {
  clearTimeout(liveRefreshTimer)
  clearTimeout(filterToastTimer)
  clearTimeout(viewToastTimer)
  clearTimeout(dynamicBoardSaveTimer)
  clearTimeout(suppressBoardSwipeClickTimer)
  flushArrangeSave()
  closeAssetEvents()
  loadMoreObserver?.disconnect()
  cancelAnimationFrame(appContentReadyFrame)
  cancelAnimationFrame(scrollFrame)
  window.removeEventListener('resize', resizeSelectedBoardTitle)
  window.removeEventListener('scroll', updateToolbar)
  window.removeEventListener('focus', refreshWhenVisible)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
  boardImageWarmups.clear()
  boardVisualReady.clear()
})
</script>

<template>
  <div class="library-shell">
    <main id="main-content">
      <div class="library-top-chrome" :class="{ 'toolbar-hidden': !toolbarVisible }">
        <header class="index-toolbar">
        <div class="header-identity">
          <WorkspaceSwitcher class="brand" />
        </div>
        <div class="library-wordmark" aria-hidden="true">
          <BrandWordmark />
        </div>
        <p class="count sr-only" role="status" aria-live="polite">{{ resultMessage }}</p>
        <nav class="header-actions" aria-label="Library controls">
          <button
            v-if="canShare" class="button-secondary button-icon board-create-button header-direct-action" type="button" aria-label="Create board"
            title="Create board" @click="openBoardCreator()">
            <Plus :size="20" aria-hidden="true" />
          </button>
          <NuxtLink class="button-secondary header-direct-action" to="/portfolio">Portfolio</NuxtLink>
          <ShareCollection v-if="libraryPageActive" ref="boardCreator" hide-trigger :current-filters="currentBoardFilters"
            @created="handleBoardCreated" @open-change="setBoardCreatorExpanded" />
          <NuxtLink v-if="!isAdmin && canManageProjects" class="button-secondary header-direct-action" to="/admin/projects">Projects</NuxtLink>
          <AccountMenu
            v-if="libraryPageActive && session?.data.user" ref="accountMenu" class="header-direct-action"
            :email="session.data.user.email" :figma-handle="session.data.user.figmaHandle"
            :avatar-url="session.data.user.avatarUrl" :role="session.data.user.role" :has-password="session.data.user.hasPassword" />
          <AppDropdownMenu v-if="libraryPageActive" v-model:open="headerActionsOpen" class="mobile-header-overflow" align="end">
            <template #trigger="{ triggerProps }">
              <button v-bind="triggerProps" class="button-secondary button-icon mobile-header-more" type="button"
                aria-label="More library actions">
                <MoreH :size="20" aria-hidden="true" />
              </button>
            </template>
            <template #default>
              <button v-if="canShare" role="menuitem" type="button" @click="openBoardCreator()">Create board</button>
              <NuxtLink role="menuitem" to="/portfolio">Portfolio</NuxtLink>
              <NuxtLink v-if="!isAdmin && canManageProjects" role="menuitem" to="/admin/projects">Projects</NuxtLink>
              <button v-if="session?.data.user" role="menuitem" type="button" @click="openAccountMenu">Account</button>
            </template>
          </AppDropdownMenu>
        </nav>
        </header>

        <div v-if="boards.length || boardStatus === 'idle' || boardStatus === 'pending'" class="board-tabs-shell">
          <nav class="board-tabs" aria-label="Browse boards">
            <button type="button" :aria-pressed="!selectedBoardId" @click="selectBoard('')">All</button>
            <button v-for="board in boards" :key="board.id" type="button"
              :title="`${board.title}${board.mode === 'dynamic' ? ' · Smart board' : ''} · ${board.publication_enabled ? 'Published' : 'Public link off'}`"
              :aria-label="`Show ${board.title}, ${board.mode === 'dynamic' ? 'smart board' : 'board'}, ${board.publication_enabled ? 'published' : 'public link off'}`"
              :aria-pressed="selectedBoardId === board.id" @click="selectBoard(board.id)"><span
                v-if="board.publication_enabled" class="board-tab-status" aria-hidden="true" /><span
                class="board-tab-title">{{ board.title }}</span></button>
          </nav>
        </div>
      </div>

      <AppDrawer :open="libraryPageActive && viewExpanded" label="Library view"
        @close="closeView" @after-leave="finishExpandedPanelClose">
        <BoardViewControls :model-value="libraryView" @update:model-value="setLibraryView" />
        <AppStatusToast :message="viewToastMessage" />
        <button class="filter-panel-toggle is-expanded" type="button" aria-label="Hide view settings"
          aria-expanded="true" @click="closeView">
          <Xmark :size="20" :stroke-width="2" aria-hidden="true" />
        </button>
      </AppDrawer>

      <AppDrawer :open="Boolean(libraryPageActive && selectedBoard && videoExpanded)" label="Create video"
        @close="closeVideo" @after-leave="finishExpandedPanelClose">
        <LazyBoardVideoComposer v-if="selectedBoard && videoExpanded" :assets="videoAssets" :board-title="selectedBoard.title" @close="closeVideo" />
        <button class="filter-panel-toggle is-expanded" type="button" aria-label="Close video creator"
          aria-expanded="true" @click="closeVideo">
          <Xmark :size="20" :stroke-width="2" aria-hidden="true" />
        </button>
      </AppDrawer>

      <AppDrawer :open="Boolean(libraryPageActive && selectedBoard && boardSettingsExpanded)" label="Board settings" @close="closeBoardSettings" @after-leave="finishExpandedPanelClose">
        <BoardSettingsControls v-if="selectedBoard" :title="selectedBoard.title" :board-id="selectedBoard.id" :purpose="selectedBoard.purpose"
          :portfolio-kind="selectedBoard.portfolio_kind" :portfolio-client="selectedBoard.portfolio_client"
          :mode="selectedBoard.mode" :asset-scope="selectedBoard.asset_scope" :layout="selectedBoard.layout"
          :project-backed="Boolean(selectedBoard.source_project_id)"
          :edit-filters-on-open="boardSettingsEditFilters"
          :publication-enabled="selectedBoard.publication_enabled" :can-edit="canRenameSelectedBoard"
          :can-manage-members="canManageSelectedBoardMembers" :busy="boardSettingsBusy"
          :public-url="selectedBoardPublicUrl"
          v-model:filter-search="dynamicBoardFilters.search"
          v-model:filter-project-ids="dynamicBoardFilters.projectIds"
          v-model:filter-tag-ids="dynamicBoardFilters.tagIds"
          v-model:filter-uploaded-bys="dynamicBoardFilters.uploadedBys"
          v-model:filter-date-from="dynamicBoardFilters.dateFrom"
          v-model:filter-date-to="dynamicBoardFilters.dateTo"
          :projects="projects" :tags="tags" :submitters="submitters"
          :members="boardMembers" :workspace-members="boardWorkspaceMembers" :members-loaded="boardMembersLoadedFor === selectedBoard.id" :feedback="boardSettingsFeedback.text" :error="boardSettingsFeedback.error"
          @set-publication="setSelectedBoardPublication" @set-layout="setSelectedBoardLayout" @set-asset-scope="setSelectedBoardAssetScope"
          @copy-link="copySelectedBoardLink" @save-member="saveSelectedBoardMember"
          @remove-member="removeSelectedBoardMember" @delete-board="deleteBoardDialogOpen = true"
          @dismiss-feedback="dismissBoardSettingsFeedback" />
        <button class="filter-panel-toggle is-expanded" type="button" aria-label="Hide board settings"
          aria-expanded="true" @click="closeBoardSettings">
          <Xmark :size="20" :stroke-width="2" aria-hidden="true" />
        </button>
      </AppDrawer>

      <BoardPopulateControls
        v-if="selectedStaticBoard"
        :visible="libraryPageActive && boardPopulateExpanded"
        :board-id="selectedStaticBoard.id"
        :board-title="selectedStaticBoard.title"
        :projects="projects"
        :tags="tags"
        :submitters="submitters"
        :asset-scope="selectedStaticBoard.asset_scope"
        :busy="boardPopulateBusy"
        :error="boardPopulateError"
        @close="closeBoardPopulate"
        @apply="applyBoardPopulateFilters"
      />

      <template v-if="!selectedBoardId">
        <AppDrawer :open="libraryPageActive && filtersExpanded" label="Asset filters"
          @close="closeFilters" @after-leave="finishExpandedPanelClose">
          <AssetFilterControls v-model:status="status" v-model:project-ids="projectIds" v-model:tag-ids="tagIds"
            v-model:date-range="dateRange" v-model:date-from="customDateFrom" v-model:date-to="customDateTo"
            v-model:sort="sort" :projects="projects" :tags="tags" show-status use-date-presets
            show-sort expanded :actions-visible="hasFilters">
            <template #actions><button class="panel-secondary-action" type="button" @click="clearFilters">Clear
                filters</button><button v-if="canShare" class="filter-create-board" type="button"
                @click="openBoardCreator(true)">Create smart board</button></template>
            <template #after-tags>
              <section v-if="submitters.length" class="filter-option-group submitter-filter-group">
                <h2 id="asset-filter-submitters" class="filter-overlay-title">Submitters</h2>
                <div class="submitter-stack" role="group" aria-labelledby="asset-filter-submitters"><button
                    v-for="submitter in visibleSubmitters" :key="submitter.id" class="submitter-avatar" type="button"
                    :aria-label="`Filter by ${submitterName(submitter)}`" :aria-pressed="uploadedBys.includes(submitter.id)"
                    :title="submitterName(submitter)" @click="toggleSubmitter(submitter.id)"><img
                      v-if="submitter.avatar_url" :src="submitter.avatar_url" alt=""><span v-else aria-hidden="true">{{
                        submitterInitial(submitter)
                      }}</span></button><span v-if="submitters.length > visibleSubmitters.length" class="submitter-more"
                    :title="`${submitters.length - visibleSubmitters.length} more submitters`">+{{
                      submitters.length -visibleSubmitters.length }}</span></div>
              </section>
            </template>
          </AssetFilterControls>
          <AppStatusToast :message="filterToastMessage" :error="filterToastError" />
          <button class="filter-panel-toggle is-expanded" type="button" aria-label="Hide filters" aria-expanded="true"
            @click="closeFilters">
            <Xmark :size="20" :stroke-width="2" aria-hidden="true" />
          </button>
        </AppDrawer>
        <SelectionPanel
          :visible="libraryPageActive && compactFiltersVisible && !filtersExpanded && !viewExpanded && !videoExpanded && !boardSettingsExpanded && !boardPopulateExpanded && !boardCreatorExpanded"
          :scroll-hidden="!toolbarVisible && !searchExpanded" label="Asset filters" bare raised>
          <div class="mobile-control-blur compact-search-placeholder"
            :class="{ 'is-search-hidden': searchExpanded }" :aria-hidden="searchExpanded || undefined"
            :inert="searchExpanded || undefined"><button class="filter-panel-toggle"
                :class="{ 'has-filter-count': activeFilterCount }" type="button" aria-label="Show filters"
                aria-expanded="false" @click="openFilters"><FilterTuningIcon aria-hidden="true" /><span v-if="activeFilterCount"
                  class="filter-count">{{
                  activeFilterCount }}</span></button></div>
          <div v-if="selectedBoardHasAssets" class="mobile-control-blur compact-search-placeholder"
            :class="{ 'is-search-hidden': searchExpanded }" :aria-hidden="searchExpanded || undefined"
            :inert="searchExpanded || undefined"><button class="filter-panel-toggle" type="button"
              aria-label="Change library view" :aria-expanded="viewExpanded" @click="openView"><ViewGridIcon aria-hidden="true" /></button></div>
          <div v-if="hasFilters || searchExpanded" class="mobile-control-blur compact-search-placeholder"
            :class="{ 'is-search-hidden': searchExpanded }" :aria-hidden="searchExpanded || undefined"
            :inert="searchExpanded || undefined"><button
                class="mobile-filter-search is-expanded filter-clear-compact" type="button" aria-label="Clear filters"
                title="Clear filters" @click="clearFilters"><span class="search-control-icon search-control-icon--close"
                  aria-hidden="true">
                  <Xmark :size="20" :stroke-width="2" />
                </span></button></div>
          <Transition name="filter-controls">
            <form v-if="searchExpanded" class="mobile-search-form" role="search" @submit.prevent><label
                class="search-field"><span class="sr-only">Search assets</span><input ref="searchInput" v-model="search"
                  type="search" name="filter-search" placeholder="Search"></label></form>
          </Transition>
          <div class="mobile-control-blur"><button class="mobile-filter-search"
              :class="{ 'is-expanded': searchExpanded }" type="button"
              :aria-label="searchExpanded ? 'Hide search' : 'Search assets'" :aria-expanded="searchExpanded"
              @click="toggleSearch"><span class="search-control-icon search-control-icon--search" aria-hidden="true">
                <SearchMagnifierIcon />
              </span><span class="search-control-icon search-control-icon--close" aria-hidden="true">
                <Xmark :size="20" :stroke-width="2" />
              </span></button></div>
        </SelectionPanel>
      </template>

      <SelectionPanel
        :visible="Boolean(libraryPageActive && selectedBoard && !filtersExpanded && !viewExpanded && !videoExpanded && !boardSettingsExpanded && !boardPopulateExpanded && !boardCreatorExpanded)"
        label="Board actions" bare raised>
        <div v-if="selectedBoardHasAssets" class="mobile-control-blur">
          <button class="selected-board-action-button selected-board-icon-action" type="button"
            aria-label="Change library view" :aria-expanded="viewExpanded" @click="openView">
            <ViewGridIcon aria-hidden="true" />
          </button>
        </div>
        <div v-if="selectedBoardHasAssets" class="mobile-control-blur">
          <button class="selected-board-action-button selected-board-video-action" type="button"
            aria-label="Create a video from this board" :aria-expanded="videoExpanded" @click="openVideo">Create Video</button>
        </div>
        <div v-if="selectedBoardHasAssets && canArrangeSelectedBoard" class="mobile-control-blur">
          <button class="selected-board-action-button selected-board-arrange-action" type="button"
            :aria-pressed="arrangeExpanded" @click="arrangeExpanded = !arrangeExpanded">{{ arrangeExpanded ? 'Done' : 'Arrange' }}</button>
        </div>
        <div v-if="arrangeExpanded && arrangeSelectedIds.length" class="mobile-control-blur selected-board-remove-control">
          <button class="selected-board-action-button remove-selected-button" type="button" :disabled="arrangeRemoving"
            @click="removeArrangeDialogOpen = true">Remove {{ arrangeSelectedIds.length }}</button>
        </div>
        <div class="mobile-control-blur">
          <button class="selected-board-action-button selected-board-settings-button selected-board-icon-action"
            type="button" aria-label="Board settings" title="Board settings"
            :aria-expanded="boardSettingsExpanded" @click="openBoardSettings">
            <Gear2 :size="20" aria-hidden="true" />
          </button>
        </div>
      </SelectionPanel>

      <div
        class="board-swipe-region" @pointerdown="startBoardSwipe" @pointermove="moveBoardSwipe"
        @pointerup="finishBoardSwipe" @pointercancel="finishBoardSwipe($event, true)"
        @click.capture="suppressClickAfterBoardSwipe">
        <div v-if="selectedBoard" class="selected-board-heading">
          <h1 class="selected-board-title"><textarea v-if="canRenameSelectedBoard" ref="boardTitleInput"
              v-model="boardTitleDraft" class="selected-board-title-input" rows="1" maxlength="120"
              aria-label="Board name" :disabled="boardRenameBusy" :aria-invalid="boardRenameFeedback.error || undefined"
              aria-describedby="selected-board-title-feedback" @change="renameSelectedBoard"
              @keydown="handleBoardTitleKeydown" /><span class="selected-board-title-display"
              :aria-hidden="canRenameSelectedBoard || undefined"><template v-for="(word, index) in boardTitleWords"
                :key="`${word}-${index}`"><span class="selected-board-title-word"
                  :style="{ '--word-stagger': `${Math.min(index * 18, 144)}ms` }">{{ word }}</span>{{ index <
                    boardTitleWords.length - 1 ? ' ' : '' }}</template></span>
          </h1>
          <div class="selected-board-subhead">
            <div class="selected-board-meta"><span><template v-if="selectedBoard.mode === 'dynamic'">Smart board · </template>{{
                selectedBoard.publication_enabled ? 'Published' : 'Public link off' }}</span><span
                id="selected-board-title-feedback" class="selected-board-title-feedback"
                :class="{ error: boardRenameFeedback.error }" role="status" aria-live="polite">{{
                boardRenameFeedback.text }}</span></div>
          </div>
        </div>
        <div
          ref="boardResults" class="board-results"
          :class="[`board-results--${boardMotionPhase}`, `board-results--${boardMotionDirection}`, { 'has-outgoing': boardGestureIsActive }]"
          :style="{ '--board-drag-x': `${boardDragX}px`, '--board-swipe-gap': `${boardSwipeGap}px`, '--board-settle-duration': `${boardSettleDuration}ms` }">
          <div class="board-results-track">
            <div class="board-results-layer board-results-outgoing">
              <span v-if="selectedBoardId && selectedBoardStatus === 'pending' && displayedAssets.length" class="sr-only"
                role="status">Loading the rest of {{ selectedBoard?.title ?? 'this board' }}</span>
              <AssetMasonrySkeleton
                v-if="selectedBoardIsResolving"
                :label="`Loading ${selectedBoard?.title ?? 'board'}`" :view-settings="libraryView"
                :ratios="selectedBoardSkeletonRatios" :count="selectedBoardSkeletonCount" />
              <div
                v-else-if="selectedBoardId && selectedBoardError && displayedAssets.length === 0"
                class="state error" role="alert"><strong>Unable to load this board.</strong><span>Try another board or
                  return to all assets.</span>
              </div>
              <AssetMasonrySkeleton
                v-else-if="!selectedBoardId && (loadStatus === 'idle' || loadStatus === 'pending') && assets.length === 0"
                :view-settings="libraryView" />
              <div v-else-if="!selectedBoardId && error" class="state error" role="alert">
                <strong>Unable to load assets.</strong><span>Check your connection and try again.</span><button type="button"
                  @click="refresh()">Try again</button>
              </div>
              <div v-else-if="displayedAssets.length === 0" class="state">
                <template v-if="selectedStaticBoard">
                  <h2>Add assets manually<br>or with filters</h2>
                  <div v-if="canRenameSelectedBoard" class="state-actions">
                    <button type="button" @click="selectBoard('')">Add manually</button>
                    <button type="button" class="state-secondary-action" @click="openBoardPopulate">Add with filters</button>
                  </div>
                </template>
                <template v-else-if="selectedDynamicBoard">
                  <template v-if="canRenameSelectedBoard">
                    <h2>Choose filters<br>to add assets</h2>
                    <button type="button" @click="openBoardFilters">Change filters</button>
                  </template>
                  <template v-else>
                    <strong>Assets appear automatically</strong>
                    <span>Assets will appear here when they match this board’s filters.</span>
                  </template>
                </template>
                <template v-else>
                  <strong>{{ hasFilters ? 'No matching assets' : 'No assets yet' }}</strong>
                  <span>{{ hasFilters ? 'Change your search or clear the filters.' : 'Upload frames from the Figma plugin to build this library.' }}</span>
                  <button v-if="hasFilters" type="button" @click="clearFilters">Clear filters</button>
                </template>
              </div>
              <AssetMasonry
                v-else :assets="displayedAssets" :play-videos="!videoExpanded && boardMotionPhase === 'idle'" instant-open instant-cards
                :stable-columns="false"
                :animate-changes="boardMotionPhase === 'idle'" :can-approve="canApprove && !arrangeExpanded"
                :can-add="canAddAssetToBoard"
                :editable-titles="canRenameAssets && !arrangeExpanded" :view-settings="libraryView"
                :interactive="!arrangeExpanded" :reorderable="arrangeExpanded" :selectable="arrangeExpanded"
                :selected-ids="arrangeSelectedIds" @reorder="reorderSelectedBoardAssets"
                @toggle-selection="toggleArrangeSelection" @toggle-approval="toggleAssetApproval" @add-to-board="openAssetBoardPicker" @rename="renameAsset"
                @open="openAsset" />
              <span class="sr-only" role="status" aria-live="polite">{{ assetRenameFeedback }}</span>
              <div v-if="canLoadMore" ref="loadMoreSentinel" class="load-more-sentinel" aria-hidden="true" />
              <span v-if="!selectedBoardId && loadStatus === 'pending' && assets.length" class="sr-only"
                role="status">Loading more assets</span>
            </div>
            <div v-if="boardGestureIsActive" class="board-results-layer board-results-incoming" aria-hidden="true" inert>
              <AssetMasonrySkeleton
                v-if="boardGestureUsesSkeleton" label="Loading board"
                :view-settings="libraryView" :ratios="boardGestureSkeletonRatios"
                :count="boardGestureSkeletonCount" />
              <div v-else-if="boardGestureAssets.length === 0" class="state"><strong>No assets yet</strong></div>
              <AssetMasonry
                v-else :assets="boardGestureAssets" :play-videos="false" instant-open instant-cards
                :stable-columns="false" :animate-changes="false" :can-approve="canApprove"
                :editable-titles="canRenameAssets" :view-settings="libraryView" interactive />
            </div>
          </div>
        </div>
      </div>
    </main>
    <AppDialog
      v-if="libraryPageActive"
      v-model:open="deleteBoardDialogOpen" :title="`Delete “${selectedBoard?.title ?? 'board'}”?`"
      description="This permanently deletes the board, removes member access, and disables its public link. This action cannot be undone."
      :confirm-label="boardSettingsBusy ? 'Deleting board…' : 'Delete board'" :busy="boardSettingsBusy"
      :error="boardSettingsFeedback.error ? boardSettingsFeedback.text : ''" @confirm="deleteSelectedBoard" />
    <AppDialog
      v-if="libraryPageActive"
      v-model:open="removeArrangeDialogOpen"
      :title="`Remove ${arrangeSelectedIds.length} ${arrangeSelectedIds.length === 1 ? 'item' : 'items'}?`"
      :description="`Remove the selected ${arrangeSelectedIds.length === 1 ? 'item' : 'items'} from ${selectedBoard?.title ?? 'this board'}? The assets will remain in the library.`"
      :confirm-label="arrangeRemoving ? 'Removing…' : 'Remove from board'" :busy="arrangeRemoving"
      @confirm="removeArrangeSelection" />
    <AssetOverlay v-if="libraryPageActive && selectedAssetId" :asset-id="selectedAssetId" :asset-ids="displayedAssets.map(asset => asset.id)"
      :boards="collections"
      :preview-url="selectedAssetPreviewUrl" :preview-urls="assetPreviewUrls" :mime-types="assetMimeTypes" @close="closeAsset"
      @deleted="handleAssetDeleted" @navigate="navigateAsset" @renamed="handleAssetRenamed" @added-to-board="handleAssetAddedToBoard"
      @refresh-boards="refreshBoards" />
    <AssetBoardPicker v-if="libraryPageActive && boardPickerAsset" :visible="boardPickerVisible" :asset-id="boardPickerAsset.id"
      :asset-owner-id="boardPickerAsset.uploaded_by" :current-user-id="session?.data.user?.id" :boards="collections"
      @close="closeAssetBoardPicker" @after-leave="finishAssetBoardPickerClose" @create-board="createBoardFromAssetPicker"
      @added-to-board="handleAssetAddedToBoard" />
  </div>
</template>

<style scoped>
.library-shell {
  --space: clamp(12px, 1vw, 24px);
  --muted: .45;
  min-height: 100vh;
  overflow-x: clip;
  color: #000;
  background: var(--color-bg);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: var(--letter-spacing-body);
  line-height: 1.15
}

main {
  min-height: 100vh;
  padding: var(--space);
  padding-bottom: calc(var(--space) + 68px)
}

.library-top-chrome {
  position: sticky;
  z-index: 5;
  top: 0;
  background: var(--color-bg);
  backface-visibility: hidden;
  will-change: transform;
  transition: transform .18s cubic-bezier(.2, 0, 0, 1)
}

.library-top-chrome.toolbar-hidden {
  pointer-events: none;
  transform: translate3d(0, -100%, 0)
}

.index-toolbar {
  --identity-avatar-size: 36px;
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: start;
  gap: var(--space);
  min-height: 68px;
  margin-top: calc(var(--space)*-1);
  padding: var(--space) 0;
  background: var(--color-bg)
}

.library-wordmark {
  position: absolute;
  top: 50%;
  left: 50%;
  width: auto;
  height: var(--identity-avatar-size);
  aspect-ratio: 1133 / 268;
  transform: translate(-50%, -50%)
}

.library-wordmark svg {
  display: block;
  width: 100%;
  height: 100%;
  color: #0f0f0f
}

.brand {
  text-decoration: none
}

.filters {
  width: 100%;
  display: flex;
  flex-wrap: nowrap;
  gap: 2px var(--space)
}

.filters label {
  min-width: 7rem;
  flex: 1
}

.filters input,
.filters select {
  width: 100%;
  min-height: 24px;
  padding: 0;
  border: 0;
  border-bottom: 1px solid rgb(0 0 0/.18);
  border-radius: 0;
  color: inherit;
  background: transparent;
  font: inherit
}

.filters input::placeholder {
  color: inherit;
  opacity: var(--muted)
}

.count {
  margin: 0;
  opacity: var(--muted);
  text-align: right;
  font-variant-numeric: tabular-nums
}

.index-toolbar nav {
  grid-column: 4;
  position: absolute;
  top: calc(var(--space) + 27px);
  right: 0;
  display: flex;
  gap: var(--space)
}

.index-toolbar nav a {
  text-decoration: none
}

.masonry {
  column-count: 6;
  column-gap: var(--space)
}

.asset-card {
  display: inline-block;
  width: 100%;
  break-inside: avoid;
  margin-bottom: calc(var(--space)*2);
  color: inherit;
  background: transparent;
  text-decoration: none
}

.preview {
  overflow: hidden;
  border-radius: 8px;
  background: transparent;
  clip-path: inset(0 round 8px)
}

.preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover
}

.asset-card:hover {
  opacity: 1
}

.card-body {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space);
  padding-top: 8px
}

.card-body h2,
.card-body p {
  margin: 0;
  font: inherit
}

.card-body p,
.card-body>span {
  opacity: .3
}

.card-body>span {
  text-transform: capitalize
}

.state {
  min-height: 45vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--cluster-gap);
  padding: var(--space);
  text-align: center;
  opacity: 1;
  transform: translateY(0);
  transition-property: opacity, transform;
  transition-duration: 180ms, 220ms;
  transition-timing-function: ease-out, cubic-bezier(.2, 0, 0, 1)
}

.state strong {
  color: var(--color-fg);
  font-size: var(--font-size-body);
  line-height: 1.15
}

.state span {
  color: var(--color-muted);
  font-size: var(--font-size-body-compact);
  line-height: 1.25;
}

.state button {
  min-height: var(--control-height);
  margin-top: var(--cluster-gap);
  padding-inline: var(--button-padding-inline);
  color: var(--color-bg);
  background: var(--color-fg);
  font-size: var(--font-size-control);
  line-height: 1
}

.state-actions {
  margin-top: var(--cluster-gap);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--cluster-gap);
}

.state-actions button { margin-top: 0; }

.state-actions .state-secondary-action {
  color: var(--color-fg);
  background: var(--color-surface);
}

button {
  min-height: var(--control-height);
  padding: 0 var(--button-padding-inline);
  border: 0;
  border-radius: 999px;
  color: var(--color-bg);
  background: var(--color-fg);
  font: inherit;
  cursor: pointer;
  transition-property: scale, opacity;
  transition-duration: 150ms
}

.state button:active {
  scale: .96
}

.load-more-sentinel {
  height: 1px
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap
}

@media(max-width:2200px) {
  .masonry {
    column-count: 5
  }
}

@media(max-width:1680px) {
  .masonry {
    column-count: 4
  }
}

@media(max-width:1280px) {
  .masonry {
    column-count: 3
  }
}

@media(max-width:900px) {
  .library-wordmark {
    display: none
  }

  .index-toolbar {
    grid-template-columns: 1fr 2fr auto
  }

  .count {
    display: none
  }

  .masonry {
    column-count: 2
  }
}

@media(max-width:520px) {
  .index-toolbar {
    grid-template-columns: 1fr auto;
    gap: 8px
  }

  .brand {
    grid-column: 1
  }

  .index-toolbar nav {
    position: static;
    grid-column: 2;
    grid-row: 1
  }

  .card-body {
    font-size: 14px
  }

  .masonry {
    column-count: 1
  }

  .state button {
    min-height: 44px
  }
}

@media(prefers-reduced-motion:reduce) {

  .preview img,
  .state,
  button {
    transition: none
  }

  .state button:active {
    scale: 1
  }
}

.board-tabs-shell {
  position: static;
  z-index: 3;
  margin: 0 calc(var(--space)*-1) calc(var(--space)*1);
  overflow: hidden;
  background: var(--color-bg);
  transition: opacity .18s ease-out, transform .24s cubic-bezier(.2, 0, 0, 1)
}

.board-tabs {
  display: flex;
  gap: calc(var(--space)*1.25);
  padding: 0 calc(var(--space)*1.25);
  overflow-x: auto;
  background: var(--color-bg);
  scrollbar-width: none
}

.board-tabs::-webkit-scrollbar {
  display: none
}

.board-tabs button {
  position: relative;
  min-height: 44px;
  max-width: 18ch;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  padding: 0;
  color: inherit;
  background: transparent;
  border-radius: 0;
  white-space: nowrap
}

.board-tabs button:first-child {
  max-width: none
}

.board-tab-status {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  background: #06f90e;
  border-radius: 50%;
  opacity: 1
}

.board-tab-title {
  min-width: 0;
  margin-block: -.08em -.14em;
  padding-block: .08em .14em;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.15
}

.board-tabs button[aria-pressed=true] {
  opacity: 1
}

.board-tabs button[aria-pressed=true]::after {
  content: "";
  position: absolute;
  right: 0;
  bottom: 4px;
  left: 0;
  height: 2px;
  background: currentColor
}

@media(hover:hover) and (pointer:fine) {
  .board-tabs button:not([aria-pressed=true]):hover {
    opacity: .5
  }
}

.board-swipe-region {
  min-height: 45vh;
  touch-action: pan-y
}

.board-results {
  position: relative
}

.board-results-track {
  position: relative;
  width: 100%;
}

.board-results-layer {
  width: 100%;
  min-width: 0;
  box-sizing: border-box
}

.board-results.has-outgoing {
  isolation: isolate
}

.board-results.has-outgoing:not(.board-results--dragging) {
  pointer-events: none
}

.board-results.has-outgoing .board-results-layer {
  background: var(--color-bg)
}

.board-results.has-outgoing .board-results-outgoing {
  position: relative;
  z-index: 1
}

.board-results.has-outgoing .board-results-layer {
  transition-property: transform;
  transition-duration: 0ms;
  transition-timing-function: cubic-bezier(.2, .8, .2, 1)
}

.board-results.has-outgoing .board-results-incoming {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 2
}

.board-results.has-outgoing .board-results-layer {
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden
}

.board-results-incoming { pointer-events: none }

.board-results.has-outgoing .board-results-layer :deep(.preview) {
  clip-path: none
}

.board-results--dragging .board-results-layer {
  transition: none
}

.board-results--settling .board-results-layer {
  transition-duration: calc(var(--board-settle-duration)*1);
  transition-timing-function: cubic-bezier(.2, .8, .2, 1)
}

.board-results:is(.board-results--dragging, .board-results--settling) .board-results-outgoing {
  transform: translate3d(var(--board-drag-x), 0, 0)
}

.board-results--forward:is(.board-results--dragging, .board-results--settling) .board-results-incoming {
  transform: translate3d(calc(100% + var(--board-swipe-gap) + var(--board-drag-x)), 0, 0)
}

.board-results--backward:is(.board-results--dragging, .board-results--settling) .board-results-incoming {
  transform: translate3d(calc(-100% - var(--board-swipe-gap) + var(--board-drag-x)), 0, 0)
}

.selected-board-heading {
  margin: 0 0 calc(var(--space) * 2)
}

.selected-board-title {
  position: relative;
  margin: 0;
  font-size: clamp(2rem, 4vw, 4rem);
  font-weight: 700;
  letter-spacing: var(--letter-spacing-display);
  line-height: 1;
  overflow-wrap: anywhere
}

.selected-board-title-display {
  display: block;
  min-height: 1em;
  padding-bottom: .08em
}

.selected-board-title-word {
  display: inline-block;
  opacity: 1;
  transform: translateY(0);
  transition-property: opacity, transform;
  transition-duration: .18s, .22s;
  transition-delay: var(--word-stagger, 0ms);
  transition-timing-function: ease-out, cubic-bezier(.2, 0, 0, 1)
}

.selected-board-heading.title-hidden .selected-board-title-word {
  opacity: 0;
  transform: translateY(16px);
  transition-delay: 0ms
}

.selected-board-title-input {
  position: absolute;
  z-index: 1;
  inset: 0;
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 1em;
  padding: 0 0 .08em;
  overflow: hidden;
  resize: none;
  border: 0;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  color: inherit;
  background: var(--color-bg);
  font: inherit;
  font-weight: inherit;
  letter-spacing: inherit;
  line-height: inherit;
  opacity: 0
}

.selected-board-title-input:focus {
  border-bottom-color: currentColor;
  outline: 0;
  opacity: 1
}

.selected-board-title:focus-within .selected-board-title-display {
  opacity: 0
}

.selected-board-title-input:disabled {
  opacity: .55
}

.selected-board-subhead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--space)/2) var(--space);
  margin-top: calc(var(--space)/2);
}

.selected-board-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-muted);
  font-size: var(--font-size-body);
  font-weight: 600;
  letter-spacing: var(--letter-spacing-label);
  opacity: 1;
  transform: translateY(0);
  transition: opacity .18s ease-out, transform .22s cubic-bezier(.2, 0, 0, 1)
}

.selected-board-action-button {
  --action-stagger: 0ms;
  min-height: 36px;
  padding-inline: calc(var(--space)*.75);
  font-size: 13px;
  opacity: 1;
  transform: translateY(0);
  transition-property: opacity, transform, scale;
  transition-duration: 180ms, 220ms, 150ms;
  transition-delay: var(--action-stagger), var(--action-stagger), 0ms;
  transition-timing-function: ease-out, cubic-bezier(.2, 0, 0, 1), ease
}

.selected-board-video-action,
.selected-board-arrange-action {
  font-size: 16px
}

.selected-board-icon-action {
  width: var(--filter-control-height-mobile);
  min-width: var(--filter-control-height-mobile);
  padding: 0;
  display: grid;
  place-items: center
}

.selected-board-icon-action :deep(.view-grid-icon) {
  width: var(--filter-control-height-mobile);
  height: var(--filter-control-height-mobile)
}

.selected-board-icon-action > svg:not(.view-grid-icon) {
  width: 18px;
  height: 18px
}

.selected-board-remove-control.selected-board-remove-control::before {
  background: var(--color-danger) !important
}

.selected-board-heading.title-hidden .selected-board-meta {
  opacity: 0;
  transform: translateY(16px)
}

.selected-board-title-feedback {
  opacity: .8
}

.selected-board-title-feedback:empty {
  display: none
}

.selected-board-title-feedback.error {
  color: var(--color-danger);
  opacity: 1
}

.library-shell {
  --space: inherit
}

@media(max-width:520px) {
  .selected-board-subhead {
    row-gap: var(--space)
  }

  .library-shell :deep(.asset-masonry .card-body p),
  .library-shell :deep(.asset-masonry .card-meta) {
    display: none
  }
}

.index-toolbar {
  min-height: 0
}

.brand,
.index-toolbar nav {
  min-height: 44px;
  align-items: center
}

.brand {
  display: flex
}

.index-toolbar nav {
  position: static;
  display: flex;
  justify-content: flex-end;
  gap: calc(var(--space)/2)
}

.index-toolbar nav>.button-secondary {
  margin-left: 0
}

.header-identity {
  min-width: 0;
  min-height: var(--control-height);
  display: flex;
  align-items: center;
  gap: 0
}

.board-create-button {
  width: calc(var(--control-height) - var(--space)/2);
  height: calc(var(--control-height) - var(--space)/2);
  min-width: calc(var(--control-height) - var(--space)/2);
  min-height: calc(var(--control-height) - var(--space)/2);
  padding: 0;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--color-fg);
  background: var(--color-surface)
}

.mobile-header-overflow {
  display: none
}

.board-create-button svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8
}

.mobile-filter-search.mobile-filter-search {
  width: var(--filter-control-height-mobile);
  height: var(--filter-control-height-mobile);
  min-height: var(--filter-control-height-mobile);
  display: grid;
  place-items: center;
  padding: 0;
  color: var(--filter-overlay-panel-color);
  background: transparent;
  box-shadow: none
}

.search-control-icon {
  grid-area: 1/1;
  display: grid;
  place-items: center;
  opacity: 1;
  scale: 1;
  filter: blur(0);
  transition-property: opacity, scale, filter;
  transition-duration: 180ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1);
  pointer-events: none
}

.search-control-icon--close,
.mobile-filter-search.is-expanded .search-control-icon--search {
  opacity: 0;
  scale: .25;
  filter: blur(4px)
}

.mobile-filter-search.is-expanded .search-control-icon--close {
  opacity: 1;
  scale: 1;
  filter: blur(0)
}

.mobile-filter-search svg {
  width: 19px;
}

.mobile-filter-search :deep(.search-magnifier-icon) {
  width: var(--filter-control-height-mobile);
  height: var(--filter-control-height-mobile)
}

.mobile-filter-search svg:not(.reicon) {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.1;
  stroke-linecap: round
}

.count {
  position: absolute
}

.mobile-search-form {
  position: absolute;
  z-index: 1;
  right: calc(var(--filter-control-height-mobile) + var(--filter-panel-control-gap));
  left: 0;
  width: auto;
  min-height: var(--filter-control-height-mobile);
  display: flex;
  align-items: center
}

.compact-search-placeholder.is-search-hidden {
  visibility: hidden;
  pointer-events: none
}

.mobile-search-form label {
  width: 100%;
  height: var(--filter-control-height-mobile)
}

.mobile-search-form input {
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  height: var(--filter-control-height-mobile);
  min-height: var(--filter-control-height-mobile);
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  color: var(--material-tinted-fg);
  background:
    linear-gradient(var(--filter-compact-background), var(--filter-compact-background)),
    var(--filter-overlay-backdrop-background);
  font-size: 16px;
  -webkit-backdrop-filter: blur(var(--filter-overlay-blur)) saturate(140%);
  backdrop-filter: blur(var(--filter-overlay-blur)) saturate(140%)
}

.mobile-search-form input::placeholder {
  color: rgb(255 255 255/.58);
  opacity: 1
}

.mobile-search-form input:focus-visible {
  outline: 0;
  box-shadow: none
}

.mobile-search-form input::-webkit-search-cancel-button {
  appearance: none
}

.mobile-search-form.filter-controls-enter-active,
.mobile-search-form.filter-controls-leave-active {
  transition-property: translate;
  transition-duration: 180ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1)
}

.mobile-search-form.filter-controls-enter-from,
.mobile-search-form.filter-controls-leave-to {
  translate: 4px 0
}

.mobile-search-form.filter-controls-leave-active {
  transition-duration: 140ms
}

.preview {
  position: relative
}

.preview-link {
  display: block;
  width: 100%;
  height: 100%
}

.preview-link:hover,
.card-body a:hover {
  opacity: 1
}

.card-body a {
  text-decoration: none
}

.figma-button {
  position: absolute;
  z-index: 2;
  left: 50%;
  bottom: 12px;
  min-height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 18px;
  border-radius: 999px;
  color: #fff;
  background: #000;
  text-decoration: none;
  white-space: nowrap;
  opacity: 0;
  transform: translate(-50%, 8px);
  pointer-events: none;
  transition-property: opacity, transform, scale;
  transition-duration: 150ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1)
}

.asset-card:hover .figma-button,
.asset-card:focus-within .figma-button {
  opacity: 1;
  transform: translate(-50%, 0);
  pointer-events: auto
}

.figma-button:hover {
  opacity: .8
}

.figma-button:active {
  scale: .96
}

.figma-button:focus-visible {
  outline: 2px solid #06f90e;
  outline-offset: 2px
}

.figma-button {
  bottom: 10px;
  min-height: 32px;
  padding: 0 13px;
  color: var(--material-tinted-fg);
  background: var(--material-tinted-bg);
  font-size: 12px;
  box-shadow: none;
  -webkit-backdrop-filter: blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation));
  backdrop-filter: blur(var(--material-tinted-blur)) saturate(var(--material-tinted-saturation))
}

.filter-controls-enter-active,
.filter-controls-leave-active {
  transition-property: opacity, transform;
  transition-duration: 180ms, 220ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1)
}

.filter-controls-enter-from,
.filter-controls-leave-to {
  opacity: 0;
  transform: translateX(4px)
}

.board-settings-button.board-settings-button {
  width: 44px;
  min-width: 44px;
  padding: 0;
  justify-content: center
}

.board-settings-button.board-settings-button svg {
  width: 19px;
  height: 19px
}

.remove-selected-button.remove-selected-button {
  background: var(--color-danger)
}

.filter-create-board {
  height: 36px;
  min-height: 36px;
  padding: 0 var(--space);
  font-size: 13px;
  white-space: nowrap
}

@media(max-width:900px) {
  .index-toolbar nav {
    grid-column: 3
  }
}

@media(max-width:520px) {
  .library-shell {
    --header-height: calc(44px + max(var(--space), env(safe-area-inset-top)) + var(--space))
  }

  .board-results {
    width: calc(100% + var(--masonry-mobile-inline-bleed)*2);
    margin-inline: calc(var(--masonry-mobile-inline-bleed)*-1)
  }

  .board-results :deep(:is(.asset-masonry, .asset-skeleton-grid)) {
    width: 100%;
    margin-inline: 0
  }

  .index-toolbar {
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    gap: calc(var(--space)/2);
    margin: calc(var(--space)*-1) calc(var(--space)*-1) 0;
    padding: max(var(--space), env(safe-area-inset-top)) var(--space) var(--space);
    margin-bottom: calc(var(--space)*-.75);
  }

  .brand {
    min-width: 0;
    overflow: visible
  }

  .library-wordmark {
    display: block;
    top: calc(max(var(--space), env(safe-area-inset-top)) + 22px);
    height: calc(var(--identity-avatar-size) - 2px)
  }

  .board-tabs-shell {
    position: static;
    pointer-events: auto;
    opacity: 1;
    transform: none
  }

  .board-tabs button {
    font-size: 1.125rem
  }

  .index-toolbar nav {
    min-width: 0;
    grid-column: 3;
    grid-row: 1;
    justify-content: flex-end;
    overflow: visible
  }

  .index-toolbar nav.header-actions > .header-direct-action {
    display: none
  }

  .mobile-header-overflow {
    display: block
  }

  .mobile-header-more {
    position: relative;
    width: var(--identity-avatar-size);
    height: var(--identity-avatar-size);
    min-width: var(--identity-avatar-size);
    min-height: var(--identity-avatar-size);
    padding: 0;
    border-radius: 50%;
    color: var(--color-fg);
    background: var(--color-surface)
  }

  .mobile-header-more::before {
    content: '';
    position: absolute;
    inset: -4px
  }

  .mobile-filter-search.mobile-filter-search {
    width: var(--filter-control-height-mobile);
    height: var(--filter-control-height-mobile);
    min-height: var(--filter-control-height-mobile)
  }

  .mobile-filter-search:is(:hover, :active, :focus) {
    opacity: 1
  }

  .asset-filter-controls~.mobile-control-blur:has(.mobile-filter-search) {
    display: none
  }

  .filter-create-board {
    height: 44px;
    min-height: 44px
  }

  .mobile-search-form {
    width: auto;
    height: var(--filter-control-height-mobile)
  }

  .mobile-search-form label {
    width: 100%;
    height: var(--filter-control-height-mobile)
  }

  .mobile-search-form label {
    flex: 1 1 auto
  }

  .mobile-search-form input {
    width: 100%;
    max-width: none
  }
}

.selected-board-title {
  width: 85%
}

.selected-board-title,
.selected-board-title-display {
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-break: normal;
  text-wrap: pretty
}

.selected-board-title-input {
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-break: normal;
  text-wrap: wrap
}

@media(max-width:720px) {
  .selected-board-title {
    width: 100%
  }
}

.preview {
  background: transparent
}

.preview.is-loading {
  background: var(--color-surface)
}

.asset-card {
  opacity: 1
}

.masonry.cards-hidden .asset-card {
  visibility: hidden
}

.result-swap-enter-active,
.result-swap-leave-active {
  transition-property: opacity, transform;
  transition-duration: 180ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1)
}

.result-swap-enter-from {
  opacity: 0;
  transform: translateY(8px)
}

.result-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px)
}

.filter-panel-toggle.has-filter-count {
  gap: calc(var(--space)/3);
  padding-left: calc(var(--space)*1.25);
  padding-right: calc(var(--space)*.75)
}

.selected-board-action-button.has-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: calc(var(--space)/3);
  padding-left: var(--space);
  padding-right: calc(var(--space)/2)
}

.selected-board-action-button.has-filter-count .filter-count {
  flex: 0 0 auto
}

@media(prefers-reduced-motion:reduce) {

  .index-toolbar,
  .board-tabs-shell,
  .filter-controls-enter-active,
  .filter-controls-leave-active,
  .result-swap-enter-active,
  .result-swap-leave-active,
  .search-control-icon {
    transition-duration: .01ms
  }

  .asset-card {
    transition: none;
    animation: none
  }

  .masonry.cards-hidden .asset-card,
  .selected-board-heading.title-hidden .selected-board-title-word,
  .selected-board-heading.title-hidden .selected-board-meta,
  .selected-board-heading.title-hidden .selected-board-action-button {
    opacity: 1;
    transform: none
  }

  .selected-board-title-word,
  .selected-board-meta,
  .selected-board-action-button {
    transition: none
  }

  .board-results-layer {
    transform: none;
    transition: none
  }

  .preview img {
    transition: none
  }

  .figma-button {
    transition-duration: .01ms;
    transform: translate(-50%, 0)
  }

  .figma-button:active {
    scale: 1
  }
}


/* Preserve the rounded fallback; compensate squircle corners optically. */
@supports (corner-shape: squircle) {
.filters input,
.filters select {
  border-radius: 0;
  corner-shape: round;
}

.preview {
  border-radius: calc(8px * var(--squircle-radius-compensation));
  corner-shape: squircle;
  clip-path: none;
}

button {
  border-radius: 999px;
  corner-shape: round;
}

.board-tabs button {
  border-radius: 0;
  corner-shape: round;
}

.board-tab-status {
  border-radius: 50%;
  corner-shape: round;
}

.selected-board-title-input {
  border-radius: 0;
  corner-shape: round;
}

.board-create-button {
  border-radius: 50%;
  corner-shape: round;
}

.mobile-search-form input {
  border-radius: 999px;
  corner-shape: round;
}

.figma-button {
  border-radius: 999px;
  corner-shape: round;
}

@media (max-width:520px) {
.mobile-header-more {
  border-radius: 50%;
  corner-shape: round;
}
}
}
</style>
